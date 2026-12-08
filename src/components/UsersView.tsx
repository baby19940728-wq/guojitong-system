import React, { useState } from 'react';
import {
  Check,
  Database,
  Lock,
  RefreshCw,
  Shield,
  UserCog,
  X,
} from 'lucide-react';
import type { AppUser, UserRole } from '../types/domain';
import { getSupabaseStatus } from '../lib/supabaseClient';
import { RoleTag } from './ui/CommonUI';

interface UsersViewProps {
  users: AppUser[];
  currentUser: AppUser;
  onUpdateUserRole: (id: string, role: UserRole) => Promise<boolean>;
  onRefreshData: () => Promise<void>;
  onReturnDashboard: () => void;
}

const PERMISSION_MATRIX = [
  { label: '檢視首頁儀表板與營運趨勢', admin: true, staff: true },
  { label: '管理貨主資料（新增／編輯／停用／刪除）', admin: true, staff: false },
  { label: '管理蔬果品項（新增／編輯／停用／刪除）', admin: true, staff: false },
  { label: '管理計量單位（新增／編輯／停用，不可刪除）', admin: true, staff: false },
  { label: '登記收貨與修改收貨明細', admin: true, staff: true },
  { label: '刪除收貨紀錄', admin: true, staff: false },
  { label: '更新貨物確認與建立出貨紀錄', admin: true, staff: true },
  { label: '檢視並匯出每日營運報表', admin: true, staff: true },
  { label: '檢視權限目錄與系統角色控管', admin: true, staff: false },
];

export function UsersView({
  users,
  currentUser,
  onUpdateUserRole,
  onRefreshData,
  onReturnDashboard,
}: UsersViewProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const supabaseStatus = getSupabaseStatus();
  const isAdmin = currentUser.role === 'admin';

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl mx-auto text-center">
        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-4">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">權限不足（作業人員 Staff）</h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          目前登入身分為「{currentUser.displayName}（作業人員 Staff）」。作業人員可執行收貨登記、查詢紀錄與更新貨物狀態，無法檢視或修改系統使用者與權限設定。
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

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await onRefreshData();
    } finally {
      setRefreshing(false);
    }
  };

  const handleRoleChange = async (id: string, role: UserRole) => {
    if (updatingId) return;
    setUpdatingId(id);
    try {
      await onUpdateUserRole(id, role);
    } finally {
      setUpdatingId(null);
    }
  };

  const displayedUsers =
    users.length > 0
      ? users
      : [currentUser];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900">使用者及權限管理</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            依 Supabase Authentication 與資料庫 public.profiles 角色（Admin／Staff）搭配 RLS 政策控管操作權限
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{refreshing ? '同步中...' : '重新同步資料庫'}</span>
          </button>
        </div>
      </div>

      {/* Supabase Live Connection Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-emerald-50 text-emerald-800 shrink-0">
            <Database className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              後端資料庫與身分驗證串接狀態（Supabase）
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              已完成 <span className="font-mono">profiles</span>、<span className="font-mono">owners</span>、
              <span className="font-mono">products</span>、<span className="font-mono">units</span>、
              <span className="font-mono">receiving_records</span> 與{' '}
              <span className="font-mono">shipment_records</span> 六張資料表雲端連線，所有新增與異動皆受資料庫 RLS 政策保護。新使用者信箱帳號請於 Supabase Authentication 後台建立。
            </p>
          </div>
        </div>
        <span className="inline-flex items-center px-3 py-1 text-xs font-medium rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap self-start md:self-center">
          {supabaseStatus.isConfigured ? '雲端資料庫已連線' : '尚未設定環境變數'}
        </span>
      </div>

      {/* Role Cards & Permission Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2.5 mb-2">
              <Shield className="w-4 h-4 text-emerald-800" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900">管理者 Admin</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              具備集貨場全系統最高管理權限，可維護貨主名單、蔬果品項、收貨刪除與修改、出貨追蹤、日報表匯出及使用者角色檢視。
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2.5 mb-2">
              <UserCog className="w-4 h-4 text-slate-700" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900">作業人員 Staff</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              專注於第一線現場集貨作業，可檢視貨主與品項清單、進行收貨登記、修改明細與執行出貨確認；不可管理貨主／品項主檔或刪除單據。
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">角色功能權限對照表</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">功能權限項目</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap">管理者 Admin</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap">作業人員 Staff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {PERMISSION_MATRIX.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-slate-700 font-medium">{row.label}</td>
                    <td className="py-2.5 px-4 text-center">
                      {row.admin ? (
                        <Check className="w-4 h-4 text-emerald-700 mx-auto" aria-label="允許" />
                      ) : (
                        <X className="w-4 h-4 text-slate-300 mx-auto" aria-label="不允許" />
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      {row.staff ? (
                        <Check className="w-4 h-4 text-emerald-700 mx-auto" aria-label="允許" />
                      ) : (
                        <X className="w-4 h-4 text-slate-300 mx-auto" aria-label="不允許" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Profiles Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            系統使用者權限目錄（public.profiles）
          </h3>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            共 {displayedUsers.length} 位使用者
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">使用者 UUID / 信箱</th>
                <th className="py-3 px-4 whitespace-nowrap">顯示姓名（full_name）</th>
                <th className="py-3 px-4 whitespace-nowrap">資料庫角色（role）</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">角色變更</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {displayedUsers.map((u) => {
                const isSelf = u.id === currentUser.id;
                const displayIdentity = isSelf ? currentUser.username : u.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {displayIdentity}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {u.displayName}
                      {isSelf && (
                        <span className="ml-1.5 text-xs font-normal text-emerald-700">
                          （目前登入）
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <RoleTag role={u.role} />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <select
                        aria-label={`調整 ${u.displayName} 的角色`}
                        disabled={isSelf || updatingId === u.id}
                        value={u.role}
                        onChange={(e) =>
                          handleRoleChange(u.id, e.target.value as UserRole)
                        }
                        className="px-2.5 py-1 text-xs rounded border border-slate-200 bg-white text-slate-700 disabled:opacity-50"
                      >
                        <option value="admin">管理者 Admin</option>
                        <option value="staff">作業人員 Staff</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
