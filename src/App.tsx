import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import type {
  AppUser,
  NavTab,
  ProduceItem,
  Shipper,
  ToastNotice,
  UnitItem,
  UserRole,
} from './types/domain';
import {
  createEmptyWorkspaceState,
  createOwner,
  createProduct,
  createReceivingRecord,
  createUnit,
  deleteOwner,
  deleteProduct,
  deleteReceivingRecord,
  deleteShipmentRecord,
  fetchShipmentsForReceivingRecord,
  fetchWorkspaceData,
  recordOrUpdateShipment,
  updateOwner,
  updateProduct,
  updateProfileRole,
  updateReceivingRecord,
  updateReceivingStatusOnly,
  updateUnit,
  type WorkspaceStoreState,
} from './services/supabaseDataService';
import {
  fetchProfileForAuthUser,
  restoreSupabaseSession,
  signInWithEmailAndPassword,
  signOutSupabase,
} from './services/authService';
import { getSupabaseClient } from './lib/supabaseClient';
import { STATUS_LABELS, hasPermission } from './utils/logic';
import { sortUnits } from './utils/unitLogic';
import { buildLatestShipmentMap } from './utils/supabaseMappers';
import { LoginView } from './components/LoginView';
import { AppShell } from './components/AppShell';
import { DashboardView } from './components/DashboardView';
import { ShippersView } from './components/ShippersView';
import { ItemsView } from './components/ItemsView';
import { UnitsView } from './components/UnitsView';
import { ReceivingView } from './components/ReceivingView';
import { ShippingView } from './components/ShippingView';
import { ReportsView } from './components/ReportsView';
import { UsersView } from './components/UsersView';
import { BrandLogo, ToastStack } from './components/ui/CommonUI';

