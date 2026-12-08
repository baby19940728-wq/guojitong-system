import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient, SUPABASE_TABLES } from '../lib/supabaseClient';
import type {
  AppUser,
  IntakeRecord,
  ProduceItem,
  ShipmentRecord,
  ShipmentStatus,
  Shipper,
  UnitItem,
  UserRole,
} from '../types/domain';
import {
  buildLatestShipmentMap,
  mapOwnerRow,
  mapProductRow,
  mapProfileRowToDirectoryUser,
  mapReceivingRow,
  mapShipmentRow,
  mapSupabaseDbError,
  mapUnitRow,
  normalizeShipmentStatus,
  sanitizeDiagnosticText,
  toOwnerMutationPayload,
  toProductMutationPayload,
  toReceivingInsertPayload,
  toReceivingUpdatePayload,
  toShipmentInsertPayload,
  toShipmentUpdatePayload,
  toUnitMutationPayload,
  type DbOwnerRow,
  type DbProductRow,
  type DbProfileRow,
  type DbReceivingRecordRow,
  type DbShipmentRecordRow,
  type DbUnitRow,
} from '../utils/supabaseMappers';
import {
  QUANTITY_EPSILON,
  computeReceivingShipmentSummary,
  computeRemainingAllowanceForShipment,
  formatQuantityDisplay,
  needsTransitionalStatusFallback,
} from '../utils/shipmentLogic';

export interface WorkspaceStoreState {
  shippers: Shipper[];
  items: ProduceItem[];
  units: UnitItem[];
  records: IntakeRecord[];
  shipments: ShipmentRecord[];
  users: AppUser[];
}

export function createEmptyWorkspaceState(): WorkspaceStoreState {
  return {
    shippers: [],
    items: [],
    units: [],
    records: [],
    shipments: [],
    users: [],
  };
}

function requireClient(): SupabaseClient {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('尚未設定 Supabase 環境變數，無法連線資料庫。');
  }
  return client;
}

/**
 * 嚴格驗證目前 Supabase Client 是否存在有效 Auth Session 與 access_token。
 * 若無有效 Session，明確中止操作，絕不靜默退回使用 Publishable / Anon Key 進行匿名查詢。
 */
async function requireValidSession(client: SupabaseClient): Promise<{ uid: string }> {
  const { data, error } = await client.auth.getSession();
  if (error) {
    throw new Error(
      `無法取得 Supabase Auth Session：${sanitizeDiagnosticText(error.message)}`
    );
  }
  const session = data.session;
  if (!session?.access_token || !session.user?.id) {
    throw new Error(
      '登入工作階段（Auth Session / access_token）無效或尚未完成建立，已拒絕以匿名身分查詢資料庫，請重新登入後再試。'
    );
  }
  return { uid: session.user.id };
}

async function requireAuthUid(): Promise<string> {
  const client = requireClient();
  await requireValidSession(client);
  const { data, error } = await client.auth.getUser();
  if (error || !data.user?.id) {
    throw new Error(
      '登入工作階段已失效或無法驗證使用者身分（auth.uid），請重新登入後再試。'
    );
  }
  return data.user.id;
}

