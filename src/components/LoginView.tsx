import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { getSupabaseStatus } from '../lib/supabaseClient';
import { validateEmailLoginForm } from '../utils/authLogic';
import { BrandLogo } from './ui/CommonUI';

interface LoginViewProps {
  initialError?: string | null;
  onLogin: (email: string, password: string) => Promise<string | null>;
}

export function LoginView({ initialError = null, onLogin }: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const supabaseStatus = getSupabaseStatus();

  useEffect(() => {
    if (initialError) {
      setErrorMessage(initialError);
    }
  }, [initialError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errs = validateEmailLoginForm(email, password);
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setErrorMessage('請檢查電子郵件信箱與密碼格式是否正確。');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const authErr = await onLogin(email, password);
      if (authErr) {
        setErrorMessage(authErr);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="bg-emerald-950 text-white lg:w-[46%] p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, #22c55e 0%, transparent 45%), radial-gradient(circle at 85% 80%, #10b981 0%, transparent 40%)',
          }}
        />
        <div className="relative z-10 flex items-center gap-3.5">
          <BrandLogo size="lg" light />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">果集通</h1>
            <p className="text-sm text-emerald-200/90">蔬果集貨智慧管理系統</p>
          </div>
        </div>

        <div className="relative z-10 my-10 lg:my-0 max-w-md">
          <p className="text-xs font-medium tracking-wide text-emerald-300 mb-3">
            產地集貨 · 理貨出貨 · 營運日報
          </p>
          <h2 className="text-2xl lg:text-3xl font-bold leading-snug text-white [text-wrap:balance]">
            整合貨主進貨、分級驗收與批發出貨的專業農業營運系統
          </h2>
          <p className="mt-4 text-sm text-emerald-100/80 leading-relaxed">
            為集貨場與農產合作社設計的日常作業平台，支援行動端現場驗收登記與桌面端統計報表稽核。
          </p>

          <div className="mt-8 grid grid-cols-2 gap-4 pt-6 border-t border-white/15 text-xs text-emerald-100/85">
            <div>
              <div className="font-semibold text-white">雙角色權限控管</div>
              <div className="mt-1 text-emerald-200/75">依資料庫 profiles 角色分級授權</div>
            </div>
            <div>
              <div className="font-semibold text-white">Supabase 雲端驗證</div>
              <div className="mt-1 text-emerald-200/75">採用正式帳號驗證與持續登入工作階段</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-emerald-200/70">
          果集通商業營運平台 · 正式身分驗證介面
        </div>
      </div>

      {/* Right Login Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-slate-900">管理系統登入</h2>
            <p className="mt-1 text-sm text-slate-500">
              請使用您的系統註冊信箱與密碼登入果集通
            </p>
          </div>

          {!supabaseStatus.isConfigured ? (
            <div className="mb-5 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="leading-relaxed">
                <span className="font-semibold">尚未偵測到 Supabase 環境變數：</span>
                請先設定 <span className="font-mono">VITE_SUPABASE_URL</span> 與{' '}
                <span className="font-mono">VITE_SUPABASE_ANON_KEY</span> 後重新啟動，即可進行正式帳號登入。
              </div>
            </div>
          ) : (
            <div className="mb-5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="leading-relaxed">
                <span className="font-semibold">Supabase 身分驗證已連線：</span>
                登入後將自動驗證 <span className="font-mono">public.profiles</span> 角色權限並保存登入狀態。
              </div>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                電子郵件信箱
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="例如：admin@yourfarm.com"
                  disabled={isSubmitting}
                  className={`w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700 disabled:bg-slate-50 ${
                    fieldErrors.email ? 'border-red-400' : 'border-slate-300'
                  }`}
                />
              </div>
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                登入密碼
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="請輸入密碼"
                  disabled={isSubmitting}
                  className={`w-full pl-9 pr-10 py-2.5 text-sm rounded-lg border bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700 disabled:bg-slate-50 ${
                    fieldErrors.password ? 'border-red-400' : 'border-slate-300'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? '隱藏密碼' : '顯示密碼'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 rounded"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{isSubmitting ? '驗證登入中...' : '登入系統'}</span>
            </button>
          </form>

          <p className="mt-6 pt-5 border-t border-slate-200 text-xs text-slate-500 leading-relaxed">
            帳號與角色權限（Admin／Staff）由系統管理者於後台建立並受資料庫存取政策保護；若無法登入請聯繫集貨場管理員。
          </p>
        </div>
      </div>
    </div>
  );
}
