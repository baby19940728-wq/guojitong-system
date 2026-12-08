import type {
  AppUser,
  DailyBreakdownRow,
  DailyReportSummary,
  DashboardStats,
  IntakeRecord,
  ItemStatRow,
  PermissionAction,
  ProduceCategory,
  ProduceItem,
  Shipper,
  ShipperStatRow,
  ShipmentStatus,
  UserRole,
  ValidationErrors,
  WeeklyTrendPoint,
} from '../types/domain';

export const PRODUCE_CATEGORIES: ProduceCategory[] = [
  '葉菜類',
  '瓜果類',
  '根莖類',
  '水果類',
  '菇蕈辛香料',
];

export const STATUS_LABELS: Record<ShipmentStatus, string> = {
  pending: '待確認',
  confirmed: '已確認',
  shipped: '已出貨',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: '管理者 Admin',
  staff: '作業人員 Staff',
};

const ROLE_PERMISSIONS: Record<UserRole, Set<PermissionAction>> = {
  admin: new Set<PermissionAction>([
    'view_dashboard',
    'manage_shippers',
    'manage_items',
    'manage_units',
    'create_intake',
    'edit_intake',
    'delete_intake',
    'update_shipment_status',
    'delete_shipment',
    'view_reports',
    'manage_users',
  ]),
  staff: new Set<PermissionAction>([
    'view_dashboard',
    'create_intake',
    'edit_intake',
    'update_shipment_status',
    'view_reports',
  ]),
};

export function hasPermission(role: UserRole, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role].has(action);
}

export function getTodayIsoDate(referenceDate: Date = new Date()): string {
  const year = referenceDate.getFullYear();
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const day = String(referenceDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftIsoDate(baseIsoDate: string, offsetDays: number): string {
  const [y, m, d] = baseIsoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + offsetDays);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatShortDateLabel(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

export function validateLoginForm(username: string, password: string): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!username.trim()) {
    errors.username = '請輸入管理帳號';
  } else if (username.trim().length < 3) {
    errors.username = '帳號長度至少需 3 個字元';
  }
  if (!password) {
    errors.password = '請輸入登入密碼';
  } else if (password.length < 4) {
    errors.password = '密碼長度至少需 4 個字元';
  }
  return errors;
}

export function validateShipperForm(input: {
  name: string;
  phone: string;
  address: string;
}): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!input.name.trim()) {
    errors.name = '請輸入貨主姓名或行號名稱';
  } else if (input.name.trim().length > 40) {
    errors.name = '貨主名稱不可超過 40 字';
  }

  const phone = input.phone.trim();
  if (!phone) {
    errors.phone = '請輸入聯絡電話';
  } else if (!/^[0-9+\-()\s]{7,20}$/.test(phone)) {
    errors.phone = '請輸入有效的電話格式（例：0912-345-678）';
  }

  if (!input.address.trim()) {
    errors.address = '請輸入聯絡地址或產地集貨點';
  }
  return errors;
}

export function validateProduceItemForm(input: {
  name: string;
  category: string;
  unit: string;
}): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!input.name.trim()) {
    errors.name = '請輸入蔬果品項名稱';
  } else if (input.name.trim().length > 30) {
    errors.name = '品項名稱不可超過 30 字';
  }
  if (!input.category) {
    errors.category = '請選擇品項分類';
  }
  if (!input.unit) {
    errors.unit = '請選擇計量單位';
  }
  return errors;
}

export function validateIntakeForm(input: {
  receivedDate: string;
  shipperId: string;
  itemId: string;
  quantity: string | number;
  unit: string;
}): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!input.receivedDate) {
    errors.receivedDate = '請選擇收貨日期';
  }
  if (!input.shipperId) {
    errors.shipperId = '請選擇貨主';
  }
  if (!input.itemId) {
    errors.itemId = '請選擇蔬果品項';
  }

  const qty = typeof input.quantity === 'string' ? Number(input.quantity) : input.quantity;
  if (input.quantity === '' || Number.isNaN(qty)) {
    errors.quantity = '請輸入收貨數量';
  } else if (qty <= 0) {
    errors.quantity = '收貨數量必須大於 0';
  } else if (qty > 99999) {
    errors.quantity = '單筆收貨數量不可超過 99,999';
  }

  if (!input.unit) {
    errors.unit = '請選擇計量單位';
  }
  return errors;
}