export async function fetchWorkspaceData(role: UserRole): Promise<WorkspaceStoreState> {
  const client = requireClient();
  await requireValidSession(client);

  const [ownersRes, productsRes, unitsRes, receivingRes, shipmentsRes] = await Promise.all([
    client
      .from(SUPABASE_TABLES.owners)
      .select('id, name, phone, address, notes, is_active, created_at, updated_at')
      .order('created_at', { ascending: false }),
    client
      .from(SUPABASE_TABLES.products)
      .select('id, name, category, unit, is_active, created_at, updated_at')
      .order('created_at', { ascending: false }),
    client
      .from(SUPABASE_TABLES.units)
      .select('id, name, sort_order, is_active, created_at, updated_at')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    client
      .from(SUPABASE_TABLES.receiving_records)
      .select(
        'id, owner_id, product_id, quantity, unit, receiving_date, status, notes, created_by, created_at, updated_at'
      )
      .order('receiving_date', { ascending: false })
      .order('created_at', { ascending: false }),
    client
      .from(SUPABASE_TABLES.shipment_records)
      .select('id, receiving_record_id, quantity, shipment_date, notes, created_by, created_at')
      .order('created_at', { ascending: false }),
  ]);

  // 完整保留所有失敗資料表的名稱與原始資料庫錯誤診斷資訊
  const tableErrors: string[] = [];
  if (ownersRes.error) {
    tableErrors.push(
      mapSupabaseDbError(ownersRes.error, '讀取貨主資料', SUPABASE_TABLES.owners)
    );
  }
  if (productsRes.error) {
    tableErrors.push(
      mapSupabaseDbError(productsRes.error, '讀取蔬果品項', SUPABASE_TABLES.products)
    );
  }
  if (unitsRes.error) {
    tableErrors.push(
      mapSupabaseDbError(unitsRes.error, '讀取計量單位', SUPABASE_TABLES.units)
    );
  }
  if (receivingRes.error) {
    tableErrors.push(
      mapSupabaseDbError(receivingRes.error, '讀取收貨紀錄', SUPABASE_TABLES.receiving_records)
    );
  }
  if (shipmentsRes.error) {
    tableErrors.push(
      mapSupabaseDbError(shipmentsRes.error, '讀取出貨紀錄', SUPABASE_TABLES.shipment_records)
    );
  }

  if (tableErrors.length > 0) {
    throw new Error(tableErrors.join('\n'));
  }

  const shippers = ((ownersRes.data ?? []) as DbOwnerRow[]).map(mapOwnerRow);
  const items = ((productsRes.data ?? []) as DbProductRow[]).map(mapProductRow);
  const units = ((unitsRes.data ?? []) as DbUnitRow[]).map(mapUnitRow);
  const shipments = ((shipmentsRes.data ?? []) as DbShipmentRecordRow[]).map(mapShipmentRow);
  const latestShipmentByReceivingId = buildLatestShipmentMap(shipments);
  const records = ((receivingRes.data ?? []) as DbReceivingRecordRow[]).map((row) =>
    mapReceivingRow(row, latestShipmentByReceivingId.get(row.id) ?? null)
  );

  let users: AppUser[] = [];
  if (role === 'admin') {
    const profilesRes = await client
      .from(SUPABASE_TABLES.profiles)
      .select('id, full_name, role')
      .order('role', { ascending: true });
    if (!profilesRes.error && Array.isArray(profilesRes.data)) {
      users = (profilesRes.data as DbProfileRow[]).map(mapProfileRowToDirectoryUser);
    }
  }

  return {
    shippers,
    items,
    units,
    records,
    shipments,
    users,
  };
}

// ---------- Owners (貨主管理) ----------

export async function createOwner(payload: {
  name: string;
  phone: string;
  address: string;
  note: string;
  status: 'active' | 'inactive';
}): Promise<Shipper> {
  const client = requireClient();
  await requireValidSession(client);
  const insertData = toOwnerMutationPayload(payload);
  const { data, error } = await client
    .from(SUPABASE_TABLES.owners)
    .insert(insertData)
    .select('id, name, phone, address, notes, is_active, created_at, updated_at')
    .single();

  if (error || !data) {
    throw new Error(mapSupabaseDbError(error, '新增貨主', SUPABASE_TABLES.owners));
  }
  return mapOwnerRow(data as DbOwnerRow);
}

export async function updateOwner(
  id: string,
  payload: {
    name?: string;
    phone?: string;
    address?: string;
    note?: string;
    status?: 'active' | 'inactive';
  }
): Promise<Shipper> {
  const client = requireClient();
  await requireValidSession(client);
  const updateData = toOwnerMutationPayload(payload);
  const { data, error } = await client
    .from(SUPABASE_TABLES.owners)
    .update(updateData)
    .eq('id', id)
    .select('id, name, phone, address, notes, is_active, created_at, updated_at')
    .single();

  if (error || !data) {
    throw new Error(mapSupabaseDbError(error, '更新貨主資料', SUPABASE_TABLES.owners));
  }
  return mapOwnerRow(data as DbOwnerRow);
}

