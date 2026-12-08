import type {
  ShipmentRecord,
  ShipmentStatus,
  ValidationErrors,
} from '../types/domain';

export const QUANTITY_EPSILON = 1e-6;

export interface ReceivingShipmentSummary {
  originalQuantity: number;
  totalShippedQuantity: number;
  remainingQuantity: number;
  batchCount: number;
  isFullyShipped: boolean;
  isOverShipped: boolean;
}

export function roundQuantity(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatQuantityDisplay(value: number): string {
  const rounded = roundQuantity(value);
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

/**
 * 依收貨單 ID 分組出貨紀錄，並依出貨日期、建立時間升冪排序，
 * 確保「第 1 批、第 2 批、第 3 批」顯示順序穩定一致。
 */
export function groupShipmentsByReceivingId(
  shipments: ShipmentRecord[]
): Map<string, ShipmentRecord[]> {
  const grouped = new Map<string, ShipmentRecord[]>();
  for (const shipment of shipments) {
    const list = grouped.get(shipment.receivingRecordId);
    if (list) {
      list.push(shipment);
    } else {
      grouped.set(shipment.receivingRecordId, [shipment]);
    }
  }

  for (const list of grouped.values()) {
    list.sort((a, b) => {
      if (a.shipmentDate !== b.shipmentDate) {
        return a.shipmentDate.localeCompare(b.shipmentDate);
      }
      if (a.createdAt !== b.createdAt) {
        return a.createdAt.localeCompare(b.createdAt);
      }
      return a.id.localeCompare(b.id);
    });
  }

  return grouped;
}

export function computeReceivingShipmentSummary(
  receivingQuantity: number,
  shipmentsForRecord: ShipmentRecord[]
): ReceivingShipmentSummary {
  const originalQuantity = roundQuantity(Math.max(0, Number(receivingQuantity) || 0));
  const totalRaw = shipmentsForRecord.reduce(
    (sum, s) => sum + (Number(s.quantity) || 0),
    0
  );
  const totalShippedQuantity = roundQuantity(totalRaw);
  const remainingQuantity = roundQuantity(Math.max(0, originalQuantity - totalShippedQuantity));
  const isFullyShipped =
    originalQuantity > QUANTITY_EPSILON &&
    totalShippedQuantity >= originalQuantity - QUANTITY_EPSILON;
  const isOverShipped = totalShippedQuantity > originalQuantity + QUANTITY_EPSILON;

  return {
    originalQuantity,
    totalShippedQuantity,
    remainingQuantity,
    batchCount: shipmentsForRecord.length,
    isFullyShipped,
    isOverShipped,
  };
}

/**
 * 計算新增或編輯單筆出貨紀錄時，排除目標紀錄後的累計已出貨量與本次最大可出貨量。
 */
export function computeRemainingAllowanceForShipment(
  receivingQuantity: number,
  shipmentsForRecord: ShipmentRecord[],
  editingShipmentId?: string | null
): { otherShippedQuantity: number; remainingAllowed: number } {
  const normalizedReceiving = roundQuantity(Math.max(0, Number(receivingQuantity) || 0));
  const otherRaw = shipmentsForRecord
    .filter((s) => !editingShipmentId || s.id !== editingShipmentId)
    .reduce((sum, s) => sum + (Number(s.quantity) || 0), 0);

  const otherShippedQuantity = roundQuantity(otherRaw);
  const remainingAllowed = roundQuantity(Math.max(0, normalizedReceiving - otherShippedQuantity));

  return {
    otherShippedQuantity,
    remainingAllowed,
  };
}

export function deriveReceivingStatusAfterShipment(
  totalShippedQuantity: number,
  receivingQuantity: number
): Extract<ShipmentStatus, 'confirmed' | 'shipped'> {
  const shipped = roundQuantity(totalShippedQuantity);
  const original = roundQuantity(receivingQuantity);
  if (original > QUANTITY_EPSILON && shipped >= original - QUANTITY_EPSILON) {
    return 'shipped';
  }
  return 'confirmed';
}

/**
 * 判斷寫入 shipment_records 後重新讀回的資料庫狀態是否已與累計出貨量一致。
 * 若資料庫已安裝 AFTER Trigger，dbStatus 會與 expectedStatus 一致（needsSync = false）；
 * 若資料庫尚未安裝 Trigger，才回傳 needsSync = true 供過渡期相容補同步。
 */
export function needsTransitionalStatusFallback(
  dbStatus: ShipmentStatus,
  totalShippedQuantity: number,
  receivingQuantity: number
): {
  needsSync: boolean;
  expectedStatus: Extract<ShipmentStatus, 'confirmed' | 'shipped'>;
} {
  const expectedStatus = deriveReceivingStatusAfterShipment(
    totalShippedQuantity,
    receivingQuantity
  );
  if (dbStatus === 'pending') {
    return { needsSync: false, expectedStatus };
  }
  return {
    needsSync: dbStatus !== expectedStatus,
    expectedStatus,
  };
}

export function canAddShipmentToRecord(
  status: ShipmentStatus,
  remainingQuantity: number
): boolean {
  return status !== 'pending' && roundQuantity(remainingQuantity) > QUANTITY_EPSILON;
}

export function validateBatchShipmentForm(input: {
  shipmentDate: string;
  quantity: string | number;
  maxAllowedQuantity: number;
  unit: string;
}): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!input.shipmentDate) {
    errors.shipmentDate = '請選擇出貨日期';
  }

  const maxAllowed = roundQuantity(Math.max(0, input.maxAllowedQuantity));
  const qty = typeof input.quantity === 'string' ? Number(input.quantity) : input.quantity;

  if (input.quantity === '' || Number.isNaN(qty)) {
    errors.quantity = '請輸入本次出貨數量';
  } else if (qty <= 0) {
    errors.quantity = '本次出貨數量必須大於 0';
  } else if (qty > 99999) {
    errors.quantity = '單筆出貨數量不可超過 99,999';
  } else if (maxAllowed <= QUANTITY_EPSILON) {
    errors.quantity = '目前剩餘可出貨數量為 0，無法繼續出貨';
  } else if (qty > maxAllowed + QUANTITY_EPSILON) {
    errors.quantity = `本次出貨數量不可超過剩餘可出貨數量（${formatQuantityDisplay(maxAllowed)} ${input.unit}）`;
  }

  return errors;
}