export function validateShipmentForm(input: {
  shipmentDate: string;
  quantity: string | number;
}): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!input.shipmentDate) {
    errors.shipmentDate = '請選擇出貨日期';
  }
  const qty = typeof input.quantity === 'string' ? Number(input.quantity) : input.quantity;
  if (input.quantity === '' || Number.isNaN(qty)) {
    errors.quantity = '請輸入出貨數量';
  } else if (qty <= 0) {
    errors.quantity = '出貨數量必須大於 0';
  } else if (qty > 99999) {
    errors.quantity = '單筆出貨數量不可超過 99,999';
  }
  return errors;
}

export function validateUserForm(input: {
  username: string;
  displayName: string;
  department: string;
}): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!input.username.trim()) {
    errors.username = '請輸入使用者帳號';
  } else if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(input.username.trim())) {
    errors.username = '帳號僅限英數字、底線或點號（3–30 字元）';
  }
  if (!input.displayName.trim()) {
    errors.displayName = '請輸入顯示姓名';
  }
  if (!input.department.trim()) {
    errors.department = '請輸入所屬單位或班別';
  }
  return errors;
}

export function computeDashboardStats(
  records: IntakeRecord[],
  todayIso: string
): DashboardStats {
  let todayIntakeCount = 0;
  let todayTotalQuantity = 0;
  let pendingCount = 0;
  let confirmedCount = 0;
  let shippedCount = 0;

  for (const record of records) {
    if (record.receivedDate === todayIso) {
      todayIntakeCount += 1;
      todayTotalQuantity += record.quantity;
    }
    if (record.status === 'pending') {
      pendingCount += 1;
    } else if (record.status === 'confirmed') {
      confirmedCount += 1;
    } else if (record.status === 'shipped') {
      shippedCount += 1;
    }
  }

  return {
    todayIntakeCount,
    todayTotalQuantity,
    pendingCount,
    confirmedCount,
    shippedCount,
  };
}

export function computeWeeklyTrend(
  records: IntakeRecord[],
  todayIso: string,
  days = 7
): WeeklyTrendPoint[] {
  const map = new Map<string, { count: number; quantity: number }>();
  const dates: string[] = [];

  for (let i = days - 1; i >= 0; i -= 1) {
    const iso = shiftIsoDate(todayIso, -i);
    dates.push(iso);
    map.set(iso, { count: 0, quantity: 0 });
  }

  for (const record of records) {
    const bucket = map.get(record.receivedDate);
    if (bucket) {
      bucket.count += 1;
      bucket.quantity += record.quantity;
    }
  }

  return dates.map((date) => {
    const bucket = map.get(date)!;
    return {
      date,
      label: formatShortDateLabel(date),
      recordCount: bucket.count,
      totalQuantity: bucket.quantity,
    };
  });
}

