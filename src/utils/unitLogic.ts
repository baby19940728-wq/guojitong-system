import type {
  IntakeRecord,
  ProduceItem,
  UnitItem,
  ValidationErrors,
} from '../types/domain';

export interface UnitUsageStats {
  productCount: number;
  receivingCount: number;
  totalCount: number;
  isUsed: boolean;
}

export interface UnitSelectOption {
  value: string;
  label: string;
  isInactive: boolean;
}

export function normalizeUnitKey(name: string): string {
  return name.trim().toLowerCase();
}

export function sortUnits(units: UnitItem[]): UnitItem[] {
  return [...units].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) {
      return a.sortOrder - b.sortOrder;
    }
    if (a.createdAt !== b.createdAt) {
      return a.createdAt.localeCompare(b.createdAt);
    }
    return a.name.localeCompare(b.name, 'zh-Hant');
  });
}

export function getActiveUnits(units: UnitItem[]): UnitItem[] {
  return sortUnits(units).filter((u) => u.status === 'active');
}

/**
 * 統計每個單位被蔬果品項（products）及收貨紀錄（receiving_records）引用的次數。
 * 比對方式與資料庫索引一致：去除前後空白後不分大小寫。
 */
export function computeUnitUsageMap(
  units: UnitItem[],
  items: ProduceItem[],
  records: IntakeRecord[]
): Map<string, UnitUsageStats> {
  const productCounts = new Map<string, number>();
  for (const item of items) {
    const key = normalizeUnitKey(item.unit ?? '');
    if (!key) continue;
    productCounts.set(key, (productCounts.get(key) ?? 0) + 1);
  }

  const receivingCounts = new Map<string, number>();
  for (const rec of records) {
    const key = normalizeUnitKey(rec.unit ?? '');
    if (!key) continue;
    receivingCounts.set(key, (receivingCounts.get(key) ?? 0) + 1);
  }

  const result = new Map<string, UnitUsageStats>();
  for (const unit of units) {
    const key = normalizeUnitKey(unit.name);
    const productCount = productCounts.get(key) ?? 0;
    const receivingCount = receivingCounts.get(key) ?? 0;
    const totalCount = productCount + receivingCount;
    result.set(unit.id, {
      productCount,
      receivingCount,
      totalCount,
      isUsed: totalCount > 0,
    });
  }
  return result;
}

export function validateUnitForm(input: {
  name: string;
  sortOrder: string | number;
  existingUnits: UnitItem[];
  editingUnit?: UnitItem | null;
  isUsed?: boolean;
}): ValidationErrors {
  const errors: ValidationErrors = {};
  const trimmedName = input.name.trim();

  if (!trimmedName) {
    errors.name = '請輸入計量單位名稱';
  } else if (trimmedName.length > 20) {
    errors.name = '單位名稱不可超過 20 字';
  } else if (
    input.editingUnit &&
    input.isUsed &&
    trimmedName !== input.editingUnit.name.trim()
  ) {
    errors.name = '此單位已被品項或收貨紀錄使用，禁止修改名稱（僅可調整排序或停用／啟用）';
  } else {
    const targetKey = normalizeUnitKey(trimmedName);
    const duplicate = input.existingUnits.find(
      (u) =>
        (!input.editingUnit || u.id !== input.editingUnit.id) &&
        normalizeUnitKey(u.name) === targetKey
    );
    if (duplicate) {
      errors.name = `單位「${duplicate.name}」已存在，不可重複建立`;
    }
  }

  const sortNum =
    typeof input.sortOrder === 'string' ? Number(input.sortOrder) : input.sortOrder;
  if (input.sortOrder === '' || Number.isNaN(sortNum)) {
    errors.sortOrder = '請輸入排序順序';
  } else if (!Number.isInteger(sortNum) || sortNum < 0 || sortNum > 99999) {
    errors.sortOrder = '排序順序須為 0 到 99,999 的整數';
  }

  return errors;
}

/**
 * 組成「蔬果品項」與「收貨管理」的單位下拉選項：
 * - 新增模式：僅列出啟用中的單位。
 * - 編輯模式：列出所有啟用中的單位；若原單位已停用或不在清單中，保留該原單位選項，不得自動覆蓋。
 */
export function buildUnitOptions(
  units: UnitItem[],
  preservedUnit?: string | null
): UnitSelectOption[] {
  const sorted = sortUnits(units);
  const active = sorted.filter((u) => u.status === 'active');
  const options: UnitSelectOption[] = active.map((u) => ({
    value: u.name,
    label: u.name,
    isInactive: false,
  }));

  const preserved = (preservedUnit ?? '').trim();
  if (preserved) {
    const preservedKey = normalizeUnitKey(preserved);
    const alreadyActive = active.some(
      (u) => normalizeUnitKey(u.name) === preservedKey
    );
    if (!alreadyActive) {
      const matchedInactive = sorted.find(
        (u) => normalizeUnitKey(u.name) === preservedKey
      );
      const displayValue = matchedInactive?.name ?? preserved;
      options.unshift({
        value: preserved,
        label: `${displayValue}（已停用・保留原設定）`,
        isInactive: true,
      });
    }
  }

  return options;
}

/**
 * 新增收貨單選擇產品時，檢查產品預設單位是否仍為啟用狀態：
 * - 若為啟用中：回傳該啟用單位名稱，disabledDefaultUnit 為 null。
 * - 若已停用（或不存在於啟用清單）：回傳 unit = '' 與 disabledDefaultUnit，
 *   由畫面提示使用者手動選擇啟用中單位，不可自動替換為其他單位。
 */
export function resolveProductDefaultUnitForNewIntake(
  productDefaultUnit: string,
  units: UnitItem[]
): { unit: string; disabledDefaultUnit: string | null } {
  const trimmed = productDefaultUnit.trim();
  if (!trimmed) {
    return { unit: '', disabledDefaultUnit: null };
  }
  const activeUnits = getActiveUnits(units);
  const targetKey = normalizeUnitKey(trimmed);
  const matchedActive = activeUnits.find(
    (u) => normalizeUnitKey(u.name) === targetKey
  );
  if (matchedActive) {
    return { unit: matchedActive.name, disabledDefaultUnit: null };
  }
  return { unit: '', disabledDefaultUnit: trimmed };
}
