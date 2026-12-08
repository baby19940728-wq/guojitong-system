import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapSupabaseAuthError,
  normalizeSupabaseUrl,
  parseProfileToAppUser,
  validateEmailLoginForm,
} from './authLogic';

test('normalizeSupabaseUrl strips accidental /rest/v1 suffix and trailing slashes', () => {
  assert.equal(
    normalizeSupabaseUrl('https://abc.supabase.co/rest/v1'),
    'https://abc.supabase.co'
  );
  assert.equal(
    normalizeSupabaseUrl('https://abc.supabase.co/rest/v1/'),
    'https://abc.supabase.co'
  );
  assert.equal(
    normalizeSupabaseUrl('https://abc.supabase.co/'),
    'https://abc.supabase.co'
  );
  assert.equal(
    normalizeSupabaseUrl('https://abc.supabase.co'),
    'https://abc.supabase.co'
  );
});

test('validateEmailLoginForm validates email and password format', () => {
  const emptyErr = validateEmailLoginForm('', '');
  assert.ok(emptyErr.email);
  assert.ok(emptyErr.password);

  const badEmail = validateEmailLoginForm('admin.chen', '123456');
  assert.ok(badEmail.email);
  assert.equal(badEmail.password, undefined);

  const shortPw = validateEmailLoginForm('admin@farm.tw', '123');
  assert.equal(shortPw.email, undefined);
  assert.ok(shortPw.password);

  const valid = validateEmailLoginForm('admin@farm.tw', 'secret123');
  assert.deepEqual(valid, {});
});

test('parseProfileToAppUser enforces database role and rejects missing/invalid profiles', () => {
  const missing = parseProfileToAppUser(null, { id: 'u-1', email: 'a@b.com' });
  assert.equal(missing.user, null);
  assert.ok(missing.error?.includes('public.profiles'));

  const invalidRole = parseProfileToAppUser(
    { id: 'u-1', role: 'guest' },
    { id: 'u-1', email: 'a@b.com' }
  );
  assert.equal(invalidRole.user, null);
  assert.ok(invalidRole.error?.includes('角色權限'));

  const inactiveUser = parseProfileToAppUser(
    { id: 'u-1', role: 'staff', is_active: false },
    { id: 'u-1', email: 'a@b.com' }
  );
  assert.equal(inactiveUser.user, null);
  assert.ok(inactiveUser.error?.includes('停用'));

  const adminUser = parseProfileToAppUser(
    { id: 'u-1', role: 'admin', full_name: '陳志豪', department: '總部管理' },
    { id: 'u-1', email: 'admin@farm.tw', last_sign_in_at: '2026-12-06T08:00:00Z' }
  );
  assert.equal(adminUser.user?.role, 'admin');
  assert.equal(adminUser.user?.displayName, '陳志豪');
  assert.equal(adminUser.user?.username, 'admin@farm.tw');

  const staffFallback = parseProfileToAppUser(
    { id: 'u-2', role: 'STAFF' },
    { id: 'u-2', email: 'staff.lin@farm.tw' }
  );
  assert.equal(staffFallback.user?.role, 'staff');
  assert.equal(staffFallback.user?.displayName, 'staff.lin');
});

test('mapSupabaseAuthError localizes common Supabase auth errors', () => {
  assert.ok(mapSupabaseAuthError('Invalid login credentials').includes('電子郵件或密碼錯誤'));
  assert.ok(mapSupabaseAuthError('Email not confirmed').includes('尚未完成驗證'));
  assert.ok(mapSupabaseAuthError('Failed to fetch').includes('無法連線'));
});
