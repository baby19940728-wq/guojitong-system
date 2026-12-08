import React, { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Edit3, Package, Plus, Search, Trash2 } from 'lucide-react';
import type {
  ItemStatus,
  ProduceItem,
  UnitItem,
  ValidationErrors,
} from '../types/domain';
import {
  PRODUCE_CATEGORIES,
  validateProduceItemForm,
} from '../utils/logic';
import {
  buildUnitOptions,
  getActiveUnits,
  normalizeUnitKey,
} from '../utils/unitLogic';
import { ActiveStatusTag, ConfirmDialog, Modal } from './ui/CommonUI';

interface ItemsViewProps {
  items: ProduceItem[];
  units: UnitItem[];
  canManage: boolean;
  onCreate: (payload: Omit<ProduceItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  onUpdate: (
    id: string,
    payload: Partial<Omit<ProduceItem, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

export function ItemsView({
  items,
  units,
  canManage,
  onCreate,
  onUpdate,
  onDelete,
}: ItemsViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ItemStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ProduceItem | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<ProduceItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProduceItem | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form
  const [category, setCategory] = useState<string>('葉菜類');
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<string>('');
  const [status, setStatus] = useState<ItemStatus>('active');
  const [errors, setErrors] = useState<ValidationErrors>({});

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(PRODUCE_CATEGORIES);
    for (const item of items) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set);
  }, [items]);

  const activeUnits = useMemo(() => getActiveUnits(units), [units]);

  const unitOptions = useMemo(
    () => buildUnitOptions(units, editingItem?.unit ?? null),
    [units, editingItem]
  );