export async function deleteOwner(id: string): Promise<void> {
  const client = requireClient();
  await requireValidSession(client);
  const { error } = await client.from(SUPABASE_TABLES.owners).delete().eq('id', id);
  if (error) {
    throw new Error(mapSupabaseDbError(error, '刪除貨主', SUPABASE_TABLES.owners));
  }
}

// ---------- Products (蔬果品項管理) ----------

export async function createProduct(payload: {
  name: string;
  category: string;
  unit: string;
  status: 'active' | 'inactive';
}): Promise<ProduceItem> {
  const client = requireClient();
  await requireValidSession(client);
  const insertData = toProductMutationPayload(payload);
  const { data, error } = await client
    .from(SUPABASE_TABLES.products)
    .insert(insertData)
    .select('id, name, category, unit, is_active, created_at, updated_at')
    .single();

  if (error || !data) {
    throw new Error(mapSupabaseDbError(error, '新增蔬果品項', SUPABASE_TABLES.products));
  }
  return mapProductRow(data as DbProductRow);
}

export async function updateProduct(
  id: string,
  payload: {
    name?: string;
    category?: string;
    unit?: string;
    status?: 'active' | 'inactive';
  }
): Promise<ProduceItem> {
  const client = requireClient();
  await requireValidSession(client);
  const updateData = toProductMutationPayload(payload);
  const { data, error } = await client
    .from(SUPABASE_TABLES.products)
    .update(updateData)
    .eq('id', id)
    .select('id, name, category, unit, is_active, created_at, updated_at')
    .single();

  if (error || !data) {
    throw new Error(mapSupabaseDbError(error, '更新蔬果品項', SUPABASE_TABLES.products));
  }
  return mapProductRow(data as DbProductRow);
}

export async function deleteProduct(id: string): Promise<void> {
  const client = requireClient();
  await requireValidSession(client);
  const { error } = await client.from(SUPABASE_TABLES.products).delete().eq('id', id);
  if (error) {
    throw new Error(mapSupabaseDbError(error, '刪除蔬果品項', SUPABASE_TABLES.products));
  }
}

// ---------- Units (計量單位管理 - 僅 Admin 可寫入，禁止永久刪除) ----------

export async function createUnit(payload: {
  name: string;
  sortOrder: number;
  status: 'active' | 'inactive';
}): Promise<UnitItem> {
  const client = requireClient();
  await requireValidSession(client);
  const insertData = toUnitMutationPayload(payload);
  const { data, error } = await client
    .from(SUPABASE_TABLES.units)
    .insert(insertData)
    .select('id, name, sort_order, is_active, created_at, updated_at')
    .single();

  if (error || !data) {
    throw new Error(mapSupabaseDbError(error, '新增計量單位', SUPABASE_TABLES.units));
  }
  return mapUnitRow(data as DbUnitRow);
}

export async function updateUnit(
  id: string,
  payload: {
    name?: string;
    sortOrder?: number;
    status?: 'active' | 'inactive';
  }
): Promise<UnitItem> {
  const client = requireClient();
  await requireValidSession(client);
  const updateData = toUnitMutationPayload(payload);
  const { data, error } = await client
    .from(SUPABASE_TABLES.units)
    .update(updateData)
    .eq('id', id)
    .select('id, name, sort_order, is_active, created_at, updated_at')
    .single();

  if (error || !data) {
    throw new Error(mapSupabaseDbError(error, '更新計量單位', SUPABASE_TABLES.units));
  }
  return mapUnitRow(data as DbUnitRow);
}

// ---------- Receiving Records (收貨管理) ----------

