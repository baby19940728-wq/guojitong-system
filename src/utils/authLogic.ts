import type { AppUser, UserRole, ValidationErrors } from '../types/domain';

export function normalizeSupabaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/\/+(rest|auth|storage|realtime)\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

export function validateEmailLoginForm(email: string, password: string): ValidationErrors {
  const errors: ValidationErrors = {};
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    errors.email = '請輸入登入電子郵件信箱';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.email = '請輸入有效的電子郵件格式（例如：user@example.com）';
  }

  if (!password) {
    errors.password = '請輸入登入密碼';
  } else if (password.length < 6) {
    errors.password = '密碼長度至少需 6 個字元';
  }

  return errors;
}

export interface RawProfileRow {
  id?: unknown;
  role?: unknown;
  full_name?: unknown;
  display_name?: unknown;
  name?: unknown;
  department?: unknown;
  email?: unknown;
  status?: unknown;
  is_active?: unknown;
  updated_at?: unknown;
}

export function parseProfileToAppUser(
  row: RawProfileRow | null | undefined,
  authUser: { id: string; email?: string | null; last_sign_in_at?: string | null }
): { user: AppUser | null; error?: string } {
  if (!row) {
    return {
      user: null,
      error: '找不到對應的使用者權限檔案（public.profiles），請聯繫系統管理者確認帳號設定。',
    };
  }

  const normalizedRole =
    typeof row.role === 'string' ? row.role.trim().toLowerCase() : '';
  if (normalizedRole !== 'admin' && normalizedRole !== 'staff') {
    return {
      user: null,
      error: '此帳號尚未指派有效角色權限（admin / staff），無法登入系統。',
    };
  }

  if (row.is_active === false || row.status === 'inactive') {
    return {
      user: null,
      error: '此帳號目前已停用，請聯繫系統管理者。',
    };
  }

  const email =
    (typeof row.email === 'string' && row.email.trim()) ||
    authUser.email ||
    '';

  const displayNameCandidate =
    (typeof row.full_name === 'string' && row.full_name.trim()) ||
    (typeof row.display_name === 'string' && row.display_name.trim()) ||
    (typeof row.name === 'string' && row.name.trim()) ||
    (email ? email.split('@')[0] : '') ||
    '已驗證使用者';

  const department =
    (typeof row.department === 'string' && row.department.trim()) ||
    (normalizedRole === 'admin' ? '管理者權限群組' : '集貨作業人員');

  const lastLoginAt = authUser.last_sign_in_at
    ? authUser.last_sign_in_at.slice(0, 16).replace('T', ' ')
    : '本次登入';

  return {
    user: {
      id: authUser.id,
      username: email || authUser.id,
      displayName: displayNameCandidate,
      role: normalizedRole as UserRole,
      department,
      status: 'active',
      lastLoginAt,
    },
  };
}

export function mapSupabaseAuthError(rawMessage: string | undefined): string {
  const msg = (rawMessage ?? '').toLowerCase();
  if (!msg) return '登入失敗，請稍後再試。';
  if (msg.includes('invalid login credentials')) {
    return '電子郵件或密碼錯誤，請重新確認後再試。';
  }
  if (msg.includes('email not confirmed')) {
    return '此電子郵件尚未完成驗證，請先至信箱點擊驗證連結。';
  }
  if (msg.includes('too many requests') || msg.includes('rate limit')) {
    return '登入嘗試次數過多，請稍候片刻再試。';
  }
  if (msg.includes('network') || msg.includes('failed to fetch')) {
    return '無法連線至驗證伺服器，請檢查網路或 Supabase 設定。';
  }
  if (msg.includes('user banned') || msg.includes('user is disabled')) {
    return '此帳號已被停用，請聯繫系統管理者。';
  }
  return `登入驗證失敗：${rawMessage}`;
}