  const editingUnitIsInactive = useMemo(() => {
    if (!editingItem?.unit) return false;
    const key = normalizeUnitKey(editingItem.unit);
    return !activeUnits.some((u) => normalizeUnitKey(u.name) === key);
  }, [editingItem, activeUnits]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.unit.toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingItem(null);
    setCategory(PRODUCE_CATEGORIES[0]);
    setName('');
    setUnit(activeUnits[0]?.name ?? '');
    setStatus('active');
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (item: ProduceItem) => {
    setEditingItem(item);
    setCategory(item.category);
    setName(item.name);
    setUnit(item.unit);
    setStatus(item.status);
    setErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const errs = validateProduceItemForm({ name, category, unit });
    if (!errs.unit) {
      const selectedKey = normalizeUnitKey(unit);
      const isSelectedActive = activeUnits.some(
        (u) => normalizeUnitKey(u.name) === selectedKey
      );
      const isUnchangedOriginal =
        Boolean(editingItem) &&
        normalizeUnitKey(editingItem?.unit ?? '') === selectedKey;
      if (!isSelectedActive && !isUnchangedOriginal) {
        errs.unit = '不可選用已停用的計量單位，請選擇啟用中的單位';
      }
    }
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const payload = {
      category,
      name: name.trim(),
      unit,
      status,
    };

    setSubmitting(true);
    try {
      const ok = editingItem
        ? await onUpdate(editingItem.id, payload)
        : await onCreate(payload);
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

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onDelete(deleteTarget.id);
      if (ok) {
        setDeleteTarget(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">蔬果品項管理</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              建立集貨蔬果品項分類、預設包裝計量單位與供應狀態
              {!canManage && '（目前為作業人員唯讀檢視）'}
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>新增品項</span>
            </button>
          )}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜尋品項名稱、分類或單位..."
              aria-label="搜尋蔬果品項"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="依品項分類篩選"
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            >
              <option value="all">全部分類</option>
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { key: 'all', label: '全部狀態' },
                  { key: 'active', label: '供應中' },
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
      </div>

      {/* Table / Cards */}
      {filteredItems.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700">查無符合條件的蔬果品項</p>
          <p className="text-xs text-slate-500 mt-1">請嘗試清除搜尋條件或新增品項</p>
        </div>
      ) : (
        <>
          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">品項分類</th>
                    <th className="py-3 px-4 whitespace-nowrap">品項名稱</th>
                    <th className="py-3 px-4 whitespace-nowrap">計量單位</th>
                    <th className="py-3 px-4 whitespace-nowrap">品項狀態</th>
                    <th className="py-3 px-4 whitespace-nowrap">建立日期</th>
                    {canManage && (
                      <th className="py-3 px-4 text-right whitespace-nowrap">操作</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredItems.map((item) => (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        item.status === 'inactive' ? 'opacity-70 bg-slate-50/40' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                        {item.category}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {item.name}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        {item.unit}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <ActiveStatusTag
                          active={item.status === 'active'}
                          activeLabel="供應中"
                          inactiveLabel="已停用"
                        />
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {item.createdAt || '—'}
                      </td>
                      {canManage && (
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              aria-label={`編輯品項 ${item.name}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>編輯</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmTarget(item)}
                              aria-label={`${item.status === 'active' ? '停用' : '啟用'}品項 ${item.name}`}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border ${
                                item.status === 'active'
                                  ? 'text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100'
                                  : 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                              }`}
                            >
                              {item.status === 'active' ? (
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
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              aria-label={`刪除品項 ${item.name}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>刪除</span>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="md:hidden space-y-3">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{item.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {item.category} · 預設單位：{item.unit}
                    </div>
                  </div>
                  <ActiveStatusTag
                    active={item.status === 'active'}
                    activeLabel="供應中"
                    inactiveLabel="已停用"
                  />
                </div>
                {canManage && (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                    >
                      編輯
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmTarget(item)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                        item.status === 'active'
                          ? 'text-amber-800 bg-amber-50 border-amber-200'
                          : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                      }`}
                    >
                      {item.status === 'active' ? '停用' : '啟用'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg"
                    >
                      刪除
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {/* Modal */}
      <Modal
        open={modalOpen}
        title={editingItem ? '編輯蔬果品項' : '新增蔬果品項'}
        subtitle="設定品項分類與預設集貨計量單位"
        onClose={() => !submitting && setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4" noValidate>
          <div>
            <label htmlFor="item-category" className="block text-sm font-medium text-slate-700 mb-1">
              品項分類 <span className="text-red-600">*</span>
            </label>
            <select
              id="item-category"
              value={category}
              disabled={submitting}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            >
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {errors.category && <p className="mt-1 text-xs text-red-600">{errors.category}</p>}
          </div>

          <div>
            <label htmlFor="item-name" className="block text-sm font-medium text-slate-700 mb-1">
              品項名稱 <span className="text-red-600">*</span>
            </label>
            <input
              id="item-name"
              type="text"
              value={name}
              disabled={submitting}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：高麗菜（初秋）"
              className={`w-full px-3 py-2 text-sm rounded-lg border focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                errors.name ? 'border-red-400' : 'border-slate-300'
              }`}
            />
            {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="item-unit" className="block text-sm font-medium text-slate-700 mb-1">
                計量單位 <span className="text-red-600">*</span>
              </label>
              <select
                id="item-unit"
                value={unit}
                disabled={submitting}
                onChange={(e) => {
                  setUnit(e.target.value);
                  if (errors.unit) setErrors((prev) => ({ ...prev, unit: '' }));
                }}
                className={`w-full px-3 py-2 text-sm rounded-lg border bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                  errors.unit ? 'border-red-400' : 'border-slate-300'
                }`}
              >
                <option value="">請選擇計量單位</option>
                {unitOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {errors.unit && <p className="mt-1 text-xs text-red-600">{errors.unit}</p>}
            </div>

            <div>
              <label htmlFor="item-status" className="block text-sm font-medium text-slate-700 mb-1">
                品項狀態
              </label>
              <select
                id="item-status"
                value={status}
                disabled={submitting}
                onChange={(e) => setStatus(e.target.value as ItemStatus)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              >
                <option value="active">供應中</option>
                <option value="inactive">已停用</option>
              </select>
            </div>
          </div>

          {!editingItem && activeUnits.length === 0 && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              目前尚無啟用中的計量單位，請先至「單位管理」新增或啟用單位後再建立品項。
            </p>
          )}

          {editingItem && editingUnitIsInactive && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              此品項原預設單位「{editingItem.unit}」目前已停用。若未更換單位將保留原設定；若需變更，僅可改選啟用中的單位，且不影響歷史收貨與出貨紀錄。
            </p>
          )}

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
              disabled={submitting || (!editingItem && activeUnits.length === 0)}
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg disabled:opacity-60"
            >
              {submitting ? '儲存中...' : '儲存品項'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={confirmTarget?.status === 'active' ? '停用品項確認' : '重新啟用品項'}
        message={
          confirmTarget?.status === 'active'
            ? `確定要停用品項「${confirmTarget?.name}」嗎？停用後將無法於新收貨單選取。`
            : `確定要重新啟用品項「${confirmTarget?.name}」嗎？`
        }
        confirmLabel={
          submitting
            ? '處理中...'
            : confirmTarget?.status === 'active'
            ? '確認停用'
            : '確認啟用'
        }
        tone={confirmTarget?.status === 'active' ? 'warning' : 'primary'}
        onConfirm={handleConfirmToggle}
        onCancel={() => !submitting && setConfirmTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="刪除品項確認"
        message={`確定要永久刪除品項「${deleteTarget?.name}」嗎？若該品項已有收貨紀錄關聯，系統將拒絕刪除以保護帳務紀錄，建議改用「停用」功能。`}
        confirmLabel={submitting ? '刪除中...' : '確認刪除'}
        tone="danger"
        onConfirm={handleDeleteConfirm}
        onCancel={() => !submitting && setDeleteTarget(null)}
      />
    </div>
  );
}