export function computeDailyReport(
  records: IntakeRecord[],
  shippers: Shipper[],
  items: ProduceItem[],
  startDate: string,
  endDate: string
): DailyReportSummary {
  const shipperLookup = new Map(shippers.map((s) => [s.id, s]));
  const itemLookup = new Map(items.map((i) => [i.id, i]));

  const filtered = records.filter((r) => {
    if (startDate && r.receivedDate < startDate) return false;
    if (endDate && r.receivedDate > endDate) return false;
    return true;
  });

  let totalRecords = 0;
  let totalQuantity = 0;
  let pendingQuantity = 0;
  let confirmedQuantity = 0;
  let shippedQuantity = 0;
  let pendingCount = 0;
  let confirmedCount = 0;
  let shippedCount = 0;

  const dailyMap = new Map<string, DailyBreakdownRow>();
  const shipperMap = new Map<string, ShipperStatRow>();
  const itemMap = new Map<string, ItemStatRow>();

  for (const rec of filtered) {
    totalRecords += 1;
    totalQuantity += rec.quantity;

    if (rec.status === 'pending') {
      pendingCount += 1;
      pendingQuantity += rec.quantity;
    } else if (rec.status === 'confirmed') {
      confirmedCount += 1;
      confirmedQuantity += rec.quantity;
    } else {
      shippedCount += 1;
      shippedQuantity += rec.quantity;
    }

    // Daily bucket
    let dayRow = dailyMap.get(rec.receivedDate);
    if (!dayRow) {
      dayRow = {
        date: rec.receivedDate,
        recordCount: 0,
        totalQuantity: 0,
        pendingCount: 0,
        pendingQuantity: 0,
        confirmedCount: 0,
        shippedCount: 0,
        shippedQuantity: 0,
      };
      dailyMap.set(rec.receivedDate, dayRow);
    }
    dayRow.recordCount += 1;
    dayRow.totalQuantity += rec.quantity;
    if (rec.status === 'pending') {
      dayRow.pendingCount += 1;
      dayRow.pendingQuantity += rec.quantity;
    } else if (rec.status === 'confirmed') {
      dayRow.confirmedCount += 1;
    } else {
      dayRow.shippedCount += 1;
      dayRow.shippedQuantity += rec.quantity;
    }

    // Shipper bucket
    const shipper = shipperLookup.get(rec.shipperId);
    let shipperRow = shipperMap.get(rec.shipperId);
    if (!shipperRow) {
      shipperRow = {
        shipperId: rec.shipperId,
        shipperName: shipper ? shipper.name : '未知貨主',
        recordCount: 0,
        totalQuantity: 0,
        pendingQuantity: 0,
        confirmedQuantity: 0,
        shippedQuantity: 0,
      };
      shipperMap.set(rec.shipperId, shipperRow);
    }
    shipperRow.recordCount += 1;
    shipperRow.totalQuantity += rec.quantity;
    if (rec.status === 'pending') shipperRow.pendingQuantity += rec.quantity;
    else if (rec.status === 'confirmed') shipperRow.confirmedQuantity += rec.quantity;
    else shipperRow.shippedQuantity += rec.quantity;

    // Produce Item bucket
    const item = itemLookup.get(rec.itemId);
    const itemKey = `${rec.itemId}_${rec.unit}`;
    let itemRow = itemMap.get(itemKey);
    if (!itemRow) {
      itemRow = {
        itemId: rec.itemId,
        itemName: item ? item.name : '未知品項',
        category: item ? item.category : '-',
        unit: rec.unit,
        recordCount: 0,
        totalQuantity: 0,
        pendingQuantity: 0,
        shippedQuantity: 0,
      };
      itemMap.set(itemKey, itemRow);
    }
    itemRow.recordCount += 1;
    itemRow.totalQuantity += rec.quantity;
    if (rec.status === 'pending') itemRow.pendingQuantity += rec.quantity;
    else if (rec.status === 'shipped') itemRow.shippedQuantity += rec.quantity;
  }

  return {
    totalRecords,
    totalQuantity,
    pendingQuantity,
    confirmedQuantity,
    shippedQuantity,
    pendingCount,
    confirmedCount,
    shippedCount,
    dailyRows: Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date)),
    shipperStats: Array.from(shipperMap.values()).sort((a, b) => b.totalQuantity - a.totalQuantity),
    itemStats: Array.from(itemMap.values()).sort((a, b) => b.totalQuantity - a.totalQuantity),
  };
}

export function generateNextRecordNo(records: IntakeRecord[], receivedDate: string): string {
  const dateCompact = receivedDate.replace(/-/g, '');
  const prefix = `RC-${dateCompact}-`;
  let maxSeq = 0;
  for (const r of records) {
    if (r.recordNo.startsWith(prefix)) {
      const seq = Number(r.recordNo.slice(prefix.length));
      if (!Number.isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function buildReportCsv(
  records: IntakeRecord[],
  shippers: Shipper[],
  items: ProduceItem[]
): string {
  const shipperLookup = new Map(shippers.map((s) => [s.id, s.name]));
  const itemLookup = new Map(items.map((i) => [i.id, i.name]));
  const escape = (val: string | number | null) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    '單號',
    '收貨日期',
    '貨主姓名',
    '蔬果品項',
    '數量',
    '計量單位',
    '貨物狀態',
    '出貨日期',
    '備註',
  ];

  const rows = records.map((r) => [
    r.recordNo,
    r.receivedDate,
    shipperLookup.get(r.shipperId) ?? '未知貨主',
    itemLookup.get(r.itemId) ?? '未知品項',
    r.quantity,
    r.unit,
    STATUS_LABELS[r.status],
    r.shippedDate ?? '',
    r.note,
  ]);

  return '\uFEFF' + [headers, ...rows].map((row) => row.map(escape).join(',')).join('\n');
}

export function getNextAllowedStatuses(current: ShipmentStatus): ShipmentStatus[] {
  if (current === 'pending') return ['confirmed', 'shipped'];
  if (current === 'confirmed') return ['pending', 'shipped'];
  return ['confirmed'];
}

export function formatUserRoleSummary(user: AppUser): string {
  return `${user.displayName}（${ROLE_LABELS[user.role]}）`;
}
