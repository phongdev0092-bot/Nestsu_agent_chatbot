/**
 * platformAuthService.ts — Lớp xác thực dùng chung với nền tảng NextSu Ai HCM-DNI (`/api/auth/*`).
 *
 * Bảo mật:
 * - Trên Native (Android / iOS): lưu duy nhất JWT Bearer trong `expo-secure-store` (Keychain / EncryptedSharedPreferences),
 *   gắn header `X-Client-Type: mobile` + `Authorization: Bearer <token>`.
 * - Trên Web (cùng Origin qua Vercel): dùng `credentials: 'include'` với cookie `HttpOnly` `mybae_session`,
 *   KHÔNG yêu cầu và KHÔNG lưu token trên trình duyệt.
 * - TUYỆT ĐỐI không lưu mật khẩu người dùng ở bất kỳ đâu trên thiết bị và không ghi mật khẩu/OTP/token ra log.
 * - Khi khởi động bản mới: tự động quét và xóa sạch các khóa phiên/mật khẩu plaintext cũ trong `AsyncStorage`.
 */

import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { CONFIG } from '../config';
import { EmployeeProfile, fetchFullEmployeeProfile } from './sheetAuthService';

const SECURE_BEARER_TOKEN_KEY = 'nextsu_platform_bearer_jwt_v1';
const LEGACY_CLEANUP_DONE_KEY = '@nextsu_legacy_plaintext_purged_v2';
const LEGACY_SESSION_KEY = '@nextsu_ai_session_v2';
const LEGACY_LAST_ACTIVE_KEY = '@nextsu_ai_last_active_at';
const LEGACY_PASS_PREFIX = '@nextsu_ai_user_pass_';

export interface PlatformUser {
  email: string;
  name: string;
  branch: string;
  role: 'Admin' | 'User';
}

export interface ApiCallResult<T = any> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  retryAfterSec?: number;
}

export interface ForceUpdateInfo {
  required: boolean;
  minVersion: string;
  latestVersion: string;
  updateUrl: string;
  messageVi: string;
  messageEn: string;
}

type UnauthorizedListener = () => void;
let _onUnauthorizedListener: UnauthorizedListener | null = null;

export function setOnUnauthorizedListener(fn: UnauthorizedListener | null): void {
  _onUnauthorizedListener = fn;
}

function getDevMetroOrigin(): string {
  try {
    const isDev =
      typeof __DEV__ !== 'undefined' ? Boolean(__DEV__) : process.env?.NODE_ENV !== 'production';
    if (!isDev) return '';
    const scriptUrl = (NativeModules as any)?.SourceCode?.scriptURL;
    if (typeof scriptUrl === 'string') {
      const match = scriptUrl.match(/^(https?:\/\/[^/]+)/i);
      if (match) return match[1];
    }
  } catch {}
  return '';
}

