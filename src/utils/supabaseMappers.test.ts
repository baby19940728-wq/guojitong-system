import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLatestShipmentMap,
  formatRecordDisplayCode,
  mapOwnerRow,
  mapProductRow,
  mapProfileRowToDirectoryUser,
  mapReceivingRow,
  mapShipmentRow,
  mapSupabaseDbError,
  mapUnitRow,
  toOwnerMutationPayload,
  toProductMutationPayload,
  toReceivingInsertPayload,
  toReceivingUpdatePayload,
  toShipmentInsertPayload,
  toShipmentUpdatePayload,
  toUnitMutationPayload,
} from './supabaseMappers';

test('owner mapper and mutation payload map notes, is_active, and never emit timestamps', () => {
  const owner = mapOwnerRow({
    id: '11111111-1111-1111-1111-111111111111',
    name: '西螺青果合作社',
    phone: '0912-345-678',
    address: '雲林縣西螺鎮延平路218號',
    notes: '早班交貨',
    is_active: true,
    created_at: '2026-12-01T08:30:00Z',
    updated_at: '2026-12-02T09:00:00Z',
  });

  assert.equal(owner.note, '早班交貨');
  assert.equal(owner.status, 'active');
  assert.equal(owner.createdAt, '2026-12-01');

  const payload = toOwnerMutationPayload({
    name: ' 新貨主 ',
    phone: ' 0988-000-111 ',
    address: ' 彰化縣溪湖鎮 ',
    note: ' 備註內容 ',
    status: 'inactive',
  });

  assert.deepEqual(payload, {
    name: '新貨主',
    phone: '0988-000-111',
    address: '彰化縣溪湖鎮',
    notes: '備註內容',
    is_active: false,
  });
  assert.equal('created_at' in payload, false);
  assert.equal('updated_at' in payload, false);
});

test('product mapper and mutation payload map category, unit, is_active without timestamps', () => {
  const item = mapProductRow({
    id: '22222222-2222-2222-2222-222222222222',
    name: '高麗菜（初秋）',
    category: '葉菜類',
    unit: '箱',
    is_active: false,
    created_at: '2026-11-20T01:00:00Z',
    updated_at: '2026-11-21T01:00:00Z',
  });

  assert.equal(item.status, 'inactive');
  assert.equal(item.createdAt, '2026-11-20');

  const payload = toProductMutationPayload({
    name: ' 美濃瓜 ',
    category: '瓜果類',
    unit: '箱',
    status: 'active',
  });
  assert.deepEqual(payload, {
    name: '美濃瓜',
    category: '瓜果類',
    unit: '箱',
    is_active: true,
  });
  assert.equal('created_at' in payload, false);
  assert.equal('updated_at' in payload, false);
});

test('receiving & shipment mappers correlate shipment_records and preserve auth.uid() created_by', () => {
  const s1 = mapShipmentRow({
    id: 'shp-1',
    receiving_record_id: 'rec-aaaa1111',
    quantity: '25',
    shipment_date: '2026-12-06',
    notes: '北農一車',
    created_by: 'uid-staff-1',
    created_at: '2026-12-06T10:00:00Z',
  });
  const s2 = mapShipmentRow({
    id: 'shp-2',
    receiving_record_id: 'rec-aaaa1111',
    quantity: 30,
    shipment_date: '2026-12-07',
    notes: '修正出貨日',
    created_by: 'uid-admin-1',
    created_at: '2026-12-07T08:00:00Z',
  });

  const latestMap = buildLatestShipmentMap([s1, s2]);
  assert.equal(latestMap.get('rec-aaaa1111')?.id, 'shp-2');

  const shippedRec = mapReceivingRow(
    {
      id: 'rec-aaaa1111',
      owner_id: 'own-1',
      product_id: 'prd-1',
      quantity: '30',
      unit: '箱',
      receiving_date: '2026-12-05',
      status: 'shipped',
      notes: '品質良',
      created_by: 'uid-staff-1',
      created_at: '2026-12-05T07:00:00Z',
      updated_at: '2026-12-07T08:00:00Z',
    },
    latestMap.get('rec-aaaa1111')
  );

  assert.equal(shippedRec.quantity, 30);
  assert.equal(shippedRec.shippedDate, '2026-12-07');
  assert.equal(shippedRec.recordNo, formatRecordDisplayCode('rec-aaaa1111', '2026-12-05'));

  const insertRec = toReceivingInsertPayload({
    ownerId: 'own-1',
    productId: 'prd-1',
    quantity: 12,
    unit: '箱',
    receivingDate: '2026-12-06',
    notes: ' 冷鏈區 ',
    createdByUid: 'auth-uid-999',
  });
  assert.equal(insertRec.created_by, 'auth-uid-999');
  assert.equal(insertRec.status, 'pending');
  assert.equal('created_at' in insertRec, false);
  assert.equal('updated_at' in insertRec, false);
  assert.equal('record_no' in insertRec, false);

  const updateRec = toReceivingUpdatePayload({ status: 'confirmed', quantity: 15 });
  assert.deepEqual(updateRec, { status: 'confirmed', quantity: 15 });
  assert.equal('updated_at' in updateRec, false);

  const insertShip = toShipmentInsertPayload({
    receivingRecordId: 'rec-aaaa1111',
    quantity: 30,
    shipmentDate: '2026-12-07',
    notes: ' 全數出貨 ',
    createdByUid: 'auth-uid-999',
  });
  assert.equal(insertShip.created_by, 'auth-uid-999');
  assert.equal(insertShip.receiving_record_id, 'rec-aaaa1111');
  assert.equal('created_at' in insertShip, false);

  const updateShip = toShipmentUpdatePayload({ shipmentDate: '2026-12-08', quantity: 28 });
  assert.deepEqual(updateShip, { shipment_date: '2026-12-08', quantity: 28 });
});

