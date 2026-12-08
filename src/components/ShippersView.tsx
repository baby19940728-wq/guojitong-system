import React, { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Edit3, Plus, Search, Trash2, Users } from 'lucide-react';
import type { Shipper, ShipperStatus, ValidationErrors } from '../types/domain';
import { validateShipperForm } from '../utils/logic';
import { ActiveStatusTag, ConfirmDialog, Modal } from './ui/CommonUI';

interface ShippersViewProps {
  shippers: Shipper[];
  canManage: boolean;
  onCreate: (payload: Omit<Shipper, 'id' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  onUpdate: (
    id: string,
    payload: Partial<Omit<Shipper, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

export function ShippersView({
  shippers,
  canManage,
  onCreate,
  onUpdate,
  onDelete,
}: ShippersViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ShipperStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingShipper, setEditingShipper] = useState<Shipper | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<Shipper | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Shipper | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<ShipperStatus>('active');
  const [errors, setErrors] = useState<ValidationErrors>({});

  const filteredShippers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shippers.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q) ||
        s.note.toLowerCase().includes(q)
      );
    });
  }, [shippers, search, statusFilter]);

  const openCreateModal = () => {
    setEditingShipper(null);
    setName('');
    setPhone('');
    setAddress('');
    setNote('');
    setStatus('active');
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (shipper: Shipper) => {
    setEditingShipper(shipper);
    setName(shipper.name);
    setPhone(shipper.phone);
    setAddress(shipper.address);
    setNote(shipper.note);
    setStatus(shipper.status);
    setErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const errs = validateShipperForm({ name, phone, address });
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const payload = {
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim(),
      note: note.trim(),
      status,
    };

    setSubmitting(true);
    try {
      const ok = editingShipper
        ? await onUpdate(editingShipper.id, payload)
        : await onCreate(payload);
      if (ok) {
        setModalOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleConfirm = async () => {
    if (!confirmTarget || submitting) return;
    const nextStatus: ShipperStatus =
      confirmTarget.status === 'active' ? 'inactive' : 'active';
    setSubmitting(true);
    try {
      const ok = await onUpdate(confirmTarget.id, { status: nextStatus });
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
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">貨主管理</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              管理合作農戶、產銷班與果菜行聯絡資料與合作狀態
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
              <span>新增貨主</span>
            </button>
          )}
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜尋貨主姓名、聯絡電話、地址或備註..."
              aria-label="查詢貨主"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(
              [
                { key: 'all', label: '全部貨主' },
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

      {/* Data Display */}
      {filteredShippers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700">找不到符合條件的貨主資料</p>
          <p className="text-xs text-slate-500 mt-1">請調整搜尋關鍵字或狀態篩選</p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">貨主姓名</th>
                    <th className="py-3 px-4 whitespace-nowrap">聯絡電話</th>
                    <th className="py-3 px-4">地址</th>
                    <th className="py-3 px-4">備註</th>
                    <th className="py-3 px-4 whitespace-nowrap">建立日期</th>
                    <th className="py-3 px-4 whitespace-nowrap">狀態</th>
                    {canManage && (
                      <th className="py-3 px-4 text-right whitespace-nowrap">操作</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredShippers.map((shipper) => (
                    <tr
                      key={shipper.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        shipper.status === 'inactive' ? 'opacity-70 bg-slate-50/40' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {shipper.name}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {shipper.phone || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate" title={shipper.address}>
                        {shipper.address || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 max-w-xs truncate" title={shipper.note}>
                        {shipper.note || '—'}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {shipper.createdAt || '—'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <ActiveStatusTag active={shipper.status === 'active'} />
                      </td>
                      {canManage && (
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(shipper)}
                              aria-label={`編輯貨主 ${shipper.name}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>編輯</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmTarget(shipper)}
                              aria-label={`${shipper.status === 'active' ? '停用' : '啟用'}貨主 ${shipper.name}`}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                                shipper.status === 'active'
                                  ? 'text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100'
                                  : 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                              }`}
                            >
                              {shipper.status === 'active' ? (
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
                              onClick={() => setDeleteTarget(shipper)}
                              aria-label={`刪除貨主 ${shipper.name}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 transition-colors"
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

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filteredShippers.map((shipper) => (
              <div
                key={shipper.id}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{shipper.name}</div>
                    <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                      {shipper.phone || '未填電話'} · 建立於 {shipper.createdAt || '—'}
                    </div>
                  </div>
                  <ActiveStatusTag active={shipper.status === 'active'} />
                </div>
                <div className="text-xs text-slate-600">{shipper.address || '未填地址'}</div>
                {shipper.note && (
                  <div className="text-xs text-slate-500 bg-slate-50 rounded-md px-2.5 py-1.5">
                    備註：{shipper.note}
                  </div>
                )}
                {canManage && (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openEditModal(shipper)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                    >
                      編輯
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmTarget(shipper)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                        shipper.status === 'active'
                          ? 'text-amber-800 bg-amber-50 border-amber-200'
                          : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                      }`}
                    >
                      {shipper.status === 'active' ? '停用' : '啟用'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(shipper)}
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

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        title={editingShipper ? '編輯貨主資料' : '新增貨主'}
        subtitle="請填寫正確的聯絡方式與集貨地址"
        onClose={() => !submitting && setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4" noValidate>
          <div>
            <label htmlFor="shipper-name" className="block text-sm font-medium text-slate-700 mb-1">
              貨主姓名 / 行號名稱 <span className="text-red-600">*</span>
            </label>
            <input
              id="shipper-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
              placeholder="例如：西螺青果合作社"
              className={`w-full px-3 py-2 text-sm rounded-lg border focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                errors.name ? 'border-red-400' : 'border-slate-300'
              }`}
            />
            {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="shipper-phone" className="block text-sm font-medium text-slate-700 mb-1">
              聯絡電話 <span className="text-red-600">*</span>
            </label>
            <input
              id="shipper-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={submitting}
              placeholder="例如：0912-345-678 或 05-586-4210"
              className={`w-full px-3 py-2 text-sm rounded-lg border focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                errors.phone ? 'border-red-400' : 'border-slate-300'
              }`}
            />
            {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
          </div>

          <div>
            <label htmlFor="shipper-address" className="block text-sm font-medium text-slate-700 mb-1">
              聯絡地址 / 產地集貨點 <span className="text-red-600">*</span>
            </label>
            <input
              id="shipper-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              disabled={submitting}
              placeholder="例如：雲林縣西螺鎮延平路 218 號"
              className={`w-full px-3 py-2 text-sm rounded-lg border focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                errors.address ? 'border-red-400' : 'border-slate-300'
              }`}
            />
            {errors.address && <p className="mt-1 text-xs text-red-600">{errors.address}</p>}
          </div>

          <div>
            <label htmlFor="shipper-note" className="block text-sm font-medium text-slate-700 mb-1">
              備註說明
            </label>
            <textarea
              id="shipper-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={submitting}
              placeholder="例如：主要供應品項、固定配送時段或特殊包裝需求"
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
              {submitting ? '儲存中...' : '儲存貨主資料'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Deactivate / Reactivate Confirm */}
      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={confirmTarget?.status === 'active' ? '停用貨主確認' : '重新啟用貨主'}
        message={
          confirmTarget?.status === 'active'
            ? `確定要停用貨主「${confirmTarget?.name}」嗎？停用後新增收貨將無法選取該貨主，但歷史紀錄仍會完整保留。`
            : `確定要重新啟用貨主「${confirmTarget?.name}」嗎？`
        }
        confirmLabel={
          submitting
            ? '處理中...'
            : confirmTarget?.status === 'active'
            ? '確認停用'
            : '確認啟用'
        }
        tone={confirmTarget?.status === 'active' ? 'warning' : 'primary'}
        onConfirm={handleToggleConfirm}
        onCancel={() => !submitting && setConfirmTarget(null)}
      />

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="刪除貨主確認"
        message={`確定要永久刪除貨主「${deleteTarget?.name}」嗎？若此貨主已有收貨紀錄關聯，系統將拒絕刪除以保護歷史資料，建議改用「停用」功能。`}
        confirmLabel={submitting ? '刪除中...' : '確認刪除'}
        tone="danger"
        onConfirm={handleDeleteConfirm}
        onCancel={() => !submitting && setDeleteTarget(null)}
      />
    </div>
  );
}
