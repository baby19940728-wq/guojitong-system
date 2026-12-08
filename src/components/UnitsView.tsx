import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Edit3,
  Lock,
  Plus,
  Scale,
  Search,
} from 'lucide-react';
import type {
  IntakeRecord,
  ProduceItem,
  UnitItem,
  UnitStatus,
  ValidationErrors,
} from '../types/domain';
import {
  computeUnitUsageMap,
  sortUnits,
  validateUnitForm,
} from '../utils/unitLogic';
import { ActiveStatusTag, ConfirmDialog, Modal } from './ui/CommonUI';

interface UnitsViewProps {
  units: UnitItem[];
  items: ProduceItem[];
  records: IntakeRecord[];
  canManage: boolean;
  onCreate: (payload: Omit<UnitItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  onUpdate: (
    id: string,
    payload: Partial<Omit<UnitItem, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<boolean>;
  onReturnDashboard: () => void;
}

export function UnitsView({
  units,
  items,
  records,
  canManage,
  onCreate,
  onUpdate,
  onReturnDashboard,
}: UnitsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | UnitStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<UnitItem | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<UnitItem | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [sortOrder, setSortOrder] = useState('100');
  const [status, setStatus] = useState<UnitStatus>('active');
  const [errors, setErrors] = useState<ValidationErrors>({});

  const sortedUnits = useMemo(() => sortUnits(units), [units]);

  const usageMap = useMemo(
    () => computeUnitUsageMap(sortedUnits, items, records),
    [sortedUnits, items, records]
  );

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedUnits.filter((unit) => {
      if (statusFilter !== 'all' && unit.status !== statusFilter) return false;
      if (!q) return true;
      return unit.name.toLowerCase().includes(q);
    });
  }, [sortedUnits, search, statusFilter]);

