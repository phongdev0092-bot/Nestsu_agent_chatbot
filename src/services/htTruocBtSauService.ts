/**
 * htTruocBtSauService.ts — Nghiệp vụ gửi yêu cầu "HT Trước - BT Sau" (Hoàn tất trước Bảo Trì sau)
 *
 * Sheet đích: 1dXsWnon9myjDlcWM6BRLqDt_pxWBmTYFgb17k7R24vc (GID 1991119284)
 * Cột: ID | Tác Vụ | Email | MSNV | Account Inside | SHD | Nguyên Nhân | Hinh_anh_1 | Hinh_anh_2
 *
 * Lưu ý:
 * - ID được sinh tự động duy nhất phía Google Apps Script (ẩn khỏi UI, không trùng lặp).
 * - Tác Vụ luôn cố định "Hoàn tất trước Bảo Trì sau" (không thể sửa).
 * - Email / MSNV / Account Inside luôn lấy theo tài khoản đang đăng nhập.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { CONFIG } from '../config';
import { callAppsScriptJsonApi } from './sheetAuthService';

export type HtTruocBtSauCause =
  (typeof CONFIG.HT_TRUOC_BT_SAU_CAUSE_OPTIONS)[number];

export const HT_BT_CAUSE_RESCHEDULED: HtTruocBtSauCause = 'KHG hẹn lại';
export const HT_BT_CAUSE_UNREACHABLE: HtTruocBtSauCause =
  'KH liên hệ không được';

export const HT_BT_TASK_LABEL: string = CONFIG.HT_TRUOC_BT_SAU_TASK_NAME;

export const HT_BT_SHD_REGEX = /^[A-Z0-9][A-Z0-9._\-\/]{3,29}$/;
export const HT_BT_IMAGE_URI_REGEX =
  /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\r\n]+$/i;

export interface HtTruocBtSauFormInput {
  shd: string;
  cause: string;
  image1DataUri: string;
  image2DataUri: string;
}

export interface HtTruocBtSauValidationResult {
  ok: boolean;
  error?: string;
  normalizedShd: string;
  normalizedCause?: HtTruocBtSauCause;
}

export interface HtTruocBtSauSubmitParams {
  token: string;
  email: string;
  shd: string;
  cause: HtTruocBtSauCause;
  image1DataUri: string;
  image2DataUri: string;
}

export interface HtTruocBtSauSubmitResult {
  ok: boolean;
  id?: string;
  task?: string;
  shd?: string;
  cause?: string;
  image1Url?: string;
  image2Url?: string;
  msg?: string;
  expired?: boolean;
  forbidden?: boolean;
  needsCodeDeploy?: boolean;
}

export interface HtTruocBtSauHistoryEntry {
  id: string;
  shd: string;
  cause: string;
  task: string;
  submittedAt: string;
}

const RECENT_HISTORY_PREFIX = '@nextsu_ht_truoc_bt_sau_recent_v1_';
const MAX_RECENT_HISTORY = 10;

/**
 * Chuẩn hóa SHD: loại khoảng trắng thừa và tự động ghi hoa toàn bộ
 */
export function normalizeHtBtShd(raw: string): string {
  return String(raw || '')
    .replace(/\s+/g, '')
    .trim()
    .toUpperCase();
}

/**
 * Kiểm tra nguyên nhân có phải "KH liên hệ không được" hay không
 * (điều kiện hiển thị nút tải gợi ý tin nhắn chủ động ở mục Hinh_anh_2)
 */
export function isUnreachableCause(cause?: string | null): boolean {
  return String(cause || '').trim() === HT_BT_CAUSE_UNREACHABLE;
}

/**
 * Tạo nội dung tin nhắn gợi ý chủ động khi KH liên hệ không được,
 * tự động điền Họ và tên của user đang đăng nhập.
 */
export function buildCustomerUnreachableSms(fullName?: string | null): string {
  const cleanName =
    String(fullName || '')
      .replace(/\s+/g, ' ')
      .trim() || 'nhân viên kỹ thuật';
  return (
    `Chào anh chị em là ${cleanName} bên FPT Telecom. ` +
    'Em nhận thông tin wifi nhà anh/chị cần bảo trì. ' +
    'Tuy nhiên, liên hệ anh chị không được. ' +
    'Phiền anh chị gọi lại em hoặc tổng đài FPT Telecom. Em cảm ơn'
  );
}

/**
 * Kiểm tra đầy đủ dữ liệu đầu vào trước khi gửi lên Google Apps Script
 */