export async function createReceivingRecord(payload: {
  receivedDate: string;
  shipperId: string;
  itemId: string;
  quantity: number;
  unit: string;
  note: string;
}): Promise<IntakeRecord> {
  const client = requireClient();
  const authUid = await requireAuthUid();
  const insertData = toReceivingInsertPayload({
    ownerId: payload.shipperId,
    productId: payload.itemId,
    quantity: payload.quantity,
    unit: payload.unit,
    receivingDate: payload.receivedDate,
    notes: payload.note,
    createdByUid: authUid,
  });

  const { data, error } = await client
    .from(SUPABASE_TABLES.receiving_records)
    .insert(insertData)
    .select(
      'id, owner_id, product_id, quantity, unit, receiving_date, status, notes, created_by, created_at, updated_at'
    )
    .single();

  if (error || !data) {
    throw new Error(
      mapSupabaseDbError(error, '新增收貨紀錄', SUPABASE_TABLES.receiving_records)
    );
  }
  return mapReceivingRow(data as DbReceivingRecordRow, null);
}

export async function updateReceivingRecord(
  id: string,
  payload: {
    receivedDate?: string;
    shipperId?: string;
    itemId?: string;
    quantity?: number;
    unit?: string;
    note?: string;
  },
  latestShipment?: ShipmentRecord | null
): Promise<IntakeRecord> {
  const client = requireClient();
  await requireValidSession(client);
  const updateData = toReceivingUpdatePayload({
    receivingDate: payload.receivedDate,
    ownerId: payload.shipperId,
    productId: payload.itemId,
    quantity: payload.quantity,
    unit: payload.unit,
    notes: payload.note,
  });

  const { data, error } = await client
    .from(SUPABASE_TABLES.receiving_records)
    .update(updateData)
    .eq('id', id)
    .select(
      'id, owner_id, product_id, quantity, unit, receiving_date, status, notes, created_by, created_at, updated_at'
    )
    .single();

  if (error || !data) {
    throw new Error(
      mapSupabaseDbError(error, '修改收貨紀錄', SUPABASE_TABLES.receiving_records)
    );
  }
  return mapReceivingRow(data as DbReceivingRecordRow, latestShipment ?? null);
}

export async function deleteReceivingRecord(id: string): Promise<void> {
  const client = requireClient();
  await requireValidSession(client);
  const { error } = await client
    .from(SUPABASE_TABLES.receiving_records)
    .delete()
    .eq('id', id);
  if (error) {
    throw new Error(
      mapSupabaseDbError(error, '刪除收貨紀錄', SUPABASE_TABLES.receiving_records)
    );
  }
}

// ---------- Shipment Records & Status (出貨管理 - 支援分批出貨) ----------

const RECEIVING_SELECT_COLUMNS =
  'id, owner_id, product_id, quantity, unit, receiving_date, status, notes, created_by, created_at, updated_at';
const SHIPMENT_SELECT_COLUMNS =
  'id, receiving_record_id, quantity, shipment_date, notes, created_by, created_at';

export async function fetchShipmentsForReceivingRecord(
  receivingRecordId: string
): Promise<ShipmentRecord[]> {
  const client = requireClient();
  await requireValidSession(client);
  const { data, error } = await client
    .from(SUPABASE_TABLES.shipment_records)
    .select(SHIPMENT_SELECT_COLUMNS)
    .eq('receiving_record_id', receivingRecordId)
    .order('shipment_date', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(
      mapSupabaseDbError(error, '讀取最新出貨紀錄', SUPABASE_TABLES.shipment_records)
    );
  }
  return ((data ?? []) as DbShipmentRecordRow[]).map(mapShipmentRow);
}