  if (!canManage) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl mx-auto text-center">
        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-4">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">權限不足（作業人員 Staff）</h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          僅管理者（Admin）可進入「單位管理」進行計量單位之新增、編輯、排序與停用設定；作業人員於新增收貨時僅可選用啟用中的計量單位。
        </p>
        <button
          type="button"
          onClick={onReturnDashboard}
          className="mt-5 px-4 py-2 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg"
        >
          返回首頁儀表板
        </button>
      </div>
    );
  }

  const editingUsage = editingUnit
    ? usageMap.get(editingUnit.id) ?? {
        productCount: 0,
        receivingCount: 0,
        totalCount: 0,
        isUsed: false,
      }
    : null;

  const openCreateModal = () => {
    const maxSort = sortedUnits.reduce((max, u) => Math.max(max, u.sortOrder), 0);
    setEditingUnit(null);
    setName('');
    setSortOrder(String(maxSort > 0 ? maxSort + 10 : 10));
    setStatus('active');
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (unit: UnitItem) => {
    setEditingUnit(unit);
    setName(unit.name);
    setSortOrder(String(unit.sortOrder));
    setStatus(unit.status);
    setErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const isUsed = Boolean(editingUsage?.isUsed);
    const errs = validateUnitForm({
      name: isUsed && editingUnit ? editingUnit.name : name,
      sortOrder,
      existingUnits: sortedUnits,
      editingUnit,
      isUsed,
    });
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const numericSort = Number(sortOrder);
      const ok = editingUnit
        ? await onUpdate(
            editingUnit.id,
            isUsed
              ? { sortOrder: numericSort, status }
              : { name: name.trim(), sortOrder: numericSort, status }
          )
        : await onCreate({
            name: name.trim(),
            sortOrder: numericSort,
            status,
          });
      if (ok) {
        setModalOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!confirmTarget || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onUpdate(confirmTarget.id, {
        status: confirmTarget.status === 'active' ? 'inactive' : 'active',
      });
      if (ok) {
        setConfirmTarget(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const confirmTargetUsage = confirmTarget
    ? usageMap.get(confirmTarget.id) ?? {
        productCount: 0,
        receivingCount: 0,
        totalCount: 0,
        isUsed: false,
      }
    : null;

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">單位管理</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              維護全系統共用的蔬果計量單位（Supabase 雲端同步）。已被品項或收貨紀錄引用之單位禁止改名與永久刪除，僅可調整排序或停用。
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>新增單位</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜尋單位名稱..."
              aria-label="搜尋計量單位"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
            {(
              [
                { key: 'all', label: '全部狀態' },
                { key: 'active', label: '啟用中' },
                { key: 'inactive', label: '已停用' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table / Cards */}
      {filteredUnits.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Scale className="w-10 h-10 text-slate-300 mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700">查無符合條件的計量單位</p>
          <p className="text-xs text-slate-500 mt-1">請嘗試清除搜尋條件或新增計量單位</p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">排序</th>
                    <th className="py-3 px-4 whitespace-nowrap">單位名稱</th>
                    <th className="py-3 px-4 whitespace-nowrap">使用引用數量</th>
                    <th className="py-3 px-4 whitespace-nowrap">單位狀態</th>
                    <th className="py-3 px-4 whitespace-nowrap">建立日期</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredUnits.map((unit) => {
                    const usage = usageMap.get(unit.id) ?? {
                      productCount: 0,
                      receivingCount: 0,
                      totalCount: 0,
                      isUsed: false,
                    };
                    return (
                      <tr
                        key={unit.id}
                        className={`hover:bg-slate-50/70 transition-colors ${
                          unit.status === 'inactive' ? 'opacity-70 bg-slate-50/40' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                          {unit.sortOrder}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">{unit.name}</span>
                            {usage.isUsed && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded">
                                <Lock className="w-3 h-3 text-slate-500" aria-hidden="true" />
                                <span>已引用・名稱鎖定</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-600">
                            <span>
                              品項{' '}
                              <strong className="text-slate-900">{usage.productCount}</strong> 筆
                            </span>
                            <span className="text-slate-300" aria-hidden="true">
                              |
                            </span>
                            <span>
                              收貨{' '}
                              <strong className="text-slate-900">{usage.receivingCount}</strong> 筆
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <ActiveStatusTag
                            active={unit.status === 'active'}
                            activeLabel="啟用中"
                            inactiveLabel="已停用"
                          />
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                          {unit.createdAt || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(unit)}
                              aria-label={`編輯單位 ${unit.name}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>編輯</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmTarget(unit)}
                              aria-label={`${unit.status === 'active' ? '停用' : '啟用'}單位 ${unit.name}`}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border ${
                                unit.status === 'active'
                                  ? 'text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100'
                                  : 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                              }`}
                            >
                              {unit.status === 'active' ? (
                                <>
                                  <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>停用</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>啟用</span>
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filteredUnits.map((unit) => {
              const usage = usageMap.get(unit.id) ?? {
                productCount: 0,
                receivingCount: 0,
                totalCount: 0,
                isUsed: false,
              };
              return (
                <div
                  key={unit.id}
                  className={`bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 ${
                    unit.status === 'inactive' ? 'opacity-75' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{unit.name}</span>
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          排序 {unit.sortOrder}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 font-mono tabular-nums mt-1">
                        品項 {usage.productCount} 筆 · 收貨紀錄 {usage.receivingCount} 筆
                      </div>
                    </div>
                    <ActiveStatusTag
                      active={unit.status === 'active'}
                      activeLabel="啟用中"
                      inactiveLabel="已停用"
                    />
                  </div>
                  {usage.isUsed && (
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>已引用單位禁止改名，可調整排序或停用／啟用</span>
                    </div>
                  )}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openEditModal(unit)}
                      aria-label={`編輯單位 ${unit.name}`}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                    >
                      編輯
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmTarget(unit)}
                      aria-label={`${unit.status === 'active' ? '停用' : '啟用'}單位 ${unit.name}`}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                        unit.status === 'active'
                          ? 'text-amber-800 bg-amber-50 border-amber-200'
                          : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                      }`}
                    >
                      {unit.status === 'active' ? '停用' : '啟用'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Create / Edit Unit Modal */}
      <Modal
        open={modalOpen}
        title={editingUnit ? '編輯計量單位' : '新增計量單位'}
        subtitle={
          editingUnit
            ? '調整排序與啟用狀態；若尚未被任何品項或收貨單使用，可同步修改單位名稱'
            : '新增後的啟用中單位可立即供所有蔬果品項與收貨單共用'
        }
        onClose={() => !submitting && setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4" noValidate>
          <div>
            <label htmlFor="unit-name" className="block text-sm font-medium text-slate-700 mb-1">
              單位名稱 <span className="text-red-600">*</span>
            </label>
            <input
              id="unit-name"
              type="text"
              value={name}
              disabled={submitting || Boolean(editingUnit && editingUsage?.isUsed)}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
              }}
              placeholder="例如：簍、包、台斤"
              className={`w-full px-3 py-2 text-sm rounded-lg border focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 disabled:text-slate-500 ${
                errors.name ? 'border-red-400' : 'border-slate-300'
              }`}
            />
            {editingUnit && editingUsage?.isUsed && (
              <p className="mt-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                此單位已被 {editingUsage.productCount} 筆蔬果品項及 {editingUsage.receivingCount}{' '}
                筆收貨紀錄引用，依系統資料保護規則禁止修改名稱，僅可調整排序或停用／啟用。
              </p>
            )}
            {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="unit-sort-order"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                排序順序 <span className="text-red-600">*</span>
              </label>
              <input
                id="unit-sort-order"
                type="number"
                min="0"
                max="99999"
                step="1"
                value={sortOrder}
                disabled={submitting}
                onChange={(e) => {
                  setSortOrder(e.target.value);
                  if (errors.sortOrder) setErrors((prev) => ({ ...prev, sortOrder: '' }));
                }}
                className={`w-full px-3 py-2 text-sm rounded-lg border font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                  errors.sortOrder ? 'border-red-400' : 'border-slate-300'
                }`}
              />
              {errors.sortOrder && (
                <p className="mt-1 text-xs text-red-600">{errors.sortOrder}</p>
              )}
            </div>

            <div>
              <label htmlFor="unit-status" className="block text-sm font-medium text-slate-700 mb-1">
                單位狀態
              </label>
              <select
                id="unit-status"
                value={status}
                disabled={submitting}
                onChange={(e) => setStatus(e.target.value as UnitStatus)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              >
                <option value="active">啟用中</option>
                <option value="inactive">已停用</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg disabled:opacity-60"
            >
              {submitting ? '儲存中...' : '儲存單位設定'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Toggle Active / Inactive Confirm */}
      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={confirmTarget?.status === 'active' ? '停用計量單位確認' : '重新啟用計量單位'}
        message={
          confirmTarget?.status === 'active'
            ? `確定要停用計量單位「${confirmTarget?.name}」嗎？${
                confirmTargetUsage?.isUsed
                  ? `\n\n目前有 ${confirmTargetUsage.productCount} 筆品項與 ${confirmTargetUsage.receivingCount} 筆收貨紀錄使用此單位。停用後，新增品項與新增收貨將無法選用「${confirmTarget?.name}」，但既有品項設定與歷史收貨、出貨紀錄皆會完整保留原單位顯示，不會被修改。`
                  : '\n\n停用後，新增品項與新增收貨將無法選用此單位，日後可隨時重新啟用。'
              }`
            : `確定要重新啟用計量單位「${confirmTarget?.name}」嗎？啟用後將恢復供蔬果品項與收貨作業選用。`
        }
        confirmLabel={
          submitting
            ? '處理中...'
            : confirmTarget?.status === 'active'
            ? '確認停用'
            : '確認啟用'
        }
        tone={confirmTarget?.status === 'active' ? 'warning' : 'primary'}
        busy={submitting}
        onConfirm={handleConfirmToggle}
        onCancel={() => !submitting && setConfirmTarget(null)}
      />
    </div>
  );
}
