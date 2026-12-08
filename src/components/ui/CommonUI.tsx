import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  PackageCheck,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import type { ShipmentStatus, ToastNotice, UserRole } from '../../types/domain';
import { ROLE_LABELS, STATUS_LABELS } from '../../utils/logic';

export function BrandLogo({
  size = 'md',
  light = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  light?: boolean;
}) {
  const dim = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-12 h-12' : 'w-10 h-10';
  return (
    <div
      className={`${dim} rounded-xl flex items-center justify-center shrink-0 ${
        light
          ? 'bg-white/15 border border-white/25 text-white'
          : 'bg-emerald-900 text-white shadow-xs'
      }`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="w-3/5 h-3/5" fill="none">
        <path
          d="M6 13.5L16 8L26 13.5V22.5L16 28L6 22.5V13.5Z"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M6 13.5L16 19L26 13.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M16 19V28"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M16 8C16 4.8 19.2 3 22 4C21.5 6.8 19 8.2 16 8Z"
          fill="#4ADE80"
          stroke="#4ADE80"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function ShipmentStatusTag({ status }: { status: ShipmentStatus }) {
  const styles: Record<ShipmentStatus, string> = {
    pending: 'bg-amber-50 text-amber-800 border-amber-200',
    confirmed: 'bg-sky-50 text-sky-800 border-sky-200',
    shipped: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  };

  const Icon =
    status === 'pending'
      ? Clock
      : status === 'confirmed'
      ? PackageCheck
      : Truck;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border whitespace-nowrap ${styles[status]}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{STATUS_LABELS[status]}</span>
    </span>
  );
}

export function ActiveStatusTag({
  active,
  activeLabel = '啟用中',
  inactiveLabel = '已停用',
}: {
  active: boolean;
  activeLabel?: string;
  inactiveLabel?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap ${
        active
          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
          : 'bg-slate-100 text-slate-600 border-slate-200'
      }`}
    >
      {active ? (
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
      ) : (
        <XCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
      )}
      <span>{active ? activeLabel : inactiveLabel}</span>
    </span>
  );
}

export function RoleTag({ role }: { role: UserRole }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap ${
        role === 'admin'
          ? 'bg-emerald-900 text-white border-emerald-900'
          : 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {ROLE_LABELS[role]}
    </span>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={`w-full ${maxWidthClass} bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col`}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200">
          <div>
            <h2 id="modal-title" className="text-base font-semibold text-slate-900">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉視窗"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = '確認執行',
  cancelLabel = '取消',
  tone = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;

  const confirmBtnClass =
    tone === 'danger'
      ? 'bg-red-600 hover:bg-red-700 text-white'
      : tone === 'warning'
      ? 'bg-amber-600 hover:bg-amber-700 text-white'
      : 'bg-emerald-800 hover:bg-emerald-900 text-white';

  return (
    <Modal open={open} title={title} onClose={busy ? () => {} : onCancel} maxWidthClass="max-w-md">
      <div className="flex items-start gap-3">
        <div
          className={`p-2 rounded-lg shrink-0 ${
            tone === 'danger'
              ? 'bg-red-50 text-red-600'
              : tone === 'warning'
              ? 'bg-amber-50 text-amber-600'
              : 'bg-emerald-50 text-emerald-700'
          }`}
        >
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        </div>
        <p className="text-sm text-slate-600 leading-relaxed pt-0.5 whitespace-pre-line">{message}</p>
      </div>
      <div className="flex items-center justify-end gap-2.5 mt-6">
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors disabled:opacity-60 ${confirmBtnClass}`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastNotice[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-16 lg:top-auto lg:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const style =
          toast.type === 'success'
            ? 'bg-emerald-900 text-white border-emerald-800'
            : toast.type === 'error'
            ? 'bg-red-700 text-white border-red-600'
            : 'bg-slate-800 text-white border-slate-700';
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border shadow-lg text-sm font-medium ${style}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" aria-hidden="true" />
              ) : toast.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
              ) : (
                <Info className="w-4 h-4 shrink-0 text-sky-300" aria-hidden="true" />
              )}
              <span className="break-words leading-snug">{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="關閉提示"
              className="p-1 rounded hover:bg-white/15 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
