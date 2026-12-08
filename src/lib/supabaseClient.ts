import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { normalizeSupabaseUrl } from '../utils/authLogic';

/**
 * Supabase Client 初始化與設定檢查
 *
 * 僅使用前端公開環境變數（絕不可放入 service_role 或 Secret key）：
 * - VITE_SUPABASE_URL
 * - VITE_SUPABASE_ANON_KEY
 */

export interface SupabaseIntegrationStatus {
  isConfigured: boolean;
  mode: 'demo' | 'supabase';
  urlConfigured: boolean;
  anonKeyConfigured: boolean;
}

export const SUPABASE_TABLES = {
  profiles: 'profiles',
  owners: 'owners',
  products: 'products',
  units: 'units',
  receiving_records: 'receiving_records',
  shipment_records: 'shipment_records',
} as const;

function readEnvVars(): { url: string; anonKey: string } {
  const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : undefined;
  const rawUrl = typeof env?.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL : '';
  const url = normalizeSupabaseUrl(rawUrl);
  const anonKey =
    typeof env?.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';
  return { url, anonKey };
}

export function getSupabaseStatus(): SupabaseIntegrationStatus {
  const { url, anonKey } = readEnvVars();
  const urlConfigured = url.length > 0;
  const anonKeyConfigured = anonKey.length > 0;
  const isConfigured = urlConfigured && anonKeyConfigured;

  return {
    isConfigured,
    mode: isConfigured ? 'supabase' : 'demo',
    urlConfigured,
    anonKeyConfigured,
  };
}

let cachedClient: SupabaseClient | null | undefined;

export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient !== undefined) {
    return cachedClient;
  }

  const { url, anonKey } = readEnvVars();
  if (!url || !anonKey) {
    cachedClient = null;
    return null;
  }

  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return cachedClient;
}

export const supabase = getSupabaseClient();
