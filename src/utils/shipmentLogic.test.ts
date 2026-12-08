import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAddShipmentToRecord,
  computeReceivingShipmentSummary,
  computeRemainingAllowanceForShipment,
  deriveReceivingStatusAfterShipment,
  groupShipmentsByReceivingId,
  needsTransitionalStatusFallback,
  roundQuantity,
  validateBatchShipmentForm,
} from './shipmentLogic';
import type { ShipmentRecord } from '../types/domain';

function makeBatch(overrides: Partial<ShipmentRecord> = {}): ShipmentRecord {
  return {
    id: 'shp-1',
    receivingRecordId: 'rec-1',
    quantity: 10,
    shipmentDate: '2026-12-07',
    notes: '',
    createdBy: 'uid-1',
    createdAt: '2026-12-07T08:00:00Z',
    ...overrides,
  };
}

test('computeReceivingShipmentSummary aggregates multiple batches and handles decimals safely', () => {
  const batches = [
    makeBatch({ id: 's1', quantity: 10.2, shipmentDate: '2026-12-05' }),
    makeBatch({ id: 's2', quantity: 15.1, shipmentDate: '2026-12-06' }),
    makeBatch({ id: 's3', quantity: 4.7, shipmentDate: '2026-12-07' }),
  ];

  const partial = computeReceivingShipmentSummary(50, batches.slice(0, 2));
  assert.equal(partial.totalShippedQuantity, 25.3);
  assert.equal(partial.remainingQuantity, 24.7);
  assert.equal(partial.batchCount, 2);
  assert.equal(partial.isFullyShipped, false);
  assert.equal(partial.isOverShipped, false);

  const full = computeReceivingShipmentSummary(30, batches);
  assert.equal(full.totalShippedQuantity, 30);
  assert.equal(full.remainingQuantity, 0);
  assert.equal(full.batchCount, 3);
  assert.equal(full.isFullyShipped, true);
  assert.equal(full.isOverShipped, false);
});

test('computeRemainingAllowanceForShipment excludes the currently edited shipment row', () => {
  const batches = [
    makeBatch({ id: 's1', quantity: 20 }),
    makeBatch({ id: 's2', quantity: 30 }),
  ];

  // Adding a new batch: other = 50, remaining = 50
  const forAdd = computeRemainingAllowanceForShipment(100, batches, null);
  assert.equal(forAdd.otherShippedQuantity, 50);
  assert.equal(forAdd.remainingAllowed, 50);

  // Editing batch s2 (currently 30): other = 20, remaining = 80
  const forEditS2 = computeRemainingAllowanceForShipment(100, batches, 's2');
  assert.equal(forEditS2.otherShippedQuantity, 20);
  assert.equal(forEditS2.remainingAllowed, 80);
});

test('deriveReceivingStatusAfterShipment keeps confirmed until cumulative quantity equals receiving quantity', () => {
  assert.equal(deriveReceivingStatusAfterShipment(0, 50), 'confirmed');
  assert.equal(deriveReceivingStatusAfterShipment(49.9, 50), 'confirmed');
  assert.equal(deriveReceivingStatusAfterShipment(50, 50), 'shipped');
  assert.equal(deriveReceivingStatusAfterShipment(roundQuantity(0.1 + 0.2), 0.3), 'shipped');
});

test('canAddShipmentToRecord blocks pending records and fully shipped records', () => {
  assert.equal(canAddShipmentToRecord('pending', 50), false);
  assert.equal(canAddShipmentToRecord('confirmed', 50), true);
  assert.equal(canAddShipmentToRecord('confirmed', 0.5), true);
  assert.equal(canAddShipmentToRecord('confirmed', 0), false);
  assert.equal(canAddShipmentToRecord('shipped', 0), false);
  // Edge case: record was marked shipped manually or quantity increased, still has remaining > 0
  assert.equal(canAddShipmentToRecord('shipped', 10), true);
});

test('validateBatchShipmentForm blocks <= 0 and over-shipment quantities', () => {
  const zeroErr = validateBatchShipmentForm({
    shipmentDate: '2026-12-07',
    quantity: 0,
    maxAllowedQuantity: 20,
    unit: '箱',
  });
  assert.ok(zeroErr.quantity?.includes('大於 0'));

  const overErr = validateBatchShipmentForm({
    shipmentDate: '2026-12-07',
    quantity: 21,
    maxAllowedQuantity: 20,
    unit: '箱',
  });
  assert.ok(overErr.quantity?.includes('20 箱'));

  const noRemainingErr = validateBatchShipmentForm({
    shipmentDate: '2026-12-07',
    quantity: 5,
    maxAllowedQuantity: 0,
    unit: '箱',
  });
  assert.ok(noRemainingErr.quantity?.includes('0'));

  const ok = validateBatchShipmentForm({
    shipmentDate: '2026-12-07',
    quantity: '20',
    maxAllowedQuantity: 20,
    unit: '箱',
  });
  assert.deepEqual(ok, {});
});