export async function updateReceivingStatusOnly(
  id: string,
  status: Extract<ShipmentStatus, 'pending' | 'confirmed'>
): Promise<{ record: IntakeRecord; deletedShipmentIds: string[] }> {
  const client = requireClient();
  await requireValidSession(client);

  // 先重新讀取關聯的出貨紀錄，避免狀態與分批出貨明細不一致
  const { data: existingShips, error: shipQueryErr } = await client
    .from(SUPABASE_TABLES.shipment_records)
    .select(SHIPMENT_SELECT_COLUMNS)
    .eq('receiving_record_id', id);

  if (shipQueryErr) {
    throw new Error(
      mapSupabaseDbError(shipQueryErr, '檢查關聯出貨紀錄', SUPABASE_TABLES.shipment_records)
    );
  }

  const mappedShips = ((existingShips ?? []) as DbShipmentRecordRow[]).map(mapShipmentRow);

  if (status === 'pending' && mappedShips.length > 0) {
    throw new Error(
      `此收貨單已有 ${mappedShips.length} 筆出貨紀錄，無法退回「待確認」狀態。`
    );
  }

  if (status === 'confirmed' && mappedShips.length > 0) {
    const { data: recRow, error: recReadErr } = await client
      .from(SUPABASE_TABLES.receiving_records)
      .select(RECEIVING_SELECT_COLUMNS)
      .eq('id', id)
      .single();

    if (recReadErr || !recRow) {
      throw new Error(
        mapSupabaseDbError(recReadErr, '讀取收貨紀錄', SUPABASE_TABLES.receiving_records)
      );
    }
    const recQty = Number((recRow as DbReceivingRecordRow).quantity) || 0;
    const summary = computeReceivingShipmentSummary(recQty, mappedShips);
    if (summary.isFullyShipped) {
      throw new Error(
        '此收貨單累計已出貨數量已達原始收貨數量；若要改回「已確認」，請直接修改其中一筆出貨紀錄的數量。'
      );
    }
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.receiving_records)
    .update(toReceivingUpdatePayload({ status }))
    .eq('id', id)
    .select(RECEIVING_SELECT_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(
      mapSupabaseDbError(error, '更新貨物狀態', SUPABASE_TABLES.receiving_records)
    );
  }

  const latestMap = buildLatestShipmentMap(mappedShips);
  return {
    record: mapReceivingRow(data as DbReceivingRecordRow, latestMap.get(id) ?? null),
    deletedShipmentIds: [],
  };
}

