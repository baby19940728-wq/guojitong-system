import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReportCsv,
  computeDailyReport,
  computeDashboardStats,
  computeWeeklyTrend,
  generateNextRecordNo,
  hasPermission,
  shiftIsoDate,
  validateIntakeForm,
  validateLoginForm,
  validateProduceItemForm,
  validateShipperForm,
} from './logic';
import type { IntakeRecord, ProduceItem, Shipper } from '../types/domain';

const sampleShippers: Shipper[] = [
  {
    id: 's1',
    name: '西螺青果合作社',
    phone: '0912-345-678',
    address: '雲林縣西螺鎮延平路120號',
    note: '每日早班進貨',
    createdAt: '2026-11-01',
    status: 'active',
  },
  {
    id: 's2',
    name: '溪湖蔬果產銷班',
    phone: '0922-888-111',
    address: '彰化縣溪湖鎮彰水路二段55號',
    note: '',
    createdAt: '2026-11-10',
    status: 'active',
  },
];

const sampleItems: ProduceItem[] = [
  {
    id: 'i1',
    category: '葉菜類',
    name: '高麗菜（初秋）',
    unit: '箱',
    status: 'active',
    createdAt: '2026-11-01',
  },
  {
    id: 'i2',
    category: '水果類',
    name: '檸檬（優利卡）',
    unit: '籃',
    status: 'active',
    createdAt: '2026-11-02',
  },
];

const sampleRecords: IntakeRecord[] = [
  {
    id: 'r1',
    recordNo: 'RC-20261206-001',
    receivedDate: '2026-12-06',
    shipperId: 's1',
    itemId: 'i1',
    quantity: 30,
    unit: '箱',
    note: '品質優良',
    status: 'pending',
    shippedDate: null,
    createdBy: '陳志豪',
    updatedAt: '2026-12-06T08:00:00Z',
  },
  {
    id: 'r2',
    recordNo: 'RC-20261206-002',
    receivedDate: '2026-12-06',
    shipperId: 's2',
    itemId: 'i2',
    quantity: 15,
    unit: '籃',
    note: '',
    status: 'confirmed',
    shippedDate: null,
    createdBy: '林佩珊',
    updatedAt: '2026-12-06T09:00:00Z',
  },
  {
    id: 'r3',
    recordNo: 'RC-20261205-001',
    receivedDate: '2026-12-05',
    shipperId: 's1',
    itemId: 'i1',
    quantity: 50,
    unit: '箱',
    note: '北農專車',
    status: 'shipped',
    shippedDate: '2026-12-05',
    createdBy: '陳志豪',
    updatedAt: '2026-12-05T15:00:00Z',
  },
];

test('role permissions restrict staff from user management and shipper/shipment/unit deletion or management', () => {
  assert.equal(hasPermission('admin', 'manage_users'), true);
  assert.equal(hasPermission('admin', 'manage_shippers'), true);
  assert.equal(hasPermission('admin', 'manage_units'), true);
  assert.equal(hasPermission('admin', 'delete_intake'), true);
  assert.equal(hasPermission('admin', 'delete_shipment'), true);

  assert.equal(hasPermission('staff', 'manage_users'), false);
  assert.equal(hasPermission('staff', 'manage_shippers'), false);
  assert.equal(hasPermission('staff', 'manage_units'), false);
  assert.equal(hasPermission('staff', 'delete_intake'), false);
  assert.equal(hasPermission('staff', 'delete_shipment'), false);
  assert.equal(hasPermission('staff', 'create_intake'), true);
  assert.equal(hasPermission('staff', 'update_shipment_status'), true);
});

test('form validations catch missing or invalid inputs', () => {
  const loginErr = validateLoginForm('', '12');
  assert.ok(loginErr.username);
  assert.ok(loginErr.password);

  const shipperErr = validateShipperForm({ name: ' ', phone: 'abc', address: '' });
  assert.ok(shipperErr.name);
  assert.ok(shipperErr.phone);
  assert.ok(shipperErr.address);

  const itemErr = validateProduceItemForm({ name: '', category: '', unit: '' });
  assert.ok(itemErr.name);
  assert.ok(itemErr.category);
  assert.ok(itemErr.unit);

  const intakeErr = validateIntakeForm({
    receivedDate: '',
    shipperId: '',
    itemId: 'i1',
    quantity: 0,
    unit: '箱',
  });
  assert.ok(intakeErr.receivedDate);
  assert.ok(intakeErr.shipperId);
  assert.ok(intakeErr.quantity);

  const validIntake = validateIntakeForm({
    receivedDate: '2026-12-06',
    shipperId: 's1',
    itemId: 'i1',
    quantity: '25',
    unit: '箱',
  });
  assert.deepEqual(validIntake, {});
});

test('dashboard stats and weekly trend calculate accurate totals', () => {
  const stats = computeDashboardStats(sampleRecords, '2026-12-06');
  assert.equal(stats.todayIntakeCount, 2);
  assert.equal(stats.todayTotalQuantity, 45);
  assert.equal(stats.pendingCount, 1);
  assert.equal(stats.confirmedCount, 1);
  assert.equal(stats.shippedCount, 1);

  const trend = computeWeeklyTrend(sampleRecords, '2026-12-06', 7);
  assert.equal(trend.length, 7);
  assert.equal(trend[6].date, '2026-12-06');
  assert.equal(trend[6].recordCount, 2);
  assert.equal(trend[6].totalQuantity, 45);
  assert.equal(trend[5].date, '2026-12-05');
  assert.equal(trend[5].totalQuantity, 50);
});

test('daily report aggregates daily, shipper, and produce item stats accurately', () => {
  const report = computeDailyReport(
    sampleRecords,
    sampleShippers,
    sampleItems,
    '2026-12-05',
    '2026-12-06'
  );
  assert.equal(report.totalRecords, 3);
  assert.equal(report.totalQuantity, 95);
  assert.equal(report.pendingQuantity, 30);
  assert.equal(report.confirmedQuantity, 15);
  assert.equal(report.shippedQuantity, 50);

  assert.equal(report.shipperStats[0].shipperId, 's1');
  assert.equal(report.shipperStats[0].totalQuantity, 80);
  assert.equal(report.itemStats[0].itemId, 'i1');
  assert.equal(report.itemStats[0].totalQuantity, 80);
  assert.equal(report.dailyRows.length, 2);
});

test('record number generator increments sequence per date and CSV includes headers', () => {
  assert.equal(generateNextRecordNo(sampleRecords, '2026-12-06'), 'RC-20261206-003');
  assert.equal(generateNextRecordNo(sampleRecords, '2026-12-07'), 'RC-20261207-001');
  assert.equal(shiftIsoDate('2026-12-06', -2), '2026-12-04');

  const csv = buildReportCsv(sampleRecords, sampleShippers, sampleItems);
  assert.ok(csv.includes('RC-20261206-001'));
  assert.ok(csv.includes('西螺青果合作社'));
  assert.ok(csv.includes('待確認'));
});