export function validateHtTruocBtSauForm(
  input: HtTruocBtSauFormInput
): HtTruocBtSauValidationResult {
  const normalizedShd = normalizeHtBtShd(input.shd);
  if (!normalizedShd) {
    return {
      ok: false,
      normalizedShd,
      error: 'Vui lòng nhập Số Hợp Đồng (SHD).',
    };
  }
  if (!HT_BT_SHD_REGEX.test(normalizedShd)) {
    return {
      ok: false,
      normalizedShd,
      error:
        'Số Hợp Đồng (SHD) không hợp lệ (tối thiểu 4 ký tự, viết liền không dấu, chỉ gồm chữ/số/.-/).',
    };
  }

  const trimmedCause = String(input.cause || '').trim();
  const matchedCause = CONFIG.HT_TRUOC_BT_SAU_CAUSE_OPTIONS.find(
    (opt) => opt === trimmedCause
  );
  if (!matchedCause) {
    return {
      ok: false,
      normalizedShd,
      error:
        'Vui lòng chọn Nguyên nhân ("KHG hẹn lại" hoặc "KH liên hệ không được").',
    };
  }

  const img1 = String(input.image1DataUri || '').trim();
  if (!img1 || !HT_BT_IMAGE_URI_REGEX.test(img1)) {
    return {
      ok: false,
      normalizedShd,
      normalizedCause: matchedCause,
      error: 'Vui lòng chụp hoặc tải lên Ảnh cuộc gọi KH (bắt buộc).',
    };
  }

  const img2 = String(input.image2DataUri || '').trim();
  if (!img2 || !HT_BT_IMAGE_URI_REGEX.test(img2)) {
    return {
      ok: false,
      normalizedShd,
      normalizedCause: matchedCause,
      error: 'Vui lòng chụp hoặc tải lên Ảnh tin nhắn cho KH (bắt buộc).',
    };
  }

  return {
    ok: true,
    normalizedShd,
    normalizedCause: matchedCause,
  };
}

/**
 * Gửi yêu cầu HT Trước - BT Sau lên Google Apps Script -> Sheet GID 1991119284
 */
export async function submitHtTruocBtSau(
  params: HtTruocBtSauSubmitParams
): Promise<HtTruocBtSauSubmitResult> {
  const validation = validateHtTruocBtSauForm({
    shd: params.shd,
    cause: params.cause,
    image1DataUri: params.image1DataUri,
    image2DataUri: params.image2DataUri,
  });

  if (!validation.ok || !validation.normalizedCause) {
    return { ok: false, msg: validation.error || 'Dữ liệu chưa hợp lệ.' };
  }

  const res = await callAppsScriptJsonApi<HtTruocBtSauSubmitResult>({
    action: 'htTruocBtSauSubmit',
    token: params.token,
    email: params.email,
    shd: validation.normalizedShd,
    cause: validation.normalizedCause,
    image1: params.image1DataUri,
    image2: params.image2DataUri,
  });

  if (!res) {
    return {
      ok: false,
      msg: 'Không thể kết nối máy chủ Google Apps Script. Vui lòng kiểm tra kết nối mạng và thử lại.',
    };
  }

  if (!res.ok) {
    const rawMsg = String(res.msg || '');
    if (/action không hợp lệ/i.test(rawMsg)) {
      return {
        ok: false,
        needsCodeDeploy: true,
        msg: 'Apps Script chưa cập nhật phiên bản mới hỗ trợ HT Trước - BT Sau. Vui lòng dán backend/Code.gs vào Apps Script và chọn Deploy -> Manage deployments -> New version.',
      };
    }
    return {
      ok: false,
      expired: res.expired,
      forbidden: res.forbidden,
      msg: rawMsg || 'Gửi yêu cầu HT Trước - BT Sau thất bại.',
    };
  }

  return {
    ok: true,
    id: res.id ? String(res.id) : '',
    task: res.task || HT_BT_TASK_LABEL,
    shd: res.shd || validation.normalizedShd,
    cause: res.cause || validation.normalizedCause,
    image1Url: res.image1Url,
    image2Url: res.image2Url,
  };
}

function getHistoryStorageKey(email: string): string {
  const clean = String(email || 'unknown')
    .trim()
    .toLowerCase();
  return `${RECENT_HISTORY_PREFIX}${clean}`;
}

export async function loadHtBtRecentHistory(
  email: string
): Promise<HtTruocBtSauHistoryEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(getHistoryStorageKey(email));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_RECENT_HISTORY);
  } catch {
    return [];
  }
}

export async function appendHtBtRecentHistory(
  email: string,
  entry: HtTruocBtSauHistoryEntry
): Promise<HtTruocBtSauHistoryEntry[]> {
  const existing = await loadHtBtRecentHistory(email);
  const next = [entry, ...existing.filter((x) => x.id !== entry.id)].slice(
    0,
    MAX_RECENT_HISTORY
  );
  try {
    await AsyncStorage.setItem(getHistoryStorageKey(email), JSON.stringify(next));
  } catch {
    // ignore local cache write failures
  }
  return next;
}