async function fetchReceivingAndShipmentsPair(
  client: SupabaseClient,
  receivingRecordId: string
): Promise<{ receivingRow: DbReceivingRecordRow; shipments: ShipmentRecord[] }> {
  const [recRes, shipsRes] = await Promise.all([
    client
      .from(SUPABASE_TABLES.receiving_records)
      .select(RECEIVING_SELECT_COLUMNS)
      .eq('id', receivingRecordId)
      .single(),
    client
      .from(SUPABASE_TABLES.shipment_records)
      .select(SHIPMENT_SELECT_COLUMNS)
      .eq('receiving_record_id', receivingRecordId)
      .order('shipment_date', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);

  if (recRes.error || !recRes.data) {
    throw new Error(
      mapSupabaseDbError(recRes.error, '讀取最新收貨資料', SUPABASE_TABLES.receiving_records)
    );
  }
  if (shipsRes.error) {
    throw new Error(
      mapSupabaseDbError(shipsRes.error, '讀取最新出貨紀錄', SUPABASE_TABLES.shipment_records)
    );
  }

  return {
    receivingRow: recRes.data as DbReceivingRecordRow,
    shipments: ((shipsRes.data ?? []) as DbShipmentRecordRow[]).map(mapShipmentRow),
  };
}

export async function recordOrUpdateShipment(input: {
  receivingRecordId: string;
  quantity: number;
  shipmentDate: string;
  notes: string;
  existingShipmentId?: string | null;
}): Promise<{
  shipment: ShipmentRecord;
  record: IntakeRecord;
  shipmentsForRecord: ShipmentRecord[];
}> {
  const client = requireClient();
  const authUid = await requireAuthUid();

  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new Error('本次出貨數量必須大於 0。');
  }

  // 1. 寫入前重新讀取最新收貨單與所有關聯出貨紀錄，防止多人重複或超量出貨
  const { receivingRow: freshReceivingRow, shipments: freshShipments } =
    await fetchReceivingAndShipmentsPair(client, input.receivingRecordId);

  if (freshReceivingRow.status === 'pending') {
    throw new Error('此收貨單尚未確認（狀態為「待確認」），請先標記「已確認」後再新增出貨。');
  }

  const targetExisting = input.existingShipmentId
    ? freshShipments.find((s) => s.id === input.existingShipmentId) ?? null
    : null;

  if (input.existingShipmentId && !targetExisting) {
    throw new Error('找不到欲修改的出貨紀錄（可能已被異動），請重新載入資料後再試。');
  }

  const receivingQty = Number(freshReceivingRow.quantity) || 0;
  const { otherShippedQuantity, remainingAllowed } = computeRemainingAllowanceForShipment(
    receivingQty,
    freshShipments,
    input.existingShipmentId
  );

  if (input.quantity > remainingAllowed + QUANTITY_EPSILON) {
    throw new Error(
      `超過剩餘可出貨數量：原始收貨 ${formatQuantityDisplay(receivingQty)} ${freshReceivingRow.unit}，其他批次已出 ${formatQuantityDisplay(otherShippedQuantity)} ${freshReceivingRow.unit}，目前僅剩 ${formatQuantityDisplay(remainingAllowed)} ${freshReceivingRow.unit} 可出貨（本次輸入 ${formatQuantityDisplay(input.quantity)} ${freshReceivingRow.unit}）。`
    );
  }

  // 2. 僅寫入 shipment_records（新增 INSERT 或修改指定單筆 UPDATE），
  //    不再由前端主動預判並覆寫 receiving_records.status，亦不因狀態更新而回滾出貨明細
  let savedShipment: ShipmentRecord;

  if (targetExisting) {
    const { data: updatedShip, error: shipErr } = await client
      .from(SUPABASE_TABLES.shipment_records)
      .update(
        toShipmentUpdatePayload({
          quantity: input.quantity,
          shipmentDate: input.shipmentDate,
          notes: input.notes,
        })
      )
      .eq('id', targetExisting.id)
      .select(SHIPMENT_SELECT_COLUMNS)
      .single();

    if (shipErr || !updatedShip) {
      throw new Error(
        mapSupabaseDbError(shipErr, '更新出貨紀錄', SUPABASE_TABLES.shipment_records)
      );
    }
    savedShipment = mapShipmentRow(updatedShip as DbShipmentRecordRow);
  } else {
    const insertPayload = toShipmentInsertPayload({
      receivingRecordId: input.receivingRecordId,
      quantity: input.quantity,
      shipmentDate: input.shipmentDate,
      notes: input.notes,
      createdByUid: authUid,
    });
    const { data: insertedShip, error: shipErr } = await client
      .from(SUPABASE_TABLES.shipment_records)
      .insert(insertPayload)
      .select(SHIPMENT_SELECT_COLUMNS)
      .single();

    if (shipErr || !insertedShip) {
      throw new Error(
        mapSupabaseDbError(shipErr, '新增出貨紀錄', SUPABASE_TABLES.shipment_records)
      );
    }
    savedShipment = mapShipmentRow(insertedShip as DbShipmentRecordRow);
  }

  // 3. 出貨寫入成功後，重新從 Supabase 讀取最新 receiving_records 與 shipment_records
  let postState = await fetchReceivingAndShipmentsPair(client, input.receivingRecordId);
  let postReceivingQty = Number(postState.receivingRow.quantity) || 0;
  let postSummary = computeReceivingShipmentSummary(postReceivingQty, postState.shipments);
  let fallbackCheck = needsTransitionalStatusFallback(
    normalizeShipmentStatus(postState.receivingRow.status),
    postSummary.totalShippedQuantity,
    postReceivingQty
  );

  // 若資料庫 Trigger 已啟用，postState.receivingRow.status 應已由資料庫同步為一致；
  // 僅當偵測到狀態尚未同步時，再重新確認一次（排除平行查詢時間差），
  // 若仍不一致代表資料庫尚未安裝 Trigger，才執行過渡期相容補同步（不刪除或還原已寫入的出貨紀錄）
  if (fallbackCheck.needsSync) {
    postState = await fetchReceivingAndShipmentsPair(client, input.receivingRecordId);
    postReceivingQty = Number(postState.receivingRow.quantity) || 0;
    postSummary = computeReceivingShipmentSummary(postReceivingQty, postState.shipments);
    fallbackCheck = needsTransitionalStatusFallback(
      normalizeShipmentStatus(postState.receivingRow.status),
      postSummary.totalShippedQuantity,
      postReceivingQty
    );

    if (fallbackCheck.needsSync) {
      const { data: syncedRow, error: syncErr } = await client
        .from(SUPABASE_TABLES.receiving_records)
        .update(toReceivingUpdatePayload({ status: fallbackCheck.expectedStatus }))
        .eq('id', input.receivingRecordId)
        .select(RECEIVING_SELECT_COLUMNS)
        .single();

      if (syncErr || !syncedRow) {
        throw new Error(
          mapSupabaseDbError(syncErr, '同步收貨單出貨狀態', SUPABASE_TABLES.receiving_records)
        );
      }
      postState = {
        ...postState,
        receivingRow: syncedRow as DbReceivingRecordRow,
      };
    }
  }

  const latestMap = buildLatestShipmentMap(postState.shipments);
  const latestSavedShipment =
    postState.shipments.find((s) => s.id === savedShipment.id) ?? savedShipment;

  return {
    shipment: latestSavedShipment,
    record: mapReceivingRow(
      postState.receivingRow,
      latestMap.get(input.receivingRecordId) ?? null
    ),
    shipmentsForRecord: postState.shipments,
  };
}

export async function deleteShipmentRecord(
  shipmentId: string,
  receivingRecordId: string
): Promise<{
  deletedShipmentId: string;
  record: IntakeRecord;
  shipmentsForRecord: ShipmentRecord[];
}> {
  const client = requireClient();
  await requireValidSession(client);

  const { data, error } = await client
    .from(SUPABASE_TABLES.shipment_records)
    .delete()
    .eq('id', shipmentId)
    .eq('receiving_record_id', receivingRecordId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(
      mapSupabaseDbError(error, '刪除出貨紀錄', SUPABASE_TABLES.shipment_records)
    );
  }
  if (!data?.id) {
    throw new Error('找不到欲刪除的出貨紀錄（可能已被其他人員刪除），請重新載入資料後再試。');
  }

  // 刪除後由資料庫 trg_sync_receiving_status_after_shipment Trigger 自動同步收貨單狀態，
  // 前端不重複 UPDATE receiving_records.status，僅重新讀取最新收貨單與剩餘出貨批次。
  const postState = await fetchReceivingAndShipmentsPair(client, receivingRecordId);
  const latestMap = buildLatestShipmentMap(postState.shipments);

  return {
    deletedShipmentId: data.id,
    record: mapReceivingRow(
      postState.receivingRow,
      latestMap.get(receivingRecordId) ?? null
    ),
    shipmentsForRecord: postState.shipments,
  };
}

// ---------- Profiles (權限角色管理 - Admin) ----------

export async function updateProfileRole(
  profileId: string,
  role: UserRole
): Promise<AppUser> {
  const client = requireClient();
  await requireValidSession(client);
  const { data, error } = await client
    .from(SUPABASE_TABLES.profiles)
    .update({ role })
    .eq('id', profileId)
    .select('id, full_name, role')
    .single();

  if (error || !data) {
    throw new Error(
      mapSupabaseDbError(error, '變更使用者角色', SUPABASE_TABLES.profiles)
    );
  }
  return mapProfileRowToDirectoryUser(data as DbProfileRow);
}
