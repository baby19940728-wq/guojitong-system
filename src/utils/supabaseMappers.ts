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

export interface DbProfileRow {
  id: string;
  full_name: string | null;
  role: string;
}

export interface DbOwnerRow {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DbProductRow {
  id: string;
  name: string;
  category: string;
  unit: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DbUnitRow {
  id: string;
  name: string;
  sort_order: number | string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DbReceivingRecordRow {
  id: string;
  owner_id: string;
  product_id: string;
  quantity: number | string;
  unit: string;
  receiving_date: string;
  status: string;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface DbShipmentRecordRow {
  id: string;
  receiving_record_id: string;
  quantity: number | string;
  shipment_date: string;
  notes: string | null;
  created_by: string;
  created_at: string;
}

export function formatIsoTimestampToDate(timestamp: string | null | undefined): string {
  if (!timestamp) return '';
  return timestamp.slice(0, 10);
}

export function formatRecordDisplayCode(id: string, receivingDate?: string): string {
  const shortId = id.replace(/-/g, '').slice(0, 6).toUpperCase();
  if (receivingDate && /^\d{4}-\d{2}-\d{2}$/.test(receivingDate)) {
    return `RC-${receivingDate.replace(/-/g, '')}-${shortId}`;
  }
  return `RC-${shortId}`;
}

export function normalizeShipmentStatus(raw: string): ShipmentStatus {
  if (raw === 'confirmed' || raw === 'shipped') return raw;
  return 'pending';
}

export function mapOwnerRow(row: DbOwnerRow): Shipper {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone ?? '',
    address: row.address ?? '',
    note: row.notes ?? '',
    createdAt: formatIsoTimestampToDate(row.created_at),
    updatedAt: row.updated_at,
    status: row.is_active ? 'active' : 'inactive',
  };
}

export function toOwnerMutationPayload(input: {
  name?: string;
  phone?: string;
  address?: string;
  note?: string;
  status?: 'active' | 'inactive';
}): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (input.name !== undefined) payload.name = input.name.trim();
  if (input.phone !== undefined) payload.phone = input.phone.trim();
  if (input.address !== undefined) payload.address = input.address.trim();
  if (input.note !== undefined) payload.notes = input.note.trim();
  if (input.status !== undefined) payload.is_active = input.status === 'active';
  return payload;
}

export function mapProductRow(row: DbProductRow): ProduceItem {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    unit: row.unit,
    status: row.is_active ? 'active' : 'inactive',
    createdAt: formatIsoTimestampToDate(row.created_at),
    updatedAt: row.updated_at,
  };
}

export function toProductMutationPayload(input: {
  name?: string;
  category?: string;
  unit?: string;
  status?: 'active' | 'inactive';
}): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (input.name !== undefined) payload.name = input.name.trim();
  if (input.category !== undefined) payload.category = input.category.trim();
  if (input.unit !== undefined) payload.unit = input.unit.trim();
  if (input.status !== undefined) payload.is_active = input.status === 'active';
  return payload;
}

export function mapUnitRow(row: DbUnitRow): UnitItem {
  return {
    id: row.id,
    name: row.name,
    sortOrder: Number(row.sort_order) || 0,
    status: row.is_active ? 'active' : 'inactive',
    createdAt: formatIsoTimestampToDate(row.created_at),
    updatedAt: row.updated_at,
  };
}

export function toUnitMutationPayload(input: {
  name?: string;
  sortOrder?: number;
  status?: 'active' | 'inactive';
}): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (input.name !== undefined) payload.name = input.name.trim();
  if (input.sortOrder !== undefined) payload.sort_order = input.sortOrder;
  if (input.status !== undefined) payload.is_active = input.status === 'active';
  return payload;
}

