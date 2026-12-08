import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Truck,
} from 'lucide-react';
import type {
  IntakeRecord,
  ProduceItem,
  ShipmentRecord,
  ShipmentStatus,
  Shipper,
  ValidationErrors,
} from '../types/domain';
import { getTodayIsoDate } from '../utils/logic';
import {
  canAddShipmentToRecord,
  computeReceivingShipmentSummary,
  computeRemainingAllowanceForShipment,
  formatQuantityDisplay,
  groupShipmentsByReceivingId,
  validateBatchShipmentForm,
} from '../utils/shipmentLogic';
import { ConfirmDialog, Modal, ShipmentStatusTag } from './ui/CommonUI';

interface ShippingViewProps {
  records: IntakeRecord[];
  shipments: ShipmentRecord[];
  shippers: Shipper[];
  items: ProduceItem[];
  canDeleteShipment: boolean;
  onUpdateStatusOnly: (id: string, status: 'pending' | 'confirmed') => Promise<boolean>;
  onSaveShipment: (payload: {
    receivingRecordId: string;
    quantity: number;
    shipmentDate: string;
    notes: string;
    existingShipmentId?: string | null;
  }) => Promise<string | null>;
  onDeleteShipment: (shipmentId: string, receivingRecordId: string) => Promise<boolean>;
  onRefreshRecordShipments?: (receivingRecordId: string) => Promise<void>;
}