test('groupShipmentsByReceivingId sorts batches chronologically per receiving record', () => {
  const sLater = makeBatch({
    id: 'b2',
    receivingRecordId: 'rec-1',
    shipmentDate: '2026-12-08',
    createdAt: '2026-12-08T08:00:00Z',
  });
  const sEarlier = makeBatch({
    id: 'b1',
    receivingRecordId: 'rec-1',
    shipmentDate: '2026-12-06',
    createdAt: '2026-12-06T09:00:00Z',
  });

  const grouped = groupShipmentsByReceivingId([sLater, sEarlier]);
  const list = grouped.get('rec-1') ?? [];
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'b1');
  assert.equal(list[1].id, 'b2');
});

test('needsTransitionalStatusFallback skips DB update when trigger already synced status and triggers fallback only when out-of-sync', () => {
  // DB Trigger 已將狀態同步為 shipped（100/100） -> 不需要前端再更新
  assert.deepEqual(needsTransitionalStatusFallback('shipped', 100, 100), {
    needsSync: false,
    expectedStatus: 'shipped',
  });

  // DB Trigger 已維持狀態為 confirmed（40/100） -> 不需要前端再更新
  assert.deepEqual(needsTransitionalStatusFallback('confirmed', 40, 100), {
    needsSync: false,
    expectedStatus: 'confirmed',
  });

  // DB 尚未安裝 Trigger：總出貨達 100/100 但 DB 仍為 confirmed -> 觸發過渡期補同步至 shipped
  assert.deepEqual(needsTransitionalStatusFallback('confirmed', 100, 100), {
    needsSync: true,
    expectedStatus: 'shipped',
  });

  // DB 尚未安裝 Trigger：編輯減量至 90/100 但 DB 仍為 shipped -> 觸發過渡期補同步回 confirmed
  assert.deepEqual(needsTransitionalStatusFallback('shipped', 90, 100), {
    needsSync: true,
    expectedStatus: 'confirmed',
  });

  // pending 狀態不進行補同步
  assert.deepEqual(needsTransitionalStatusFallback('pending', 0, 100), {
    needsSync: false,
    expectedStatus: 'confirmed',
  });
});

test('summary and status revert accurately when a shipment batch is deleted', () => {
  const initialBatches = [
    makeBatch({ id: 'b1', quantity: 30, shipmentDate: '2026-12-06' }),
    makeBatch({ id: 'b2', quantity: 20, shipmentDate: '2026-12-07' }),
  ];

  const beforeDelete = computeReceivingShipmentSummary(50, initialBatches);
  assert.equal(beforeDelete.totalShippedQuantity, 50);
  assert.equal(beforeDelete.remainingQuantity, 0);
  assert.equal(deriveReceivingStatusAfterShipment(beforeDelete.totalShippedQuantity, 50), 'shipped');

  // 刪除第 2 批（20）後，剩餘第 1 批（30）
  const afterDeleteOne = initialBatches.filter((b) => b.id !== 'b2');
  const summaryAfterOne = computeReceivingShipmentSummary(50, afterDeleteOne);
  assert.equal(summaryAfterOne.batchCount, 1);
  assert.equal(summaryAfterOne.totalShippedQuantity, 30);
  assert.equal(summaryAfterOne.remainingQuantity, 20);
  assert.equal(deriveReceivingStatusAfterShipment(summaryAfterOne.totalShippedQuantity, 50), 'confirmed');

  // 刪除全部批次後，累計為 0、剩餘可出貨回復為 50、狀態為 confirmed
  const summaryAfterAll = computeReceivingShipmentSummary(50, []);
  assert.equal(summaryAfterAll.batchCount, 0);
  assert.equal(summaryAfterAll.totalShippedQuantity, 0);
  assert.equal(summaryAfterAll.remainingQuantity, 50);
  assert.equal(deriveReceivingStatusAfterShipment(summaryAfterAll.totalShippedQuantity, 50), 'confirmed');
});

