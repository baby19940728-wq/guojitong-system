import React, { useState } from 'react';
import {
  Apple,
  BarChart3,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Scale,
  ShieldCheck,
  Truck,
  Users,
  X,
} from 'lucide-react';
import type { AppUser, NavTab, PermissionAction } from '../types/domain';
import { hasPermission, ROLE_LABELS } from '../utils/logic';
import { BrandLogo, RoleTag } from './ui/CommonUI';

interface AppShellProps {
  activeTab: NavTab;
  currentUser: AppUser;
  onSelectTab: (tab: NavTab) => void;
  onQuickAddIntake: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

interface NavItem {
  key: NavTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  requiredPermission?: PermissionAction;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: '首頁儀表板', mobileLabel: '首頁', icon: LayoutDashboard },
  { key: 'receiving', label: '收貨管理', mobileLabel: '收貨', icon: ClipboardList },
  { key: 'shipping', label: '出貨管理', mobileLabel: '出貨', icon: Truck },
  { key: 'reports', label: '每日報表', mobileLabel: '報表', icon: BarChart3 },
  { key: 'shippers', label: '貨主管理', mobileLabel: '貨主', icon: Users },
  { key: 'items', label: '蔬果品項', mobileLabel: '品項', icon: Apple },
  {
    key: 'units',
    label: '單位管理',
    mobileLabel: '單位',
    icon: Scale,
    requiredPermission: 'manage_units',
  },
  {
    key: 'users',
    label: '權限管理',
    mobileLabel: '權限',
    icon: ShieldCheck,
    requiredPermission: 'manage_users',
  },
];

export function AppShell({
  activeTab,
  currentUser,
  onSelectTab,
  onQuickAddIntake,
  onLogout,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter(
    (item) =>
      !item.requiredPermission || hasPermission(currentUser.role, item.requiredPermission)
  );

  const activeItem =
    NAV_ITEMS.find((n) => n.key === activeTab) ?? NAV_ITEMS[0];

  // Primary 4 mobile bottom bar items
  const primaryMobileKeys: NavTab[] = ['dashboard', 'receiving', 'shipping', 'reports'];
  const primaryMobileItems = visibleNavItems.filter((i) =>
    primaryMobileKeys.includes(i.key)
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Left Sidebar (240px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-emerald-950 text-white border-r border-emerald-900">
        {/* Brand Header */}
        <div className="px-5 py-5 flex items-center gap-3 border-b border-white/10">
          <BrandLogo size="md" light />
          <div className="min-w-0">
            <div className="text-base font-bold tracking-tight text-white truncate">
              果集通
            </div>
            <div className="text-[11px] text-emerald-200/80 truncate">
              蔬果集貨智慧管理系統
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="主導覽選單">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectTab(item.key)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom User Profile & Demo Role Switch */}
        <div className="p-4 border-t border-white/10 space-y-3 bg-emerald-950">
          <div className="rounded-lg bg-white/5 border border-white/10 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-white truncate">
                {currentUser.displayName}
              </span>
              <span className="text-[11px] px-1.5 py-0.5 rounded bg-emerald-800 text-emerald-100 whitespace-nowrap">
                {currentUser.role === 'admin' ? 'Admin' : 'Staff'}
              </span>
            </div>
            <div className="text-xs text-emerald-200/75 mt-0.5 truncate">
              {currentUser.department}
            </div>
            <div className="text-[11px] font-mono text-emerald-200/60 mt-1 truncate">
              {currentUser.username}
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-emerald-100 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>登出系統</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top Bar (Desktop & Compact Mobile) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden flex items-center gap-2">
              <BrandLogo size="sm" />
              <span className="font-bold text-slate-900 text-sm whitespace-nowrap">
                果集通
              </span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500 truncate">
              <span className="hidden lg:inline text-slate-400">果集通</span>
              <span className="hidden lg:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-800 truncate">{activeItem.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500">
              <span>{currentUser.displayName}</span>
              <RoleTag role={currentUser.role} />
            </div>
            {activeTab !== 'dashboard' && activeTab !== 'receiving' && (
              <button
                type="button"
                onClick={onQuickAddIntake}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 lg:px-3.5 lg:py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>快速新增收貨</span>
              </button>
            )}
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Height ~60px < 15% mobile viewport) */}
      <nav
        aria-label="行動版底部導覽"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-15 bg-white border-t border-slate-200 grid grid-cols-5"
      >
        {primaryMobileItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onSelectTab(item.key);
                setMobileMenuOpen(false);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                isActive ? 'text-emerald-800 font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{item.mobileLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-label="開啟更多選單"
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
            mobileMenuOpen || ['shippers', 'items', 'units', 'users'].includes(activeTab)
              ? 'text-emerald-800 font-semibold'
              : 'text-slate-500'
          }`}
        >
          <Menu className="w-4 h-4" aria-hidden="true" />
          <span>更多</span>
        </button>
      </nav>

      {/* Mobile More Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/40 flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="更多功能選單"
        >
          <div className="bg-white rounded-t-2xl border-t border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900">{currentUser.displayName}</div>
                <div className="text-xs text-slate-500">
                  {ROLE_LABELS[currentUser.role]} · {currentUser.department}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="關閉選單"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {visibleNavItems
                .filter((item) => !primaryMobileKeys.includes(item.key))
                .map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        onSelectTab(item.key);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl border text-sm font-medium ${
                        isActive
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500 font-mono truncate">
                {currentUser.username}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLogout();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>登出系統</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