export function mapShipmentRow(row: DbShipmentRecordRow): ShipmentRecord {
  return {
    id: row.id,
    receivingRecordId: row.receiving_record_id,
    quantity: Number(row.quantity) || 0,
    shipmentDate: row.shipment_date,
    notes: row.notes ?? '',
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export function mapReceivingRow(
  row: DbReceivingRecordRow,
  latestShipment?: ShipmentRecord | null
): IntakeRecord {
  const status = normalizeShipmentStatus(row.status);
  return {
    id: row.id,
    recordNo: formatRecordDisplayCode(row.id, row.receiving_date),
    receivedDate: row.receiving_date,
    shipperId: row.owner_id,
    itemId: row.product_id,
    quantity: Number(row.quantity) || 0,
    unit: row.unit,
    note: row.notes ?? '',
    status,
    shippedDate: status === 'shipped' ? latestShipment?.shipmentDate ?? null : null,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toReceivingInsertPayload(input: {
  ownerId: string;
  productId: string;
  quantity: number;
  unit: string;
  receivingDate: string;
  notes: string;
  createdByUid: string;
}) {
  return {
    owner_id: input.ownerId,
    product_id: input.productId,
    quantity: input.quantity,
    unit: input.unit.trim(),
    receiving_date: input.receivingDate,
    status: 'pending' as ShipmentStatus,
    notes: input.notes.trim(),
    created_by: input.createdByUid,
  };
}

export function toReceivingUpdatePayload(input: {
  ownerId?: string;
  productId?: string;
  quantity?: number;
  unit?: string;
  receivingDate?: string;
  notes?: string;
  status?: ShipmentStatus;
}): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (input.ownerId !== undefined) payload.owner_id = input.ownerId;
  if (input.productId !== undefined) payload.product_id = input.productId;
  if (input.quantity !== undefined) payload.quantity = input.quantity;
  if (input.unit !== undefined) payload.unit = input.unit.trim();
  if (input.receivingDate !== undefined) payload.receiving_date = input.receivingDate;
  if (input.notes !== undefined) payload.notes = input.notes.trim();
  if (input.status !== undefined) payload.status = input.status;
  return payload;
}

export function toShipmentInsertPayload(input: {
  receivingRecordId: string;
  quantity: number;
  shipmentDate: string;
  notes: string;
  createdByUid: string;
}) {
  return {
    receiving_record_id: input.receivingRecordId,
    quantity: input.quantity,
    shipment_date: input.shipmentDate,
    notes: input.notes.trim(),
    created_by: input.createdByUid,
  };
}

export function toShipmentUpdatePayload(input: {
  quantity?: number;
  shipmentDate?: string;
  notes?: string;
}): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (input.quantity !== undefined) payload.quantity = input.quantity;
  if (input.shipmentDate !== undefined) payload.shipment_date = input.shipmentDate;
  if (input.notes !== undefined) payload.notes = input.notes.trim();
  return payload;
}

export function buildLatestShipmentMap(
  shipments: ShipmentRecord[]
): Map<string, ShipmentRecord> {
  const map = new Map<string, ShipmentRecord>();
  const sorted = [...shipments].sort((a, b) => {
    if (a.createdAt !== b.createdAt) {
      return b.createdAt.localeCompare(a.createdAt);
    }
    return b.shipmentDate.localeCompare(a.shipmentDate);
  });
  for (const s of sorted) {
    if (!map.has(s.receivingRecordId)) {
      map.set(s.receivingRecordId, s);
    }
  }
  return map;
}

export function mapProfileRowToDirectoryUser(row: DbProfileRow): AppUser {
  const normalizedRole: UserRole =
    row.role?.trim().toLowerCase() === 'admin' ? 'admin' : 'staff';
  const displayName =
    row.full_name && row.full_name.trim()
      ? row.full_name.trim()
      : `使用者 ${row.id.slice(0, 6)}`;
  return {
    id: row.id,
    username: row.id,
    displayName,
    role: normalizedRole,
    department: normalizedRole === 'admin' ? '管理者權限群組' : '集貨作業人員',
    status: 'active',
    lastLoginAt: 'Supabase Auth',
  };
}

export interface PostgrestErrorLike {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}

export function sanitizeDiagnosticText(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, '[REDACTED_JWT]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/gi, '[REDACTED_KEY]')
    .replace(/(apikey|access_token|refresh_token|service_role|password)\s*[:=]\s*['"]?[^\s'",;]+['"]?/gi, '$1=[REDACTED]')
    .trim();
}

function formatDbDiagnostics(error: PostgrestErrorLike): string {
  const parts: string[] = [];
  const code = error.code ? sanitizeDiagnosticText(error.code) : '';
  const message = sanitizeDiagnosticText(error.message);
  const details = sanitizeDiagnosticText(error.details);
  const hint = sanitizeDiagnosticText(error.hint);

  parts.push(`code=${code || 'N/A'}`);
  if (message) parts.push(`message=${message}`);
  if (details) parts.push(`details=${details}`);
  if (hint) parts.push(`hint=${hint}`);
  return parts.join(' | ');
}

export function mapSupabaseDbError(
  error: PostgrestErrorLike | null | undefined,
  contextLabel = '資料操作',
  tableName?: string
): string {
  const target = tableName ? `${contextLabel}（資料表：${tableName}）` : contextLabel;
  if (!error) return `${target}失敗，請稍後再試。`;

  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  const diag = formatDbDiagnostics(error);

  // 1. Auth Session / JWT expired or missing
  if (
    code === 'PGRST301' ||
    code === 'PGRST302' ||
    code === 'PGRST303' ||
    msg.includes('jwt') ||
    msg.includes('invalid claim') ||
    msg.includes('not authenticated') ||
    (msg.includes('session') && (msg.includes('expired') || msg.includes('missing') || msg.includes('invalid')))
  ) {
    return `登入工作階段（Session）無效或已過期，無法執行「${target}」，請重新登入後再試。（診斷：${diag}）`;
  }

  // 2. Explicit RLS policy failure
  if (msg.includes('row-level security') || /\brls\b/.test(msg)) {
    return `權限不足（RLS 政策限制）：目前帳號角色無法執行「${target}」。（診斷：${diag}）`;
  }

  // 3. Function privilege error (e.g., SECURITY INVOKER or missing EXECUTE on helper function)
  if ((code === '42501' || msg.includes('permission denied')) && msg.includes('for function')) {
    return `資料庫函式權限不足：執行「${target}」時無法呼叫資料庫函式，請確認函式對 authenticated 角色之 EXECUTE 權限。（診斷：${diag}）`;
  }

  // 4. Table / Schema / Relation / Sequence privilege error (non-RLS GRANT or anon role fallback)
  if (
    (code === '42501' || msg.includes('permission denied')) &&
    (msg.includes('for table') ||
      msg.includes('for relation') ||
      msg.includes('for schema') ||
      msg.includes('for sequence') ||
      msg.includes('for view'))
  ) {
    return `資料庫物件權限不足（非 RLS 過濾）：無法執行「${target}」，請確認連線身分（authenticated / anon）及對應資料表／Schema 權限。（診斷：${diag}）`;
  }

  // 5. Other 42501 / permission denied errors
  if (code === '42501' || msg.includes('permission denied')) {
    return `權限不足（42501）：無法執行「${target}」。（診斷：${diag}）`;
  }

  // 6. Foreign key / Unique / Check constraints
  if (code === '23503' || msg.includes('foreign key')) {
    return `無法完成「${target}」：此資料已被關聯紀錄引用（例如已有收貨或出貨單據），請改用停用功能或先移除關聯紀錄。（診斷：${diag}）`;
  }
  if (code === '23505' || msg.includes('duplicate key') || msg.includes('unique')) {
    return `無法完成「${target}」：資料內容與現有紀錄重複。（診斷：${diag}）`;
  }
  if (code === '23514' || msg.includes('check constraint')) {
    return `無法完成「${target}」：欄位數值或狀態不符合資料庫規範。（診斷：${diag}）`;
  }

  // 7. Database Trigger business rule errors (P0001)
  if (code === 'P0001' && error.message) {
    return `${sanitizeDiagnosticText(error.message)}（診斷：${diag}）`;
  }

  // 8. Network failures
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return `網路連線異常，無法完成「${target}」，請檢查網路後重試。（診斷：${diag}）`;
  }

  return `「${target}」失敗。（診斷：${diag}）`;
}