test('profile directory mapper and DB error localizer distinguish RLS, table, function, session errors and redact secrets', () => {
  const dirUser = mapProfileRowToDirectoryUser({
    id: 'usr-123456',
    full_name: '林佩珊',
    role: 'staff',
  });
  assert.equal(dirUser.displayName, '林佩珊');
  assert.equal(dirUser.role, 'staff');

  const rlsErr = mapSupabaseDbError(
    {
      code: '42501',
      message: 'new row violates row-level security policy for table "owners"',
      details: 'Failing row contains (id=1)',
      hint: 'Check policy owners_admin_all',
    },
    '刪除貨主',
    'owners'
  );
  assert.ok(rlsErr.includes('RLS 政策限制'));
  assert.ok(rlsErr.includes('資料表：owners'));
  assert.ok(rlsErr.includes('code=42501'));
  assert.ok(rlsErr.includes('details=Failing row contains (id=1)'));
  assert.ok(rlsErr.includes('hint=Check policy owners_admin_all'));

  const tablePermErr = mapSupabaseDbError(
    { code: '42501', message: 'permission denied for table products' },
    '讀取蔬果品項',
    'products'
  );
  assert.ok(tablePermErr.includes('非 RLS 過濾'));
  assert.ok(tablePermErr.includes('資料表：products'));
  assert.ok(tablePermErr.includes('permission denied for table products'));

  const fnPermErr = mapSupabaseDbError(
    { code: '42501', message: 'permission denied for function current_user_role' },
    '讀取蔬果品項',
    'products'
  );
  assert.ok(fnPermErr.includes('資料庫函式權限不足'));
  assert.ok(fnPermErr.includes('EXECUTE'));

  const jwtErr = mapSupabaseDbError(
    {
      code: 'PGRST301',
      message: 'JWT expired eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def Bearer sb_secret_12345',
    },
    '讀取蔬果品項',
    'products'
  );
  assert.ok(jwtErr.includes('Session'));
  assert.equal(jwtErr.includes('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9'), false);
  assert.equal(jwtErr.includes('sb_secret_12345'), false);
  assert.ok(jwtErr.includes('[REDACTED_JWT]'));

  const fkErr = mapSupabaseDbError(
    { code: '23503', message: 'violates foreign key constraint' },
    '刪除品項',
    'products'
  );
  assert.ok(fkErr.includes('關聯紀錄'));
  assert.ok(fkErr.includes('code=23503'));

  const p0001Err = mapSupabaseDbError(
    {
      code: 'P0001',
      message: '單位「箱」已被蔬果品項或收貨紀錄使用，禁止修改名稱，僅可調整排序或停用／啟用。',
    },
    '更新計量單位',
    'units'
  );
  assert.ok(p0001Err.includes('禁止修改名稱'));
  assert.ok(p0001Err.includes('code=P0001'));
});

test('unit mapper and mutation payload map sort_order, is_active without emitting timestamps', () => {
  const mapped = mapUnitRow({
    id: 'unit-1',
    name: '箱',
    sort_order: 10,
    is_active: true,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  });
  assert.equal(mapped.name, '箱');
  assert.equal(mapped.sortOrder, 10);
  assert.equal(mapped.status, 'active');
  assert.equal(mapped.createdAt, '2026-12-01');

  const payload = toUnitMutationPayload({
    name: ' 台斤 ',
    sortOrder: 50,
    status: 'inactive',
  });
  assert.deepEqual(payload, {
    name: '台斤',
    sort_order: 50,
    is_active: false,
  });
  assert.equal('created_at' in payload, false);
  assert.equal('updated_at' in payload, false);
});