function getApiBaseUrl(): string {
  const raw = (CONFIG.PLATFORM_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (Platform.OS === 'web') {
    // Trên Web luôn gọi đường dẫn tương đối Same-Origin `/api/...`
    // (Local chạy qua Metro Middleware / Proxy; Production chạy qua cùng domain Vercel)
    return '';
  }
  return raw || getDevMetroOrigin();
}

function buildApiUrl(path: string): string {
  const base = getApiBaseUrl();
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${cleanPath}`;
}

/**
 * Xóa triệt để toàn bộ khóa lưu mật khẩu plaintext và phiên cũ từ phiên bản v1.x
 */
export async function purgeLegacyPlaintextAuth(): Promise<void> {
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const keysToRemove = allKeys.filter(
      (k) =>
        k === LEGACY_SESSION_KEY ||
        k === LEGACY_LAST_ACTIVE_KEY ||
        k.startsWith(LEGACY_PASS_PREFIX)
    );
    if (keysToRemove.length > 0) {
      await AsyncStorage.multiRemove(keysToRemove);
    }
    await AsyncStorage.setItem(LEGACY_CLEANUP_DONE_KEY, '1');
  } catch {
    // Bỏ qua lỗi đọc đĩa cục bộ, không chặn luồng khởi động
  }
}

export async function getStoredBearerToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    return await SecureStore.getItemAsync(SECURE_BEARER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function saveBearerToken(token: string | undefined | null): Promise<void> {
  if (Platform.OS === 'web' || !token) {
    return;
  }
  try {
    await SecureStore.setItemAsync(SECURE_BEARER_TOKEN_KEY, token, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  } catch {
    // Không ghi nội dung token ra log
  }
}

export async function clearStoredAuth(): Promise<void> {
  if (Platform.OS !== 'web') {
    try {
      await SecureStore.deleteItemAsync(SECURE_BEARER_TOKEN_KEY);
    } catch {}
  }
}

function parseRetryAfterSeconds(res: Response, bodyError?: string): number | undefined {
  const hdr = res.headers.get('Retry-After');
  if (hdr) {
    const parsed = parseInt(hdr, 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  if (res.status === 429 && bodyError) {
    const matchMin = bodyError.match(/(\d+)\s*(?:phút|minute)/i);
    if (matchMin) {
      return parseInt(matchMin[1], 10) * 60;
    }
    return 300;
  }
  return undefined;
}

/**
 * Hàm gọi API trung tâm tới Backend Nền tảng:
 * - Tự động đính kèm `Authorization: Bearer` trên Native hoặc `credentials: 'include'` trên Web.
 * - Tự động kích hoạt đăng xuất về màn hình Login khi gặp `401` trên các route cần xác thực.
 */
export async function platformRequest<T = any>(
  path: string,
  options: {
    method?: 'GET' | 'POST';
    body?: Record<string, any>;
    isPublicAuthRoute?: boolean;
    signal?: AbortSignal;
  } = {}
): Promise<ApiCallResult<T>> {
  const method = options.method || 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const isNative = Platform.OS !== 'web';
  if (isNative) {
    headers['X-Client-Type'] = 'mobile';
    const bearer = await getStoredBearerToken();
    if (bearer) {
      headers['Authorization'] = `Bearer ${bearer}`;
    }
  }

  try {
    const res = await fetch(buildApiUrl(path), {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: isNative ? 'omit' : 'include',
      signal: options.signal,
    });

    let json: any = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }

    if (res.status === 401 && !options.isPublicAuthRoute) {
      await clearStoredAuth();
      if (_onUnauthorizedListener) {
        _onUnauthorizedListener();
      }
    }

    const errStr = json?.error || json?.msg || undefined;
    return {
      ok: res.ok,
      status: res.status,
      data: json as T,
      error: errStr,
      retryAfterSec: res.status === 429 ? parseRetryAfterSeconds(res, errStr) : undefined,
    };
  } catch {
    return {
      ok: false,
      status: 0,
    };
  }
}

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Kiểm tra phiên bản tối thiểu từ `GET /api/app/version` (ép cập nhật đối với APK cũ)
 */
export async function checkAppVersionGate(): Promise<ForceUpdateInfo | null> {
  if (Platform.OS === 'web') {
    return null;
  }
  const res = await platformRequest<{
    success?: boolean;
    min_version?: string;
    min_version_code?: number;
    latest_version?: string;
    update_url?: string;
    message_vi?: string;
    message_en?: string;
  }>('/api/app/version', { method: 'GET', isPublicAuthRoute: true });

  if (!res.ok || !res.data?.success) {
    return null;
  }

  const minCode = Number(res.data.min_version_code || 0);
  const minVer = String(res.data.min_version || '2.0.0');
  const outdatedByCode = minCode > 0 && CONFIG.APP_VERSION_CODE < minCode;
  const outdatedBySemver = compareSemver(CONFIG.APP_VERSION, minVer) < 0;

  if (outdatedByCode || outdatedBySemver) {
    return {
      required: true,
      minVersion: minVer,
      latestVersion: String(res.data.latest_version || minVer),
      updateUrl: String(res.data.update_url || ''),
      messageVi: String(res.data.message_vi || ''),
      messageEn: String(res.data.message_en || ''),
    };
  }
  return null;
}

/**
 * Chuyển `PlatformUser` đã xác thực từ Backend thành `EmployeeProfile` cho toàn bộ màn hình nghiệp vụ,
 * giữ nguyên email và role chuẩn từ phiên xác thực phía server.
 */
export async function hydrateEmployeeProfileFromPlatformUser(
  user: PlatformUser
): Promise<EmployeeProfile> {
  const normalizedRole: 'Admin' | 'User' = user.role === 'Admin' ? 'Admin' : 'User';
  const baseProfile: EmployeeProfile = {
    row: 0,
    email: user.email.trim().toLowerCase(),
    region: user.branch || 'SG01',
    partner: '',
    block: '',
    name: user.name || user.email.split('@')[0],
    code: '',
    inside: '',
    phone: '',
    status: 'Active',
    title: '',
    area: '',
    avatar: '',
    role: normalizedRole,
  };

  try {
    const full = await fetchFullEmployeeProfile(baseProfile.email);
    if (full) {
      return {
        ...baseProfile,
        partner: full.partner || '',
        block: full.block || '',
        name: user.name || full.name || baseProfile.name,
        code: full.code || '',
        inside: full.inside || '',
        phone: full.phone || '',
        status: full.status || 'Active',
        title: full.title !== undefined ? full.title : baseProfile.title,
        area: full.area || '',
        avatar: full.avatar || '',
        // Tuyệt đối giữ nguyên email và role do Backend xác thực
        email: baseProfile.email,
        role: normalizedRole,
      };
    }
  } catch {}

  return baseProfile;
}

export async function apiPlatformCheckEmail(email: string) {
  return platformRequest<{ success: boolean; status?: string; error?: string }>(
    '/api/auth/check_email',
    {
      method: 'POST',
      body: { email: email.trim().toLowerCase() },
      isPublicAuthRoute: true,
    }
  );
}

export async function apiPlatformRequestOtp(email: string) {
  return platformRequest<{ success: boolean; message?: string; error?: string }>(
    '/api/auth/request_otp',
    {
      method: 'POST',
      body: { email: email.trim().toLowerCase() },
      isPublicAuthRoute: true,
    }
  );
}

export async function apiPlatformLogin(
  email: string,
  password: string,
  remember: boolean
) {
  const isNative = Platform.OS !== 'web';
  const res = await platformRequest<{
    success: boolean;
    user?: PlatformUser;
    token?: string;
    error?: string;
  }>('/api/auth/login', {
    method: 'POST',
    body: isNative
      ? { email: email.trim().toLowerCase(), password, remember, want_token: true }
      : { email: email.trim().toLowerCase(), password, remember },
    isPublicAuthRoute: true,
  });

  if (res.ok && res.data?.success && res.data.token) {
    await saveBearerToken(res.data.token);
  }
  return res;
}

export async function apiPlatformSetupPassword(
  email: string,
  otp: string,
  password: string,
  remember: boolean
) {
  const isNative = Platform.OS !== 'web';
  const res = await platformRequest<{
    success: boolean;
    user?: PlatformUser;
    token?: string;
    error?: string;
  }>('/api/auth/setup_password', {
    method: 'POST',
    body: isNative
      ? { email: email.trim().toLowerCase(), otp: otp.trim(), password, remember, want_token: true }
      : { email: email.trim().toLowerCase(), otp: otp.trim(), password, remember },
    isPublicAuthRoute: true,
  });

  if (res.ok && res.data?.success && res.data.token) {
    await saveBearerToken(res.data.token);
  }
  return res;
}

export async function apiPlatformChangePassword(
  currentPassword: string,
  newPassword: string
) {
  const isNative = Platform.OS !== 'web';
  const res = await platformRequest<{
    success: boolean;
    message?: string;
    token?: string;
    error?: string;
  }>('/api/auth/change_password', {
    method: 'POST',
    body: isNative
      ? { current_password: currentPassword, new_password: newPassword, want_token: true }
      : { current_password: currentPassword, new_password: newPassword },
    // Tránh tự xóa phiên khi chỉ nhập sai mật khẩu hiện tại (401)
    isPublicAuthRoute: true,
  });

  if (res.ok && res.data?.success && res.data.token) {
    await saveBearerToken(res.data.token);
  }
  return res;
}

export async function apiPlatformCheckMe(signal?: AbortSignal): Promise<PlatformUser | null> {
  if (Platform.OS !== 'web') {
    const tok = await getStoredBearerToken();
    if (!tok) return null;
  }

  const res = await platformRequest<{
    authenticated?: boolean;
    user?: PlatformUser | null;
  }>('/api/auth/me', {
    method: 'GET',
    isPublicAuthRoute: true,
    signal,
  });

  if (res.ok && res.data?.authenticated && res.data.user) {
    return res.data.user;
  }
  if (res.status === 401) {
    await clearStoredAuth();
  }
  return null;
}

export async function apiPlatformRefreshIfNeeded(): Promise<PlatformUser | null> {
  if (Platform.OS === 'web') {
    // Trên Web cookie tự gia hạn trượt thông qua `/api/auth/me`
    return apiPlatformCheckMe();
  }
  const tok = await getStoredBearerToken();
  if (!tok) return null;

  const res = await platformRequest<{
    success?: boolean;
    renewed?: boolean;
    token?: string;
    user?: PlatformUser;
  }>('/api/auth/refresh', {
    method: 'POST',
    signal: undefined,
  });

  if (res.ok && res.data?.success && res.data.user) {
    if (res.data.renewed && res.data.token) {
      await saveBearerToken(res.data.token);
    }
    return res.data.user;
  }
  return null;
}

export async function apiPlatformLogout(): Promise<void> {
  try {
    await platformRequest('/api/auth/logout', {
      method: 'POST',
      isPublicAuthRoute: true,
    });
  } finally {
    await clearStoredAuth();
  }
}
