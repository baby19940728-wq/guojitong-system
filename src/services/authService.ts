import type { User } from '@supabase/supabase-js';
import type { AppUser } from '../types/domain';
import { getSupabaseClient, getSupabaseStatus, SUPABASE_TABLES } from '../lib/supabaseClient';
import {
  mapSupabaseAuthError,
  parseProfileToAppUser,
  type RawProfileRow,
} from '../utils/authLogic';

export interface AuthResult {
  user: AppUser | null;
  error?: string;
}

export async function fetchProfileForAuthUser(authUser: User): Promise<AuthResult> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      user: null,
      error: '尚未設定 Supabase 連線環境變數（VITE_SUPABASE_URL 與 VITE_SUPABASE_ANON_KEY）。',
    };
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.profiles)
    .select('id, full_name, role')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error) {
    return {
      user: null,
      error: `無法讀取使用者權限資料（profiles）：${error.message}`,
    };
  }

  return parseProfileToAppUser(data as RawProfileRow | null, {
    id: authUser.id,
    email: authUser.email,
    last_sign_in_at: authUser.last_sign_in_at,
  });
}

export async function signInWithEmailAndPassword(
  email: string,
  password: string
): Promise<AuthResult> {
  const status = getSupabaseStatus();
  const client = getSupabaseClient();

  if (!status.isConfigured || !client) {
    return {
      user: null,
      error:
        '尚未設定 Supabase 環境變數（VITE_SUPABASE_URL、VITE_SUPABASE_ANON_KEY），無法執行正式登入。',
    };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error || !data.user) {
    return {
      user: null,
      error: mapSupabaseAuthError(error?.message),
    };
  }

  const profileResult = await fetchProfileForAuthUser(data.user);
  if (!profileResult.user) {
    // 若無對應 profile 或 role 不符，立即登出以確保權限安全
    await client.auth.signOut();
    return {
      user: null,
      error: profileResult.error ?? '權限資料驗證失敗，已登出。',
    };
  }

  return profileResult;
}

export async function restoreSupabaseSession(): Promise<AuthResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { user: null };
  }

  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.access_token || !data.session?.user) {
    return { user: null };
  }

  const profileResult = await fetchProfileForAuthUser(data.session.user);
  if (!profileResult.user) {
    await client.auth.signOut();
    return profileResult;
  }

  return profileResult;
}

export async function signOutSupabase(): Promise<{ error?: string }> {
  const client = getSupabaseClient();
  if (!client) return {};
  const { error } = await client.auth.signOut();
  if (error) {
    return { error: `登出失敗：${error.message}` };
  }
  return {};
}
