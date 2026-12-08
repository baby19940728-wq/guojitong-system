import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUnitOptions,
  computeUnitUsageMap,
  getActiveUnits,
  resolveProductDefaultUnitForNewIntake,
  sortUnits,
  validateUnitForm,
} from './unitLogic';
import type { IntakeRecord, ProduceItem, UnitItem } from '../types/domain';

const sampleUnits: UnitItem[] = [
  { id: 'u2', name: '籃', sortOrder: 20, status: 'active', createdAt: '2026-12-01' },
  { id: 'u1', name: '箱', sortOrder: 10, status: 'active', createdAt: '2026-12-01' },
  { id: 'u3', name: '袋', sortOrder: 30, status: 'inactive', createdAt: '2026-12-01' },
  { id: 'u4', name: '公斤', sortOrder: 40, status: 'active', createdAt: '2026-12-02' },
];

const sampleItems: ProduceItem[] = [
  { id: 'p1', category: '葉菜類', name: '高麗菜', unit: '箱', status: 'active', createdAt: '2026-12-01' },
  { id: 'p2', category: '根莖類', name: '紅蘿蔔', unit: '袋', status: 'active', createdAt: '2026-12-01' },
];

const sampleRecords: IntakeRecord[] = [
  {
    id: 'r1',
    recordNo: 'RC-20261207-001',
    receivedDate: '2026-12-07',
    shipperId: 's1',
    itemId: 'p1',
    quantity: 30,
    unit: '箱',
    note: '',
    status: 'confirmed',
    shippedDate: null,
    createdBy: 'uid-1',
    updatedAt: '2026-12-07T08:00:00Z',
  },
  {
    id: 'r2',
    recordNo: 'RC-20261207-002',
    receivedDate: '2026-12-07',
    shipperId: 's1',
    itemId: 'p2',
    quantity: 12,
    unit: ' 袋 ',
    note: '',
    status: 'shipped',
    shippedDate: '2026-12-07',
    createdBy: 'uid-1',
    updatedAt: '2026-12-07T09:00:00Z',
  },
];

test('sortUnits and getActiveUnits filter and order units by sortOrder', () => {
  const sorted = sortUnits(sampleUnits);
  assert.deepEqual(
    sorted.map((u) => u.name),
    ['箱', '籃', '袋', '公斤']
  );

  const active = getActiveUnits(sampleUnits);
  assert.deepEqual(
    active.map((u) => u.name),
    ['箱', '籃', '公斤']
  );
});

test('computeUnitUsageMap counts products and receiving records per unit', () => {
  const usage = computeUnitUsageMap(sampleUnits, sampleItems, sampleRecords);
  assert.deepEqual(usage.get('u1'), {
    productCount: 1,
    receivingCount: 1,
    totalCount: 2,
    isUsed: true,
  });
  assert.deepEqual(usage.get('u2'), {
    productCount: 0,
    receivingCount: 0,
    totalCount: 0,
    isUsed: false,
  });
  assert.deepEqual(usage.get('u3'), {
    productCount: 1,
    receivingCount: 1,
    totalCount: 2,
    isUsed: true,
  });
});

test('validateUnitForm prevents duplicates, enforces rename lock on used units, and allows unused rename', () => {
  const dupErr = validateUnitForm({
    name: ' 箱 ',
    sortOrder: 50,
    existingUnits: sampleUnits,
  });
  assert.ok(dupErr.name?.includes('已存在'));

  const usedRenameErr = validateUnitForm({
    name: '大箱',
    sortOrder: 10,
    existingUnits: sampleUnits,
    editingUnit: sampleUnits[1], // 箱
    isUsed: true,
  });
  assert.ok(usedRenameErr.name?.includes('禁止修改名稱'));

  const usedReorderOk = validateUnitForm({
    name: '箱',
    sortOrder: 15,
    existingUnits: sampleUnits,
    editingUnit: sampleUnits[1], // 箱
    isUsed: true,
  });
  assert.deepEqual(usedReorderOk, {});

  const unusedRenameOk = validateUnitForm({
    name: '竹籃',
    sortOrder: 20,
    existingUnits: sampleUnits,
    editingUnit: sampleUnits[0], // 籃 (unused)
    isUsed: false,
  });
  assert.deepEqual(unusedRenameOk, {});
});

test('buildUnitOptions lists active units only for create and preserves inactive original unit on edit', () => {
  const createOpts = buildUnitOptions(sampleUnits, null);
  assert.deepEqual(
    createOpts.map((o) => o.value),
    ['箱', '籃', '公斤']
  );
  assert.equal(createOpts.some((o) => o.value === '袋'), false);

  const editOpts = buildUnitOptions(sampleUnits, '袋');
  assert.equal(editOpts[0].value, '袋');
  assert.equal(editOpts[0].isInactive, true);
  assert.ok(editOpts[0].label.includes('已停用'));
  assert.deepEqual(
    editOpts.map((o) => o.value),
    ['袋', '箱', '籃', '公斤']
  );
});

test('resolveProductDefaultUnitForNewIntake prompts manual selection instead of auto-replacing disabled default unit', () => {
  const activeResult = resolveProductDefaultUnitForNewIntake('箱', sampleUnits);
  assert.deepEqual(activeResult, { unit: '箱', disabledDefaultUnit: null });

  const disabledResult = resolveProductDefaultUnitForNewIntake('袋', sampleUnits);
  assert.deepEqual(disabledResult, { unit: '', disabledDefaultUnit: '袋' });
});
