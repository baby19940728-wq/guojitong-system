export type ShipperStatus = 'active' | 'inactive';

export interface Shipper {
  id: string;
  name: string;
  phone: string;
  address: string;
  note: string; // maps to DB column `notes`
  createdAt: string; // YYYY-MM-DD formatted from DB `created_at`
  updatedAt?: string;
  status: ShipperStatus; // maps to DB column `is_active`
}

export type ProduceCategory = '葉菜類' | '瓜果類' | '根莖類' | '水果類' | '菇蕈辛香料';
export type UnitStatus = 'active' | 'inactive';
export type ItemStatus = 'active' | 'inactive';

export interface UnitItem {
  id: string;
  name: string;
  sortOrder: number;
  status: UnitStatus; // maps to DB column `is_active`
  createdAt: string; // YYYY-MM-DD formatted from DB `created_at`
  updatedAt?: string;
}

export interface ProduceItem {
  id: string;
  category: ProduceCategory | (string & {});
  name: string;
  unit: string;
  status: ItemStatus; // maps to DB column `is_active`
  createdAt: string; // YYYY-MM-DD formatted from DB `created_at`
  updatedAt?: string;
}

export type ShipmentStatus = 'pending' | 'confirmed' | 'shipped';

export interface ShipmentRecord {
  id: string;
  receivingRecordId: string;
  quantity: number;
  shipmentDate: string; // YYYY-MM-DD
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface IntakeRecord {
  id: string;
  recordNo: string; // Derived display reference code (not stored as DB column)
  receivedDate: string; // YYYY-MM-DD (`receiving_date`)
  shipperId: string; // `owner_id`
  itemId: string; // `product_id`
  quantity: number;
  unit: string;
  note: string; // `notes`
  status: ShipmentStatus; // `pending` | `confirmed` | `shipped`
  shippedDate: string | null; // Derived from linked `shipment_records.shipment_date` when shipped
  createdBy: string; // `created_by` (auth.uid())
  createdAt?: string;
  updatedAt: string; // ISO string (`updated_at`)
}

export type UserRole = 'admin' | 'staff';

export interface AppUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  department: string;
  status: 'active' | 'inactive';
  lastLoginAt: string;
}

export type NavTab =
  | 'dashboard'
  | 'shippers'
  | 'items'
  | 'units'
  | 'receiving'
  | 'shipping'
  | 'reports'
  | 'users';

export type PermissionAction =
  | 'view_dashboard'
  | 'manage_shippers'
  | 'manage_items'
  | 'manage_units'
  | 'create_intake'
  | 'edit_intake'
  | 'delete_intake'
  | 'update_shipment_status'
  | 'delete_shipment'
  | 'view_reports'
  | 'manage_users';

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface ValidationErrors {
  [field: string]: string;
}

export interface DashboardStats {
  todayIntakeCount: number;
  todayTotalQuantity: number;
  pendingCount: number;
  confirmedCount: number;
  shippedCount: number;
}

export interface WeeklyTrendPoint {
  date: string;
  label: string;
  recordCount: number;
  totalQuantity: number;
}

export interface ShipperStatRow {
  shipperId: string;
  shipperName: string;
  recordCount: number;
  totalQuantity: number;
  pendingQuantity: number;
  confirmedQuantity: number;
  shippedQuantity: number;
}

export interface ItemStatRow {
  itemId: string;
  itemName: string;
  category: string;
  unit: string;
  recordCount: number;
  totalQuantity: number;
  pendingQuantity: number;
  shippedQuantity: number;
}

export interface DailyBreakdownRow {
  date: string;
  recordCount: number;
  totalQuantity: number;
  pendingCount: number;
  pendingQuantity: number;
  confirmedCount: number;
  shippedCount: number;
  shippedQuantity: number;
}

export interface DailyReportSummary {
  totalRecords: number;
  totalQuantity: number;
  pendingQuantity: number;
  confirmedQuantity: number;
  shippedQuantity: number;
  pendingCount: number;
  confirmedCount: number;
  shippedCount: number;
  dailyRows: DailyBreakdownRow[];
  shipperStats: ShipperStatRow[];
  itemStats: ItemStatRow[];
}