export function ShippingView({
  records,
  shipments,
  shippers,
  items,
  canDeleteShipment,
  onUpdateStatusOnly,
  onSaveShipment,
  onDeleteShipment,
  onRefreshRecordShipments,
}: ShippingViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | ShipmentStatus>('all');
  const [search, setSearch] = useState('');
  const [shipModalRecordId, setShipModalRecordId] = useState<string | null>(null);
  const [editingShipmentId, setEditingShipmentId] = useState<string | null>(null);
  const [shippedDateInput, setShippedDateInput] = useState(getTodayIsoDate());
  const [shippedQtyInput, setShippedQtyInput] = useState('');
  const [shipNotesInput, setShipNotesInput] = useState('');
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshingModal, setRefreshingModal] = useState(false);
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    record: IntakeRecord;
    batch: ShipmentRecord;
    batchIndex: number;
  } | null>(null);
  const [deletingShipmentId, setDeletingShipmentId] = useState<string | null>(null);

  const shipperMap = useMemo(() => new Map(shippers.map((s) => [s.id, s.name])), [shippers]);
  const itemMap = useMemo(() => new Map(items.map((i) => [i.id, i.name])), [items]);
  const shipmentsByReceivingId = useMemo(
    () => groupShipmentsByReceivingId(shipments),
    [shipments]
  );

  const counts = useMemo(() => {
    let pending = 0;
    let confirmed = 0;
    let shipped = 0;
    for (const r of records) {
      if (r.status === 'pending') pending += 1;
      else if (r.status === 'confirmed') confirmed += 1;
      else shipped += 1;
    }
    return { all: records.length, pending, confirmed, shipped };
  }, [records]);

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
        if (statusFilter !== 'all' && rec.status !== statusFilter) return false;
        if (!q) return true;
        const sName = (shipperMap.get(rec.shipperId) ?? '').toLowerCase();
        const iName = (itemMap.get(rec.itemId) ?? '').toLowerCase();
        const batches = shipmentsByReceivingId.get(rec.id) ?? [];
        const batchMatches = batches.some(
          (b) =>
            b.shipmentDate.toLowerCase().includes(q) ||
            b.notes.toLowerCase().includes(q)
        );
        return (
          rec.recordNo.toLowerCase().includes(q) ||
          sName.includes(q) ||
          iName.includes(q) ||
          (rec.shippedDate ?? '').includes(q) ||
          batchMatches
        );
      });
  }, [records, statusFilter, search, shipperMap, itemMap, shipmentsByReceivingId]);

  const activeModalRecord = useMemo(
    () => (shipModalRecordId ? records.find((r) => r.id === shipModalRecordId) ?? null : null),
    [records, shipModalRecordId]
  );

  const activeModalBatches = useMemo(
    () => (activeModalRecord ? shipmentsByReceivingId.get(activeModalRecord.id) ?? [] : []),
    [activeModalRecord, shipmentsByReceivingId]
  );

  const activeModalEditingBatch = useMemo(
    () =>
      editingShipmentId
        ? activeModalBatches.find((b) => b.id === editingShipmentId) ?? null
        : null,
    [activeModalBatches, editingShipmentId]
  );

  const activeModalAllowance = useMemo(() => {
    if (!activeModalRecord) {
      return { otherShippedQuantity: 0, remainingAllowed: 0 };
    }
    return computeRemainingAllowanceForShipment(
      activeModalRecord.quantity,
      activeModalBatches,
      editingShipmentId
    );
  }, [activeModalRecord, activeModalBatches, editingShipmentId]);

  const openCreateShipmentModal = (rec: IntakeRecord) => {
    if (rec.status === 'pending') return;
    const batches = shipmentsByReceivingId.get(rec.id) ?? [];
    const { remainingAllowed } = computeRemainingAllowanceForShipment(
      rec.quantity,
      batches,
      null
    );
    setShipModalRecordId(rec.id);
    setEditingShipmentId(null);
    setShippedDateInput(getTodayIsoDate());
    setShippedQtyInput(remainingAllowed > 0 ? formatQuantityDisplay(remainingAllowed) : '');
    setShipNotesInput('');
    setErrors({});
    setServerError(null);

    if (onRefreshRecordShipments) {
      setRefreshingModal(true);
      void onRefreshRecordShipments(rec.id).finally(() => {
        setRefreshingModal(false);
      });
    }
  };

  const openEditShipmentModal = (rec: IntakeRecord, batch: ShipmentRecord) => {
    setShipModalRecordId(rec.id);
    setEditingShipmentId(batch.id);
    setShippedDateInput(batch.shipmentDate);
    setShippedQtyInput(formatQuantityDisplay(batch.quantity));
    setShipNotesInput(batch.notes ?? '');
    setErrors({});
    setServerError(null);

    if (onRefreshRecordShipments) {
      setRefreshingModal(true);
      void onRefreshRecordShipments(rec.id).finally(() => {
        setRefreshingModal(false);
      });
    }
  };

  const closeModal = () => {
    if (submitting) return;
    setShipModalRecordId(null);
    setEditingShipmentId(null);
    setServerError(null);
    setErrors({});
  };

  const handleConfirmShip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModalRecord || submitting) return;

    const errs = validateBatchShipmentForm({
      shipmentDate: shippedDateInput,
      quantity: shippedQtyInput,
      maxAllowedQuantity: activeModalAllowance.remainingAllowed,
      unit: activeModalRecord.unit,
    });
    setErrors(errs);
    setServerError(null);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const errorMsg = await onSaveShipment({
        receivingRecordId: activeModalRecord.id,
        quantity: Number(shippedQtyInput),
        shipmentDate: shippedDateInput,
        notes: shipNotesInput.trim(),
        existingShipmentId: editingShipmentId,
      });
      if (!errorMsg) {
        setShipModalRecordId(null);
        setEditingShipmentId(null);
        setServerError(null);
      } else {
        setServerError(errorMsg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStatusChange = async (
    id: string,
    nextStatus: 'pending' | 'confirmed'
  ) => {
    if (rowBusyId || deletingShipmentId) return;
    setRowBusyId(id);
    try {
      await onUpdateStatusOnly(id, nextStatus);
    } finally {
      setRowBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!canDeleteShipment || !deleteTarget || deletingShipmentId) return;
    const { record, batch } = deleteTarget;
    setDeletingShipmentId(batch.id);
    try {
      await onDeleteShipment(batch.id, record.id);
      setDeleteTarget(null);
    } finally {
      setDeletingShipmentId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900">出貨管理</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            支援單筆收貨分批多次出貨作業：可查看原始收貨量、累計與剩餘可出貨量，並於累計全數出貨時自動切換為「已出貨」
          </p>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(
              [
                { key: 'all', label: `全部 (${counts.all})` },
                { key: 'pending', label: `待確認 (${counts.pending})` },
                { key: 'confirmed', label: `已確認 (${counts.confirmed})` },
                { key: 'shipped', label: `已出貨 (${counts.shipped})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                  statusFilter === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-80">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="查詢識別碼、貨主、品項、出貨日或備註..."
              aria-label="查詢出貨紀錄"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
            />
          </div>
        </div>
      </div>

      {/* Records List */}
      {filteredRecords.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Truck className="w-10 h-10 text-slate-300 mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700">查無符合條件的出貨作業紀錄</p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">收貨識別碼 / 日期</th>
                    <th className="py-3 px-4 whitespace-nowrap">貨主 / 品項</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">
                      原始 / 累計 / 剩餘
                    </th>
                    <th className="py-3 px-4 whitespace-nowrap">貨物狀態</th>
                    <th className="py-3 px-4 whitespace-nowrap">分批出貨明細</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">作業操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm align-top">
                  {filteredRecords.map((rec) => {
                    const batches = shipmentsByReceivingId.get(rec.id) ?? [];
                    const summary = computeReceivingShipmentSummary(rec.quantity, batches);
                    const allowAddShipment = canAddShipmentToRecord(
                      rec.status,
                      summary.remainingQuantity
                    );
                    const isShipped = rec.status === 'shipped';
                    const busy = rowBusyId === rec.id || Boolean(deletingShipmentId);

                    return (
                      <tr
                        key={rec.id}
                        className={`transition-colors ${
                          isShipped
                            ? 'bg-emerald-50/45 hover:bg-emerald-50/75'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono tabular-nums text-xs font-semibold text-slate-700">
                            {rec.recordNo}
                          </div>
                          <div className="font-mono tabular-nums text-xs text-slate-500 mt-0.5">
                            收貨 {rec.receivedDate}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-medium text-slate-900">
                            {shipperMap.get(rec.shipperId) ?? '未知貨主'}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">
                            {itemMap.get(rec.itemId) ?? '未知品項'}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="text-xs text-slate-500">
                            原始{' '}
                            <span className="font-semibold text-slate-900 text-sm">
                              {formatQuantityDisplay(summary.originalQuantity)} {rec.unit}
                            </span>
                          </div>
                          <div className="text-xs text-emerald-800 mt-0.5">
                            已出{' '}
                            <span className="font-semibold">
                              {formatQuantityDisplay(summary.totalShippedQuantity)} {rec.unit}
                            </span>
                          </div>
                          <div
                            className={`text-xs mt-0.5 ${
                              summary.remainingQuantity > 0
                                ? 'text-amber-700 font-semibold'
                                : 'text-slate-400'
                            }`}
                          >
                            剩餘 {formatQuantityDisplay(summary.remainingQuantity)} {rec.unit}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <ShipmentStatusTag status={rec.status} />
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-1">
                            出貨紀錄：{summary.batchCount} 筆
                          </div>
                        </td>

                        <td className="py-3.5 px-4 min-w-[260px] max-w-[360px]">
                          {batches.length === 0 ? (
                            <span className="text-xs text-slate-400">
                              {rec.status === 'pending'
                                ? '尚未確認，無法新增出貨'
                                : '尚無出貨紀錄'}
                            </span>
                          ) : (
                            <div className="space-y-1.5">
                              {batches.map((batch, idx) => (
                                <div
                                  key={batch.id}
                                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white/90 px-2.5 py-1.5 text-xs"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono tabular-nums">
                                      <span className="font-semibold text-emerald-900">
                                        第 {idx + 1} 批
                                      </span>
                                      <span className="text-slate-600">{batch.shipmentDate}</span>
                                      <span className="font-semibold text-slate-900">
                                        {formatQuantityDisplay(batch.quantity)} {rec.unit}
                                      </span>
                                    </div>
                                    {batch.notes && (
                                      <div
                                        className="text-slate-600 break-words"
                                        title={batch.notes}
                                      >
                                        備註：{batch.notes}
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => openEditShipmentModal(rec, batch)}
                                      aria-label={`修改 ${rec.recordNo} 第 ${idx + 1} 批出貨紀錄`}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 shrink-0 disabled:opacity-50"
                                    >
                                      <Pencil className="w-3 h-3" aria-hidden="true" />
                                      <span>修改</span>
                                    </button>
                                    {canDeleteShipment && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          setDeleteTarget({
                                            record: rec,
                                            batch,
                                            batchIndex: idx + 1,
                                          })
                                        }
                                        aria-label={`刪除 ${rec.recordNo} 第 ${idx + 1} 批出貨紀錄`}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100 shrink-0 disabled:opacity-50"
                                      >
                                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                                        <span>
                                          {deletingShipmentId === batch.id ? '刪除中' : '刪除'}
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex flex-col items-end gap-1.5">
                            {rec.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleQuickStatusChange(rec.id, 'confirmed')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 disabled:opacity-50"
                                >
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>標記已確認</span>
                                </button>
                                <span className="text-[11px] text-slate-400">
                                  需先確認才可出貨
                                </span>
                              </>
                            )}

                            {rec.status !== 'pending' && (
                              <div className="inline-flex items-center gap-1.5">
                                {rec.status === 'confirmed' && batches.length === 0 && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleQuickStatusChange(rec.id, 'pending')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>退回待確認</span>
                                  </button>
                                )}

                                {rec.status === 'shipped' && batches.length === 0 && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleQuickStatusChange(rec.id, 'confirmed')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50"
                                  >
                                    <span>恢復已確認</span>
                                  </button>
                                )}

                                {allowAddShipment ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => openCreateShipmentModal(rec)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-md disabled:opacity-50"
                                  >
                                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>新增出貨</span>
                                  </button>
                                ) : (
                                  <span className="text-xs font-medium text-emerald-800">
                                    已全數出貨
                                  </span>
                                )}
                              </div>
                            )}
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
            {filteredRecords.map((rec) => {
              const batches = shipmentsByReceivingId.get(rec.id) ?? [];
              const summary = computeReceivingShipmentSummary(rec.quantity, batches);
              const allowAddShipment = canAddShipmentToRecord(
                rec.status,
                summary.remainingQuantity
              );
              const isShipped = rec.status === 'shipped';
              const busy = rowBusyId === rec.id || Boolean(deletingShipmentId);

              return (
                <div
                  key={rec.id}
                  className={`rounded-xl border p-4 space-y-3 ${
                    isShipped
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono tabular-nums text-slate-500">
                        <span className="whitespace-nowrap">{rec.recordNo}</span>
                        <span aria-hidden="true">·</span>
                        <span className="whitespace-nowrap">收貨 {rec.receivedDate}</span>
                      </div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {shipperMap.get(rec.shipperId) ?? '未知貨主'}
                      </div>
                      <div className="text-sm text-slate-700">
                        {itemMap.get(rec.itemId) ?? '未知品項'}
                      </div>
                    </div>
                    <ShipmentStatusTag status={rec.status} />
                  </div>

                  {/* Quantity Summary Grid */}
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 text-center font-mono tabular-nums">
                    <div>
                      <div className="text-[11px] text-slate-500">原始收貨</div>
                      <div className="text-xs font-bold text-slate-900 mt-0.5">
                        {formatQuantityDisplay(summary.originalQuantity)} {rec.unit}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">累計出貨</div>
                      <div className="text-xs font-bold text-emerald-800 mt-0.5">
                        {formatQuantityDisplay(summary.totalShippedQuantity)} {rec.unit}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">剩餘可出</div>
                      <div
                        className={`text-xs font-bold mt-0.5 ${
                          summary.remainingQuantity > 0
                            ? 'text-amber-700'
                            : 'text-slate-400'
                        }`}
                      >
                        {formatQuantityDisplay(summary.remainingQuantity)} {rec.unit}
                      </div>
                    </div>
                  </div>

                  {/* Batch List */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>分批出貨明細</span>
                      <span className="font-mono tabular-nums">{summary.batchCount} 筆</span>
                    </div>
                    {batches.length === 0 ? (
                      <div className="text-xs text-slate-400 py-1">
                        {rec.status === 'pending'
                          ? '尚未確認收貨，暫不可新增出貨'
                          : '尚無出貨紀錄'}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {batches.map((batch, idx) => (
                          <div
                            key={batch.id}
                            className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-x-2 font-mono tabular-nums">
                                <span className="font-semibold text-emerald-900">
                                  第 {idx + 1} 批
                                </span>
                                <span className="text-slate-600">{batch.shipmentDate}</span>
                                <span className="font-semibold text-slate-900">
                                  {formatQuantityDisplay(batch.quantity)} {rec.unit}
                                </span>
                              </div>
                              {batch.notes && (
                                <div className="text-slate-600 break-words">
                                  備註：{batch.notes}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openEditShipmentModal(rec, batch)}
                                aria-label={`修改 ${rec.recordNo} 第 ${idx + 1} 批出貨紀錄`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md shrink-0 disabled:opacity-50"
                              >
                                <Pencil className="w-3 h-3" aria-hidden="true" />
                                <span>修改</span>
                              </button>
                              {canDeleteShipment && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    setDeleteTarget({
                                      record: rec,
                                      batch,
                                      batchIndex: idx + 1,
                                    })
                                  }
                                  aria-label={`刪除 ${rec.recordNo} 第 ${idx + 1} 批出貨紀錄`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-red-700 bg-red-50 border border-red-200 rounded-md shrink-0 disabled:opacity-50"
                                >
                                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                                  <span>
                                    {deletingShipmentId === batch.id ? '刪除中' : '刪除'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Mobile Actions */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/70">
                    {rec.status === 'pending' && (
                      <>
                        <span className="text-[11px] text-slate-400 mr-auto">
                          需先確認才可出貨
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleQuickStatusChange(rec.id, 'confirmed')}
                          className="px-3 py-1.5 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-lg disabled:opacity-50"
                        >
                          標記已確認
                        </button>
                      </>
                    )}

                    {rec.status !== 'pending' && (
                      <>
                        {rec.status === 'confirmed' && batches.length === 0 && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleQuickStatusChange(rec.id, 'pending')}
                            className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg disabled:opacity-50"
                          >
                            退回待確認
                          </button>
                        )}
                        {rec.status === 'shipped' && batches.length === 0 && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleQuickStatusChange(rec.id, 'confirmed')}
                            className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg disabled:opacity-50"
                          >
                            恢復已確認
                          </button>
                        )}
                        {allowAddShipment ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openCreateShipmentModal(rec)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-800 rounded-lg disabled:opacity-50"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>新增出貨</span>
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-emerald-800 py-1">
                            已全數出貨
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Create / Edit Shipment Batch Modal */}
      <Modal
        open={Boolean(activeModalRecord)}
        title={editingShipmentId ? '修改出貨紀錄' : '新增出貨'}
        subtitle={
          activeModalRecord
            ? editingShipmentId
              ? '更新此筆分批出貨內容，系統將重新計算累計數量並同步收貨單狀態'
              : '建立新的分批出貨紀錄，不會覆蓋既有出貨明細'
            : undefined
        }
        onClose={closeModal}
        maxWidthClass="max-w-lg"
      >
        {activeModalRecord && (
          <form onSubmit={handleConfirmShip} className="space-y-4" noValidate>
            {serverError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="leading-relaxed">{serverError}</span>
              </div>
            )}

            {/* Read-only Receiving & Quantity Reference */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="modal-record-no"
                    className="block text-[11px] font-medium text-slate-500 mb-0.5"
                  >
                    收貨識別碼
                  </label>
                  <input
                    id="modal-record-no"
                    type="text"
                    readOnly
                    value={activeModalRecord.recordNo}
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none"
                  />
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500 mb-0.5">貨主名稱</div>
                  <div className="px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white/70 border border-slate-200/80 rounded-md truncate">
                    {shipperMap.get(activeModalRecord.shipperId) ?? '未知貨主'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500 mb-0.5">蔬果品項</div>
                  <div className="px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white/70 border border-slate-200/80 rounded-md truncate">
                    {itemMap.get(activeModalRecord.itemId) ?? '未知品項'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/80 font-mono tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-500">原始收貨數量</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">
                    {formatQuantityDisplay(activeModalRecord.quantity)} {activeModalRecord.unit}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">
                    {editingShipmentId ? '累計已出貨（不含本筆）' : '累計已出貨數量'}
                  </div>
                  <div className="text-sm font-bold text-emerald-800 mt-0.5">
                    {formatQuantityDisplay(activeModalAllowance.otherShippedQuantity)}{' '}
                    {activeModalRecord.unit}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">剩餘可出貨數量</div>
                  <div
                    className={`text-sm font-bold mt-0.5 ${
                      activeModalAllowance.remainingAllowed > 0
                        ? 'text-amber-700'
                        : 'text-red-600'
                    }`}
                  >
                    {formatQuantityDisplay(activeModalAllowance.remainingAllowed)}{' '}
                    {activeModalRecord.unit}
                  </div>
                </div>
              </div>

              {editingShipmentId && activeModalEditingBatch && (
                <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/60">
                  正在修改原出貨紀錄（日期 {activeModalEditingBatch.shipmentDate}，原數量{' '}
                  {formatQuantityDisplay(activeModalEditingBatch.quantity)}{' '}
                  {activeModalRecord.unit}）
                </div>
              )}
              {refreshingModal && (
                <div className="text-[11px] text-emerald-700">
                  正在同步最新雲端出貨紀錄...
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="shipped-qty-input"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  本次出貨數量（{activeModalRecord.unit}）{' '}
                  <span className="text-red-600">*</span>
                </label>
                <input
                  id="shipped-qty-input"
                  type="number"
                  min="0.001"
                  step="any"
                  value={shippedQtyInput}
                  disabled={submitting}
                  onChange={(e) => {
                    setShippedQtyInput(e.target.value);
                    if (errors.quantity) setErrors((prev) => ({ ...prev, quantity: '' }));
                    if (serverError) setServerError(null);
                  }}
                  placeholder={`上限 ${formatQuantityDisplay(activeModalAllowance.remainingAllowed)}`}
                  className={`w-full px-3 py-2 text-sm rounded-lg border font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                    errors.quantity ? 'border-red-400' : 'border-slate-300'
                  }`}
                />
                {errors.quantity && (
                  <p className="mt-1 text-xs text-red-600">{errors.quantity}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="shipped-date-input"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  出貨日期 <span className="text-red-600">*</span>
                </label>
                <input
                  id="shipped-date-input"
                  type="date"
                  value={shippedDateInput}
                  disabled={submitting}
                  onChange={(e) => {
                    setShippedDateInput(e.target.value);
                    if (errors.shipmentDate)
                      setErrors((prev) => ({ ...prev, shipmentDate: '' }));
                    if (serverError) setServerError(null);
                  }}
                  className={`w-full px-3 py-2 text-sm rounded-lg border font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                    errors.shipmentDate ? 'border-red-400' : 'border-slate-300'
                  }`}
                />
                {errors.shipmentDate && (
                  <p className="mt-1 text-xs text-red-600">{errors.shipmentDate}</p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="shipped-notes-input"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                備註（選填）
              </label>
              <textarea
                id="shipped-notes-input"
                rows={3}
                value={shipNotesInput}
                disabled={submitting}
                onChange={(e) => setShipNotesInput(e.target.value)}
                placeholder="例如：第一車北農批發、車號或冷鏈配送說明"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
              <button
                type="button"
                disabled={submitting}
                onClick={closeModal}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={submitting || activeModalAllowance.remainingAllowed <= 0}
                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg disabled:opacity-60"
              >
                {submitting
                  ? '儲存中...'
                  : editingShipmentId
                  ? '更新出貨紀錄'
                  : '確認新增出貨'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Shipment Batch Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="刪除出貨紀錄確認"
        message={
          deleteTarget
            ? `確定要刪除以下出貨紀錄嗎？刪除後將無法復原，系統將由資料庫自動重新計算累計出貨與收貨單狀態。\n\n・所屬收貨紀錄：${deleteTarget.record.recordNo}（${shipperMap.get(deleteTarget.record.shipperId) ?? '未知貨主'}／${itemMap.get(deleteTarget.record.itemId) ?? '未知品項'}）\n・出貨批次：第 ${deleteTarget.batchIndex} 批\n・出貨日期：${deleteTarget.batch.shipmentDate}\n・批次數量：${formatQuantityDisplay(deleteTarget.batch.quantity)} ${deleteTarget.record.unit}`
            : ''
        }
        confirmLabel={deletingShipmentId ? '刪除中...' : '確認刪除'}
        tone="danger"
        busy={Boolean(deletingShipmentId)}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deletingShipmentId && setDeleteTarget(null)}
      />
    </div>
  );
}
