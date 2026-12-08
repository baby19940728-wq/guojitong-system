import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import type {
  IntakeRecord,
  ProduceItem,
  Shipper,
  UnitItem,
  ValidationErrors,
} from '../types/domain';
import {
  getTodayIsoDate,
  validateIntakeForm,
} from '../utils/logic';
import {
  buildUnitOptions,
  getActiveUnits,
  normalizeUnitKey,
  resolveProductDefaultUnitForNewIntake,
} from '../utils/unitLogic';
import { ConfirmDialog, Modal, ShipmentStatusTag } from './ui/CommonUI';

interface ReceivingViewProps {
  records: IntakeRecord[];
  shippers: Shipper[];
  items: ProduceItem[];
  units: UnitItem[];
  canDelete: boolean;
  openCreateTrigger?: number;
  onCreate: (payload: {
    receivedDate: string;
    shipperId: string;
    itemId: string;
    quantity: number;
    unit: string;
    note: string;
  }) => Promise<boolean>;
  onUpdate: (
    id: string,
    payload: {
      receivedDate: string;
      shipperId: string;
      itemId: string;
      quantity: number;
      unit: string;
      note: string;
    }
  ) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

export function ReceivingView({
  records,
  shippers,
  items,
  units,
  canDelete,
  openCreateTrigger = 0,
  onCreate,
  onUpdate,
  onDelete,
}: ReceivingViewProps) {
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<IntakeRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<IntakeRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [receivedDate, setReceivedDate] = useState(getTodayIsoDate());
  const [shipperId, setShipperId] = useState('');
  const [itemId, setItemId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<string>('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [disabledDefaultUnitNotice, setDisabledDefaultUnitNotice] = useState<string | null>(null);

  const activeShippers = useMemo(
    () => shippers.filter((s) => s.status === 'active'),
    [shippers]
  );
  const activeItems = useMemo(
    () => items.filter((i) => i.status === 'active'),
    [items]
  );
  const activeUnits = useMemo(() => getActiveUnits(units), [units]);

  const unitOptions = useMemo(
    () => buildUnitOptions(units, editingRecord?.unit ?? null),
    [units, editingRecord]
  );

  const editingUnitIsInactive = useMemo(() => {
    if (!editingRecord?.unit) return false;
    const key = normalizeUnitKey(editingRecord.unit);
    return !activeUnits.some((u) => normalizeUnitKey(u.name) === key);
  }, [editingRecord, activeUnits]);

  const shipperMap = useMemo(() => new Map(shippers.map((s) => [s.id, s.name])), [shippers]);
  const itemMap = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const openCreateModal = () => {
    setEditingRecord(null);
    setReceivedDate(getTodayIsoDate());
    setShipperId(activeShippers[0]?.id ?? '');
    const firstItem = activeItems[0];
    setItemId(firstItem?.id ?? '');
    if (firstItem) {
      const resolved = resolveProductDefaultUnitForNewIntake(firstItem.unit, units);
      setUnit(resolved.unit);
      setDisabledDefaultUnitNotice(
        resolved.disabledDefaultUnit
          ? `品項「${firstItem.name}」的預設單位「${resolved.disabledDefaultUnit}」已停用，請手動選擇啟用中的計量單位。`
          : null
      );
    } else {
      setUnit('');
      setDisabledDefaultUnitNotice(null);
    }
    setQuantity('');
    setNote('');
    setErrors({});
    setModalOpen(true);
  };

  useEffect(() => {
    if (openCreateTrigger > 0) {
      openCreateModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateTrigger]);

  const openEditModal = (rec: IntakeRecord) => {
    setEditingRecord(rec);
    setReceivedDate(rec.receivedDate);
    setShipperId(rec.shipperId);
    setItemId(rec.itemId);
    setQuantity(String(rec.quantity));
    setUnit(rec.unit);
    setNote(rec.note);
    setErrors({});
    setDisabledDefaultUnitNotice(null);
    setModalOpen(true);
  };

  const handleItemChange = (nextItemId: string) => {
    setItemId(nextItemId);
    const matched = itemMap.get(nextItemId);
    if (!matched) {
      if (!editingRecord) {
        setUnit('');
      }
      setDisabledDefaultUnitNotice(null);
      return;
    }

    const resolved = resolveProductDefaultUnitForNewIntake(matched.unit, units);
    if (!editingRecord) {
      // 新增收貨：若品項預設單位已停用，不自動替換成其他單位，改提示手動選擇
      setUnit(resolved.unit);
      setDisabledDefaultUnitNotice(
        resolved.disabledDefaultUnit
          ? `品項「${matched.name}」的預設單位「${resolved.disabledDefaultUnit}」已停用，請手動選擇啟用中的計量單位。`
          : null
      );
      if (resolved.unit && errors.unit) {
        setErrors((prev) => ({ ...prev, unit: '' }));
      }
    } else if (resolved.unit) {
      setUnit(resolved.unit);
      setDisabledDefaultUnitNotice(null);
      if (errors.unit) {
        setErrors((prev) => ({ ...prev, unit: '' }));
      }
    } else {
      setDisabledDefaultUnitNotice(
        `品項「${matched.name}」的預設單位「${matched.unit}」已停用，目前保留原單位「${unit}」，如需變更請手動選擇啟用中的單位。`
      );
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const errs = validateIntakeForm({
      receivedDate,
      shipperId,
      itemId,
      quantity,
      unit,
    });
    if (!errs.unit) {
      const selectedKey = normalizeUnitKey(unit);
      const isSelectedActive = activeUnits.some(
        (u) => normalizeUnitKey(u.name) === selectedKey
      );
      const isUnchangedOriginal =
        Boolean(editingRecord) &&
        normalizeUnitKey(editingRecord?.unit ?? '') === selectedKey;
      if (!isSelectedActive && !isUnchangedOriginal) {
        errs.unit = '請選擇啟用中的計量單位';
      }
    }
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const numericQty = Number(quantity);
    setSubmitting(true);
    try {
      const ok = editingRecord
        ? await onUpdate(editingRecord.id, {
            receivedDate,
            shipperId,
            itemId,
            quantity: numericQty,
            unit,
            note: note.trim(),
          })
        : await onCreate({
            receivedDate,
            shipperId,
            itemId,
            quantity: numericQty,
            unit,
            note: note.trim(),
          });
      if (ok) {
        setModalOpen(false);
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

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...records]
      .sort((a, b) => {
        if (a.receivedDate !== b.receivedDate) {
          return b.receivedDate.localeCompare(a.receivedDate);
        }
        return (b.createdAt ?? b.updatedAt).localeCompare(a.createdAt ?? a.updatedAt);
      })
      .filter((rec) => {
        if (dateFilter && rec.receivedDate !== dateFilter) return false;
        if (!q) return true;
        const sName = (shipperMap.get(rec.shipperId) ?? '').toLowerCase();
        const iName = (itemMap.get(rec.itemId)?.name ?? '').toLowerCase();
        return (
          rec.recordNo.toLowerCase().includes(q) ||
          sName.includes(q) ||
          iName.includes(q) ||
          rec.note.toLowerCase().includes(q)
        );
      });
  }, [records, dateFilter, search, shipperMap, itemMap]);

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">收貨管理</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              登記每日產地進貨明細、修改收貨數量與查詢歷史入庫單據
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>新增收貨登記</span>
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
              placeholder="搜尋單號、貨主姓名、蔬果品項或備註..."
              aria-label="查詢收貨紀錄"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="篩選收貨日期"
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-800 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="px-3 py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
              >
                清除日期
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table / Mobile Cards */}
      {filteredRecords.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <ClipboardList className="w-10 h-10 text-slate-300 mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700">尚無符合條件的收貨紀錄</p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg"
          >
            立即新增收貨
          </button>
        </div>
      ) : (
        <>
          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">收貨識別碼</th>
                    <th className="py-3 px-4 whitespace-nowrap">收貨日期</th>
                    <th className="py-3 px-4 whitespace-nowrap">貨主</th>
                    <th className="py-3 px-4 whitespace-nowrap">蔬果品項</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">數量</th>
                    <th className="py-3 px-4 whitespace-nowrap">狀態</th>
                    <th className="py-3 px-4">收貨備註</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs font-medium text-slate-600 whitespace-nowrap">
                        {rec.recordNo}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {rec.receivedDate}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {shipperMap.get(rec.shipperId) ?? '未知貨主'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-800 whitespace-nowrap">
                        {itemMap.get(rec.itemId)?.name ?? '未知品項'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {rec.quantity} {rec.unit}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <ShipmentStatusTag status={rec.status} />
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 max-w-xs truncate" title={rec.note}>
                        {rec.note || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(rec)}
                            aria-label={`修改收貨單 ${rec.recordNo}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                          >
                            <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>修改</span>
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rec)}
                              aria-label={`刪除收貨單 ${rec.recordNo}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>刪除</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="md:hidden space-y-3">
            {filteredRecords.map((rec) => (
              <div
                key={rec.id}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono tabular-nums text-slate-500">
                      {rec.recordNo} · {rec.receivedDate}
                    </div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {shipperMap.get(rec.shipperId) ?? '未知貨主'}
                    </div>
                  </div>
                  <ShipmentStatusTag status={rec.status} />
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-700">
                    {itemMap.get(rec.itemId)?.name ?? '未知品項'}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900">
                    {rec.quantity} {rec.unit}
                  </span>
                </div>
                {rec.note && (
                  <div className="text-xs text-slate-500 bg-slate-50 rounded-md px-2.5 py-1.5">
                    備註：{rec.note}
                  </div>
                )}
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openEditModal(rec)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                  >
                    修改
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(rec)}
                      className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg"
                    >
                      刪除
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editingRecord ? `修改收貨紀錄（${editingRecord.recordNo}）` : '新增收貨登記'}
        subtitle="請確認貨主、蔬果品項與驗收數量是否正確"
        onClose={() => !submitting && setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4" noValidate>
          <div>
            <label htmlFor="intake-date" className="block text-sm font-medium text-slate-700 mb-1">
              收貨日期 <span className="text-red-600">*</span>
            </label>
            <input
              id="intake-date"
              type="date"
              value={receivedDate}
              disabled={submitting}
              onChange={(e) => setReceivedDate(e.target.value)}
              className={`w-full px-3 py-2 text-sm rounded-lg border font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                errors.receivedDate ? 'border-red-400' : 'border-slate-300'
              }`}
            />
            {errors.receivedDate && (
              <p className="mt-1 text-xs text-red-600">{errors.receivedDate}</p>
            )}
          </div>

          <div>
            <label htmlFor="intake-shipper" className="block text-sm font-medium text-slate-700 mb-1">
              貨主選擇 <span className="text-red-600">*</span>
            </label>
            <select
              id="intake-shipper"
              value={shipperId}
              disabled={submitting}
              onChange={(e) => setShipperId(e.target.value)}
              className={`w-full px-3 py-2 text-sm rounded-lg border bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                errors.shipperId ? 'border-red-400' : 'border-slate-300'
              }`}
            >
              <option value="">請選擇貨主</option>
              {(editingRecord ? shippers : activeShippers).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.status === 'inactive' ? '（已停用）' : ''}
                </option>
              ))}
            </select>
            {errors.shipperId && (
              <p className="mt-1 text-xs text-red-600">{errors.shipperId}</p>
            )}
          </div>

          <div>
            <label htmlFor="intake-item" className="block text-sm font-medium text-slate-700 mb-1">
              蔬果品項選擇 <span className="text-red-600">*</span>
            </label>
            <select
              id="intake-item"
              value={itemId}
              disabled={submitting}
              onChange={(e) => handleItemChange(e.target.value)}
              className={`w-full px-3 py-2 text-sm rounded-lg border bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                errors.itemId ? 'border-red-400' : 'border-slate-300'
              }`}
            >
              <option value="">請選擇蔬果品項</option>
              {(editingRecord ? items : activeItems).map((it) => (
                <option key={it.id} value={it.id}>
                  [{it.category}] {it.name}
                  {it.status === 'inactive' ? '（已停用）' : ''}
                </option>
              ))}
            </select>
            {errors.itemId && <p className="mt-1 text-xs text-red-600">{errors.itemId}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="intake-quantity" className="block text-sm font-medium text-slate-700 mb-1">
                收貨數量 <span className="text-red-600">*</span>
              </label>
              <input
                id="intake-quantity"
                type="number"
                min="0.01"
                step="any"
                value={quantity}
                disabled={submitting}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="請輸入數量"
                className={`w-full px-3 py-2 text-sm rounded-lg border font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                  errors.quantity ? 'border-red-400' : 'border-slate-300'
                }`}
              />
              {errors.quantity && (
                <p className="mt-1 text-xs text-red-600">{errors.quantity}</p>
              )}
            </div>

            <div>
              <label htmlFor="intake-unit" className="block text-sm font-medium text-slate-700 mb-1">
                計量單位 <span className="text-red-600">*</span>
              </label>
              <select
                id="intake-unit"
                value={unit}
                disabled={submitting}
                onChange={(e) => {
                  const next = e.target.value;
                  setUnit(next);
                  if (next) {
                    setDisabledDefaultUnitNotice(null);
                  }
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
          </div>

          {disabledDefaultUnitNotice && (
            <p
              role="alert"
              className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2"
            >
              {disabledDefaultUnitNotice}
            </p>
          )}

          {editingRecord && editingUnitIsInactive && !disabledDefaultUnitNotice && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              此筆歷史收貨單的原計量單位「{editingRecord.unit}」目前已停用，將保留原紀錄單位顯示；如需修改，亦可改選啟用中的計量單位。
            </p>
          )}

          {!editingRecord && activeUnits.length === 0 && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              目前無啟用中的計量單位，請聯繫管理者於「單位管理」啟用或新增單位。
            </p>
          )}

          <div>
            <label htmlFor="intake-note" className="block text-sm font-medium text-slate-700 mb-1">
              收貨備註
            </label>
            <textarea
              id="intake-note"
              rows={3}
              value={note}
              disabled={submitting}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：分級規格、冷鏈儲區或車次資訊"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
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
              {submitting ? '儲存中...' : '儲存收貨紀錄'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="刪除收貨紀錄確認"
        message={`確定要刪除收貨單「${deleteTarget?.recordNo}」嗎？刪除後將無法復原，並會同步影響統計報表數據。`}
        confirmLabel={submitting ? '刪除中...' : '確認刪除'}
        tone="danger"
        onConfirm={handleDeleteConfirm}
        onCancel={() => !submitting && setDeleteTarget(null)}
      />
    </div>
  );
}