export default function App() {
  const [store, setStore] = useState<WorkspaceStoreState>(() => createEmptyWorkspaceState());
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState<boolean>(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [createIntakeTrigger, setCreateIntakeTrigger] = useState(0);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const currentUserRef = useRef<AppUser | null>(null);
  currentUserRef.current = currentUser;

  const manualLoginInFlightRef = useRef<boolean>(false);
  const authSeqRef = useRef<number>(0);
  const workspaceSeqRef = useRef<number>(0);
  const deferredSyncTimerRef = useRef<number | null>(null);

  const pushToast = useCallback(
    (type: ToastNotice['type'], message: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts([{ id, type, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadWorkspace = useCallback(async (role: UserRole, expectedUserId: string) => {
    const reqSeq = ++workspaceSeqRef.current;
    setWorkspaceLoading(true);
    setWorkspaceError(null);
    try {
      const data = await fetchWorkspaceData(role);
      if (
        reqSeq !== workspaceSeqRef.current ||
        currentUserRef.current?.id !== expectedUserId
      ) {
        return;
      }
      setStore(data);
    } catch (err) {
      if (
        reqSeq !== workspaceSeqRef.current ||
        currentUserRef.current?.id !== expectedUserId
      ) {
        return;
      }
      const msg = err instanceof Error ? err.message : '無法載入雲端資料庫資料';
      setWorkspaceError(msg);
    } finally {
      if (reqSeq === workspaceSeqRef.current) {
        setWorkspaceLoading(false);
      }
    }
  }, []);

  // Restore Supabase Auth session & listen to auth state changes without holding Auth Lock
  useEffect(() => {
    let active = true;
    const initSeq = ++authSeqRef.current;

    async function initSession() {
      try {
        const result = await restoreSupabaseSession();
        if (!active || initSeq !== authSeqRef.current) return;
        if (result.user) {
          setCurrentUser(result.user);
          setAuthError(null);
        } else {
          setCurrentUser(null);
          if (result.error) {
            setAuthError(result.error);
          }
        }
      } finally {
        if (active) {
          setAuthChecking(false);
        }
      }
    }

    void initSession();

    const client = getSupabaseClient();
    if (!client) {
      return () => {
        active = false;
      };
    }

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;

      // INITIAL_SESSION 由 initSession() 統一處理，避免初始載入重複查詢
      if (event === 'INITIAL_SESSION') {
        return;
      }

      if (event === 'SIGNED_OUT' || !session?.user || !session.access_token) {
        if (deferredSyncTimerRef.current !== null) {
          window.clearTimeout(deferredSyncTimerRef.current);
          deferredSyncTimerRef.current = null;
        }
        authSeqRef.current += 1;
        workspaceSeqRef.current += 1;
        setCurrentUser(null);
        setStore(createEmptyWorkspaceState());
        setWorkspaceError(null);
        setWorkspaceLoading(false);
        return;
      }

      if (event === 'SIGNED_IN') {
        // 若正在執行 handleLogin()，由 handleLogin() 統一讀取 profiles 並設定狀態，避免重複查詢
        if (manualLoginInFlightRef.current) {
          return;
        }
        // 若已是同一位已登入使用者，不重複觸發狀態重置
        if (currentUserRef.current?.id === session.user.id) {
          return;
        }
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        if (deferredSyncTimerRef.current !== null) {
          window.clearTimeout(deferredSyncTimerRef.current);
        }
        const eventUser = session.user;
        const scheduledSeq = ++authSeqRef.current;

        // 透過 setTimeout(..., 0) 脫離 GoTrue Auth Lock 後再查詢 public.profiles
        deferredSyncTimerRef.current = window.setTimeout(() => {
          deferredSyncTimerRef.current = null;
          void fetchProfileForAuthUser(eventUser).then((res) => {
            if (!active || scheduledSeq !== authSeqRef.current) return;
            if (res.user) {
              const prev = currentUserRef.current;
              const unchanged =
                prev &&
                prev.id === res.user.id &&
                prev.role === res.user.role &&
                prev.displayName === res.user.displayName &&
                prev.username === res.user.username;
              if (!unchanged) {
                setCurrentUser(res.user);
              }
              setAuthError(null);
            } else {
              workspaceSeqRef.current += 1;
              setCurrentUser(null);
              setStore(createEmptyWorkspaceState());
              if (res.error) setAuthError(res.error);
            }
          });
        }, 0);
      }
    });

    return () => {
      active = false;
      if (deferredSyncTimerRef.current !== null) {
        window.clearTimeout(deferredSyncTimerRef.current);
        deferredSyncTimerRef.current = null;
      }
      subscription.unsubscribe();
    };
  }, []);

  // Only load workspace after authChecking completes and an authenticated user is present
  useEffect(() => {
    if (authChecking) {
      return;
    }
    if (!currentUser) {
      workspaceSeqRef.current += 1;
      setStore(createEmptyWorkspaceState());
      setWorkspaceError(null);
      setWorkspaceLoading(false);
      return;
    }
    void loadWorkspace(currentUser.role, currentUser.id);
  }, [authChecking, currentUser?.id, currentUser?.role, loadWorkspace]);

  // Ensure staff user does not stay on admin-only tabs (users / units)
  useEffect(() => {
    if (!currentUser) return;
    if (activeTab === 'users' && !hasPermission(currentUser.role, 'manage_users')) {
      setActiveTab('dashboard');
    }
    if (activeTab === 'units' && !hasPermission(currentUser.role, 'manage_units')) {
      setActiveTab('dashboard');
    }
  }, [currentUser, activeTab]);

  const handleLogin = async (email: string, password: string): Promise<string | null> => {
    manualLoginInFlightRef.current = true;
    const loginSeq = ++authSeqRef.current;
    try {
      const res = await signInWithEmailAndPassword(email, password);
      if (!res.user) {
        return res.error ?? '登入失敗，請檢查輸入內容';
      }
      if (loginSeq !== authSeqRef.current) {
        // 若期間已有更新的 Auth 事件發生（例如登出），不以舊狀態覆蓋
        return null;
      }
      setAuthError(null);
      setCurrentUser(res.user);
      setActiveTab('dashboard');
      pushToast('success', `歡迎回來，${res.user.displayName}`);
      return null;
    } finally {
      manualLoginInFlightRef.current = false;
    }
  };

  const handleLogout = async () => {
    const res = await signOutSupabase();
    if (res.error) {
      pushToast('error', res.error);
      return;
    }
    authSeqRef.current += 1;
    workspaceSeqRef.current += 1;
    setCurrentUser(null);
    setStore(createEmptyWorkspaceState());
    setWorkspaceError(null);
    setWorkspaceLoading(false);
    setAuthError(null);
    setActiveTab('dashboard');
    pushToast('info', '已安全登出系統');
  };

  const handleQuickAddIntake = () => {
    setActiveTab('receiving');
    setCreateIntakeTrigger((n) => n + 1);
  };

  // ---------- Owners CRUD ----------
  const handleCreateShipper = async (
    payload: Omit<Shipper, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<boolean> => {
    try {
      const created = await createOwner(payload);
      setStore((prev) => ({ ...prev, shippers: [created, ...prev.shippers] }));
      pushToast('success', `已新增貨主「${created.name}」`);
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '新增貨主失敗');
      return false;
    }
  };

  const handleUpdateShipper = async (
    id: string,
    payload: Partial<Omit<Shipper, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<boolean> => {
    try {
      const updated = await updateOwner(id, payload);
      setStore((prev) => ({
        ...prev,
        shippers: prev.shippers.map((s) => (s.id === id ? updated : s)),
      }));
      pushToast('success', '貨主資料已更新');
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '更新貨主資料失敗');
      return false;
    }
  };

  const handleDeleteShipper = async (id: string): Promise<boolean> => {
    try {
      await deleteOwner(id);
      setStore((prev) => ({
        ...prev,
        shippers: prev.shippers.filter((s) => s.id !== id),
      }));
      pushToast('success', '貨主資料已刪除');
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '刪除貨主失敗');
      return false;
    }
  };

  // ---------- Products CRUD ----------
  const handleCreateItem = async (
    payload: Omit<ProduceItem, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<boolean> => {
    try {
      const created = await createProduct(payload);
      setStore((prev) => ({ ...prev, items: [created, ...prev.items] }));
      pushToast('success', `已新增品項「${created.name}」`);
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '新增蔬果品項失敗');
      return false;
    }
  };

  const handleUpdateItem = async (
    id: string,
    payload: Partial<Omit<ProduceItem, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<boolean> => {
    try {
      const updated = await updateProduct(id, payload);
      setStore((prev) => ({
        ...prev,
        items: prev.items.map((item) => (item.id === id ? updated : item)),
      }));
      pushToast('success', '蔬果品項已更新');
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '更新蔬果品項失敗');
      return false;
    }
  };

  const handleDeleteItem = async (id: string): Promise<boolean> => {
    try {
      await deleteProduct(id);
      setStore((prev) => ({
        ...prev,
        items: prev.items.filter((item) => item.id !== id),
      }));
      pushToast('success', '蔬果品項已刪除');
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '刪除蔬果品項失敗');
      return false;
    }
  };

  // ---------- Units CRUD (Admin Only) ----------
  const handleCreateUnit = async (
    payload: Omit<UnitItem, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<boolean> => {
    if (!currentUser || !hasPermission(currentUser.role, 'manage_units')) {
      pushToast('error', '目前帳號無權限新增計量單位');
      return false;
    }
    try {
      const created = await createUnit(payload);
      setStore((prev) => ({ ...prev, units: sortUnits([...prev.units, created]) }));
      pushToast('success', `已新增計量單位「${created.name}」`);
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '新增計量單位失敗');
      return false;
    }
  };

  const handleUpdateUnit = async (
    id: string,
    payload: Partial<Omit<UnitItem, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<boolean> => {
    if (!currentUser || !hasPermission(currentUser.role, 'manage_units')) {
      pushToast('error', '目前帳號無權限修改計量單位');
      return false;
    }
    try {
      const updated = await updateUnit(id, payload);
      setStore((prev) => ({
        ...prev,
        units: sortUnits(prev.units.map((u) => (u.id === id ? updated : u))),
      }));
      pushToast('success', '計量單位設定已更新');
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '更新計量單位失敗');
      return false;
    }
  };

  // ---------- Receiving Records CRUD ----------
  const handleCreateRecord = async (payload: {
    receivedDate: string;
    shipperId: string;
    itemId: string;
    quantity: number;
    unit: string;
    note: string;
  }): Promise<boolean> => {
    try {
      const created = await createReceivingRecord(payload);
      setStore((prev) => ({ ...prev, records: [created, ...prev.records] }));
      pushToast('success', '收貨紀錄已儲存至雲端資料庫');
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '新增收貨紀錄失敗');
      return false;
    }
  };

  const handleUpdateRecord = async (
    id: string,
    payload: {
      receivedDate: string;
      shipperId: string;
      itemId: string;
      quantity: number;
      unit: string;
      note: string;
    }
  ): Promise<boolean> => {
    try {
      const latestMap = buildLatestShipmentMap(store.shipments);
      const updated = await updateReceivingRecord(id, payload, latestMap.get(id) ?? null);
      setStore((prev) => ({
        ...prev,
        records: prev.records.map((rec) => (rec.id === id ? updated : rec)),
      }));
      pushToast('success', '收貨紀錄已更新');
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '修改收貨紀錄失敗');
      return false;
    }
  };

  const handleDeleteRecord = async (id: string): Promise<boolean> => {
    try {
      await deleteReceivingRecord(id);
      setStore((prev) => ({
        ...prev,
        records: prev.records.filter((rec) => rec.id !== id),
        shipments: prev.shipments.filter((s) => s.receivingRecordId !== id),
      }));
      pushToast('success', '收貨紀錄已刪除');
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '刪除收貨紀錄失敗');
      return false;
    }
  };

  // ---------- Shipment Records & Status ----------
  const handleUpdateStatusOnly = async (
    id: string,
    status: 'pending' | 'confirmed'
  ): Promise<boolean> => {
    try {
      const { record: updatedRecord, deletedShipmentIds } = await updateReceivingStatusOnly(
        id,
        status
      );
      setStore((prev) => ({
        ...prev,
        records: prev.records.map((rec) => (rec.id === id ? updatedRecord : rec)),
        shipments:
          deletedShipmentIds.length > 0
            ? prev.shipments.filter((s) => !deletedShipmentIds.includes(s.id))
            : prev.shipments,
      }));
      const label = status === 'pending' ? '待確認' : '已確認';
      pushToast('success', `貨物狀態已更新為「${label}」`);
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '更新貨物狀態失敗');
      return false;
    }
  };

  const handleRefreshRecordShipments = async (receivingRecordId: string): Promise<void> => {
    try {
      const freshBatches = await fetchShipmentsForReceivingRecord(receivingRecordId);
      const latestMap = buildLatestShipmentMap(freshBatches);
      const latest = latestMap.get(receivingRecordId) ?? null;
      setStore((prev) => ({
        ...prev,
        shipments: [
          ...prev.shipments.filter((s) => s.receivingRecordId !== receivingRecordId),
          ...freshBatches,
        ],
        records: prev.records.map((r) =>
          r.id === receivingRecordId
            ? {
                ...r,
                shippedDate: r.status === 'shipped' ? latest?.shipmentDate ?? null : null,
              }
            : r
        ),
      }));
    } catch {
      // 背景同步最新批次若失敗，不干擾主流程（實際送出仍會在後端服務重新驗證）
    }
  };

  const handleSaveShipment = async (payload: {
    receivingRecordId: string;
    quantity: number;
    shipmentDate: string;
    notes: string;
    existingShipmentId?: string | null;
  }): Promise<string | null> => {
    try {
      const { record, shipmentsForRecord } = await recordOrUpdateShipment(payload);
      setStore((prev) => ({
        ...prev,
        shipments: [
          ...prev.shipments.filter((s) => s.receivingRecordId !== payload.receivingRecordId),
          ...shipmentsForRecord,
        ],
        records: prev.records.map((r) => (r.id === record.id ? record : r)),
      }));
      const statusLabel = STATUS_LABELS[record.status];
      const actionText = payload.existingShipmentId
        ? '出貨紀錄已更新'
        : `已新增第 ${shipmentsForRecord.length} 筆出貨紀錄`;
      pushToast('success', `${actionText}，收貨單狀態同步為「${statusLabel}」`);
      return null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '儲存出貨紀錄失敗';
      void handleRefreshRecordShipments(payload.receivingRecordId);
      pushToast('error', msg);
      return msg;
    }
  };

  const handleDeleteShipment = async (
    shipmentId: string,
    receivingRecordId: string
  ): Promise<boolean> => {
    if (!currentUser || !hasPermission(currentUser.role, 'delete_shipment')) {
      pushToast('error', '目前帳號無權限刪除出貨紀錄');
      return false;
    }
    try {
      const { record, shipmentsForRecord } = await deleteShipmentRecord(
        shipmentId,
        receivingRecordId
      );
      setStore((prev) => ({
        ...prev,
        shipments: [
          ...prev.shipments.filter((s) => s.receivingRecordId !== receivingRecordId),
          ...shipmentsForRecord,
        ],
        records: prev.records.map((r) => (r.id === record.id ? record : r)),
      }));
      pushToast(
        'success',
        `已刪除出貨紀錄，收貨單狀態同步為「${STATUS_LABELS[record.status]}」`
      );
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '刪除出貨紀錄失敗';
      void handleRefreshRecordShipments(receivingRecordId);
      pushToast('error', msg);
      return false;
    }
  };

  // ---------- Profiles Role Update ----------
  const handleUpdateUserRole = async (id: string, role: UserRole): Promise<boolean> => {
    try {
      const updated = await updateProfileRole(id, role);
      setStore((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === id ? updated : u)),
      }));
      pushToast('success', '使用者角色權限已更新');
      return true;
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : '更新角色權限失敗');
      return false;
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <BrandLogo size="lg" />
        <div className="mt-4 flex items-center gap-2 text-sm font-medium text-slate-700">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-800" aria-hidden="true" />
          <span>正在驗證登入工作階段...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginView initialError={authError} onLogin={handleLogin} />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <AppShell
        activeTab={activeTab}
        currentUser={currentUser}
        onSelectTab={setActiveTab}
        onQuickAddIntake={handleQuickAddIntake}
        onLogout={handleLogout}
      >
        {workspaceError && (
          <div
            role="alert"
            className="mb-5 bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-sm text-red-800">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <div className="font-semibold">資料載入失敗</div>
                <div className="text-xs text-red-700 mt-1 whitespace-pre-line break-words leading-relaxed">
                  {workspaceError}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadWorkspace(currentUser.role, currentUser.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-800 bg-white border border-red-300 rounded-lg hover:bg-red-100 shrink-0 self-start sm:self-center"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>重新載入</span>
            </button>
          </div>
        )}

        {workspaceLoading &&
        store.shippers.length === 0 &&
        store.items.length === 0 &&
        store.records.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 flex flex-col items-center justify-center text-center">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-800 mb-3" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-700">正在同步雲端集貨資料...</p>
            <p className="text-xs text-slate-500 mt-1">
              正在讀取貨主、蔬果品項、收貨與出貨紀錄
            </p>
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <DashboardView
                records={store.records}
                shippers={store.shippers}
                items={store.items}
                onQuickAddIntake={handleQuickAddIntake}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'shippers' && (
              <ShippersView
                shippers={store.shippers}
                canManage={hasPermission(currentUser.role, 'manage_shippers')}
                onCreate={handleCreateShipper}
                onUpdate={handleUpdateShipper}
                onDelete={handleDeleteShipper}
              />
            )}

            {activeTab === 'items' && (
              <ItemsView
                items={store.items}
                units={store.units}
                canManage={hasPermission(currentUser.role, 'manage_items')}
                onCreate={handleCreateItem}
                onUpdate={handleUpdateItem}
                onDelete={handleDeleteItem}
              />
            )}

            {activeTab === 'units' && (
              <UnitsView
                units={store.units}
                items={store.items}
                records={store.records}
                canManage={hasPermission(currentUser.role, 'manage_units')}
                onCreate={handleCreateUnit}
                onUpdate={handleUpdateUnit}
                onReturnDashboard={() => setActiveTab('dashboard')}
              />
            )}

            {activeTab === 'receiving' && (
              <ReceivingView
                records={store.records}
                shippers={store.shippers}
                items={store.items}
                units={store.units}
                canDelete={hasPermission(currentUser.role, 'delete_intake')}
                openCreateTrigger={createIntakeTrigger}
                onCreate={handleCreateRecord}
                onUpdate={handleUpdateRecord}
                onDelete={handleDeleteRecord}
              />
            )}

            {activeTab === 'shipping' && (
              <ShippingView
                records={store.records}
                shipments={store.shipments}
                shippers={store.shippers}
                items={store.items}
                canDeleteShipment={hasPermission(currentUser.role, 'delete_shipment')}
                onUpdateStatusOnly={handleUpdateStatusOnly}
                onSaveShipment={handleSaveShipment}
                onDeleteShipment={handleDeleteShipment}
                onRefreshRecordShipments={handleRefreshRecordShipments}
              />
            )}

            {activeTab === 'reports' && (
              <ReportsView
                records={store.records}
                shippers={store.shippers}
                items={store.items}
                onNotify={(msg) => pushToast('success', msg)}
              />
            )}

            {activeTab === 'users' && (
              <UsersView
                users={store.users}
                currentUser={currentUser}
                onUpdateUserRole={handleUpdateUserRole}
                onRefreshData={() => loadWorkspace(currentUser.role, currentUser.id)}
                onReturnDashboard={() => setActiveTab('dashboard')}
              />
            )}
          </>
        )}
      </AppShell>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
