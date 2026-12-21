import { Platform } from 'react-native';
import { CONFIG } from '../config';
import { callAppsScriptJsonApi, EmployeeProfile } from './sheetAuthService';
import { platformRequest } from './platformAuthService';

export interface NestsuHealthStatus {
  online: boolean;
  mode: 'local' | 'sheet';
  workerId?: string;
  pendingCount?: number;
}

export interface NestsuResultField {
  label: string;
  value: string;
  highlight?: boolean;
  tone?: 'default' | 'pass' | 'fail' | 'muted';
}

export interface NestsuResultCard {
  title: string;
  subtitle?: string;
  /** Mỗi phần tử là 1 khối (1 hợp đồng hoặc 1 nhóm chỉ số KPIs); trong khối là các cặp nhãn/giá trị */
  sections: NestsuResultField[][];
  /** Tiêu đề tùy chọn cho từng khối tương ứng trong `sections` */
  sectionTitles?: (string | undefined)[];
}

export interface NestsuMenuAction {
  id: string;
  icon: string;
  label: string;
  desc?: string;
  actionKey: string;
  accentBg?: string;
  accentBorder?: string;
  accentText?: string;
}

export interface NestsuMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  timestamp: string;
  tag?: string;
  card?: NestsuResultCard;
  /** Câu thoại gợi ý nối tiếp hiển thị ngay dưới thẻ kết quả (để NestSu tiếp tục câu chuyện) */
  followUpText?: string;
  isError?: boolean;
  actions?: NestsuMenuAction[];
  actionLayout?: 'grid' | 'list';
}

export type NestsuKpiScope = 'self' | 'team' | 'staff';

export type NestsuKpiDetailType = 'late' | 'cll30n' | 'both';

export type NestsuKpiAccessLevel = 'admin' | 'team_lead' | 'self';

export type NestsuPendingIntent =
  | { type: 'kpi_month'; scope: NestsuKpiScope; target?: string }
  | { type: 'kpi_staff_query'; month: string }
  | {
      type: 'kpi_followup';
      month: string;
      scope: NestsuKpiScope;
      target?: string;
      label?: string;
      offered: 'both' | 'late' | 'cll30n' | 'none';
      lateCount: number;
      cllCount: number;
    }
  | { type: 'billing_shd' }
  | { type: 'shd_followup'; shd: string }
  | { type: 'au_shd' }
  | { type: 'au_shd_followup'; shd: string }
  | { type: 'au_summary_followup'; target?: string }
  | { type: 'au_streets_followup'; target?: string; smallStreetCount: number }
  | { type: 'au_staff_query'; mode: 'summary' | 'streets' }
  | null;

export interface NestsuReply {
  text: string;
  tag?: string;
  card?: NestsuResultCard;
  /** Câu thoại nối tiếp hiển thị ngay dưới `card` và phía trên `actions` */
  followUpText?: string;
  isError?: boolean;
  actions?: NestsuMenuAction[];
  actionLayout?: 'grid' | 'list';
  suggestedPlaceholder?: string;
  focusInput?: boolean;
  /** Khi được khai báo (kể cả `null`), cập nhật trạng thái chờ nhập liệu của khung chat */
  pendingIntent?: NestsuPendingIntent;
}

/** 4 nhóm hỗ trợ chính hiển thị ngay khi mở NestSu */
export const NESTSU_MAIN_MENU: NestsuMenuAction[] = [
  {
    id: 'm-tracuu',
    icon: '🔎',
    label: 'Tra Cứu',
    desc: 'HĐ, MAC, KPIs, Cước...',
    actionKey: 'menu:tracuu',
    accentBg: '#EFF6FF',
    accentBorder: '#BFDBFE',
    accentText: '#1D4ED8',
  },
  {
    id: 'm-congviec',
    icon: '🛠️',
    label: 'Hỗ Trợ Công Việc',
    desc: 'Bypass, Port, Giao việc...',
    actionKey: 'menu:congviec',
    accentBg: '#F0FDF4',
    accentBorder: '#BBF7D0',
    accentText: '#15803D',
  },
  {
    id: 'm-quytrinh',
    icon: '📋',
    label: 'Quy Trình',
    desc: 'Triển khai, Bảo trì, HK...',
    actionKey: 'menu:quytrinh',
    accentBg: '#FAF5FF',
    accentBorder: '#E9D5FF',
    accentText: '#7E22CE',
  },
  {
    id: 'm-banhang',
    icon: '💼',
    label: 'Bán Hàng',
    desc: 'Gói cước, Camera, Nâng cấp',
    actionKey: 'menu:banhang',
    accentBg: '#FFF7ED',
    accentBorder: '#FED7AA',
    accentText: '#C2410C',
  },
];

const TRA_CUU_SUBMENU: NestsuMenuAction[] = [
  {
    id: 'tc-shd',
    icon: '📄',
    label: 'Thông Tin HĐ',
    desc: 'Tra cứu tình trạng, CCCD, địa chỉ theo Số HĐ (SG...)',
    actionKey: 'tracuu:shd',
  },
  {
    id: 'tc-mac',
    icon: '📡',
    label: 'MAC Modem',
    desc: 'Kiểm tra các hợp đồng gắn với địa chỉ MAC thiết bị',
    actionKey: 'tracuu:mac',
  },
  {
    id: 'tc-kpi',
    icon: '📊',
    label: 'Tra Cứu KPIs',
    desc: 'Xem chỉ số KPIs, điểm & xếp hạng Team / SG01 theo tháng',
    actionKey: 'tracuu:kpi',
  },
  {
    id: 'tc-cuoc',
    icon: '💳',
    label: 'Cước',
    desc: 'Kiểm tra trả trước / trả sau & tình trạng nợ cước theo Số HĐ',
    actionKey: 'tracuu:cuoc',
  },
  {
    id: 'tc-au',
    icon: '👤',
    label: 'Quản lý AU / KTV',
    desc: 'Xem KTV quản lý HĐ, tổng AU đang phụ trách & tuyến đường',
    actionKey: 'tracuu:au',
  },
  {
    id: 'tc-home',
    icon: '🏠',
    label: 'Quay lại Menu chính',
    actionKey: 'menu:home',
  },
];

const CONG_VIEC_SUBMENU: NestsuMenuAction[] = [
  {
    id: 'cv-bypass',
    icon: '⚡',
    label: 'Bypass Công Suất / Mỹ Bảo',
    desc: 'Hướng dẫn gửi yêu cầu & chụp ảnh minh chứng',
    actionKey: 'cv:bypass',
  },
  {
    id: 'cv-port',
    icon: '🔌',
    label: 'Thu / Cấp Port & Reset MAC',
    desc: 'Thao tác theo SHD hoặc Tập Điểm + Port',
    actionKey: 'cv:port',
  },
  {
    id: 'cv-giaoviec',
    icon: '📥',
    label: 'Giao / Nhận Việc',
    desc: 'Nhận đầu việc mới và gửi kết quả hoàn thành',
    actionKey: 'cv:giaoviec',
  },
  {
    id: 'cv-lichtruc',
    icon: '📅',
    label: 'Đăng Ký Lịch Trực / Off',
    desc: 'Xem lịch Block & đăng ký CA1 / Off',
    actionKey: 'cv:lichtruc',
  },
  {
    id: 'cv-home',
    icon: '🏠',
    label: 'Quay lại Menu chính',
    actionKey: 'menu:home',
  },
];

const QUY_TRINH_SUBMENU: NestsuMenuAction[] = [
  {
    id: 'qt-tk',
    icon: '🛠️',
    label: 'Quy Trình Triển Khai',
    desc: 'Các bước chuẩn từ tiếp nhận đến nghiệm thu',
    actionKey: 'qt:tk',
  },
  {
    id: 'qt-bt',
    icon: '🔧',
    label: 'Quy Trình Bảo Trì',
    desc: 'Kiểm tra tín hiệu, đo kiểm & đóng ca',
    actionKey: 'qt:bt',
  },
  {
    id: 'qt-hk',
    icon: '✅',
    label: 'Quy Trình Hậu Kiểm',
    desc: 'Lưu ý ảnh nghiệm thu, công suất & Mỹ Bảo',
    actionKey: 'qt:hk',
  },
  {
    id: 'qt-home',
    icon: '🏠',
    label: 'Quay lại Menu chính',
    actionKey: 'menu:home',
  },
];

const BAN_HANG_SUBMENU: NestsuMenuAction[] = [
  {
    id: 'bh-net',
    icon: '🌐',
    label: 'Internet & Wi-Fi 6',
    desc: 'Điểm mạnh gói Wi-Fi 6 / Ultra Fast / Access Point',
    actionKey: 'bh:net',
  },
  {
    id: 'bh-cam',
    icon: '📷',
    label: 'FPT Camera & FPT Play',
    desc: 'Gợi ý bán kèm khi triển khai / bảo trì tại nhà KH',
    actionKey: 'bh:cam',
  },
  {
    id: 'bh-upsell',
    icon: '🚀',
    label: 'Mẹo Tư Vấn Nâng Cấp',
    desc: 'Kịch bản ngắn gọn dễ chốt đơn cho KTV',
    actionKey: 'bh:upsell',
  },
  {
    id: 'bh-home',
    icon: '🏠',
    label: 'Quay lại Menu chính',
    actionKey: 'menu:home',
  },
];

const AFTER_LOOKUP_ACTIONS: NestsuMenuAction[] = [
  {
    id: 'after-tc',
    icon: '🔎',
    label: 'Tra cứu tiếp',
    actionKey: 'menu:tracuu',
  },
  {
    id: 'after-home',
    icon: '🏠',
    label: 'Menu chính',
    actionKey: 'menu:home',
  },
];

const SHD_REGEX = /^SG[A-Z0-9]{5,12}$/;
const MAC_ALLOWED = /^[0-9a-f:\-.\s]+$/;

export type NestsuQueryKind = 'shd' | 'mac' | 'kpi' | 'bill';

export function detectNestsuQuery(
  text: string
): { kind: 'shd' | 'mac'; value: string } | null {
  const compact = String(text || '').replace(/\s+/g, '').toUpperCase();
  if (SHD_REGEX.test(compact)) {
    return { kind: 'shd', value: compact };
  }
  const raw = String(text || '').trim().toLowerCase();
  if (MAC_ALLOWED.test(raw)) {
    const hex = raw.replace(/[^0-9a-f]/g, '');
    if (hex.length === 12) {
      return { kind: 'mac', value: hex.match(/.{2}/g)!.join(':') };
    }
  }
  return null;
}

const DEFAULT_INPUT_PLACEHOLDER = 'Nhập Số HĐ, MAC, hỏi KPIs hoặc AU / tuyến đường...';
const KPI_MONTH_PLACEHOLDER = 'Nhập tháng KPIs (VD: 11/2026, tháng 11)...';
const KPI_STAFF_PLACEHOLDER = 'Nhập Inside Account, Mã NV hoặc họ tên...';
const KPI_UNAVAILABLE_TEXT =
  'NestSu tạm thời chưa lấy được dữ liệu KPIs lúc này. Bạn vui lòng thử lại sau ít phút nhé!';
const KPI_SG01_TOKEN = '__SG01__';
const KPI_TITLE_ADMIN = 'ql quản lý đối tác';
const KPI_TITLE_TEAM_LEAD = 'đội trưởng triển khai bảo trì';

function normNfc(raw: string): string {
  const s = String(raw || '');
  return (typeof s.normalize === 'function' ? s.normalize('NFC') : s).trim();
}

function foldVi(raw: string): string {
  return normNfc(raw)
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getKpiAccessLevel(profile?: Partial<EmployeeProfile> | null): NestsuKpiAccessLevel {
  if (String(profile?.role || '').trim().toLowerCase() === 'admin') return 'admin';
  const title = normNfc(String(profile?.title || '')).replace(/\s+/g, ' ').toLowerCase();
  if (title === KPI_TITLE_ADMIN) return 'admin';
  if (title === KPI_TITLE_TEAM_LEAD) return 'team_lead';
  return 'self';
}

export function getVnTodayParts(now: Date = new Date()): { year: number; month: number; day: number } {
  const vnMs = now.getTime() + 7 * 3600 * 1000;
  const d = new Date(vnMs);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

function shiftYearMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const total = year * 12 + (month - 1) + delta;
  return {
    year: Math.floor(total / 12),
    month: ((total % 12) + 12) % 12 + 1,
  };
}

function toMonthIso(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function formatKpiMonthDisplay(monthIso: string): string {
  const m = String(monthIso || '').match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  return m ? `${m[2]}/${m[1]}` : String(monthIso || '');
}

export type ParseKpiMonthResult =
  | {
      ok: true;
      month: string;
      display: string;
      isFuture: boolean;
      isCurrent: boolean;
      matchedFolded: string;
    }
  | {
      ok: false;
      reason: 'invalid_month' | 'not_found';
      rawMonth?: number;
    };

export function parseKpiMonth(
  text: string,
  options?: { allowBareNumber?: boolean; now?: Date }
): ParseKpiMonthResult {
  const today = getVnTodayParts(options?.now);
  const folded = foldVi(text).replace(/[?!,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!folded) return { ok: false, reason: 'not_found' };

  const makeOk = (year: number, month: number, matchedFolded: string): ParseKpiMonthResult => {
    const cmp = year * 12 + month - (today.year * 12 + today.month);
    return {
      ok: true,
      month: toMonthIso(year, month),
      display: `${String(month).padStart(2, '0')}/${year}`,
      isCurrent: cmp === 0,
      isFuture: cmp > 0,
      matchedFolded,
    };
  };

  if (/\bthang\s+truoc\s+nua\b/.test(folded)) {
    const t = shiftYearMonth(today.year, today.month, -2);
    return makeOk(t.year, t.month, 'thang truoc nua');
  }
  const relPrev = folded.match(/\bthang\s+(?:vua\s+roi|truoc|roi)\b/);
  if (relPrev) {
    const t = shiftYearMonth(today.year, today.month, -1);
    return makeOk(t.year, t.month, relPrev[0]);
  }
  if (/\bthang\s+nay\b/.test(folded)) {
    return makeOk(today.year, today.month, 'thang nay');
  }

  // YYYY-MM hoặc YYYY/MM
  const ym = folded.match(/\b(20\d{2})\s*[/\-]\s*(\d{1,2})\b/);
  if (ym) {
    const year = Number(ym[1]);
    const month = Number(ym[2]);
    if (month < 1 || month > 12) return { ok: false, reason: 'invalid_month', rawMonth: month };
    return makeOk(year, month, ym[0]);
  }

  // M/YYYY, MM/YYYY, MM-YYYY, tháng M/YYYY, tháng M năm YYYY
  const my = folded.match(/\b(?:(?:thang|t)\s*)?(\d{1,2})\s*(?:[/\-.]|\s+nam\s+)(20\d{2})\b/);
  if (my) {
    const month = Number(my[1]);
    const year = Number(my[2]);
    if (month < 1 || month > 12) return { ok: false, reason: 'invalid_month', rawMonth: month };
    return makeOk(year, month, my[0]);
  }

  // tháng M / thangM
  const tm = folded.match(/\bthang\s*(\d{1,2})\b/);
  if (tm) {
    const month = Number(tm[1]);
    if (month < 1 || month > 12) return { ok: false, reason: 'invalid_month', rawMonth: month };
    const year = month <= today.month ? today.year : today.year - 1;
    return makeOk(year, month, tm[0]);
  }

  // tM (t11, T09)
  const shortT = folded.match(/\bt(\d{1,2})\b/);
  if (shortT) {
    const month = Number(shortT[1]);
    if (month < 1 || month > 12) return { ok: false, reason: 'invalid_month', rawMonth: month };
    const year = month <= today.month ? today.year : today.year - 1;
    return makeOk(year, month, shortT[0]);
  }

  // Khi đang chờ người dùng trả lời tháng -> chấp nhận số đơn 0..99 (1..12 hợp lệ, còn lại báo sai)
  if (options?.allowBareNumber) {
    const bare = folded.match(/^(\d{1,2})$/);
    if (bare) {
      const month = Number(bare[1]);
      if (month < 1 || month > 12) return { ok: false, reason: 'invalid_month', rawMonth: month };
      const year = month <= today.month ? today.year : today.year - 1;
      return makeOk(year, month, bare[0]);
    }
  }

  return { ok: false, reason: 'not_found' };
}

export interface KpiIntent {
  scope: NestsuKpiScope;
  scopeExplicit: boolean;
  target: string;
  monthResult: ParseKpiMonthResult;
}

const KPI_FILLER_PHRASES = [
  'cho minh',
  'giup minh',
  'cua minh',
  'cua toi',
  'cua em',
  'cua anh',
  'cua chi',
  'cua ban',
  'ca nhan',
  'ban than',
  'cho toi',
  'cho em',
  'tra cuu',
  'bao cao',
  'tong quan',
  'chi so',
  'xep hang',
  'vui long',
  'duoc khong',
  'bao nhieu',
  'la gi',
  'hien tai',
  'moi nhat',
  'ket qua',
  'ho minh',
  'gium minh',
  'dum minh',
  'nhan su',
  'nhan vien',
  'don vi',
  'toan bo',
  'toan',
];

const KPI_FILLER_TOKENS = new Set([
  'kpi',
  'kpis',
  'xem',
  'tra',
  'cuu',
  'cho',
  'hoi',
  'lay',
  'check',
  'cua',
  'toi',
  'em',
  'diem',
  'trong',
  'nhe',
  'nha',
  'voi',
  'di',
  'nao',
  'duoc',
  'khong',
  'ko',
  'k',
  've',
  'giup',
  'gium',
  'dum',
  'ho',
  'nhung',
  'cac',
  'thang',
  'nay',
  'truoc',
  'roi',
  'nua',
  'vua',
  'nam',
  'ktv',
  'nv',
  'team',
  'doi',
  'nhom',
  'sg01',
  'a',
  'oi',
  'chua',
  'co',
]);

function extractKpiTargetFromText(rawText: string, monthResult: ParseKpiMonthResult): string {
  const nfcTokens = normNfc(rawText)
    .replace(/[?!,;]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const foldedTokens = nfcTokens.map((t) => foldVi(t));
  const drop = new Array<boolean>(nfcTokens.length).fill(false);

  // Loại bỏ cụm tháng đã nhận diện
  const monthWords = monthResult.ok
    ? monthResult.matchedFolded.split(/\s+/).filter(Boolean)
    : [];
  if (monthWords.length > 0) {
    for (let i = 0; i <= foldedTokens.length - monthWords.length; i++) {
      let ok = true;
      for (let j = 0; j < monthWords.length; j++) {
        if (foldedTokens[i + j] !== monthWords[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        for (let j = 0; j < monthWords.length; j++) drop[i + j] = true;
        break;
      }
    }
  } else if ('reason' in monthResult && monthResult.reason === 'invalid_month' && monthResult.rawMonth !== undefined) {
    const rawStr = String(monthResult.rawMonth);
    for (let i = 0; i < foldedTokens.length; i++) {
      if (foldedTokens[i] === rawStr || foldedTokens[i] === `t${rawStr}` || foldedTokens[i].includes(`${rawStr}/`)) {
        drop[i] = true;
      }
    }
  }

  // Loại bỏ các cụm từ đệm nhiều từ (bảo toàn tên riêng tiếng Việt như Minh, Anh, An, Long...)
  for (const phrase of KPI_FILLER_PHRASES) {
    const pw = phrase.split(' ');
    for (let i = 0; i <= foldedTokens.length - pw.length; i++) {
      let ok = true;
      for (let j = 0; j < pw.length; j++) {
        if (foldedTokens[i + j] !== pw[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        for (let j = 0; j < pw.length; j++) drop[i + j] = true;
      }
    }
  }

  const kept: string[] = [];
  for (let i = 0; i < nfcTokens.length; i++) {
    if (drop[i]) continue;
    const ft = foldedTokens[i];
    if (!ft || KPI_FILLER_TOKENS.has(ft)) continue;
    kept.push(nfcTokens[i].replace(/[\x00-\x1f\x7f:]/g, '').trim());
  }
  return kept.filter(Boolean).join(' ').slice(0, 80).trim();
}

export function detectKpiIntent(text: string, options?: { now?: Date }): KpiIntent | null {
  const folded = foldVi(text).replace(/[?!,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!/\bkpis?\b/.test(folded)) return null;

  const monthResult = parseKpiMonth(text, { allowBareNumber: false, now: options?.now });
  const leftover = extractKpiTargetFromText(text, monthResult);

  const hasSg01 = /\bsg01\b/.test(folded);
  const hasTeamWord = /\b(team|doi|nhom|don vi|tong quan)\b/.test(folded);
  const hasStaffWord = /\b(nhan su|nhan vien|ktv|nv)\b/.test(folded);
  const hasSelfWord = /\b(ca nhan|ban than|cua toi|cua minh|cua em)\b/.test(folded);

  if (hasSg01 && !leftover) {
    return { scope: 'team', scopeExplicit: true, target: KPI_SG01_TOKEN, monthResult };
  }
  if (hasTeamWord) {
    return { scope: 'team', scopeExplicit: true, target: hasSg01 && !leftover ? KPI_SG01_TOKEN : leftover, monthResult };
  }
  if (hasStaffWord) {
    return { scope: 'staff', scopeExplicit: true, target: leftover, monthResult };
  }
  if (leftover) {
    return { scope: 'staff', scopeExplicit: true, target: leftover, monthResult };
  }
  return { scope: 'self', scopeExplicit: hasSelfWord, target: '', monthResult };
}

function isCancelText(text: string): boolean {
  const f = foldVi(text).replace(/[?!.,;]+/g, '').trim();
  return /^(huy|thoi|cancel|dung|quay lai|thoat|menu)$/.test(f);
}

function buildKpiQueueQuery(month: string, scope: NestsuKpiScope, target: string): string {
  const cleanTarget = normNfc(target).replace(/[\x00-\x1f\x7f:]/g, '').replace(/\s+/g, ' ').trim();
  if (scope === 'self') return `kpi:${month}:self`;
  if (!cleanTarget) return `kpi:${month}:${scope}`;
  const prefix = `kpi:${month}:${scope}:`;
  return `${prefix}${cleanTarget.slice(0, Math.max(1, 160 - prefix.length))}`;
}

export function buildKpiDetailTarget(
  detailType: NestsuKpiDetailType,
  subScope: NestsuKpiScope,
  subTarget?: string
): string {
  const cleanSub = normNfc(String(subTarget || ''))
    .replace(/[\x00-\x1f\x7f:|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (subScope === 'self') return detailType;
  if (!cleanSub) return `${detailType}|${subScope}`;
  return `${detailType}|${subScope}|${cleanSub}`;
}

export function buildKpiDetailActionKey(
  month: string,
  detailType: NestsuKpiDetailType,
  subScope: NestsuKpiScope,
  subTarget?: string
): string {
  return `kpi:run:${month}:detail:${encodeActionPart(buildKpiDetailTarget(detailType, subScope, subTarget))}`;
}

function parseKpiDetailTargetClient(
  raw: string
): { detailType: NestsuKpiDetailType; subScope: NestsuKpiScope; subTarget: string } | null {
  const s = normNfc(raw);
  if (!s) return null;
  const parts = s.split('|');
  if (parts.length > 3) return null;
  const dt = (parts[0] || '').trim().toLowerCase();
  if (dt !== 'late' && dt !== 'cll30n' && dt !== 'both') return null;
  const ss = parts.length >= 2 && (parts[1] || '').trim() ? parts[1].trim().toLowerCase() : 'self';
  if (ss !== 'self' && ss !== 'team' && ss !== 'staff') return null;
  const st = parts.length === 3 ? (parts[2] || '').replace(/\s+/g, ' ').trim() : '';
  if (ss === 'self' && st) return null;
  if (ss === 'staff' && !st) return null;
  return { detailType: dt, subScope: ss, subTarget: st };
}

export type KpiFollowUpChoice = 'late' | 'cll30n' | 'both' | 'yes' | 'no' | 'other';

export function parseKpiFollowUpChoice(text: string): KpiFollowUpChoice {
  const f = foldVi(text).replace(/[?!.,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!f) return 'other';
  const hasCll = /\b(cll|cll30|cll30n|clps|lap\s*30n?|lap\s*lai|lap)\b/.test(f);
  const hasLate = /\b(tre\s*hen|tre|muon|qua\s*han|qua\s*hen)\b/.test(f);
  const hasBoth = /\b(ca\s*2|ca\s*hai|tat\s*ca|ca\s*hai\s*loai)\b/.test(f) || /^(het|gui\s*het|xem\s*het)$/.test(f);
  if (hasBoth || (hasLate && hasCll)) return 'both';
  if (hasLate) return 'late';
  if (hasCll) return 'cll30n';
  if (
    /^(khong|ko|k|khong can|ko can|k can|thoi|khoi|khoi can|cam on|ok cam on|ok thoi|oke thoi|oke cam on|thanks|thank you|tks|huy|khong nha|khong nhe|thoi nhe|thoi nha|thoi cam on|khong dau|da khong|da thoi|da cam on|de sau)$/.test(
      f
    )
  ) {
    return 'no';
  }
  if (
    /^(co|co a|co nha|co nhe|co chu|co giup minh|da|da co|vang|u|uk|uh|ok|oke|okay|okie|ok luon|ok di|gui|gui di|gui giup|gui giup minh|gui minh|gui cho minh|gui luon|xem|xem di|cho xem|cho minh xem|can|can a|yes|y|duoc|duoc do|duoc luon|duoc nhe|duoc nha|send)$/.test(
      f
    )
  ) {
    return 'yes';
  }
  return 'other';
}

function buildKpiFollowUpAfterSummary(opts: {
  who: string;
  btLate: number;
  tkLate: number;
  cllCount: number;
  clpsCount: number;
  dhDenom: number;
  access: NestsuKpiAccessLevel;
}): { text: string; offered: 'both' | 'late' | 'cll30n' | 'none'; lateTotal: number } {
  const lateTotal = Math.max(0, opts.btLate) + Math.max(0, opts.tkLate);
  const cll = Math.max(0, opts.cllCount);
  const clps = Math.max(0, opts.clpsCount);
  const lateParts: string[] = [];
  if (opts.btLate > 0) lateParts.push(`${opts.btLate} BT`);
  if (opts.tkLate > 0) lateParts.push(`${opts.tkLate} TK`);
  const lateBreak = lateParts.length > 0 ? ` (${lateParts.join(', ')})` : '';
  const clpsPart = clps > 0 ? `, trong đó ${clps} ca CLPS 7N` : '';

  if (lateTotal > 0 && cll > 0) {
    return {
      offered: 'both',
      lateTotal,
      text: `Kỳ này ${opts.who} có ${lateTotal} ca trễ hẹn${lateBreak} và ${cll} Cls lặp 30N${clpsPart}. Mình có thể giúp bạn xem các Cls Trễ Hẹn / Cls Lặp 30N, bạn có cần mình gửi không?`,
    };
  }
  if (lateTotal > 0) {
    return {
      offered: 'late',
      lateTotal,
      text: `Kỳ này ${opts.who} không có Cls lặp 30N nào, nhưng có ${lateTotal} ca trễ hẹn${lateBreak}. Mình có thể giúp bạn xem các Cls Trễ Hẹn, bạn có cần mình gửi không?`,
    };
  }
  if (cll > 0) {
    return {
      offered: 'cll30n',
      lateTotal,
      text: `Kỳ này ${opts.who} không có ca trễ hẹn nào — rất tốt! Hiện còn ${cll} Cls lặp 30N${clpsPart}. Mình có thể giúp bạn xem các Cls Lặp 30N, bạn có cần mình gửi không?`,
    };
  }
  const extraHint =
    opts.access !== 'self' ? ', xem tổng quan team hoặc tra hộ nhân sự khác' : '';
  if (opts.dhDenom <= 0) {
    return {
      offered: 'none',
      lateTotal: 0,
      text: `Kỳ này ${opts.who} chưa phát sinh ca TK/BT tính đúng hẹn nên không có Cls trễ hẹn hay lặp 30N. Bạn có muốn xem KPIs tháng khác${extraHint} không?`,
    };
  }
  return {
    offered: 'none',
    lateTotal: 0,
    text: `Kỳ này ${opts.who} không phát sinh ca trễ hẹn hay Cls lặp 30N nào — quá chuẩn luôn! Bạn có muốn xem KPIs tháng khác${extraHint} không?`,
  };
}

function encodeActionPart(val: string): string {
  return encodeURIComponent(String(val || '').trim());
}

function decodeActionPart(val: string): string {
  try {
    return decodeURIComponent(String(val || ''));
  } catch {
    return String(val || '');
  }
}

const BILLING_SHD_PLACEHOLDER = 'Nhập Số HĐ cần tra cước (VD: SGAFN8012)...';
const BILLING_UNAVAILABLE_TEXT =
  'NestSu tạm thời chưa tra được cước lúc này. Bạn vui lòng thử lại sau ít phút nhé!';

export function isKpiAsyncAction(actionKey: string): boolean {
  return String(actionKey || '').startsWith('kpi:run:');
}

export function isNestsuAsyncAction(actionKey: string): boolean {
  const k = String(actionKey || '');
  return (
    k.startsWith('kpi:run:') ||
    k.startsWith('bill:run:') ||
    k.startsWith('shd:run:') ||
    k.startsWith('au:run:')
  );
}

/** Nhãn hiển thị thân thiện khi người dùng bấm nút bất đồng bộ trong khung chat */
export function getNestsuActionPendingLabel(actionKey: string): string {
  const k = String(actionKey || '');
  if (k.startsWith('bill:run:')) {
    return `NestSu đang kiểm tra cước hợp đồng ${k.slice('bill:run:'.length)}...`;
  }
  if (k.startsWith('shd:run:')) {
    return `NestSu đang xử lý hợp đồng ${k.slice('shd:run:'.length)}...`;
  }
  if (k.startsWith('au:run:shd:')) {
    const shd = decodeActionPart(k.slice('au:run:shd:'.length)).toUpperCase();
    return shd
      ? `NestSu đang kiểm tra KTV quản lý hợp đồng ${shd}...`
      : 'NestSu đang kiểm tra KTV quản lý...';
  }
  if (k.startsWith('au:run:summary')) {
    return 'NestSu đang thống kê tổng AU quản lý...';
  }
  if (k.startsWith('au:run:street')) {
    return 'NestSu đang thống kê tuyến đường quản lý...';
  }
  return 'NestSu đang lấy dữ liệu KPIs...';
}

/* ===================== Tra cứu Quản lý AU / KTV & Tuyến đường (24/7) ===================== */

const AU_SHD_PLACEHOLDER = 'Nhập Số HĐ cần xem KTV quản lý (VD: SGAFN8012)...';
const AU_STAFF_PLACEHOLDER = 'Nhập tài khoản KTV, Mã NV hoặc họ tên...';
const AU_UNAVAILABLE_TEXT =
  'NestSu tạm thời chưa lấy được dữ liệu quản lý AU lúc này. Bạn vui lòng thử lại sau ít phút nhé!';
const AU_SHD_FLEX_REGEX = /^[A-Z0-9][A-Z0-9._\-\/]{4,24}$/;
const AU_SELF_WORDS = new Set([
  'toi', 'minh', 'em', 'ban', 'ban than', 'ca nhan', 'cua toi', 'cua minh', 'cua em', 'cua minh a',
]);

export type NestsuAuIntent =
  | { kind: 'shd'; shd: string | null }
  | { kind: 'summary'; target?: string; askStaff?: boolean }
  | { kind: 'streets'; target?: string; streetQuery?: string; includeSmall?: boolean }
  | { kind: 'menu' };

function fmtAuInt(val: unknown): string {
  const n = Number(val);
  if (!Number.isFinite(n)) return '0';
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function fmtAuPct(part: number, total: number): string {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return '0%';
  const pct = (part / total) * 100;
  return `${pct >= 10 || Number.isInteger(pct) ? pct.toFixed(0) : pct.toFixed(1)}%`;
}

function cleanAuInput(raw: string): string {
  return normNfc(raw).replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractAuShdFromText(raw: string, allowNonSg = false): string | null {
  const upper = String(raw || '').toUpperCase();
  const mSg = upper.match(/\b(SG[A-Z0-9._\-\/]{5,22})\b/);
  if (mSg) {
    const candidate = mSg[1].replace(/[.,;:!?]+$/, '');
    if (AU_SHD_FLEX_REGEX.test(candidate)) return candidate;
  }
  if (allowNonSg) {
    const compact = upper.replace(/\s+/g, '');
    if (AU_SHD_FLEX_REGEX.test(compact) && /[A-Z]/.test(compact) && /\d/.test(compact)) {
      return compact;
    }
  }
  return null;
}

function buildAuActionKey(
  kind: 'summary' | 'summary_refresh' | 'streets' | 'streets_all' | 'streets_refresh' | 'streets_all_refresh',
  target?: string
): string {
  const clean = cleanAuInput(target || '');
  return clean ? `au:run:${kind}:${encodeActionPart(clean)}` : `au:run:${kind}`;
}

function buildAuStreetQueryActionKey(streetQuery: string, target?: string): string {
  const q = encodeActionPart(cleanAuInput(streetQuery));
  const t = cleanAuInput(target || '');
  return t ? `au:run:street_q:${q}:${encodeActionPart(t)}` : `au:run:street_q:${q}`;
}

function stripAuTrailingFillers(raw: string): string {
  return cleanAuInput(raw)
    .replace(/[?!.,;]+$/g, '')
    .replace(/\s+(a|ạ|nha|nhé|nhe|nhỉ|nhi|vậy|vay|đi|di|giúp mình|giup minh|giúp em|giup em|giúp|giup|với|voi|không|khong|ko|k)$/i, '')
    .trim();
}

function extractAuTargetPhrase(rawAfterCue: string): string {
  let s = cleanAuInput(rawAfterCue)
    .replace(/^(của|cua)\s+/i, '')
    .replace(/^(ktv|nhân viên|nhan vien|nhân sự|nhan su|nv|bạn|ban|anh|chị|chi)\s+/i, '')
    .trim();
  s = s
    .replace(/\s+(đang\s+)?(quản lý|quan ly|phụ trách|phu trach|có|co|bao nhiêu|bao nhieu|mấy|may|tổng|tong|không|khong|nha|nhé|nhe|ạ|a|giúp|giup).*$/i, '')
    .replace(/[?!.,;]+$/g, '')
    .trim();
  const f = foldVi(s);
  if (!f || f.length < 2 || AU_SELF_WORDS.has(f)) return '';
  if (/^(toi|minh|em|ban|ktv|khach hang|kh|au|hd|hop dong|shd|team|doi|nhom|tat ca|he thong|hien tai|nay|do|kia)$/.test(f)) {
    return '';
  }
  return s;
}

export function detectAuIntent(text: string): NestsuAuIntent | null {
  const clean = cleanAuInput(text);
  if (!clean) return null;
  if (detectKpiIntent(clean) || detectBillingIntent(clean)) return null;

  const f = foldVi(clean).replace(/[?!,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!f) return null;
  if (/\b(duong day|am tuong|duong dan|duong link|duong truyen|kenh truyen|bypass)\b/.test(f)) {
    return null;
  }

  // 1. Hỏi ai / KTV nào quản lý hợp đồng
  const asksOwner =
    /\b(ai\s+(dang\s+)?(quan ly|phu trach|giu|cam|nhan)|nguoi\s+(dang\s+)?(quan ly|phu trach)|chu\s+quan\s+ly)\b/.test(f) ||
    /\bktv\s+(nao\s+)?(dang\s+)?(quan ly|phu trach|chinh|kiem nhiem)\b/.test(f) ||
    /\b(hop dong|hd|shd|sg[a-z0-9]{5,12})\b.*\b(cua ai|ai\s+(quan ly|phu trach|giu))\b/.test(f) ||
    /\btra(\s*cuu)?\s+(ktv|nguoi|ai)\s+(quan ly|phu trach)\b/.test(f);
  if (asksOwner) {
    const shd = extractAuShdFromText(clean, false);
    if (shd || !/\b(toi|minh|em)\s+(dang\s+)?quan ly\s+(bao nhieu|may)\b/.test(f)) {
      return { kind: 'shd', shd };
    }
  }

  // 2. Hỏi chi tiết nhóm tuyến nhỏ (<= 10 KH)
  if (
    /\b(tuyen|duong)\s+nho\b/.test(f) ||
    /\b(tuyen|duong)\b.*(<=|<\s*10|duoi\s*10|nho hon\s*10)/.test(f) ||
    /\bchi tiet\s+(cac\s+)?(tuyen|duong)\b/.test(f)
  ) {
    return { kind: 'streets', includeSmall: true };
  }

  // 3. Hỏi tuyến đường quản lý hoặc 1 tuyến đường cụ thể
  const hasStreetWord = /\b(tuyen\s+duong|ten\s+duong|theo\s+duong|cac\s+duong|duong)\b/.test(f);
  if (hasStreetWord) {
    // 3a. "tuyến đường của <KTV>"
    const mStreetOf = clean.match(/(?:tuyến\s*đường|tuyen\s*duong|đường|duong)\s+(?:của|cua)\s+(?:ktv|nhân viên|nhan vien|nhân sự|nhan su|nv)\s+(.+)$/i);
    if (mStreetOf) {
      const target = extractAuTargetPhrase(mStreetOf[1]);
      return { kind: 'streets', target: target || undefined };
    }

    const mStreetOfPlain = clean.match(/(?:tuyến\s*đường|tuyen\s*duong|các\s*đường|cac\s*duong|theo\s*đường|theo\s*duong)\s+(?:của|cua)\s+(.+)$/i);
    if (mStreetOfPlain) {
      const target = extractAuTargetPhrase(mStreetOfPlain[1]);
      if (target) return { kind: 'streets', target };
      return { kind: 'streets' };
    }

    // 3b. Tên đường cụ thể: "đường Lê Văn Việt có bao nhiêu KH" / "tuyến đường Lê Văn Việt"
    const mSpecific = clean.match(/(?:tuyến\s*đường|tuyen\s*duong|tên\s*đường|ten\s*duong|đường|duong)\s+(.+)$/i);
    if (mSpecific) {
      const tailRaw = mSpecific[1];
      const hasCountCue =
        /\b(bao nhieu|may|co|kh|khach hang|au|hd|hop dong|so luong|xem|tra|kiem tra)\b/.test(f) ||
        /^(tuyen\s+|ten\s+)?duong\s+/i.test(f);
      if (hasCountCue) {
        let streetName = tailRaw
          .replace(/\s+(?:có|co)?\s*(?:bao nhiêu|bao nhieu|mấy|may|tổng|tong)\s*(?:khách hàng|khach hang|kh|au|hợp đồng|hop dong|hđ|hd)?.*$/i, '')
          .replace(/\s+(?:của|cua)\s+(?:tôi|toi|mình|minh|em|bạn|ban|ktv|nhân viên|nhan vien).*$/i, '')
          .replace(/\s+(?:tôi|toi|mình|minh|em)\s+(?:đang\s+)?(?:quản lý|quan ly|phụ trách|phu trach).*$/i, '')
          .replace(/\s+(?:có không|co khong|không|khong)$/i, '');
        streetName = stripAuTrailingFillers(streetName);
        const sf = foldVi(streetName);
        if (
          streetName.length >= 2 &&
          !AU_SELF_WORDS.has(sf) &&
          !/^(nao|gi|day|link|truyen|dan|cua|toi|minh|em|quan ly|phu trach|dang quan ly|dang phu trach|kh|khach hang|au|nho|lon|chinh|hien tai|nay|tat ca|chi tiet|cua toi|cua minh|cua em)$/.test(sf) &&
          !/^(toi|minh|em|cua|quan ly|phu trach|dang)\s+/.test(sf)
        ) {
          return { kind: 'streets', streetQuery: streetName };
        }
      }
    }

    const isGenericStreetList =
      /\b(tuyen\s+duong|theo\s+duong|cac\s+duong|ten\s+duong)\b/.test(f) ||
      /\bduong\s+(cua\s+)?(toi|minh|em)\b/.test(f) ||
      /\bduong\s+(toi|minh|em)\s+(dang\s+)?(quan ly|phu trach)\b/.test(f) ||
      /\bduong\s+(quan ly|phu trach)\b/.test(f) ||
      /\b(thong ke|xem|dem|list|danh sach|bao nhieu|may)\s+(cac\s+)?(tuyen\s+)?duong\b/.test(f);

    if (isGenericStreetList) {
      return { kind: 'streets' };
    }
  }

  // 4. Menu quản lý AU / KTV
  if (/^(quan ly au|quan ly ktv|quan ly au\s*\/\s*ktv|menu au|tra cuu au)$/.test(f)) {
    return { kind: 'menu' };
  }

  // 5. Đếm tổng AU quản lý (cá nhân hoặc hỏi hộ KTV khác)
  const mTargetAu =
    clean.match(/(?:tổng\s+)?\bau\b\s+(?:của|cua)\s+(.+)$/i) ||
    clean.match(/(?:xem|tra|kiểm tra|kiem tra|đếm|dem)\s+(?:tổng\s+)?\bau\b\s+(?:của\s+|cua\s+)?(?:ktv|nhân viên|nhan vien|nhân sự|nhan su|nv)\s+(.+)$/i) ||
    clean.match(/(?:ktv|nhân viên|nhan vien|nhân sự|nhan su|nv)\s+(.+?)\s+(?:đang\s+)?(?:quản lý|quan ly|phụ trách|phu trach)\s+(?:bao nhiêu|bao nhieu|mấy|may)/i) ||
    clean.match(/(?:tổng\s+au|au|số lượng hợp đồng|so luong hop dong|số lượng au|so luong au)\s+(?:ktv|nhân viên|nhan vien|nhân sự|nhan su|nv)\s+(.+)$/i);
  if (mTargetAu) {
    const target = extractAuTargetPhrase(mTargetAu[1]);
    return { kind: 'summary', target: target || undefined };
  }

  const asksStaffAuPrompt =
    /\b(au|quan ly|phu trach)\b.*\b(ktv khac|nhan su khac|nhan vien khac|nguoi khac)\b/.test(f);
  if (asksStaffAuPrompt) {
    return { kind: 'summary', askStaff: true };
  }

  const asksSelfAu =
    /^(au|tong au|au cua toi|au cua minh|au cua em|xem au|dem au)$/.test(f) ||
    (/\bau\b/.test(f) && /\b(tong|bao nhieu|may|dem|cua toi|cua minh|cua em|xem|quan ly|phu trach|thong ke|tra|so luong)\b/.test(f)) ||
    /\b(toi|minh|em)\s+(dang\s+)?(quan ly|phu trach)\s+(bao nhieu|may|tong)\b/.test(f) ||
    /\b(dem|tong|bao nhieu|may|so luong)\s+(tong\s+)?(au|kh|khach hang|hd|hop dong)\s+(ma\s+)?(toi\s+|minh\s+|em\s+)?(dang\s+)?(quan ly|phu trach)\b/.test(f) ||
    /\b(quan ly|phu trach)\s+(bao nhieu|may)\s+(au|kh|khach hang|hd|hop dong)\b/.test(f);
  if (asksSelfAu) {
    return { kind: 'summary' };
  }

  return null;
}

export function parseAuYesNoChoice(text: string): 'yes' | 'no' | 'other' {
  const f = foldVi(text).replace(/[?!.,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!f) return 'other';
  if (
    /^(khong|ko|k|khong can|ko can|k can|thoi|khoi|khoi can|cam on|ok cam on|ok thoi|oke thoi|oke cam on|thanks|thank you|tks|huy|khong nha|khong nhe|thoi nhe|thoi nha|thoi cam on|khong dau|da khong|da thoi|da cam on|de sau)$/.test(
      f
    )
  ) {
    return 'no';
  }
  if (
    /^(co|co a|co nha|co nhe|co chu|co giup minh|da|da co|vang|u|uk|uh|ok|oke|okay|okie|ok luon|ok di|gui|gui di|gui giup|gui giup minh|gui minh|gui cho minh|gui luon|xem|xem di|cho xem|cho minh xem|chi tiet|xem chi tiet|bung ra|mo ra|show|show di|can|can a|yes|y|duoc|duoc do|duoc luon|duoc nhe|duoc nha|send)$/.test(
      f
    )
  ) {
    return 'yes';
  }
  return 'other';
}

export function parseAuShdFollowUpChoice(text: string): 'info' | 'bill' | 'no' | 'other' {
  const f = foldVi(text).replace(/[?!.,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!f) return 'other';
  if (/\b(cuoc|liet ke|no cuoc|bill|hoa don)\b/.test(f)) return 'bill';
  if (/\b(thong tin|chi tiet|ho so|xem hd|xem hop dong|dia chi|ten kh)\b/.test(f)) return 'info';
  const yn = parseAuYesNoChoice(text);
  if (yn === 'no') return 'no';
  return 'other';
}

export function buildAuMenuReply(profile: EmployeeProfile): NestsuReply {
  const access = getKpiAccessLevel(profile);
  const actions: NestsuMenuAction[] = [
    {
      id: 'au-m-shd',
      icon: '🔎',
      label: 'Ai quản lý HĐ?',
      desc: 'Tra KTV Chính & KTV kiêm nhiệm theo Số HĐ (24/7)',
      actionKey: 'au:ask_shd',
    },
    {
      id: 'au-m-sum',
      icon: '📊',
      label: 'Tổng AU của tôi',
      desc: 'Đếm tổng hợp đồng bạn đang làm KTV Chính',
      actionKey: 'au:run:summary',
    },
    {
      id: 'au-m-str',
      icon: '🛣️',
      label: 'Tuyến đường quản lý',
      desc: 'Thống kê theo tên đường (> 10 KH hiện ngay, ≤ 10 KH gom gọn)',
      actionKey: 'au:run:streets',
    },
  ];
  if (access !== 'self') {
    actions.push({
      id: 'au-m-staff',
      icon: '👥',
      label: 'Xem AU KTV khác',
      desc: access === 'admin' ? 'Tra hộ tổng AU & tuyến đường KTV bất kỳ' : 'Tra hộ KTV thuộc đội bạn quản lý',
      actionKey: 'au:ask_staff:summary',
    });
  }
  actions.push(
    { id: 'au-m-back', icon: '⬅️', label: 'Mục Tra Cứu khác', actionKey: 'menu:tracuu' },
    { id: 'au-m-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' }
  );
  return {
    tag: 'Quản lý AU / KTV',
    text:
      'Mình có thể tra nhanh phân công quản lý AU hoạt động 24/7. Bạn chọn nhanh một mục bên dưới hoặc hỏi trực tiếp (VD: "ai quản lý SGAFN8012", "tôi đang quản lý bao nhiêu", "tuyến đường"):',
    actions,
    actionLayout: 'list',
    suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
    pendingIntent: null,
  };
}

export function buildAuShdPrompt(invalidMsg?: string): NestsuReply {
  return {
    tag: 'Quản lý AU / KTV',
    text:
      invalidMsg ||
      'Bạn nhập giúp mình Số Hợp Đồng cần xem KTV quản lý nhé (VD: SGAFN8012). Mình sẽ trả về KTV Chính và KTV kiêm nhiệm nếu có (gõ "hủy" để quay lại).',
    suggestedPlaceholder: AU_SHD_PLACEHOLDER,
    focusInput: true,
    pendingIntent: { type: 'au_shd' },
    actionLayout: 'grid',
    actions: [
      { id: 'au-shd-back', icon: '⬅️', label: 'Mục Quản lý AU', actionKey: 'tracuu:au' },
      { id: 'au-shd-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
    ],
  };
}

export function buildAuStaffPrompt(mode: 'summary' | 'streets', invalidMsg?: string): NestsuReply {
  const modeLabel = mode === 'streets' ? 'tuyến đường quản lý' : 'tổng AU quản lý';
  return {
    tag: 'Quản lý AU / KTV',
    text:
      invalidMsg ||
      `Bạn nhập tài khoản KTV, Mã NV hoặc họ tên nhân sự cần xem ${modeLabel} nhé (gõ "hủy" để quay lại).`,
    suggestedPlaceholder: AU_STAFF_PLACEHOLDER,
    focusInput: true,
    pendingIntent: { type: 'au_staff_query', mode },
    actionLayout: 'grid',
    actions: [
      { id: 'au-stf-back', icon: '⬅️', label: 'Mục Quản lý AU', actionKey: 'tracuu:au' },
      { id: 'au-stf-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
    ],
  };
}

function auStatusTone(rawStatus: string): 'pass' | 'fail' | 'default' {
  const f = foldVi(rawStatus);
  if (f === 'active' || f.includes('hoat dong')) return 'pass';
  if (f.includes('tam ngung') || f.includes('ngung')) return 'fail';
  return 'default';
}

function buildAuSharedErrorReply(
  data: any,
  mode: 'summary' | 'streets',
  retryActionKey: string
): NestsuReply | null {
  if (!data || !data.ok) {
    const rawMsg = String(data?.msg || '');
    if (data?.expired) {
      return {
        tag: 'Phiên hết hạn',
        isError: true,
        text: rawMsg || 'Phiên đăng nhập đã hết hạn, bạn vui lòng đăng nhập lại nhé.',
        pendingIntent: null,
        actions: AFTER_LOOKUP_ACTIONS,
        actionLayout: 'grid',
      };
    }
    return {
      tag: 'NestSu tạm bận',
      isError: true,
      text: /action không hợp lệ|unsupported action/i.test(rawMsg)
        ? 'Hệ thống NestSu đang được cập nhật phiên bản mới cho tính năng Quản lý AU. Bạn vui lòng thử lại sau ít phút nhé!'
        : AU_UNAVAILABLE_TEXT,
      pendingIntent: null,
      suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
      actionLayout: 'grid',
      actions: [
        { id: 'au-err-retry', icon: '🔄', label: 'Thử lại', actionKey: retryActionKey },
        { id: 'au-err-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
      ],
    };
  }

  const status = String(data.status || '').toUpperCase();
  if (status === 'NO_IDENTITY') {
    return {
      tag: 'Chưa có thông tin',
      text:
        String(data.msg || '').trim() ||
        'Tài khoản này chưa được gắn mã tài khoản kỹ thuật trong danh sách nhân sự nên NestSu chưa thể đếm AU.',
      pendingIntent: null,
      suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
      actionLayout: 'grid',
      actions: [
        { id: 'au-ni-menu', icon: '👤', label: 'Mục Quản lý AU', actionKey: 'tracuu:au' },
        { id: 'au-ni-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
      ],
    };
  }
  if (status === 'FORBIDDEN') {
    return {
      tag: 'Không có quyền',
      text:
        String(data.msg || '').trim() ||
        'Bạn không có quyền xem thống kê AU của nhân sự này.',
      pendingIntent: null,
      suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
      actionLayout: 'grid',
      actions: [
        { id: 'au-fb-self', icon: '📊', label: 'Tổng AU của tôi', actionKey: 'au:run:summary' },
        { id: 'au-fb-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
      ],
    };
  }
  if (status === 'AMBIGUOUS' && Array.isArray(data.candidates) && data.candidates.length > 0) {
    const actions: NestsuMenuAction[] = data.candidates.slice(0, 8).map((c: any, idx: number) => {
      const pickKey = String(c.account || c.code || c.name || '').trim();
      const descParts = [c.account, c.code, c.block].filter(Boolean);
      return {
        id: `au-cand-${idx}`,
        icon: '👤',
        label: String(c.name || c.account || 'Nhân sự'),
        desc: descParts.join(' • ') || undefined,
        actionKey: buildAuActionKey(mode, pickKey),
      };
    });
    actions.push({ id: 'au-cand-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' });
    return {
      tag: 'Chọn nhân sự',
      text:
        String(data.msg || '').trim() ||
        'Có nhiều nhân sự khớp với từ khóa bạn nhập. Bạn chọn đúng một người bên dưới nhé:',
      pendingIntent: null,
      actions,
      actionLayout: 'list',
    };
  }
  if (status === 'NO_DATA') {
    return {
      tag: 'Không có dữ liệu',
      text:
        String(data.msg || '').trim() ||
        'Không tìm thấy dữ liệu AU phù hợp trong danh sách.',
      pendingIntent: null,
      suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
      actionLayout: 'grid',
      actions: [
        { id: 'au-nd-menu', icon: '👤', label: 'Mục Quản lý AU', actionKey: 'tracuu:au' },
        { id: 'au-nd-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
      ],
    };
  }
  if (status !== 'FOUND') {
    return {
      tag: 'NestSu tạm bận',
      isError: true,
      text: AU_UNAVAILABLE_TEXT,
      pendingIntent: null,
      actionLayout: 'grid',
      actions: [
        { id: 'au-un-retry', icon: '🔄', label: 'Thử lại', actionKey: retryActionKey },
        { id: 'au-un-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
      ],
    };
  }
  return null;
}

export function buildAuByShdReply(
  data: any,
  requestedShd: string,
  opts?: { offlineNote?: string }
): NestsuReply {
  const shd = String(data?.shd || requestedShd || '').trim().toUpperCase();
  const canLookupDetail = SHD_REGEX.test(shd);

  if (!data || !data.ok || String(data.status || '').toUpperCase() === 'UNAVAILABLE') {
    const rawMsg = String(data?.msg || '');
    return {
      tag: 'NestSu tạm bận',
      isError: true,
      text: /action không hợp lệ|unsupported action/i.test(rawMsg)
        ? 'Hệ thống NestSu đang được cập nhật phiên bản mới cho tính năng Quản lý AU. Bạn vui lòng thử lại sau ít phút nhé!'
        : AU_UNAVAILABLE_TEXT,
      pendingIntent: null,
      actionLayout: 'grid',
      actions: [
        ...(shd ? [{ id: 'au-shd-retry', icon: '🔄', label: 'Thử lại', actionKey: `au:run:shd:${encodeActionPart(shd)}` }] : []),
        { id: 'au-shd-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
      ],
    };
  }

  const status = String(data.status || '').toUpperCase();
  if (status === 'INVALID') {
    return buildAuShdPrompt(`"${shd || requestedShd}" chưa đúng định dạng Số Hợp Đồng. Bạn nhập lại giúp mình (VD: SGAFN8012) hoặc gõ "hủy" để quay lại nhé.`);
  }
  if (status === 'NO_DATA' || !Array.isArray(data.matches) || data.matches.length === 0) {
    return {
      tag: 'Quản lý AU / KTV',
      text: `Không tìm thấy hợp đồng ${shd} trong danh sách quản lý AU.`,
      pendingIntent: null,
      suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
      actionLayout: 'grid',
      actions: [
        ...(canLookupDetail ? [{ id: 'au-nd-info', icon: '📄', label: 'Thông Tin HĐ', actionKey: `shd:run:${shd}` }] : []),
        { id: 'au-nd-other', icon: '🔎', label: 'Tra HĐ khác', actionKey: 'au:ask_shd' },
        { id: 'au-nd-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
      ],
    };
  }

  const matches: any[] = data.matches;
  const sections: NestsuResultField[][] = [];
  const sectionTitles: (string | undefined)[] = [];
  const summaryLines: string[] = [];

  matches.forEach((m, idx) => {
    const rows: NestsuResultField[] = [
      { label: 'Số HĐ', value: shd, highlight: true },
      {
        label: 'KTV Chính',
        value: m?.ktvMain?.label || 'Chưa phân công',
        highlight: true,
        tone: m?.ktvMain?.label ? 'pass' : 'muted',
      },
    ];
    if (m?.ktvSub?.label) {
      rows.push({ label: 'KTV kiêm nhiệm', value: m.ktvSub.label, highlight: true });
    }
    const streetParts = [String(m?.street || '').trim(), String(m?.ward || '').trim()].filter(Boolean);
    if (streetParts.length > 0) {
      rows.push({ label: 'Tên đường', value: streetParts.join(', ') });
    }
    if (m?.block) rows.push({ label: 'Block', value: String(m.block) });
    if (m?.service) rows.push({ label: 'Loại dịch vụ', value: String(m.service) });
    if (m?.status) {
      rows.push({ label: 'Tình trạng HĐ', value: String(m.status), tone: auStatusTone(String(m.status)) });
    }
    if (m?.tapDiem) rows.push({ label: 'Tập điểm', value: String(m.tapDiem) });

    sections.push(rows);
    if (matches.length > 1) {
      sectionTitles.push(`Bản ghi #${idx + 1}${m?.rowNum ? ` (dòng ${m.rowNum})` : ''}`);
    }
    summaryLines.push(
      `KTV Chính: ${m?.ktvMain?.label || 'Chưa phân công'}` +
        (m?.ktvSub?.label ? ` • KTV kiêm nhiệm: ${m.ktvSub.label}` : '')
    );
  });

  if (matches.length > 1) {
    sections[0].push({
      label: 'Lưu ý',
      value: `Hợp đồng này xuất hiện ${data.matchCount || matches.length} dòng trên danh sách${data.truncated ? ' (đang hiện tối đa 10 dòng)' : ''}.`,
      tone: 'muted',
    });
  }

  const actions: NestsuMenuAction[] = [];
  if (canLookupDetail) {
    actions.push(
      {
        id: 'au-shd-info',
        icon: '📄',
        label: 'Thông Tin HĐ',
        desc: 'Xem chi tiết khách hàng',
        actionKey: `shd:run:${shd}`,
      },
      {
        id: 'au-shd-bill',
        icon: '💳',
        label: 'Liệt Kê Cước',
        desc: 'Xem trả trước / trả sau & nợ',
        actionKey: `bill:run:${shd}`,
        accentBg: '#EFF6FF',
        accentBorder: '#BFDBFE',
        accentText: '#1D4ED8',
      }
    );
  }
  actions.push(
    { id: 'au-shd-other', icon: '🔎', label: 'Tra HĐ khác', actionKey: 'au:ask_shd' },
    { id: 'au-shd-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' }
  );

  const baseFollowUp = canLookupDetail
    ? `Mình có thể xem thêm Thông Tin HĐ hoặc Liệt Kê Cước của hợp đồng ${shd}, bạn có cần mình kiểm tra không?`
    : undefined;
  const followUpText = opts?.offlineNote
    ? `${opts.offlineNote}${baseFollowUp ? `\n${baseFollowUp}` : ''}`
    : baseFollowUp;

  return {
    tag: 'NestSu • Quản lý AU',
    text: `Phân công quản lý hợp đồng ${shd}:\n${summaryLines.join('\n')}`,
    card: {
      title: `Quản lý HĐ ${shd}`,
      subtitle: data.updatedAt ? `Cập nhật ${data.updatedAt}` : 'Tra cứu 24/7',
      sections,
      ...(sectionTitles.length > 0 ? { sectionTitles } : {}),
    },
    followUpText,
    pendingIntent: canLookupDetail ? { type: 'au_shd_followup', shd } : null,
    suggestedPlaceholder: canLookupDetail
      ? 'Trả lời "thông tin HĐ", "cước", "không" hoặc nhập Số HĐ khác...'
      : DEFAULT_INPUT_PLACEHOLDER,
    actions,
    actionLayout: 'grid',
  };
}

export function buildAuSummaryReply(
  data: any,
  context?: { target?: string; access?: NestsuKpiAccessLevel }
): NestsuReply {
  const target = cleanAuInput(context?.target || '');
  const retryKey = buildAuActionKey('summary', target);
  const errReply = buildAuSharedErrorReply(data, 'summary', retryKey);
  if (errReply) return errReply;

  const ktv = data.ktv || {};
  const isSelf = !!ktv.isSelf;
  const subject = isSelf ? 'bạn' : String(ktv.label || target || 'KTV này');
  const ktvTarget = isSelf ? '' : String(ktv.account || target || '');
  const access: NestsuKpiAccessLevel = data.access || context?.access || 'self';

  const totalMain = Number(data.totalMain) || 0;
  const activeMain = Number(data.activeMain) || 0;
  const suspendedMain = Number(data.suspendedMain) || 0;
  const otherMain = Number(data.otherMain) || 0;
  const duplicateMain = Number(data.duplicateMain) || 0;
  const totalSub = Number(data.totalSub) || 0;
  const threshold = Number(data.threshold) || 10;
  const totalStreets = Number(data.totalStreets) || 0;
  const majorStreetCount = Number(data.majorStreetCount) || 0;
  const smallStreetCount = Number(data.smallStreetCount) || 0;

  if (totalMain === 0 && totalSub === 0) {
    const actions: NestsuMenuAction[] = [
      { id: 'au-z-ref', icon: '🔄', label: 'Làm mới dữ liệu', actionKey: buildAuActionKey('summary_refresh', ktvTarget) },
    ];
    if (access !== 'self') {
      actions.push({ id: 'au-z-staff', icon: '👥', label: 'Xem AU KTV khác', actionKey: 'au:ask_staff:summary' });
    }
    actions.push({ id: 'au-z-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' });
    return {
      tag: 'NestSu • Quản lý AU',
      text: `Hiện ${subject} không có hợp đồng nào được phân công trên danh sách quản lý AU (0 AU).`,
      pendingIntent: null,
      suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
      actions,
      actionLayout: 'grid',
    };
  }

  const rows: NestsuResultField[] = [
    { label: 'KTV Chính', value: `${fmtAuInt(totalMain)} AU`, highlight: true, tone: 'pass' },
  ];
  const stParts: string[] = [];
  if (activeMain > 0) stParts.push(`${fmtAuInt(activeMain)} Active`);
  if (suspendedMain > 0) stParts.push(`${fmtAuInt(suspendedMain)} Tạm ngưng`);
  if (otherMain > 0) stParts.push(`${fmtAuInt(otherMain)} Khác`);
  if (stParts.length > 0 && totalMain > 0) {
    rows.push({ label: 'Tình trạng HĐ', value: stParts.join(' • ') });
  }
  if (totalSub > 0) {
    rows.push({ label: 'KTV kiêm nhiệm', value: `${fmtAuInt(totalSub)} AU`, highlight: true });
  }
  if (totalMain > 0) {
    rows.push({
      label: 'Số tuyến đường',
      value: `${fmtAuInt(totalStreets)} tuyến (${majorStreetCount} tuyến > ${threshold} KH • ${smallStreetCount} tuyến ≤ ${threshold} KH)`,
    });
  }
  if (duplicateMain > 0) {
    rows.push({
      label: 'Ghi chú',
      value: `Đã loại trừ ${fmtAuInt(duplicateMain)} dòng trùng Số HĐ khi đếm KTV Chính`,
      tone: 'muted',
    });
  }
  if (data.updatedAt) {
    rows.push({
      label: 'Dữ liệu lúc',
      value: `${data.updatedAt}${data.fromCache ? ' (đệm)' : ''}${data.refreshCooldown ? ' • Vừa làm mới' : ''}`,
      tone: 'muted',
    });
  }

  const actions: NestsuMenuAction[] = [];
  if (totalMain > 0) {
    actions.push({
      id: 'au-sum-str',
      icon: '🛣️',
      label: 'Xem theo tuyến đường',
      desc: `Hiện tuyến > ${threshold} KH`,
      actionKey: buildAuActionKey('streets', ktvTarget),
      accentBg: '#EFF6FF',
      accentBorder: '#BFDBFE',
      accentText: '#1D4ED8',
    });
  }
  actions.push({
    id: 'au-sum-ref',
    icon: '🔄',
    label: 'Làm mới dữ liệu',
    actionKey: buildAuActionKey('summary_refresh', ktvTarget),
  });
  if (access !== 'self') {
    actions.push({ id: 'au-sum-staff', icon: '👥', label: 'Xem AU KTV khác', actionKey: 'au:ask_staff:summary' });
  }
  actions.push({ id: 'au-sum-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' });

  const canOfferStreets = totalMain > 0;
  return {
    tag: 'NestSu • Tổng AU',
    text:
      `${isSelf ? 'Bạn' : subject} hiện đang quản lý ${fmtAuInt(totalMain)} AU (KTV Chính)` +
      (totalSub > 0 ? ` và ${fmtAuInt(totalSub)} AU (KTV kiêm nhiệm)` : '') +
      '.',
    card: {
      title: isSelf ? 'Tổng AU bạn quản lý' : `Tổng AU • ${ktv.name || ktv.account || target}`,
      subtitle: [ktv.label, ktv.block].filter(Boolean).join(' • ') || undefined,
      sections: [rows],
    },
    followUpText: canOfferStreets
      ? `Bạn có muốn mình thống kê chi tiết ${fmtAuInt(totalMain)} AU này theo từng tuyến đường (hiện các tuyến > ${threshold} KH trước) không?`
      : undefined,
    pendingIntent: canOfferStreets ? { type: 'au_summary_followup', target: ktvTarget || undefined } : null,
    suggestedPlaceholder: canOfferStreets
      ? 'Trả lời "có", "không" hoặc nhập Số HĐ / câu hỏi khác...'
      : DEFAULT_INPUT_PLACEHOLDER,
    actions,
    actionLayout: 'grid',
  };
}

export function buildAuStreetsReply(
  data: any,
  context?: { target?: string; includeSmall?: boolean; streetQuery?: string; access?: NestsuKpiAccessLevel }
): NestsuReply {
  const target = cleanAuInput(context?.target || '');
  const streetQuery = cleanAuInput(data?.streetQuery || context?.streetQuery || '');
  const includeSmall = !!(data?.includeSmall ?? context?.includeSmall);
  const retryKey = streetQuery
    ? buildAuStreetQueryActionKey(streetQuery, target)
    : buildAuActionKey(includeSmall ? 'streets_all' : 'streets', target);
  const errReply = buildAuSharedErrorReply(data, 'streets', retryKey);
  if (errReply) return errReply;

  const ktv = data.ktv || {};
  const isSelf = !!ktv.isSelf;
  const subject = isSelf ? 'bạn' : String(ktv.label || target || 'KTV này');
  const ktvTarget = isSelf ? '' : String(ktv.account || target || '');
  const access: NestsuKpiAccessLevel = data.access || context?.access || 'self';

  const totalMain = Number(data.totalMain) || 0;
  const activeMain = Number(data.activeMain) || 0;
  const suspendedMain = Number(data.suspendedMain) || 0;
  const totalSub = Number(data.totalSub) || 0;
  const duplicateMain = Number(data.duplicateMain) || 0;
  const threshold = Number(data.threshold) || 10;
  const totalStreets = Number(data.totalStreets) || 0;

  if (totalMain === 0) {
    return {
      tag: 'NestSu • Tuyến đường',
      text: `Hiện ${subject} không có hợp đồng KTV Chính nào để thống kê theo tuyến đường (0 AU).`,
      pendingIntent: null,
      actions: [
        { id: 'au-sz-sum', icon: '📊', label: 'Xem tổng AU', actionKey: buildAuActionKey('summary', ktvTarget) },
        { id: 'au-sz-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
      ],
      actionLayout: 'grid',
    };
  }

  // Nhánh tìm 1 tuyến đường cụ thể
  if (data.mode === 'search' || streetQuery) {
    const matched: any[] = Array.isArray(data.matched) ? data.matched : [];
    const matchedTotal = Number(data.matchedTotal) || 0;
    const actions: NestsuMenuAction[] = [
      { id: 'au-sq-all', icon: '🛣️', label: 'Tất cả tuyến đường', actionKey: buildAuActionKey('streets', ktvTarget) },
      { id: 'au-sq-sum', icon: '📊', label: 'Xem tổng AU', actionKey: buildAuActionKey('summary', ktvTarget) },
      { id: 'au-sq-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
    ];
    if (matched.length === 0) {
      return {
        tag: 'NestSu • Tuyến đường',
        text: `Không tìm thấy tuyến đường nào khớp với "${streetQuery}" trong ${fmtAuInt(totalMain)} AU KTV Chính của ${subject}.`,
        pendingIntent: null,
        actions,
        actionLayout: 'grid',
      };
    }
    const rows: NestsuResultField[] = matched.map((it) => ({
      label: String(it.street || ''),
      value: `${fmtAuInt(it.count)} KH (${fmtAuPct(Number(it.count) || 0, totalMain)})`,
      highlight: matched.length === 1,
      tone: it.isBlank ? 'muted' : 'default',
    }));
    if (matched.length > 1) {
      rows.push({
        label: 'Tổng nhóm khớp',
        value: `${fmtAuInt(matchedTotal)} KH (${fmtAuPct(matchedTotal, totalMain)})`,
        highlight: true,
        tone: 'pass',
      });
    }
    if ((Number(data.matchedCount) || 0) > matched.length) {
      rows.push({
        label: 'Lưu ý',
        value: `Đang hiển thị ${matched.length}/${data.matchedCount} tuyến khớp đầu tiên.`,
        tone: 'muted',
      });
    }
    return {
      tag: 'NestSu • Tuyến đường',
      text: `Tuyến đường khớp "${streetQuery}" của ${subject}: ${fmtAuInt(matchedTotal)} KH.`,
      card: {
        title: `Tuyến đường: ${streetQuery}`,
        subtitle: [ktv.label, `Tổng ${fmtAuInt(totalMain)} AU`].filter(Boolean).join(' • '),
        sections: [rows],
      },
      pendingIntent: null,
      actions,
      actionLayout: 'grid',
    };
  }

  // Nhánh danh sách tuyến đường (> 10 KH hiện ngay, <= 10 KH gom gọn)
  const major: any[] = Array.isArray(data.major) ? data.major : [];
  const small: any[] = Array.isArray(data.small) ? data.small : [];
  const smallStreetCount = Number(data?.smallSummary?.streetCount) || 0;
  const smallCustomerCount = Number(data?.smallSummary?.customerCount) || 0;

  const overviewRows: NestsuResultField[] = [
    { label: 'Tổng AU (KTV Chính)', value: `${fmtAuInt(totalMain)} AU`, highlight: true, tone: 'pass' },
  ];
  if (suspendedMain > 0) {
    overviewRows.push({
      label: 'Tình trạng HĐ',
      value: `${fmtAuInt(activeMain)} Active • ${fmtAuInt(suspendedMain)} Tạm ngưng`,
    });
  }
  overviewRows.push({ label: 'Tổng tuyến đường', value: `${fmtAuInt(totalStreets)} tuyến` });
  if (totalSub > 0) {
    overviewRows.push({
      label: 'KTV kiêm nhiệm',
      value: `${fmtAuInt(totalSub)} AU (tách riêng, không cộng vào tuyến)`,
      tone: 'muted',
    });
  }
  if (duplicateMain > 0) {
    overviewRows.push({
      label: 'Ghi chú',
      value: `Đã loại trừ ${fmtAuInt(duplicateMain)} dòng trùng Số HĐ`,
      tone: 'muted',
    });
  }

  const majorRows: NestsuResultField[] =
    major.length > 0
      ? major.map((it) => ({
          label: String(it.street || ''),
          value: `${fmtAuInt(it.count)} KH (${fmtAuPct(Number(it.count) || 0, totalMain)})`,
          tone: it.isBlank ? 'muted' : 'default',
        }))
      : [{ label: 'Ghi chú', value: `Không có tuyến đường nào có trên ${threshold} KH.`, tone: 'muted' }];

  const sections: NestsuResultField[][] = [overviewRows, majorRows];
  const sectionTitles: (string | undefined)[] = [
    'Tổng quan',
    `Tuyến đường > ${threshold} KH (${major.length})`,
  ];

  let followUpText: string | undefined;
  let pendingIntent: NestsuPendingIntent = null;
  const actions: NestsuMenuAction[] = [];

  if (smallStreetCount > 0 && !includeSmall) {
    majorRows.push({
      label: `Tuyến nhỏ (≤ ${threshold} KH)`,
      value: `Còn ${fmtAuInt(smallStreetCount)} tuyến — tổng ${fmtAuInt(smallCustomerCount)} KH`,
      tone: 'muted',
    });
    followUpText = `Còn ${fmtAuInt(smallStreetCount)} tuyến đường nhỏ (≤ ${threshold} KH, tổng ${fmtAuInt(smallCustomerCount)} KH) đã được gom gọn. Bạn có muốn mình gửi chi tiết các tuyến này không?`;
    pendingIntent = { type: 'au_streets_followup', target: ktvTarget || undefined, smallStreetCount };
    actions.push({
      id: 'au-str-small',
      icon: '📋',
      label: `Xem ${fmtAuInt(smallStreetCount)} tuyến nhỏ`,
      desc: `Tổng ${fmtAuInt(smallCustomerCount)} KH (≤ ${threshold} KH)`,
      actionKey: buildAuActionKey('streets_all', ktvTarget),
      accentBg: '#EFF6FF',
      accentBorder: '#BFDBFE',
      accentText: '#1D4ED8',
    });
  } else if (smallStreetCount > 0 && includeSmall) {
    const smallRows: NestsuResultField[] = small.map((it) => ({
      label: String(it.street || ''),
      value: `${fmtAuInt(it.count)} KH`,
      tone: it.isBlank ? 'muted' : 'default',
    }));
    if (data.smallTruncated) {
      smallRows.push({
        label: 'Lưu ý',
        value: `Đang hiện ${small.length}/${smallStreetCount} tuyến nhỏ đầu tiên. Bạn có thể hỏi trực tiếp tên 1 tuyến để xem chính xác.`,
        tone: 'muted',
      });
    }
    sections.push(smallRows);
    sectionTitles.push(`Tuyến nhỏ ≤ ${threshold} KH (${smallStreetCount})`);
    followUpText =
      'Bạn có thể hỏi nhanh 1 tuyến cụ thể (VD: "đường Lê Văn Việt có bao nhiêu KH") hoặc gửi Số HĐ để NestSu tra cứu thêm nhé!';
  } else {
    followUpText =
      `Toàn bộ tuyến đường của ${subject} đều có trên ${threshold} KH và đã hiển thị đầy đủ ở trên. Bạn cần kiểm tra thêm Số HĐ hay KPIs không?`;
  }

  actions.push(
    {
      id: 'au-str-ref',
      icon: '🔄',
      label: 'Làm mới dữ liệu',
      actionKey: buildAuActionKey(includeSmall ? 'streets_all_refresh' : 'streets_refresh', ktvTarget),
    },
    { id: 'au-str-sum', icon: '📊', label: 'Xem tổng AU', actionKey: buildAuActionKey('summary', ktvTarget) }
  );
  if (access !== 'self') {
    actions.push({ id: 'au-str-staff', icon: '👥', label: 'Xem KTV khác', actionKey: 'au:ask_staff:streets' });
  }
  actions.push({ id: 'au-str-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' });

  const subtitleParts = [
    ktv.label,
    data.updatedAt ? `Lúc ${data.updatedAt}` : '',
    data.refreshCooldown ? 'Vừa làm mới' : '',
  ].filter(Boolean);

  return {
    tag: 'NestSu • Tuyến đường',
    text:
      `Thống kê tuyến đường của ${subject}: ${fmtAuInt(totalMain)} AU trên ${fmtAuInt(totalStreets)} tuyến ` +
      `(${major.length} tuyến > ${threshold} KH, ${smallStreetCount} tuyến ≤ ${threshold} KH).`,
    card: {
      title: isSelf ? 'Tuyến đường bạn quản lý' : `Tuyến đường • ${ktv.name || ktv.account || target}`,
      subtitle: subtitleParts.join(' • ') || undefined,
      sections,
      sectionTitles,
    },
    followUpText,
    pendingIntent,
    suggestedPlaceholder:
      smallStreetCount > 0 && !includeSmall
        ? 'Trả lời "có", "xem chi tiết", "không" hoặc nhập tên đường...'
        : DEFAULT_INPUT_PLACEHOLDER,
    actions,
    actionLayout: 'grid',
  };
}

export function mergeAuIntoShdReply(shdReply: NestsuReply, auData: any, shd: string): NestsuReply {
  if (!auData || !auData.ok) return shdReply;
  const status = String(auData.status || '').toUpperCase();

  if (shdReply.isError) {
    if (status === 'FOUND' && Array.isArray(auData.matches) && auData.matches.length > 0) {
      return buildAuByShdReply(auData, shd, {
        offlineNote: 'Chi tiết hợp đồng hiện tạm chưa sẵn sàng, mình gửi trước thông tin KTV đang quản lý 24/7 nhé!',
      });
    }
    return shdReply;
  }

  if (!shdReply.card) return shdReply;

  const auRows: NestsuResultField[] = [];
  const textExtra: string[] = [];
  if (status === 'FOUND' && Array.isArray(auData.matches) && auData.matches.length > 0) {
    const matches: any[] = auData.matches;
    if (matches.length === 1) {
      const m = matches[0];
      const mainLabel = m?.ktvMain?.label || 'Chưa phân công';
      auRows.push({
        label: 'KTV Chính',
        value: mainLabel,
        highlight: true,
        tone: m?.ktvMain?.label ? 'pass' : 'muted',
      });
      textExtra.push(`KTV Chính: ${mainLabel}`);
      if (m?.ktvSub?.label) {
        auRows.push({ label: 'KTV kiêm nhiệm', value: m.ktvSub.label, highlight: true });
        textExtra.push(`KTV kiêm nhiệm: ${m.ktvSub.label}`);
      }
      if (m?.street) auRows.push({ label: 'Tên đường', value: String(m.street) });
      if (m?.block) auRows.push({ label: 'Block', value: String(m.block) });
    } else {
      matches.forEach((m, idx) => {
        const mainLabel = m?.ktvMain?.label || 'Chưa phân công';
        const subSuffix = m?.ktvSub?.label ? ` • Kiêm nhiệm: ${m.ktvSub.label}` : '';
        auRows.push({
          label: `KTV Chính (#${idx + 1})`,
          value: `${mainLabel}${subSuffix}`,
          highlight: idx === 0,
        });
        textExtra.push(`KTV Chính (#${idx + 1}): ${mainLabel}${subSuffix}`);
      });
    }
  } else if (status === 'NO_DATA') {
    auRows.push({
      label: 'KTV Chính',
      value: 'Chưa có trên danh sách quản lý AU',
      tone: 'muted',
    });
    textExtra.push('KTV Chính: Chưa có trên danh sách quản lý AU');
  } else {
    return shdReply;
  }

  const prevSections = Array.isArray(shdReply.card.sections) ? shdReply.card.sections : [];
  const prevTitles = Array.isArray(shdReply.card.sectionTitles)
    ? [...shdReply.card.sectionTitles]
    : prevSections.map((_, i) => (i === 0 ? 'Thông tin hợp đồng' : undefined));
  return {
    ...shdReply,
    text: textExtra.length > 0 ? `${shdReply.text}\n${textExtra.join('\n')}` : shdReply.text,
    card: {
      ...shdReply.card,
      sections: [...prevSections, auRows],
      sectionTitles: [...prevTitles, 'Phân công quản lý AU'],
    },
  };
}

async function fetchAuByShdRaw(shd: string, email: string): Promise<any | null> {
  try {
    return await callAppsScriptJsonApi<any>({
      action: 'nestsuAuByShd',
      token: '',
      email,
      shd,
    });
  } catch {
    return null;
  }
}

async function runAuByShdLookup(
  rawShd: string,
  profile: EmployeeProfile,
  onProgress?: (label: string) => void
): Promise<NestsuReply> {
  const shd = extractAuShdFromText(rawShd, true) || String(rawShd || '').replace(/\s+/g, '').toUpperCase();
  if (!AU_SHD_FLEX_REGEX.test(shd)) {
    return buildAuShdPrompt(
      `"${cleanAuInput(rawShd)}" chưa đúng định dạng Số Hợp Đồng (VD: SGAFN8012). Bạn nhập lại giúp mình hoặc gõ "hủy" để quay lại nhé.`
    );
  }
  onProgress?.(`NestSu đang kiểm tra KTV quản lý hợp đồng ${shd}...`);
  const email = String(profile?.email || '').trim().toLowerCase();
  const data = await fetchAuByShdRaw(shd, email);
  return buildAuByShdReply(data, shd);
}

async function runAuSummaryLookup(
  profile: EmployeeProfile,
  opts?: { target?: string; forceRefresh?: boolean },
  onProgress?: (label: string) => void
): Promise<NestsuReply> {
  const target = cleanAuInput(opts?.target || '');
  const access = getKpiAccessLevel(profile);
  onProgress?.(
    opts?.forceRefresh
      ? 'NestSu đang làm mới và thống kê tổng AU...'
      : target
      ? `NestSu đang thống kê tổng AU của ${target}...`
      : 'NestSu đang thống kê tổng AU quản lý...'
  );
  const email = String(profile?.email || '').trim().toLowerCase();
  let data: any = null;
  try {
    data = await callAppsScriptJsonApi<any>({
      action: 'nestsuAuSummary',
      token: '',
      email,
      target: target || undefined,
      forceRefresh: !!opts?.forceRefresh,
    });
  } catch {
    data = null;
  }
  return buildAuSummaryReply(data, { target, access });
}

async function runAuStreetsLookup(
  profile: EmployeeProfile,
  opts?: { target?: string; includeSmall?: boolean; streetQuery?: string; forceRefresh?: boolean },
  onProgress?: (label: string) => void
): Promise<NestsuReply> {
  const target = cleanAuInput(opts?.target || '');
  const streetQuery = cleanAuInput(opts?.streetQuery || '');
  const includeSmall = !!opts?.includeSmall;
  const access = getKpiAccessLevel(profile);
  onProgress?.(
    streetQuery
      ? `NestSu đang kiểm tra tuyến đường "${streetQuery}"...`
      : opts?.forceRefresh
      ? 'NestSu đang làm mới thống kê tuyến đường...'
      : includeSmall
      ? 'NestSu đang lấy chi tiết các tuyến đường nhỏ...'
      : 'NestSu đang thống kê tuyến đường quản lý...'
  );
  const email = String(profile?.email || '').trim().toLowerCase();
  let data: any = null;
  try {
    data = await callAppsScriptJsonApi<any>({
      action: 'nestsuAuStreets',
      token: '',
      email,
      target: target || undefined,
      includeSmall,
      streetQuery: streetQuery || undefined,
      forceRefresh: !!opts?.forceRefresh,
    });
  } catch {
    data = null;
  }
  return buildAuStreetsReply(data, { target, includeSmall, streetQuery, access });
}

async function resolveAuIntentReply(
  intent: NestsuAuIntent,
  profile: EmployeeProfile,
  onProgress?: (label: string) => void
): Promise<NestsuReply> {
  const access = getKpiAccessLevel(profile);
  if (intent.kind === 'menu') return buildAuMenuReply(profile);
  if (intent.kind === 'shd') {
    return intent.shd ? runAuByShdLookup(intent.shd, profile, onProgress) : buildAuShdPrompt();
  }
  const isOwnTarget = (raw?: string): boolean => {
    const t = cleanAuInput(raw || '');
    if (!t) return true;
    const tk = t.replace(/\s+/g, '').toLowerCase();
    const tf = foldVi(t);
    const ownInside = String((profile as any)?.inside || '').replace(/\s+/g, '').toLowerCase();
    const ownCode = String((profile as any)?.code || '').trim().toLowerCase();
    const ownName = foldVi(String(profile?.name || ''));
    return (!!ownInside && tk === ownInside) || (!!ownCode && tk === ownCode) || (!!ownName && tf === ownName);
  };
  if (intent.kind === 'summary') {
    if (intent.askStaff) {
      return access === 'self'
        ? buildAuSummaryReply(
            { ok: true, status: 'FORBIDDEN', msg: 'Bạn chỉ có quyền xem thống kê AU và tuyến đường của chính mình.' },
            { access }
          )
        : buildAuStaffPrompt('summary');
    }
    if (intent.target && access === 'self' && !isOwnTarget(intent.target)) {
      return buildAuSummaryReply(
        { ok: true, status: 'FORBIDDEN', msg: 'Bạn chỉ có quyền xem thống kê AU và tuyến đường của chính mình.' },
        { access }
      );
    }
    return runAuSummaryLookup(profile, { target: isOwnTarget(intent.target) ? '' : intent.target }, onProgress);
  }
  if (intent.target && access === 'self' && !isOwnTarget(intent.target)) {
    return buildAuStreetsReply(
      { ok: true, status: 'FORBIDDEN', msg: 'Bạn chỉ có quyền xem thống kê AU và tuyến đường của chính mình.' },
      { access }
    );
  }
  return runAuStreetsLookup(
    profile,
    {
      target: isOwnTarget(intent.target) ? '' : intent.target,
      streetQuery: intent.streetQuery,
      includeSmall: intent.includeSmall,
    },
    onProgress
  );
}

export function detectBillingIntent(text: string): { shd: string | null } | null {
  const f = foldVi(text).replace(/[?!,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!f) return null;
  if (/\bgoi\s+cuoc\b/.test(f)) return null;
  const hasBillWord =
    /\b(liet\s*ke\s*cuoc|tra(\s*cuu)?\s*cuoc|kiem\s*tra\s*cuoc|no\s*cuoc|tien\s*cuoc|xem\s*cuoc|cuoc\s*thang|cuoc|bill|hoa\s*don)\b/.test(
      f
    );
  if (!hasBillWord) return null;
  const mShd = String(text || '').toUpperCase().match(/\b(SG[A-Z0-9]{5,12})\b/);
  return { shd: mShd ? mShd[1] : null };
}

export function parseBillingFollowUpChoice(text: string): 'yes' | 'no' | 'other' {
  const f = foldVi(text).replace(/[?!.,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!f) return 'other';
  if (
    /^(khong|ko|k|khong can|ko can|k can|thoi|khoi|khoi can|cam on|ok cam on|ok thoi|oke thoi|oke cam on|thanks|thank you|tks|huy|khong nha|khong nhe|thoi nhe|thoi nha|thoi cam on|khong dau|da khong|da thoi|da cam on|de sau)$/.test(
      f
    )
  ) {
    return 'no';
  }
  if (
    /^(co|co a|co nha|co nhe|co chu|co giup minh|da|da co|vang|u|uk|uh|ok|oke|okay|okie|ok luon|ok di|gui|gui di|gui giup|gui giup minh|gui minh|gui cho minh|gui luon|xem|xem di|cho xem|cho minh xem|can|can a|yes|y|duoc|duoc do|duoc luon|duoc nhe|duoc nha|send)$/.test(
      f
    ) ||
    /\b(liet\s*ke\s*cuoc|xem\s*cuoc|kiem\s*tra\s*cuoc|tra\s*cuoc|no\s*cuoc|cuoc)\b/.test(f)
  ) {
    return 'yes';
  }
  return 'other';
}

export function buildBillingShdPrompt(invalidMsg?: string): NestsuReply {
  return {
    tag: 'Tra Cứu Cước',
    text:
      invalidMsg ||
      'Bạn nhập giúp mình Số Hợp Đồng cần kiểm tra cước nhé (VD: SGAFN8012). NestSu sẽ kiểm tra hình thức trả trước / trả sau và tình trạng nợ cước (gõ "hủy" để quay lại).',
    suggestedPlaceholder: BILLING_SHD_PLACEHOLDER,
    focusInput: true,
    pendingIntent: { type: 'billing_shd' },
    actionLayout: 'grid',
    actions: [
      { id: 'bill-back-tc', icon: '⬅️', label: 'Mục Tra Cứu khác', actionKey: 'menu:tracuu' },
      { id: 'bill-back-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
    ],
  };
}

function fmtVnd(val: unknown): string {
  if (val === null || val === undefined || typeof val === 'boolean') return '—';
  const n = Number(val);
  if (!Number.isFinite(n)) return '—';
  const rounded = Math.round(n);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}${String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}đ`;
}

export function buildBillingReply(
  data: any,
  context?: { shd?: string; retryActionKey?: string }
): NestsuReply {
  const shd = String(data?.query || context?.shd || '').trim().toUpperCase();
  const status = String(data?.status || '').toUpperCase();

  if (status === 'NO_DATA') {
    return {
      tag: 'Tra Cứu Cước',
      text: `Không tìm thấy dữ liệu cước cho hợp đồng ${shd || 'này'}.`,
      pendingIntent: null,
      suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
      actionLayout: 'grid',
      actions: [
        { id: 'bill-nd-other', icon: '💳', label: 'Tra cước HĐ khác', actionKey: 'tracuu:cuoc' },
        ...(shd ? [{ id: 'bill-nd-shd', icon: '📄', label: 'Xem Thông Tin HĐ', actionKey: `shd:run:${shd}` }] : []),
        { id: 'bill-nd-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
      ],
    };
  }

  if (
    status !== 'PREPAID_PAID' &&
    status !== 'PREPAID_UNPAID' &&
    status !== 'POSTPAID_PAID' &&
    status !== 'POSTPAID_UNPAID'
  ) {
    return {
      tag: 'NestSu tạm bận',
      isError: true,
      text: BILLING_UNAVAILABLE_TEXT,
      pendingIntent: null,
      suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
      actionLayout: 'grid',
      actions: [
        ...(context?.retryActionKey
          ? [{ id: 'bill-retry', icon: '🔄', label: 'Thử lại', actionKey: context.retryActionKey }]
          : shd
          ? [{ id: 'bill-retry', icon: '🔄', label: 'Thử lại', actionKey: `bill:run:${shd}` }]
          : []),
        { id: 'bill-err-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
      ],
    };
  }

  const isPrepaid = status === 'PREPAID_PAID' || status === 'PREPAID_UNPAID';
  const isUnpaid = status === 'PREPAID_UNPAID' || status === 'POSTPAID_UNPAID';
  const unpaid = data.unpaid || { bill_count: 0, total_amount: 0, rows: [], truncated: false };
  const unpaidCount = Number(unpaid.bill_count || 0);
  const unpaidTotal = Number(unpaid.total_amount || 0);
  const unpaidRows: any[] = Array.isArray(unpaid.rows) ? unpaid.rows : [];
  const cancelled = data.cancelled || { bill_count: 0, total_amount: 0, rows: [], truncated: false };
  const cancelledCount = Number(cancelled.bill_count || 0);
  const cancelledRows: any[] = Array.isArray(cancelled.rows) ? cancelled.rows : [];
  const recentRows: any[] = Array.isArray(data.recent_rows) ? data.recent_rows : [];
  const pager = data.pager || {};

  const summaryFields: NestsuResultField[] = [
    { label: 'Số HĐ', value: shd || '—', highlight: true },
  ];
  if (data.subscriber_code) {
    summaryFields.push({ label: 'Mã thuê bao', value: String(data.subscriber_code) });
  }

  if (isPrepaid) {
    const primary = data.prepaid_primary;
    summaryFields.push({
      label: 'Kết luận',
      value: isUnpaid ? 'KH đang trả trước — còn bill chưa thanh toán đủ' : 'KH đang trả trước — không nợ cước',
      highlight: true,
      tone: isUnpaid ? 'fail' : 'pass',
    });
    if (primary) {
      summaryFields.push({
        label: 'Mốc trả trước',
        value: `${primary.noi_dung} từ ngày ${primary.date || '—'}`,
        highlight: true,
      });
      if (primary.so_tien !== null && primary.so_tien !== undefined) {
        summaryFields.push({
          label: 'Số tiền gói',
          value: `${fmtVnd(primary.so_tien)} (Đã TT: ${fmtVnd(primary.da_tt)})`,
        });
      }
    }
    const otherPrepaid: any[] = (Array.isArray(data.prepaid_items) ? data.prepaid_items : []).filter(
      (it) => !primary || it.noi_dung !== primary.noi_dung || it.date !== primary.date || it.so_tien !== primary.so_tien
    );
    otherPrepaid.forEach((it, idx) => {
      summaryFields.push({
        label: idx === 0 ? 'Trả trước khác' : `Trả trước #${idx + 2}`,
        value: `${it.noi_dung} từ ngày ${it.date || '—'} · ${fmtVnd(it.so_tien)}`,
      });
    });
  } else {
    summaryFields.push({
      label: 'Kết luận',
      value: isUnpaid ? 'KH nợ cước và đang trả sau' : 'KH không nợ cước và đang trả sau',
      highlight: true,
      tone: isUnpaid ? 'fail' : 'pass',
    });
    const mf = data.monthly_fee;
    if (mf && mf.total_amount !== null && mf.total_amount !== undefined) {
      const periodTag = mf.period_display ? ` (${mf.period_display})` : '';
      const mfItems: any[] = Array.isArray(mf.items) ? mf.items : [];
      const extra =
        mfItems.length > 1
          ? `\n${mfItems.map((it) => `• ${it.noi_dung}: ${fmtVnd(it.so_tien)}`).join('\n')}`
          : '';
      summaryFields.push({
        label: 'Cước tháng',
        value: `${fmtVnd(mf.total_amount)}${periodTag}${extra}`,
        highlight: true,
      });
    } else {
      summaryFields.push({
        label: 'Cước tháng',
        value: '— (chưa có dòng cước định kỳ)',
        tone: 'muted',
      });
    }
    if (!isUnpaid) {
      summaryFields.push({
        label: 'Tình trạng TT',
        value: 'Đã thanh toán đủ (Đã TT khớp Số tiền)',
        tone: 'pass',
      });
    }
    if (data.previous_prepaid) {
      summaryFields.push({
        label: 'Trả trước cũ',
        value: `${data.previous_prepaid.noi_dung} từ ngày ${data.previous_prepaid.date || '—'} (đã có cước tháng mới hơn nên chuyển sang trả sau)`,
        tone: 'muted',
      });
    }
  }

  if (isUnpaid) {
    summaryFields.push({
      label: 'Tổng bill nợ',
      value: `${unpaidCount} bill · ${fmtVnd(unpaidTotal)}`,
      highlight: true,
      tone: 'fail',
    });
  }

  const sections: NestsuResultField[][] = [summaryFields];
  const sectionTitles: string[] = ['Tình trạng cước'];

  if (isUnpaid && unpaidRows.length > 0) {
    const debtFields: NestsuResultField[] = unpaidRows.map((r, idx) => ({
      label: `#${idx + 1} · ${r.period_display || r.date || 'Bill'}`,
      value: `${r.noi_dung}\nSố tiền: ${fmtVnd(r.so_tien)} · Đã TT: ${fmtVnd(r.da_tt)}\nCòn nợ: ${fmtVnd(r.unpaid_amount)}${r.issue_date ? ` · PH: ${r.issue_date}` : ''}`,
      tone: 'fail',
    }));
    if (unpaid.truncated) {
      debtFields.push({
        label: 'Lưu ý',
        value: `Đang hiển thị ${unpaidRows.length}/${unpaidCount} bill nợ mới nhất.`,
        tone: 'muted',
      });
    }
    sections.push(debtFields);
    sectionTitles.push(`Chi tiết bill nợ (${unpaidCount})`);
  }

  if (recentRows.length > 0) {
    const recentFields: NestsuResultField[] = recentRows.map((r, idx) => {
      const stTxt = r.is_cancelled
        ? 'Đã hủy hóa đơn'
        : r.is_unpaid
        ? `Còn nợ ${fmtVnd(r.unpaid_amount)}`
        : r.is_overpaid
        ? `Nộp dư ${fmtVnd(r.overpaid_amount)}`
        : r.unparseable_amount
        ? 'Không xác định số tiền'
        : r.so_tien !== null && r.so_tien < 0
        ? 'Điều chỉnh'
        : 'Đã TT đủ';
      const metaLine = [r.date ? `Ngày: ${r.date}` : '', r.channel || ''].filter(Boolean).join(' · ');
      return {
        label: `#${idx + 1} · ${r.date || '—'}`,
        value: `${r.noi_dung}\nSố tiền: ${fmtVnd(r.so_tien)} · Đã TT: ${fmtVnd(r.da_tt)} (${stTxt})${metaLine ? `\n${metaLine}` : ''}`,
      };
    });
    sections.push(recentFields);
    sectionTitles.push(`${recentRows.length} kỳ giao dịch gần nhất`);
  }

  const extraFields: NestsuResultField[] = [];
  if (data.httt) extraFields.push({ label: 'HTTT', value: String(data.httt) });
  if (data.warning) extraFields.push({ label: 'Cảnh báo', value: String(data.warning), tone: 'fail' });
  if (data.phi_thu) extraFields.push({ label: 'Phí thu', value: String(data.phi_thu) });
  if (data.so_du_gtbb && String(data.so_du_gtbb).trim() !== '0') {
    extraFields.push({ label: 'Số dư GTBB', value: String(data.so_du_gtbb) });
  }
  if (cancelledCount > 0) {
    const sample = cancelledRows
      .slice(0, 3)
      .map((r) => {
        const parts = [r.noi_dung, r.date || r.issue_date, r.so_tien != null ? fmtVnd(r.so_tien) : ''].filter(Boolean);
        return parts.join(' · ');
      })
      .join('; ');
    extraFields.push({
      label: 'Hủy Hóa Đơn',
      value: sample
        ? `${cancelledCount} hóa đơn đã hủy (không tính nợ): ${sample}${cancelledCount > 3 ? ` (+${cancelledCount - 3})` : ''}`
        : `Có ${cancelledCount} hóa đơn đã hủy (không tính vào nợ cước).`,
      tone: 'muted',
    });
  }
  if (Number(data.overpaid_count || 0) > 0) {
    extraFields.push({
      label: 'Nộp dư',
      value: `Có ${data.overpaid_count} dòng có Đã TT lớn hơn Số tiền (không tính vào nợ).`,
      tone: 'muted',
    });
  }
  if (Number(data.unparseable_count || 0) > 0) {
    extraFields.push({
      label: 'Lưu ý số liệu',
      value: `Có ${data.unparseable_count} dòng không đọc được định dạng số tiền chuẩn.`,
      tone: 'muted',
    });
  }
  if (pager.has_more) {
    extraFields.push({
      label: 'Phạm vi quét',
      value: `Đã kiểm tra trang ${pager.current_page || 1}/${pager.total_pages || '?'} (${Number(pager.scanned_rows || 0)} dòng gần nhất).`,
      tone: 'muted',
    });
  }
  if (extraFields.length > 0) {
    sections.push(extraFields);
    sectionTitles.push('Thông tin bổ sung');
  }

  const elapsed = formatElapsed(data.elapsed_ms);
  return {
    tag: 'NestSu • Liệt Kê Cước',
    text: `Kết quả kiểm tra cước hợp đồng ${shd}.`,
    followUpText: isUnpaid
      ? `Hợp đồng ${shd} hiện còn ${unpaidCount} bill nợ (${fmtVnd(unpaidTotal)}). Bạn có muốn xem Thông Tin HĐ này hoặc kiểm tra cước hợp đồng khác không?`
      : 'Bạn có muốn mình kiểm tra thêm cước hợp đồng khác, hay xem lại Thông Tin HĐ / MAC / KPIs không?',
    pendingIntent: null,
    suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
    card: {
      title: `Cước hợp đồng ${shd}`,
      subtitle: `${isPrepaid ? 'Trả trước' : 'Trả sau'} • ${isUnpaid ? `Nợ ${unpaidCount} bill` : 'Không nợ cước'}${elapsed ? ` • ${elapsed}` : ''}`,
      sectionTitles,
      sections,
    },
    actionLayout: 'grid',
    actions: [
      ...(shd ? [{ id: 'bill-act-shd', icon: '📄', label: 'Thông Tin HĐ', actionKey: `shd:run:${shd}` }] : []),
      { id: 'bill-act-other', icon: '💳', label: 'Tra cước HĐ khác', actionKey: 'tracuu:cuoc' },
      { id: 'bill-act-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
    ],
  };
}

export function buildKpiScopePrompt(_profile?: Partial<EmployeeProfile> | null): NestsuReply {
  return {
    tag: 'Tra Cứu KPIs',
    text: 'Bạn muốn xem KPIs theo phạm vi nào? Chọn nhanh bên dưới hoặc gõ trực tiếp (VD: kpi tháng 11, kpi team tháng 11, kpi tháng 11 phongnh5).',
    actionLayout: 'grid',
    pendingIntent: null,
    suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
    actions: [
      {
        id: 'kpi-sc-self',
        icon: '👤',
        label: 'KPIs của tôi',
        desc: 'Chỉ số cá nhân & hạng Team/SG01',
        actionKey: 'kpi:scope:self',
        accentBg: '#EFF6FF',
        accentBorder: '#BFDBFE',
        accentText: '#1D4ED8',
      },
      {
        id: 'kpi-sc-team',
        icon: '👥',
        label: 'Tổng quan team',
        desc: 'Tổng hợp & xếp hạng theo đội',
        actionKey: 'kpi:scope:team',
        accentBg: '#F0FDF4',
        accentBorder: '#BBF7D0',
        accentText: '#15803D',
      },
      {
        id: 'kpi-sc-staff',
        icon: '🔍',
        label: 'Tra KPI nhân sự',
        desc: 'Tra theo Inside, Mã NV hoặc tên',
        actionKey: 'kpi:scope:staff',
        accentBg: '#FAF5FF',
        accentBorder: '#E9D5FF',
        accentText: '#7E22CE',
      },
      {
        id: 'kpi-sc-home',
        icon: '🏠',
        label: 'Menu chính',
        actionKey: 'menu:home',
      },
    ],
  };
}

export function buildKpiMonthPrompt(
  scope: NestsuKpiScope,
  options?: { now?: Date; invalidMsg?: string; target?: string }
): NestsuReply {
  const today = getVnTodayParts(options?.now);
  const m0 = shiftYearMonth(today.year, today.month, 0);
  const m1 = shiftYearMonth(today.year, today.month, -1);
  const m2 = shiftYearMonth(today.year, today.month, -2);
  const target = String(options?.target || '').trim();

  const makeMonthActionKey = (monthIso: string): string => {
    if (scope === 'staff' && !target) return `kpi:ask_staff:${monthIso}`;
    if (scope === 'staff' && target) return `kpi:run:${monthIso}:staff:${encodeActionPart(target)}`;
    if (scope === 'team' && target) return `kpi:run:${monthIso}:team:${encodeActionPart(target)}`;
    return `kpi:run:${monthIso}:${scope}`;
  };

  const scopeHint =
    scope === 'team'
      ? target === KPI_SG01_TOKEN
        ? 'toàn SG01'
        : target
        ? `Team ${target}`
        : 'tổng quan team'
      : scope === 'staff'
      ? target
        ? `nhân sự "${target}"`
        : 'nhân sự'
      : 'cá nhân';

  const baseText =
    options?.invalidMsg ||
    `Bạn muốn xem KPIs ${scopeHint} tháng nào? Chọn nhanh bên dưới hoặc nhập tháng giúp mình nhé (VD: ${String(m1.month).padStart(2, '0')}/${m1.year}, tháng ${m1.month}, tháng trước).`;

  return {
    tag: 'Chọn tháng KPIs',
    text: baseText,
    actionLayout: 'grid',
    suggestedPlaceholder: KPI_MONTH_PLACEHOLDER,
    focusInput: true,
    pendingIntent: { type: 'kpi_month', scope, ...(target ? { target } : {}) },
    actions: [
      {
        id: `kpi-m-${toMonthIso(m0.year, m0.month)}`,
        icon: '📅',
        label: `Tháng này (${String(m0.month).padStart(2, '0')}/${m0.year})`,
        desc: today.day >= 2 ? `Ngày 1 → ${String(today.day - 1).padStart(2, '0')}/${String(m0.month).padStart(2, '0')}` : 'Ngày 1',
        actionKey: makeMonthActionKey(toMonthIso(m0.year, m0.month)),
        accentBg: '#EFF6FF',
        accentBorder: '#BFDBFE',
        accentText: '#1D4ED8',
      },
      {
        id: `kpi-m-${toMonthIso(m1.year, m1.month)}`,
        icon: '📆',
        label: `Tháng trước (${String(m1.month).padStart(2, '0')}/${m1.year})`,
        actionKey: makeMonthActionKey(toMonthIso(m1.year, m1.month)),
      },
      {
        id: `kpi-m-${toMonthIso(m2.year, m2.month)}`,
        icon: '🗓️',
        label: `Tháng ${String(m2.month).padStart(2, '0')}/${m2.year}`,
        actionKey: makeMonthActionKey(toMonthIso(m2.year, m2.month)),
      },
      {
        id: 'kpi-m-home',
        icon: '🏠',
        label: 'Menu chính',
        actionKey: 'menu:home',
      },
    ],
  };
}

export function buildKpiStaffPrompt(monthIso: string, invalidMsg?: string): NestsuReply {
  const display = formatKpiMonthDisplay(monthIso);
  return {
    tag: `Tra KPI nhân sự • ${display}`,
    text:
      invalidMsg ||
      `Bạn nhập Inside Account, Mã NV hoặc họ tên nhân sự cần xem KPIs tháng ${display} nhé (gõ "hủy" để quay lại).`,
    suggestedPlaceholder: KPI_STAFF_PLACEHOLDER,
    focusInput: true,
    pendingIntent: { type: 'kpi_staff_query', month: monthIso },
    actionLayout: 'grid',
    actions: [
      { id: 'kpi-st-month', icon: '📅', label: 'Đổi tháng khác', actionKey: 'kpi:scope:staff' },
      { id: 'kpi-st-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
    ],
  };
}

function fmtPct(val: unknown): string {
  if (val === null || val === undefined || typeof val === 'boolean') return '—';
  const n = Number(val);
  if (!Number.isFinite(n)) return '—';
  const fixed = n.toFixed(2);
  return `${fixed.endsWith('.00') ? fixed.slice(0, -3) : fixed}%`;
}

function fmtNum(val: unknown): string {
  if (val === null || val === undefined || typeof val === 'boolean') return '—';
  const n = Number(val);
  if (!Number.isFinite(n)) return '—';
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
}

function statusVi(status: unknown): string {
  const s = String(status || '').toUpperCase();
  if (s === 'PASS') return 'Đạt';
  if (s === 'FAIL') return 'Chưa đạt';
  return '';
}

function statusTone(status: unknown): 'pass' | 'fail' | 'default' {
  const s = String(status || '').toUpperCase();
  if (s === 'PASS') return 'pass';
  if (s === 'FAIL') return 'fail';
  return 'default';
}

function formatRankText(rankObj: any): { value: string; tone: 'default' | 'muted'; highlight?: boolean } {
  if (!rankObj || typeof rankObj !== 'object') {
    return { value: '— (chưa có dữ liệu)', tone: 'muted' };
  }
  if (rankObj.eligible && rankObj.rank != null && rankObj.eligible_count > 0) {
    return {
      value: `#${rankObj.rank}/${rankObj.eligible_count} · ${rankObj.total_score}/${rankObj.max_score}đ`,
      tone: 'default',
      highlight: true,
    };
  }
  if (rankObj.reason === 'UNASSIGNED_TEAM') {
    return { value: '— (Chưa xác nhận Đội trưởng)', tone: 'muted' };
  }
  if (rankObj.reason === 'LOW_VOLUME') {
    return { value: 'Không xét (< 1 ca)', tone: 'muted' };
  }
  if (rankObj.reason === 'OUT_OF_REGION') {
    return { value: '— (Không thuộc vùng SG01)', tone: 'muted' };
  }
  return { value: '— (chưa có dữ liệu)', tone: 'muted' };
}

function shortAccount(account: string): string {
  const s = String(account || '').trim();
  if (!s) return '';
  const parts = s.split('.');
  return parts.length > 1 ? parts[parts.length - 1] : s;
}

function buildAvailableMonthActions(
  months: unknown,
  scope: NestsuKpiScope
): NestsuMenuAction[] {
  if (!Array.isArray(months)) return [];
  return months
    .slice(0, 6)
    .filter((m): m is string => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m))
    .map((m) => ({
      id: `kpi-avail-${m}`,
      icon: '📅',
      label: `Tháng ${formatKpiMonthDisplay(m)}`,
      actionKey: scope === 'staff' ? `kpi:ask_staff:${m}` : `kpi:run:${m}:${scope}`,
    }));
}

export function buildKpiReply(
  data: any,
  context: {
    profile?: Partial<EmployeeProfile> | null;
    requestedMonth?: string;
    requestedScope?: NestsuKpiScope;
    retryActionKey?: string;
  }
): NestsuReply {
  const access = getKpiAccessLevel(context.profile);
  const scope: NestsuKpiScope =
    data?.scope === 'team' || data?.scope === 'staff' || data?.scope === 'self'
      ? data.scope
      : context.requestedScope || 'self';
  const monthIso = String(data?.month || context.requestedMonth || '').trim();
  const monthDisplay = String(data?.month_display || formatKpiMonthDisplay(monthIso)).trim();
  const status = String(data?.status || '').toUpperCase();

  if (status === 'FOUND' && data?.view === 'employee' && data?.employee) {
    const e = data.employee;
    const ranks = data.rankings || {};
    const teamRankFmt = formatRankText(ranks.team);
    const sg01RankFmt = formatRankText(ranks.sg01);
    const teamLabelSuffix =
      ranks?.team?.label && ranks.team.reason !== 'UNASSIGNED_TEAM'
        ? ` (${ranks.team.label})`
        : '';

    const tkVol = Number(e.tk_kpi_volume || 0);
    const tkVal =
      tkVol > 0
        ? `${tkVol} ca (ĐH ${e.tk_dung_hen_1}/${tkVol} = ${fmtPct(e.tk_dung_hen_pct)}, trễ ${e.tk_dung_hen_0})`
        : '0 ca (không có ca)';
    const btVol = Number(e.bt_volume || 0);
    const btVal =
      btVol > 0
        ? `${btVol} ca (ĐH ${e.bt_dung_hen_1}/${btVol} = ${fmtPct(e.bt_dung_hen_pct)}, trễ ${e.bt_dung_hen_0})`
        : '0 ca (không có ca)';

    const rtTkNull = e.rt_tk_hours === null || e.rt_tk_hours === undefined;
    const rtBtNull = e.rt_bt_hours === null || e.rt_bt_hours === undefined;
    const dhNull = e.total_dung_hen_pct === null || e.total_dung_hen_pct === undefined;
    const cllNull = e.cll30n_pct === null || e.cll30n_pct === undefined;
    const clpsNull = e.clps7n_pct === null || e.clps7n_pct === undefined;
    const clpnNull = e.clpn7n_tk_pct === null || e.clpn7n_tk_pct === undefined;

    const infoSection: NestsuResultField[] = [
      { label: 'Nhân sự', value: String(e.name || e.account || '—'), highlight: true },
      { label: 'Inside / Mã NV', value: `${e.account || '—'}${e.code && e.code !== '-' ? ` · ${e.code}` : ''}` },
      { label: 'Block / ĐT', value: `${e.block || '—'} · ${e.team_lead || 'Chưa xác nhận'}` },
      { label: 'Kỳ dữ liệu', value: String(data.period_label || '—') },
    ];
    if (data.last_sync_time) {
      infoSection.push({ label: 'Cập nhật lúc', value: String(data.last_sync_time) });
    }

    const rankSection: NestsuResultField[] = [
      {
        label: `Hạng Team${teamLabelSuffix}`,
        value: teamRankFmt.value,
        highlight: teamRankFmt.highlight,
        tone: teamRankFmt.tone,
      },
      {
        label: 'Hạng SG01',
        value: sg01RankFmt.value,
        highlight: sg01RankFmt.highlight,
        tone: sg01RankFmt.tone,
      },
    ];

    const opsSection: NestsuResultField[] = [
      { label: 'Tổng KL hoàn tất', value: `${Number(e.total_completed_work || 0)} ca`, highlight: true },
      { label: 'TK (KPI)', value: tkVal, tone: tkVol > 0 ? 'default' : 'muted' },
      {
        label: 'RT-TK',
        value: rtTkNull ? '— (không có ca)' : `${e.rt_tk_fmt} (${statusVi(e.rt_tk_status)}, ≤ 18H)`,
        tone: rtTkNull ? 'muted' : statusTone(e.rt_tk_status),
      },
      { label: 'Swap / Gsafe', value: `${Number(e.tk_swap_volume || 0)} / ${Number(e.tk_gsafe_volume || 0)} ca` },
      { label: 'BT', value: btVal, tone: btVol > 0 ? 'default' : 'muted' },
      {
        label: 'RT-BT',
        value: rtBtNull ? '— (không có ca)' : `${e.rt_bt_fmt} (${statusVi(e.rt_bt_status)}, ≤ 8H)`,
        tone: rtBtNull ? 'muted' : statusTone(e.rt_bt_status),
      },
      {
        label: 'Tổng Đúng Hẹn',
        value: dhNull
          ? '— (không có ca)'
          : `${fmtPct(e.total_dung_hen_pct)} (${statusVi(e.dung_hen_status)}, ≥ 97.2%)`,
        highlight: !dhNull,
        tone: dhNull ? 'muted' : statusTone(e.dung_hen_status),
      },
    ];

    const qualitySection: NestsuResultField[] = [
      {
        label: 'CLL 30N',
        value: cllNull
          ? '— (không có ca)'
          : `${e.cll30n_count}/${e.cll_denom} ca (${fmtPct(e.cll30n_pct)} · ${statusVi(e.cll30n_status)}, ≤ 7%)`,
        tone: cllNull ? 'muted' : statusTone(e.cll30n_status),
      },
      {
        label: 'CLPS 7N BT',
        value: clpsNull
          ? '— (không có ca)'
          : `${e.clps7n_count}/${e.cll_denom} ca (${fmtPct(e.clps7n_pct)} · ${statusVi(e.clps7n_status)}, ≤ 3%)`,
        tone: clpsNull ? 'muted' : statusTone(e.clps7n_status),
      },
      {
        label: 'CLPN 7N TK',
        value: clpnNull
          ? '— (không có ca)'
          : `${e.clpn7n_tk_count}/${tkVol} ca (${fmtPct(e.clpn7n_tk_pct)} · ${statusVi(e.clpn7n_tk_status)}, ≤ 3%)`,
        tone: clpnNull ? 'muted' : statusTone(e.clpn7n_tk_status),
      },
    ];

    const dv = e.dich_vu;
    const dvSection: NestsuResultField[] =
      dv && dv.available === true
        ? [
            {
              label: '% Công nợ đã TT',
              value:
                dv.ti_le_da_tt !== null && dv.ti_le_da_tt !== undefined
                  ? `${fmtPct(dv.ti_le_da_tt)} (ngưỡng ≥ 95%)`
                  : 'Chưa có dữ liệu',
              tone:
                dv.ti_le_da_tt === null || dv.ti_le_da_tt === undefined
                  ? 'muted'
                  : Number(dv.ti_le_da_tt) >= 95
                  ? 'pass'
                  : 'fail',
            },
            {
              label: 'RM KH / Dự kiến',
              value:
                dv.roi_mang_kh !== null && dv.roi_mang_kh !== undefined
                  ? `${fmtNum(dv.roi_mang_kh)} / ${fmtNum(dv.roi_mang_du_kien)}`
                  : 'Chưa có dữ liệu',
              tone: dv.roi_mang_kh === null || dv.roi_mang_kh === undefined ? 'muted' : 'default',
            },
            {
              label: '% RM hiện tại',
              value:
                dv.pct_rm_hien_tai !== null && dv.pct_rm_hien_tai !== undefined
                  ? `${fmtPct(dv.pct_rm_hien_tai)} (ngưỡng ≤ 1.5%)`
                  : 'Chưa có dữ liệu',
              tone:
                dv.pct_rm_hien_tai === null || dv.pct_rm_hien_tai === undefined
                  ? 'muted'
                  : Number(dv.pct_rm_hien_tai) <= 1.5
                  ? 'pass'
                  : 'fail',
            },
          ]
        : [
            {
              label: 'Ghi chú',
              value: String(
                dv?.note || 'KPI Dịch Vụ (CSKH) không lưu lịch sử theo tháng trước (chỉ có bản chụp tháng hiện tại).'
              ),
              tone: 'muted',
            },
          ];

    const btLate = Number(e.bt_dung_hen_0 || 0);
    const tkLate = Number(e.tk_dung_hen_0 || 0);
    const cllCount = Number(e.cll30n_count || 0);
    const clpsCount = Number(e.clps7n_count || 0);
    const dhDenom = Number(e.total_dung_hen_count ?? tkVol + btVol);
    const empTarget = scope === 'staff' ? String(e.account || '') : '';
    const who = scope === 'staff' ? String(e.name || e.account || 'nhân sự này') : 'bạn';
    const followUp = buildKpiFollowUpAfterSummary({
      who,
      btLate,
      tkLate,
      cllCount,
      clpsCount,
      dhDenom,
      access,
    });

    const actions: NestsuMenuAction[] = [];
    if (monthIso && followUp.lateTotal > 0) {
      actions.push({
        id: 'kpi-act-late',
        icon: '⏰',
        label: `Cls Trễ Hẹn (${followUp.lateTotal})`,
        desc: 'Xem danh sách phiếu trễ hẹn',
        actionKey: buildKpiDetailActionKey(monthIso, 'late', scope, empTarget),
        accentBg: '#FEF2F2',
        accentBorder: '#FECACA',
        accentText: '#B91C1C',
      });
    }
    if (monthIso && cllCount > 0) {
      actions.push({
        id: 'kpi-act-cll',
        icon: '🔁',
        label: `Cls Lặp 30N (${cllCount})`,
        desc: clpsCount > 0 ? `Gồm ${clpsCount} ca CLPS 7N` : 'Xem danh sách ca lặp 30N',
        actionKey: buildKpiDetailActionKey(monthIso, 'cll30n', scope, empTarget),
        accentBg: '#FAF5FF',
        accentBorder: '#E9D5FF',
        accentText: '#7E22CE',
      });
    }
    actions.push({ id: 'kpi-act-other-m', icon: '📅', label: 'Xem tháng khác', actionKey: `kpi:scope:${scope}` });
    if (access !== 'self' && monthIso) {
      actions.push({
        id: 'kpi-act-team',
        icon: '👥',
        label: 'Tổng quan team',
        actionKey: `kpi:run:${monthIso}:team`,
      });
      actions.push({
        id: 'kpi-act-staff',
        icon: '🔍',
        label: 'Tra nhân sự',
        actionKey: `kpi:ask_staff:${monthIso}`,
      });
    }
    actions.push({ id: 'kpi-act-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' });

    const elapsed = formatElapsed(data.elapsed_ms);
    return {
      tag: `NestSu • KPIs ${monthDisplay}`,
      text: `KPIs tháng ${monthDisplay} của ${e.name || e.account} (${data.period_label || ''}).`,
      followUpText: followUp.text,
      pendingIntent:
        monthIso && followUp.offered !== 'none'
          ? {
              type: 'kpi_followup',
              month: monthIso,
              scope,
              ...(empTarget ? { target: empTarget } : {}),
              label: String(e.name || e.account || ''),
              offered: followUp.offered,
              lateCount: followUp.lateTotal,
              cllCount,
            }
          : null,
      suggestedPlaceholder:
        followUp.offered !== 'none'
          ? 'Trả lời "có", "trễ hẹn", "lặp 30N" hoặc "không"...'
          : DEFAULT_INPUT_PLACEHOLDER,
      card: {
        title: `KPIs Tháng ${monthDisplay}`,
        subtitle: `${e.name || e.account} · ${e.account}${elapsed ? ` • ${elapsed}` : ''}`,
        sectionTitles: [
          'Thông tin kỳ',
          'Điểm & Xếp hạng',
          'Triển khai & Bảo trì',
          'Chất lượng',
          'KPI Dịch Vụ (CSKH)',
        ],
        sections: [infoSection, rankSection, opsSection, qualitySection, dvSection],
      },
      actions,
      actionLayout: 'grid',
    };
  }

  if (status === 'FOUND' && data?.view === 'team' && data?.summary) {
    const s = data.summary;
    const isSg01 = Boolean(data.is_sg01);
    const scopeLabel = String(data.scope_label || (isSg01 ? 'Toàn SG01' : 'Team'));

    const tkVol = Number(s.tk_volume_kpi || 0);
    const btDhTot = Number(s.bt_dung_hen_1 || 0) + Number(s.bt_dung_hen_0 || 0);
    const rtTkNull = s.rt_tk_hours === null || s.rt_tk_hours === undefined;
    const rtBtNull = s.rt_bt_hours === null || s.rt_bt_hours === undefined;
    const dhNull = s.total_dung_hen_pct === null || s.total_dung_hen_pct === undefined;
    const cllNull = s.cll30n_pct === null || s.cll30n_pct === undefined;
    const clpsNull = s.clps7n_pct === null || s.clps7n_pct === undefined;
    const clpnNull = s.clpn7n_tk_pct === null || s.clpn7n_tk_pct === undefined;

    const infoSection: NestsuResultField[] = [
      { label: 'Phạm vi', value: scopeLabel, highlight: true },
      { label: 'Kỳ dữ liệu', value: String(data.period_label || '—') },
      {
        label: 'Nhân sự',
        value: `${Number(s.total_nv_active || 0)} phát sinh · ${Number(data.eligible_count || 0)} xét hạng`,
      },
    ];
    if (data.last_sync_time) {
      infoSection.push({ label: 'Cập nhật lúc', value: String(data.last_sync_time) });
    }

    const opsSection: NestsuResultField[] = [
      { label: 'Tổng KL', value: `${Number(s.total_work_volume || 0)} phiếu`, highlight: true },
      {
        label: 'TK (KPI)',
        value: tkVol > 0 ? `${tkVol} ca (ĐH ${fmtPct(s.tk_dung_hen_pct)})` : '0 ca (không có ca)',
        tone: tkVol > 0 ? 'default' : 'muted',
      },
      {
        label: 'RT-TK',
        value: rtTkNull ? '— (không có ca)' : `${s.rt_tk_fmt} (${statusVi(s.rt_tk_status)}, ≤ 18H)`,
        tone: rtTkNull ? 'muted' : statusTone(s.rt_tk_status),
      },
      {
        label: 'BT',
        value: btDhTot > 0 ? `${Number(s.bt_volume || btDhTot)} ca (ĐH ${fmtPct(s.bt_dung_hen_pct)})` : '0 ca (không có ca)',
        tone: btDhTot > 0 ? 'default' : 'muted',
      },
      {
        label: 'RT-BT',
        value: rtBtNull ? '— (không có ca)' : `${s.rt_bt_fmt} (${statusVi(s.rt_bt_status)}, ≤ 8H)`,
        tone: rtBtNull ? 'muted' : statusTone(s.rt_bt_status),
      },
      {
        label: 'Tổng Đúng Hẹn',
        value: dhNull
          ? '— (không có ca)'
          : `${fmtPct(s.total_dung_hen_pct)} (${statusVi(s.dung_hen_status)}, ≥ 97.2%)`,
        highlight: !dhNull,
        tone: dhNull ? 'muted' : statusTone(s.dung_hen_status),
      },
      {
        label: 'CLL 30N',
        value: cllNull
          ? '— (không có ca)'
          : `${s.cll30n_count}/${s.kh_cls_count} (${fmtPct(s.cll30n_pct)} · ${statusVi(s.cll30n_status)}, ≤ 7%)`,
        tone: cllNull ? 'muted' : statusTone(s.cll30n_status),
      },
      {
        label: 'CLPS 7N BT',
        value: clpsNull
          ? '— (không có ca)'
          : `${s.clps7n_count}/${s.kh_cls_count} (${fmtPct(s.clps7n_pct)} · ${statusVi(s.clps7n_status)}, ≤ 3%)`,
        tone: clpsNull ? 'muted' : statusTone(s.clps7n_status),
      },
      {
        label: 'CLPN 7N TK',
        value: clpnNull
          ? '— (không có ca)'
          : `${s.clpn7n_tk_count}/${tkVol} (${fmtPct(s.clpn7n_tk_pct)} · ${statusVi(s.clpn7n_tk_status)}, ≤ 3%)`,
        tone: clpnNull ? 'muted' : statusTone(s.clpn7n_tk_status),
      },
    ];

    const sections: NestsuResultField[][] = [infoSection, opsSection];
    const sectionTitles: string[] = ['Thông tin chung', 'Chỉ số tổng hợp'];

    const dv = s.dich_vu;
    if (dv && dv.available === true && dv.count > 0) {
      sections.push([
        {
          label: 'TB Công nợ TT',
          value: dv.avg_ti_le_da_tt !== null && dv.avg_ti_le_da_tt !== undefined ? fmtPct(dv.avg_ti_le_da_tt) : 'Chưa có dữ liệu',
          tone: dv.avg_ti_le_da_tt === null || dv.avg_ti_le_da_tt === undefined ? 'muted' : 'default',
        },
        {
          label: 'RM KH / Dự kiến',
          value: `${fmtNum(dv.total_roi_mang_kh)} / ${fmtNum(dv.total_roi_mang_du_kien)}`,
        },
        {
          label: 'TB % RM hiện tại',
          value: dv.avg_pct_rm_hien_tai !== null && dv.avg_pct_rm_hien_tai !== undefined ? fmtPct(dv.avg_pct_rm_hien_tai) : 'Chưa có dữ liệu',
          tone: dv.avg_pct_rm_hien_tai === null || dv.avg_pct_rm_hien_tai === undefined ? 'muted' : 'default',
        },
      ]);
      sectionTitles.push('KPI Dịch Vụ (CSKH)');
    } else if (dv && dv.available === false) {
      sections.push([
        {
          label: 'Ghi chú',
          value: String(dv.note || 'KPI Dịch Vụ (CSKH) không lưu lịch sử theo tháng trước.'),
          tone: 'muted',
        },
      ]);
      sectionTitles.push('KPI Dịch Vụ (CSKH)');
    }

    const lb: any[] = Array.isArray(data.leaderboard) ? data.leaderboard : [];
    const lbTotal = Number(data.leaderboard_total || lb.length);
    if (lb.length > 0) {
      const lbFields: NestsuResultField[] = lb.map((item) => {
        const dhStr = item.total_dung_hen_pct != null ? fmtPct(item.total_dung_hen_pct) : '—';
        return {
          label: `#${item.rank} · ${item.total_score}/${item.max_score}đ`,
          value: `${item.name} (${shortAccount(item.account)}) · ĐH ${dhStr}`,
          highlight: item.rank === 1,
        };
      });
      if (lbTotal > lb.length) {
        lbFields.push({
          label: 'Lưu ý',
          value: `Đang hiển thị ${lb.length}/${lbTotal} nhân sự dẫn đầu.`,
          tone: 'muted',
        });
      }
      sections.push(lbFields);
      sectionTitles.push(isSg01 ? `Top ${lb.length} SG01` : `Xếp hạng thành viên (${lbTotal})`);
    }

    const breakdown: any[] = Array.isArray(data.team_breakdown) ? data.team_breakdown : [];
    if (isSg01 && breakdown.length > 0) {
      sections.push(
        breakdown.map((b) => ({
          label: String(b.team_lead || 'Chưa xác nhận'),
          value: `${Number(b.active_count || 0)} NS · KL ${Number(b.work_volume || 0)} · ĐH ${
            b.total_dung_hen_pct != null ? fmtPct(b.total_dung_hen_pct) : '—'
          }`,
        }))
      );
      sectionTitles.push('Tóm tắt theo Team Đội trưởng');
    }

    const btLate = Number(s.bt_dung_hen_0 || 0);
    const tkLate = Number(s.tk_dung_hen_0 || 0);
    const cllCount = Number(s.cll30n_count || 0);
    const clpsCount = Number(s.clps7n_count || 0);
    const dhDenom = Number(s.total_dung_hen_count ?? tkVol + btDhTot);
    const teamTarget = isSg01 ? KPI_SG01_TOKEN : String(data.team_lead || '').trim();
    const followUp = buildKpiFollowUpAfterSummary({
      who: scopeLabel,
      btLate,
      tkLate,
      cllCount,
      clpsCount,
      dhDenom,
      access,
    });

    const actions: NestsuMenuAction[] = [];
    if (monthIso && followUp.lateTotal > 0) {
      actions.push({
        id: 'kpi-tm-late',
        icon: '⏰',
        label: `Cls Trễ Hẹn (${followUp.lateTotal})`,
        desc: `Chi tiết trễ hẹn ${isSg01 ? 'SG01' : 'của team'}`,
        actionKey: buildKpiDetailActionKey(monthIso, 'late', 'team', teamTarget),
        accentBg: '#FEF2F2',
        accentBorder: '#FECACA',
        accentText: '#B91C1C',
      });
    }
    if (monthIso && cllCount > 0) {
      actions.push({
        id: 'kpi-tm-cll',
        icon: '🔁',
        label: `Cls Lặp 30N (${cllCount})`,
        desc: clpsCount > 0 ? `Gồm ${clpsCount} ca CLPS 7N` : `Chi tiết lặp 30N ${isSg01 ? 'SG01' : 'của team'}`,
        actionKey: buildKpiDetailActionKey(monthIso, 'cll30n', 'team', teamTarget),
        accentBg: '#FAF5FF',
        accentBorder: '#E9D5FF',
        accentText: '#7E22CE',
      });
    }
    actions.push({ id: 'kpi-tm-other', icon: '📅', label: 'Xem tháng khác', actionKey: 'kpi:scope:team' });
    if (monthIso) {
      actions.push({ id: 'kpi-tm-staff', icon: '🔍', label: 'Tra nhân sự', actionKey: `kpi:ask_staff:${monthIso}` });
      if (access === 'admin' && !isSg01) {
        actions.push({
          id: 'kpi-tm-sg01',
          icon: '🌐',
          label: 'Toàn SG01',
          actionKey: `kpi:run:${monthIso}:team:${KPI_SG01_TOKEN}`,
          accentBg: '#EFF6FF',
          accentBorder: '#BFDBFE',
          accentText: '#1D4ED8',
        });
      }
      const availTeams: string[] = Array.isArray(data.available_teams) ? data.available_teams : [];
      if (access === 'admin' && availTeams.length > 0) {
        const curTl = String(data.team_lead || '').trim().toLowerCase();
        availTeams
          .filter((tl) => tl.trim().toLowerCase() !== curTl)
          .slice(0, 12)
          .forEach((tl, idx) => {
            actions.push({
              id: `kpi-tl-sw-${idx}`,
              icon: '👥',
              label: tl,
              actionKey: `kpi:run:${monthIso}:team:${encodeActionPart(tl)}`,
            });
          });
      }
    }
    actions.push({ id: 'kpi-tm-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' });

    const elapsed = formatElapsed(data.elapsed_ms);
    return {
      tag: `NestSu • ${scopeLabel}`,
      text: `Tổng quan KPIs tháng ${monthDisplay} — ${scopeLabel} (${data.period_label || ''}).`,
      followUpText: followUp.text,
      pendingIntent:
        monthIso && followUp.offered !== 'none'
          ? {
              type: 'kpi_followup',
              month: monthIso,
              scope: 'team',
              ...(teamTarget ? { target: teamTarget } : {}),
              label: scopeLabel,
              offered: followUp.offered,
              lateCount: followUp.lateTotal,
              cllCount,
            }
          : null,
      suggestedPlaceholder:
        followUp.offered !== 'none'
          ? 'Trả lời "có", "trễ hẹn", "lặp 30N" hoặc "không"...'
          : DEFAULT_INPUT_PLACEHOLDER,
      card: {
        title: `Tổng quan KPIs Tháng ${monthDisplay}`,
        subtitle: `${scopeLabel} · ${data.period_label || ''}${elapsed ? ` • ${elapsed}` : ''}`,
        sectionTitles,
        sections,
      },
      actions,
      actionLayout: 'grid',
    };
  }

  if (status === 'FOUND' && data?.view === 'detail') {
    const detailType: NestsuKpiDetailType =
      data.detail_type === 'cll30n' || data.detail_type === 'both' ? data.detail_type : 'late';
    const subScope: NestsuKpiScope =
      data.scope === 'team' || data.scope === 'staff' ? data.scope : 'self';
    const subTarget = String(data.target || '').trim();
    const subjectLabel = String(data.subject_label || 'Cá nhân');
    const isTeamView = Boolean(data.is_team_view);
    const totals = data.totals || {};
    const btLateTotal = Number(totals.bt_late || 0);
    const tkLateTotal = Number(totals.tk_late || 0);
    const lateTotal = Number(totals.total_late ?? btLateTotal + tkLateTotal);
    const cllTotal = Number(totals.cll30n || 0);
    const clpsTotal = Number(totals.clps7n || 0);
    const truncated = data.truncated || {};

    const btLateItems: any[] = Array.isArray(data.bt_late) ? data.bt_late : [];
    const tkLateItems: any[] = Array.isArray(data.tk_late) ? data.tk_late : [];
    const cllItems: any[] = Array.isArray(data.cll30n) ? data.cll30n : [];

    const overview: NestsuResultField[] = [
      { label: 'Phạm vi', value: subjectLabel, highlight: true },
      { label: 'Kỳ dữ liệu', value: String(data.period_label || '—') },
      {
        label: 'Tổng trễ hẹn',
        value: `${lateTotal} ca (${btLateTotal} BT, ${tkLateTotal} TK)`,
        tone: lateTotal > 0 ? 'fail' : 'pass',
      },
      {
        label: 'Tổng Cls lặp 30N',
        value: `${cllTotal} ca${clpsTotal > 0 ? ` (gồm ${clpsTotal} CLPS 7N)` : ''}`,
        tone: cllTotal > 0 ? 'fail' : 'pass',
      },
    ];
    if (data.last_sync_time) {
      overview.push({ label: 'Cập nhật lúc', value: String(data.last_sync_time) });
    }

    const sections: NestsuResultField[][] = [overview];
    const sectionTitles: string[] = ['Tóm tắt chi tiết'];

    if (detailType === 'late' || detailType === 'both') {
      if (btLateItems.length > 0) {
        const rows: NestsuResultField[] = btLateItems.map((t, idx) => {
          const head = `${t.customer_name || '—'}${t.tx_type ? ` · ${t.tx_type}` : ''}`;
          const times = `Tạo: ${t.dt_created || '—'} → Xong: ${t.dt_complete || '—'}`;
          const meta = `RT: ${t.rt_fmt || '—'}${isTeamView && t.staff ? ` · NV: ${t.staff}` : ''}`;
          return {
            label: `#${idx + 1} · ${t.contract_no || '—'}`,
            value: `${head}\n${times}\n${meta}`,
          };
        });
        if (truncated.bt_late) {
          rows.push({
            label: 'Lưu ý',
            value: `Đang hiển thị ${btLateItems.length}/${btLateTotal} ca BT trễ hẹn mới nhất.${
              isTeamView ? ' Bạn có thể lọc từng team hoặc tra từng nhân sự để xem hết.' : ''
            }`,
            tone: 'muted',
          });
        }
        sections.push(rows);
        sectionTitles.push(`Bảo Trì (BT) trễ hẹn (${btLateTotal})`);
      }

      if (tkLateItems.length > 0) {
        const rows: NestsuResultField[] = tkLateItems.map((t, idx) => {
          const pkgOrType = [t.service_package, t.tx_type].filter(Boolean).join(' · ');
          const head = `${t.customer_name || '—'}${pkgOrType ? ` · ${pkgOrType}` : ''}`;
          const times = `Tạo: ${t.dt_created || '—'} → Xong: ${t.dt_complete || '—'}`;
          const meta = `RT: ${t.rt_fmt || '—'}${isTeamView && t.staff ? ` · NV: ${t.staff}` : ''}`;
          return {
            label: `#${idx + 1} · ${t.contract_no || '—'}`,
            value: `${head}\n${times}\n${meta}`,
          };
        });
        if (truncated.tk_late) {
          rows.push({
            label: 'Lưu ý',
            value: `Đang hiển thị ${tkLateItems.length}/${tkLateTotal} ca TK trễ hẹn mới nhất.${
              isTeamView ? ' Bạn có thể lọc từng team hoặc tra từng nhân sự để xem hết.' : ''
            }`,
            tone: 'muted',
          });
        }
        sections.push(rows);
        sectionTitles.push(`Triển Khai (TK) trễ hẹn (${tkLateTotal})`);
      }

      if (lateTotal === 0) {
        sections.push([{ label: 'Kết quả', value: 'Không có ca trễ hẹn nào trong kỳ này.', tone: 'pass' }]);
        sectionTitles.push('Cls Trễ Hẹn');
      }
    }

    if (detailType === 'cll30n' || detailType === 'both') {
      if (cllItems.length > 0) {
        const rows: NestsuResultField[] = cllItems.map((t, idx) => {
          const lines = [
            t.customer_name || '—',
            `HT CLPS: ${t.dt_complete || '—'}`,
            `Đầu vào: ${t.tinh_trang_dau_vao || '-'}`,
            `Xử lý: ${t.huong_xu_ly || '-'}`,
          ];
          if (isTeamView && t.staff) lines.push(`NV: ${t.staff}`);
          return {
            label: `#${idx + 1} · ${t.contract_no || '—'}${t.is_clps_7n_bt ? '\nCLPS 7N' : ''}`,
            value: lines.join('\n'),
          };
        });
        if (truncated.cll30n) {
          rows.push({
            label: 'Lưu ý',
            value: `Đang hiển thị ${cllItems.length}/${cllTotal} Cls lặp 30N mới nhất.${
              isTeamView ? ' Bạn có thể lọc từng team hoặc tra từng nhân sự để xem hết.' : ''
            }`,
            tone: 'muted',
          });
        }
        sections.push(rows);
        sectionTitles.push(`Cls Lặp 30N (${cllTotal})`);
      } else {
        sections.push([{ label: 'Kết quả', value: 'Không có Cls lặp 30N nào trong kỳ này.', tone: 'pass' }]);
        sectionTitles.push('Cls Lặp 30N');
      }
    }

    const actions: NestsuMenuAction[] = [];
    let nextOffered: 'late' | 'cll30n' | 'none' = 'none';
    let followUpText =
      'Bạn có thể copy bất kỳ Số HĐ (SG...) nào ở trên gửi thẳng vào đây để NestSu tra cứu chi tiết hợp đồng, hoặc xem KPIs tháng khác nhé!';

    if (detailType === 'late' && cllTotal > 0) {
      nextOffered = 'cll30n';
      followUpText = `Mình vừa gửi danh sách Cls Trễ Hẹn. Bạn có muốn mình gửi tiếp ${cllTotal} Cls Lặp 30N${
        clpsTotal > 0 ? ` (gồm ${clpsTotal} ca CLPS 7N)` : ''
      } của kỳ này luôn không?`;
      if (monthIso) {
        actions.push({
          id: 'kpi-det-next-cll',
          icon: '🔁',
          label: `Xem Cls Lặp 30N (${cllTotal})`,
          actionKey: buildKpiDetailActionKey(monthIso, 'cll30n', subScope, subTarget),
          accentBg: '#FAF5FF',
          accentBorder: '#E9D5FF',
          accentText: '#7E22CE',
        });
      }
    } else if (detailType === 'cll30n' && lateTotal > 0) {
      nextOffered = 'late';
      followUpText = `Mình vừa gửi danh sách Cls Lặp 30N. Bạn có muốn xem thêm ${lateTotal} Cls Trễ Hẹn (${btLateTotal} BT, ${tkLateTotal} TK) của kỳ này không?`;
      if (monthIso) {
        actions.push({
          id: 'kpi-det-next-late',
          icon: '⏰',
          label: `Xem Cls Trễ Hẹn (${lateTotal})`,
          actionKey: buildKpiDetailActionKey(monthIso, 'late', subScope, subTarget),
          accentBg: '#FEF2F2',
          accentBorder: '#FECACA',
          accentText: '#B91C1C',
        });
      }
    }

    if (monthIso) {
      const backKey =
        subScope === 'self'
          ? `kpi:run:${monthIso}:self`
          : subTarget
          ? `kpi:run:${monthIso}:${subScope}:${encodeActionPart(subTarget)}`
          : `kpi:run:${monthIso}:${subScope}`;
      actions.push({
        id: 'kpi-det-back',
        icon: '📊',
        label: `Quay lại KPIs ${monthDisplay}`,
        actionKey: backKey,
      });
    }
    actions.push({ id: 'kpi-det-other', icon: '📅', label: 'Xem tháng khác', actionKey: `kpi:scope:${subScope}` });
    actions.push({ id: 'kpi-det-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' });

    const title =
      detailType === 'cll30n'
        ? `Cls Lặp 30N • Tháng ${monthDisplay}`
        : detailType === 'both'
        ? `Cls Trễ Hẹn & Lặp 30N • ${monthDisplay}`
        : `Cls Trễ Hẹn • Tháng ${monthDisplay}`;
    const elapsed = formatElapsed(data.elapsed_ms);

    return {
      tag: `NestSu • Chi tiết Cls`,
      text: `${title} — ${subjectLabel} (${data.period_label || ''}).`,
      followUpText,
      pendingIntent:
        monthIso && nextOffered !== 'none'
          ? {
              type: 'kpi_followup',
              month: monthIso,
              scope: subScope,
              ...(subTarget ? { target: subTarget } : {}),
              label: subjectLabel,
              offered: nextOffered,
              lateCount: lateTotal,
              cllCount: cllTotal,
            }
          : null,
      suggestedPlaceholder:
        nextOffered !== 'none'
          ? 'Trả lời "có", "không" hoặc gửi Số HĐ (SG...)...'
          : DEFAULT_INPUT_PLACEHOLDER,
      card: {
        title,
        subtitle: `${subjectLabel} · Kỳ ${data.period_label || ''}${elapsed ? ` • ${elapsed}` : ''}`,
        sectionTitles,
        sections,
      },
      actions,
      actionLayout: 'grid',
    };
  }

  if (status === 'NO_DATA_MONTH') {
    const isFuture = Boolean(data?.is_future_month);
    const availActions = buildAvailableMonthActions(data?.available_months, scope);
    const msgBase = isFuture
      ? `Chưa có dữ liệu KPIs tháng ${monthDisplay} (chưa tới kỳ này).`
      : `Chưa có dữ liệu KPIs cho tháng ${monthDisplay} trên hệ thống.`;
    const text =
      availActions.length > 0
        ? `${msgBase}\n\nCác tháng gần nhất đang có dữ liệu — bạn chọn nhanh bên dưới nhé:`
        : msgBase;
    return {
      tag: 'Chưa có dữ liệu KPIs',
      text,
      pendingIntent: null,
      suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
      actions: [
        ...availActions,
        { id: 'kpi-ndm-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
      ],
      actionLayout: 'grid',
    };
  }

  if (status === 'NO_DATA_USER') {
    const matchedAcc = String(data?.matched_account || '').trim();
    const fallbackText = matchedAcc
      ? `Tháng ${monthDisplay} có dữ liệu chung, nhưng tài khoản ${matchedAcc} chưa phát sinh ca/dữ liệu KPIs.`
      : `Không có dữ liệu KPIs phù hợp trong tháng ${monthDisplay}.`;
    const actions: NestsuMenuAction[] = [
      { id: 'kpi-ndu-m', icon: '📅', label: 'Xem tháng khác', actionKey: `kpi:scope:${scope}` },
    ];
    if (access !== 'self' && monthIso) {
      actions.push({ id: 'kpi-ndu-t', icon: '👥', label: 'Tổng quan team', actionKey: `kpi:run:${monthIso}:team` });
      actions.push({ id: 'kpi-ndu-s', icon: '🔍', label: 'Tra nhân sự', actionKey: `kpi:ask_staff:${monthIso}` });
    }
    const availTeams: string[] = Array.isArray(data?.available_teams) ? data.available_teams : [];
    if (access === 'admin' && monthIso && availTeams.length > 0) {
      availTeams.slice(0, 8).forEach((tl, idx) => {
        actions.push({
          id: `kpi-ndu-tl-${idx}`,
          icon: '👥',
          label: tl,
          actionKey: `kpi:run:${monthIso}:team:${encodeActionPart(tl)}`,
        });
      });
    }
    actions.push({ id: 'kpi-ndu-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' });
    return {
      tag: 'Không phát sinh KPIs',
      text: String(data?.message || fallbackText),
      pendingIntent: null,
      suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
      actions,
      actionLayout: 'grid',
    };
  }

  if (status === 'NO_IDENTITY') {
    const actions: NestsuMenuAction[] = [];
    if (access !== 'self' && monthIso) {
      actions.push({ id: 'kpi-nid-t', icon: '👥', label: 'Tổng quan team', actionKey: `kpi:run:${monthIso}:team` });
      actions.push({ id: 'kpi-nid-s', icon: '🔍', label: 'Tra nhân sự', actionKey: `kpi:ask_staff:${monthIso}` });
    }
    actions.push({ id: 'kpi-nid-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' });
    return {
      tag: 'Thiếu Inside Account',
      text: String(
        data?.message ||
          'Tài khoản của bạn chưa có mã Inside Account trên danh sách nhân sự nên NestSu chưa thể đối khớp KPIs. Vui lòng liên hệ quản lý cập nhật.'
      ),
      pendingIntent: null,
      suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
      actions,
      actionLayout: 'grid',
    };
  }

  if (status === 'AMBIGUOUS_USER') {
    const candidates: any[] = Array.isArray(data?.candidates) ? data.candidates : [];
    const total = Number(data?.total_candidates || candidates.length);
    const kw = String(data?.query_keyword || '').trim();
    const ambDetailType: NestsuKpiDetailType | null =
      data?.detail_type === 'late' || data?.detail_type === 'cll30n' || data?.detail_type === 'both'
        ? data.detail_type
        : null;
    const actions: NestsuMenuAction[] = candidates.map((c, idx) => {
      const acc = String(c.account || '');
      return {
        id: `kpi-cand-${idx}`,
        icon: '👤',
        label: String(c.name || acc || 'Nhân sự'),
        desc: `${acc}${c.code && c.code !== '-' ? ` · Mã ${c.code}` : ''}${c.block ? ` · ${c.block}` : ''}`,
        actionKey: ambDetailType
          ? buildKpiDetailActionKey(monthIso, ambDetailType, 'staff', acc)
          : `kpi:run:${monthIso}:staff:${encodeActionPart(acc)}`,
      };
    });
    actions.push({ id: 'kpi-amb-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' });
    return {
      tag: 'Chọn đúng nhân sự',
      text: `Tìm thấy ${total} nhân sự khớp với "${kw}" trong phạm vi được phép. Bạn chạm chọn đúng người bên dưới nhé:`,
      pendingIntent: null,
      suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
      actions,
      actionLayout: 'list',
    };
  }

  if (status === 'FORBIDDEN') {
    return {
      tag: 'Giới hạn quyền xem',
      text: String(data?.message || 'Bạn chỉ có quyền xem KPIs cá nhân của mình.'),
      pendingIntent: null,
      suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
      actions: [
        { id: 'kpi-forb-self', icon: '👤', label: 'Xem KPIs của tôi', actionKey: 'kpi:scope:self' },
        { id: 'kpi-forb-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
      ],
      actionLayout: 'grid',
    };
  }

  const retryActions: NestsuMenuAction[] = [];
  if (context.retryActionKey) {
    retryActions.push({ id: 'kpi-retry', icon: '🔄', label: 'Thử lại', actionKey: context.retryActionKey });
  }
  retryActions.push({ id: 'kpi-unavail-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' });
  return {
    tag: 'NestSu tạm bận',
    isError: true,
    text: KPI_UNAVAILABLE_TEXT,
    pendingIntent: null,
    suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
    actions: retryActions,
    actionLayout: 'grid',
  };
}

/** Nhãn hiển thị thân thiện khi NestSu đang xử lý */
export function getNestsuPendingLabel(
  userText: string,
  pendingIntent?: NestsuPendingIntent
): string {
  const q = detectNestsuQuery(userText);
  if (q) {
    if (q.kind === 'shd' && pendingIntent?.type === 'billing_shd') {
      return `NestSu đang kiểm tra cước hợp đồng ${q.value}...`;
    }
    if (q.kind === 'shd' && pendingIntent?.type === 'au_shd') {
      return `NestSu đang kiểm tra KTV quản lý hợp đồng ${q.value}...`;
    }
    return q.kind === 'shd'
      ? `NestSu đang xử lý hợp đồng ${q.value}...`
      : `NestSu đang xử lý MAC ${q.value}...`;
  }
  if (pendingIntent?.type === 'au_shd') {
    const shd = extractAuShdFromText(userText, true);
    if (shd) return `NestSu đang kiểm tra KTV quản lý hợp đồng ${shd}...`;
    return 'NestSu đang trả lời...';
  }
  if (pendingIntent?.type === 'au_shd_followup') {
    const ch = parseAuShdFollowUpChoice(userText);
    if (ch === 'bill') return `NestSu đang kiểm tra cước hợp đồng ${pendingIntent.shd}...`;
    if (ch === 'info') return `NestSu đang xử lý hợp đồng ${pendingIntent.shd}...`;
    return 'NestSu đang trả lời...';
  }
  if (pendingIntent?.type === 'au_summary_followup') {
    return parseAuYesNoChoice(userText) === 'yes'
      ? 'NestSu đang thống kê tuyến đường quản lý...'
      : 'NestSu đang trả lời...';
  }
  if (pendingIntent?.type === 'au_streets_followup') {
    return parseAuYesNoChoice(userText) === 'yes'
      ? 'NestSu đang lấy chi tiết các tuyến đường nhỏ...'
      : 'NestSu đang trả lời...';
  }
  if (pendingIntent?.type === 'au_staff_query') {
    return pendingIntent.mode === 'streets'
      ? 'NestSu đang thống kê tuyến đường quản lý...'
      : 'NestSu đang thống kê tổng AU quản lý...';
  }
  if (pendingIntent?.type === 'shd_followup' && parseBillingFollowUpChoice(userText) === 'yes') {
    return `NestSu đang kiểm tra cước hợp đồng ${pendingIntent.shd}...`;
  }
  if (pendingIntent?.type === 'kpi_followup') {
    const choice = parseKpiFollowUpChoice(userText);
    if (choice === 'late' || choice === 'cll30n' || choice === 'both' || choice === 'yes') {
      return 'NestSu đang lấy danh sách Cls...';
    }
    return 'NestSu đang trả lời...';
  }
  if (pendingIntent?.type === 'kpi_month' || pendingIntent?.type === 'kpi_staff_query') {
    return 'NestSu đang xử lý KPIs...';
  }
  if (detectKpiIntent(userText)) {
    return 'NestSu đang xử lý KPIs...';
  }
  const billIntent = detectBillingIntent(userText);
  if (billIntent?.shd) {
    return `NestSu đang kiểm tra cước hợp đồng ${billIntent.shd}...`;
  }
  const auIntent = detectAuIntent(userText);
  if (auIntent) {
    if (auIntent.kind === 'shd' && auIntent.shd) {
      return `NestSu đang kiểm tra KTV quản lý hợp đồng ${auIntent.shd}...`;
    }
    if (auIntent.kind === 'summary' && !auIntent.askStaff) {
      return 'NestSu đang thống kê tổng AU quản lý...';
    }
    if (auIntent.kind === 'streets') {
      return auIntent.streetQuery
        ? `NestSu đang kiểm tra tuyến đường "${auIntent.streetQuery}"...`
        : 'NestSu đang thống kê tuyến đường quản lý...';
    }
  }
  return 'NestSu đang xử lý...';
}

export function formatChatTime(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function createInitialNestsuMessages(
  profile: EmployeeProfile
): NestsuMessage[] {
  const displayName = profile?.name?.trim() || 'bạn';
  return [
    {
      id: 'nestsu-welcome-1',
      sender: 'bot',
      tag: 'Trợ lý NestSu',
      text:
        `Xin chào ${displayName} 👋 Mình là NestSu — trợ lý ảo đồng hành cùng bạn trong công việc hằng ngày.\n\n` +
        'Mình có thể hỗ trợ bạn tra cứu hợp đồng, MAC modem, KPIs, hướng dẫn thao tác, quy trình & bán hàng. Bạn chọn nhanh một mục bên dưới hoặc nhập trực tiếp Số HĐ / MAC nhé!',
      timestamp: formatChatTime(),
      actions: NESTSU_MAIN_MENU,
      actionLayout: 'grid',
    },
  ];
}

const SHD_FIELD_ORDER = [
  'Số HĐ',
  'Ngày HĐ',
  'Loại thuê bao',
  'Tên đầy đủ',
  'Mã định danh (CCCD)',
  'Tình trạng',
  'Địa chỉ',
  'Địa chỉ lắp đặt',
];
const MAC_FIELD_ORDER = ['Số hợp đồng', 'Tên truy nhập', 'Tình trạng', 'Địa chỉ lắp đặt'];

function formatElapsed(ms: any): string {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return '';
  return `${(n / 1000).toFixed(1)} giây`;
}

function buildShdReply(data: any): NestsuReply {
  const fields: Record<string, string> = data?.fields || {};
  const rows: NestsuResultField[] = SHD_FIELD_ORDER.map((label) => ({
    label,
    value: String(fields[label] || '').trim() || '—',
    highlight: label === 'Số HĐ' || label === 'Tình trạng',
  }));
  const shd = String(fields['Số HĐ'] || data?.query || '').trim().toUpperCase();
  const canCheckBill = SHD_REGEX.test(shd);
  const text = rows.map((r) => `${r.label}: ${r.value}`).join('\n');
  return {
    tag: 'NestSu • Thông Tin HĐ',
    text: `Kết quả tra cứu hợp đồng ${data?.query || ''}:\n${text}`,
    followUpText: canCheckBill
      ? `Mình có thể kiểm tra thêm tình trạng cước (trả trước / trả sau, nợ cước) của hợp đồng ${shd}, bạn có cần mình gửi không?`
      : undefined,
    pendingIntent: canCheckBill ? { type: 'shd_followup', shd } : null,
    suggestedPlaceholder: canCheckBill
      ? 'Trả lời "có", "không" hoặc nhập Số HĐ / MAC khác...'
      : DEFAULT_INPUT_PLACEHOLDER,
    card: {
      title: `Hợp đồng ${fields['Số HĐ'] || data?.query || ''}`,
      subtitle: formatElapsed(data?.elapsed_ms),
      sections: [rows],
    },
    actions: canCheckBill
      ? [
          {
            id: 'after-bill',
            icon: '💳',
            label: 'Liệt Kê Cước',
            desc: 'Xem trả trước / trả sau & nợ',
            actionKey: `bill:run:${shd}`,
            accentBg: '#EFF6FF',
            accentBorder: '#BFDBFE',
            accentText: '#1D4ED8',
          },
          ...AFTER_LOOKUP_ACTIONS,
        ]
      : AFTER_LOOKUP_ACTIONS,
    actionLayout: 'grid',
  };
}

function buildMacReply(data: any): NestsuReply {
  const list: Record<string, string>[] = Array.isArray(data?.rows) ? data.rows : [];
  const sections = list.map((row) =>
    MAC_FIELD_ORDER.map((label) => ({
      label,
      value: String(row?.[label] || '').trim() || '—',
      highlight: label === 'Số hợp đồng' || label === 'Tình trạng',
    }))
  );
  const text = sections
    .map((sec, i) => `#${i + 1}\n` + sec.map((r) => `${r.label}: ${r.value}`).join('\n'))
    .join('\n\n');
  return {
    tag: 'NestSu • MAC Modem',
    text: `MAC ${data?.query || ''} có ${list.length} hợp đồng:\n${text}`,
    card: {
      title: `MAC ${data?.query || ''}`,
      subtitle: `${list.length} hợp đồng${formatElapsed(data?.elapsed_ms) ? ' • ' + formatElapsed(data?.elapsed_ms) : ''}`,
      sections,
    },
    actions: AFTER_LOOKUP_ACTIONS,
    actionLayout: 'grid',
  };
}

function isLocalDevHost(): boolean {
  if (CONFIG.NESTSU_FORCE_SHEET) return false;
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const host = String(window.location?.hostname || '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchNestsuHealth(email: string): Promise<NestsuHealthStatus> {
  if (isLocalDevHost()) {
    try {
      const localRes = await platformRequest<any>('/api/nestsu/health', { method: 'GET' });
      if (localRes.ok && localRes.data?.ok) {
        return { online: true, mode: 'local' };
      }
    } catch {}
  }

  try {
    const res = await callAppsScriptJsonApi<{
      ok?: boolean;
      workerOnline?: boolean;
      workerId?: string;
      pendingCount?: number;
    }>({
      action: 'nestsuHealth',
      token: '',
      email: String(email || '').trim().toLowerCase(),
    });
    if (res?.ok) {
      return {
        online: Boolean(res.workerOnline),
        mode: 'sheet',
        workerId: res.workerId || undefined,
        pendingCount: Number(res.pendingCount || 0),
      };
    }
  } catch {}

  return { online: false, mode: 'sheet' };
}

/** Xử lý khi người dùng chạm vào một nút gợi ý trong khung chat */
export function resolveNestsuMenuAction(
  actionKey: string,
  profile: EmployeeProfile
): NestsuReply {
  const displayName = profile?.name?.trim() || 'bạn';
  const access = getKpiAccessLevel(profile);

  if (actionKey === 'tracuu:kpi') {
    return access !== 'self' ? buildKpiScopePrompt(profile) : buildKpiMonthPrompt('self');
  }
  if (actionKey === 'kpi:scope:self') {
    return buildKpiMonthPrompt('self');
  }
  if (actionKey === 'kpi:scope:team') {
    return access === 'self'
      ? buildKpiReply({ status: 'FORBIDDEN' }, { profile, requestedScope: 'team' })
      : buildKpiMonthPrompt('team');
  }
  if (actionKey === 'kpi:scope:staff') {
    return access === 'self'
      ? buildKpiReply({ status: 'FORBIDDEN' }, { profile, requestedScope: 'staff' })
      : buildKpiMonthPrompt('staff');
  }
  if (actionKey.startsWith('kpi:ask_staff:')) {
    const month = actionKey.slice('kpi:ask_staff:'.length).trim();
    if (access === 'self') {
      return buildKpiReply({ status: 'FORBIDDEN' }, { profile, requestedMonth: month, requestedScope: 'staff' });
    }
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return buildKpiStaffPrompt(month);
    }
    return buildKpiMonthPrompt('staff');
  }

  switch (actionKey) {
    case 'menu:home':
      return {
        tag: 'Menu chính',
        text: `Mình có thể hỗ trợ gì tiếp cho ${displayName} nào? Chọn nhanh mục bên dưới hoặc nhập trực tiếp Số HĐ / MAC nhé:`,
        actions: NESTSU_MAIN_MENU,
        actionLayout: 'grid',
        suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
        pendingIntent: null,
      };

    case 'menu:tracuu':
      return {
        tag: 'Tra Cứu',
        text: 'Bạn muốn NestSu tra cứu thông tin nào? Chọn một mục bên dưới nhé:',
        actions: TRA_CUU_SUBMENU,
        actionLayout: 'list',
      };

    case 'tracuu:shd':
      return {
        tag: 'Thông Tin HĐ',
        text:
          'Bạn nhập giúp mình **Số Hợp Đồng** vào ô bên dưới nhé (VD: `SGAEH4810`).\n' +
          'NestSu sẽ trả về đầy đủ: Số HĐ, Ngày HĐ, Loại thuê bao, Tên KH, CCCD, Tình trạng & Địa chỉ lắp đặt.',
        suggestedPlaceholder: 'Nhập Số HĐ (VD: SGAEH4810)...',
        focusInput: true,
        actions: [
          { id: 'back-tc-1', icon: '⬅️', label: 'Mục Tra Cứu khác', actionKey: 'menu:tracuu' },
          { id: 'back-hm-1', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
        ],
        actionLayout: 'grid',
      };

    case 'tracuu:mac':
      return {
        tag: 'MAC Modem',
        text:
          'Bạn nhập giúp mình **địa chỉ MAC modem** vào ô bên dưới nhé (VD: `5c:18:dd:27:d2:11` hoặc `5c18dd27d211`).\n' +
          'NestSu sẽ kiểm tra nhanh các hợp đồng đang gắn thiết bị này cùng Tình trạng & Địa chỉ lắp đặt.',
        suggestedPlaceholder: 'Nhập MAC modem (VD: 5c:18:dd:27:d2:11)...',
        focusInput: true,
        actions: [
          { id: 'back-tc-2', icon: '⬅️', label: 'Mục Tra Cứu khác', actionKey: 'menu:tracuu' },
          { id: 'back-hm-2', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
        ],
        actionLayout: 'grid',
      };

    case 'tracuu:cuoc':
      return buildBillingShdPrompt();

    case 'tracuu:au':
      return buildAuMenuReply(profile);

    case 'au:ask_shd':
      return buildAuShdPrompt();

    case 'au:ask_staff:summary':
      return access === 'self'
        ? buildAuSummaryReply(
            { ok: true, status: 'FORBIDDEN', msg: 'Bạn chỉ có quyền xem thống kê AU và tuyến đường của chính mình.' },
            { access }
          )
        : buildAuStaffPrompt('summary');

    case 'au:ask_staff:streets':
      return access === 'self'
        ? buildAuStreetsReply(
            { ok: true, status: 'FORBIDDEN', msg: 'Bạn chỉ có quyền xem thống kê AU và tuyến đường của chính mình.' },
            { access }
          )
        : buildAuStaffPrompt('streets');

    case 'menu:congviec':
      return {
        tag: 'Hỗ Trợ Công Việc',
        text: 'Bạn cần hỗ trợ thao tác nghiệp vụ nào trên cổng NextSu AI?',
        actions: CONG_VIEC_SUBMENU,
        actionLayout: 'list',
      };

    case 'cv:bypass':
      return {
        tag: 'Bypass',
        text:
          'Hướng dẫn gửi yêu cầu **Bypass** trên tab **Công việc**:\n' +
          '1. Chọn **Bypass Công Suất** hoặc **Bypass NT Mỹ Bảo**.\n' +
          '2. Nhập đúng Số HĐ, chọn Nguyên nhân phù hợp (với Mỹ Bảo cần đính kèm ảnh minh chứng rõ nét).\n' +
          '3. Theo dõi kết quả tự động tại tab **Yêu cầu**.',
        actions: CONG_VIEC_SUBMENU,
        actionLayout: 'list',
      };

    case 'cv:port':
      return {
        tag: 'Port & MAC',
        text:
          'Hướng dẫn **Thu/Cấp Port & Reset MAC**:\n' +
          '• **Reset MAC:** chọn thẻ Reset MAC → nhập Số HĐ → gửi.\n' +
          '• **Thu Hồi Port:** chọn theo Số HĐ và nêu rõ nguyên nhân.\n' +
          '• **Cấp Port:** chọn theo Tập Điểm + số Port (1–16) cần cấp.',
        actions: CONG_VIEC_SUBMENU,
        actionLayout: 'list',
      };

    case 'cv:giaoviec':
      return {
        tag: 'Giao / Nhận Việc',
        text:
          'Hướng dẫn xử lý đầu việc được giao:\n' +
          '1. Mở tab **Nhận việc** (hoặc bấm chuông 🔔 góc trên).\n' +
          '2. Bấm **Nhận việc ngay** khi bắt đầu làm (hệ thống tự báo về quản lý).\n' +
          '3. Khi xong, bấm **Cập nhật kết quả & Hoàn thành** để chuyển sang *Đã xử lý*.',
        actions: CONG_VIEC_SUBMENU,
        actionLayout: 'list',
      };

    case 'cv:lichtruc':
      return {
        tag: 'Lịch Trực',
        text:
          'Hướng dẫn đăng ký **Lịch Trực / Off**:\n' +
          '1. Vào tab **Lịch trực** ở thanh dưới.\n' +
          '2. Vuốt ngang bảng để xem lịch cả Block, chạm trực tiếp vào ô ngày cần đăng ký.\n' +
          '3. Chọn **CA1** hoặc **O (Off)** rồi bấm **Lưu đăng ký**.',
        actions: CONG_VIEC_SUBMENU,
        actionLayout: 'list',
      };

    case 'menu:quytrinh':
      return {
        tag: 'Quy Trình',
        text: 'Bạn muốn xem nhanh quy trình nào dưới đây?',
        actions: QUY_TRINH_SUBMENU,
        actionLayout: 'list',
      };

    case 'qt:tk':
      return {
        tag: 'Quy Trình Triển Khai',
        text:
          'Tóm tắt **Quy trình Triển khai** chuẩn:\n' +
          '1. Liên hệ KH hẹn giờ chuẩn trước khi di chuyển.\n' +
          '2. Khảo sát tuyến cáp, công suất quang chuẩn, lắp đặt gọn đẹp & đo kiểm Wi-Fi.\n' +
          '3. Chụp đủ ảnh nghiệm thu trên Mỹ Bảo, hướng dẫn KH dùng Hi FPT & xác nhận hài lòng.',
        actions: QUY_TRINH_SUBMENU,
        actionLayout: 'list',
      };

    case 'qt:bt':
      return {
        tag: 'Quy Trình Bảo Trì',
        text:
          'Tóm tắt **Quy trình Bảo trì** chuẩn:\n' +
          '1. Kiểm tra thông tin HĐ / MAC trên NestSu trước khi đến nhà KH.\n' +
          '2. Xác định đúng nguyên nhân (suy hao quang, modem, nhiễu Wi-Fi, dây nội bộ).\n' +
          '3. Đo kiểm tốc độ sau xử lý, kiểm tra tối ưu kênh truyền nếu cần & đóng ca đúng hạn.',
        actions: QUY_TRINH_SUBMENU,
        actionLayout: 'list',
      };

    case 'qt:hk':
      return {
        tag: 'Quy Trình Hậu Kiểm',
        text:
          'Lưu ý **Hậu kiểm** để không bị lỗi nghiệm thu:\n' +
          '• Ảnh chụp rõ ràng, đúng thực tế tại nhà KH (không chụp mờ/tối/trùng).\n' +
          '• Công suất quang đạt chuẩn; trường hợp bất khả kháng phải gửi **Bypass** kèm lý do đúng.\n' +
          '• Ghi chú đầy đủ đối với ca tồn >24H (BT) hoặc >72H (TK).',
        actions: QUY_TRINH_SUBMENU,
        actionLayout: 'list',
      };

    case 'menu:banhang':
      return {
        tag: 'Bán Hàng',
        text: 'NestSu sẵn sàng gợi ý thông tin bán hàng & tư vấn cho bạn! Chọn chủ đề nhé:',
        actions: BAN_HANG_SUBMENU,
        actionLayout: 'list',
      };

    case 'bh:net':
      return {
        tag: 'Internet & Wi-Fi 6',
        text:
          'Điểm nổi bật khi tư vấn **Internet & Wi-Fi 6 FPT**:\n' +
          '• Tốc độ cao, ổn định nhiều thiết bị đồng thời, giảm độ trễ khi xem phim/họp online/chơi game.\n' +
          '• Nhà nhiều tầng / tường dày → gợi ý thêm **Access Point Mesh Wi-Fi 6** phủ sóng liền mạch không rớt mạng.',
        actions: BAN_HANG_SUBMENU,
        actionLayout: 'list',
      };

    case 'bh:cam':
      return {
        tag: 'FPT Camera & Play',
        text:
          'Gợi ý tư vấn kèm **FPT Camera & FPT Play**:\n' +
          '• **FPT Camera:** lưu trữ Cloud an toàn tại Việt Nam, xem lại mượt, cảnh báo AI thông minh, bảo trì tận nhà.\n' +
          '• **FPT Play:** kho phim, thể thao bản quyền, cài gọn trên SmartTV/Box.',
        actions: BAN_HANG_SUBMENU,
        actionLayout: 'list',
      };

    case 'bh:upsell':
      return {
        tag: 'Mẹo Tư Vấn',
        text:
          'Mẹo tư vấn tự nhiên cho KTV tại nhà KH:\n' +
          '1. Quan sát vị trí điểm chết Wi-Fi hoặc nhu cầu an ninh trước cổng/phòng khách.\n' +
          '2. Chia sẻ giải pháp nhẹ nhàng ngay lúc đo kiểm tín hiệu xong (khách dễ đồng ý nhất lúc vừa thấy trải nghiệm thực tế).\n' +
          '3. Tra cứu nhanh thông tin HĐ bằng **NestSu** để biết gói KH đang dùng trước khi tư vấn nâng cấp.',
        actions: BAN_HANG_SUBMENU,
        actionLayout: 'list',
      };

    default:
      return {
        tag: 'Trợ lý NestSu',
        text: 'Bạn chọn nhanh một mục bên dưới để NestSu hỗ trợ nhé:',
        actions: NESTSU_MAIN_MENU,
        actionLayout: 'grid',
      };
  }
}

async function runSheetQueueLookup(
  query: string,
  kind: NestsuQueryKind,
  profile: EmployeeProfile,
  onProgress?: (label: string) => void,
  kpiMeta?: { month: string; scope: NestsuKpiScope; retryActionKey?: string },
  billMeta?: { shd: string; retryActionKey?: string }
): Promise<NestsuReply> {
  const email = String(profile?.email || '').trim().toLowerCase();
  const isKpi = kind === 'kpi';
  const isBill = kind === 'bill';
  const billShd = billMeta?.shd || (query.includes(':') ? query.split(':')[1] : query);
  const kpiUnavailable = () =>
    buildKpiReply(
      { status: 'UNAVAILABLE', month: kpiMeta?.month, scope: kpiMeta?.scope },
      {
        profile,
        requestedMonth: kpiMeta?.month,
        requestedScope: kpiMeta?.scope,
        retryActionKey: kpiMeta?.retryActionKey,
      }
    );
  const billUnavailable = () =>
    buildBillingReply(
      { status: 'UNAVAILABLE', query: billShd },
      { shd: billShd, retryActionKey: billMeta?.retryActionKey }
    );

  onProgress?.(
    isKpi
      ? 'NestSu đang gửi yêu cầu KPIs...'
      : isBill
      ? `NestSu đang kiểm tra cước hợp đồng ${billShd}...`
      : 'NestSu đang tiếp nhận yêu cầu...'
  );

  let enqueueRes: any;
  try {
    enqueueRes = await callAppsScriptJsonApi<any>({
      action: 'nestsuEnqueue',
      token: '',
      email,
      query,
    });
  } catch {
    if (isKpi) return kpiUnavailable();
    if (isBill) return billUnavailable();
    return {
      tag: 'NestSu tạm bận',
      isError: true,
      text: 'NestSu chưa thể kết nối lúc này. Bạn vui lòng kiểm tra mạng và thử lại sau ít giây nhé!',
      actions: AFTER_LOOKUP_ACTIONS,
      actionLayout: 'grid',
    };
  }

  if (!enqueueRes?.ok) {
    if (isKpi && enqueueRes?.forbidden) {
      return buildKpiReply(
        { status: 'FORBIDDEN', message: enqueueRes.msg, month: kpiMeta?.month, scope: kpiMeta?.scope },
        { profile, requestedMonth: kpiMeta?.month, requestedScope: kpiMeta?.scope }
      );
    }
    const rawMsg = String(enqueueRes?.msg || '').trim();
    if (/action không hợp lệ|unsupported action/i.test(rawMsg)) {
      if (isKpi) return kpiUnavailable();
      if (isBill) return billUnavailable();
      return {
        tag: 'Đang bảo trì',
        isError: true,
        text: 'Hệ thống NestSu đang được cập nhật phiên bản mới. Bạn vui lòng thử lại sau ít phút nhé!',
        actions: AFTER_LOOKUP_ACTIONS,
        actionLayout: 'grid',
      };
    }
    if (isKpi) {
      return kpiUnavailable();
    }
    if (isBill) {
      return billUnavailable();
    }
    return {
      tag: enqueueRes?.workerOffline ? 'NestSu tạm bận' : 'Chưa thể tra cứu',
      isError: true,
      text: enqueueRes?.workerOffline
        ? 'NestSu hiện đang tạm bận hoặc bảo trì kết nối. Bạn vui lòng thử lại sau ít phút nhé!'
        : rawMsg || 'NestSu chưa thể xử lý yêu cầu này lúc này. Bạn vui lòng thử lại nhé!',
      actions: AFTER_LOOKUP_ACTIONS,
      actionLayout: 'grid',
    };
  }

  const jobId = String(enqueueRes.jobId || '').trim();
  if (!jobId) {
    if (isKpi) return kpiUnavailable();
    if (isBill) return billUnavailable();
    return {
      tag: 'Chưa thể tra cứu',
      isError: true,
      text: 'NestSu chưa tạo được phiên tra cứu. Bạn vui lòng thử lại nhé!',
      actions: AFTER_LOOKUP_ACTIONS,
      actionLayout: 'grid',
    };
  }

  const progressText =
    kind === 'kpi'
      ? `NestSu đang lấy dữ liệu KPIs${kpiMeta?.month ? ` tháng ${formatKpiMonthDisplay(kpiMeta.month)}` : ''}...`
      : kind === 'bill'
      ? `NestSu đang kiểm tra cước hợp đồng ${billShd}...`
      : kind === 'shd'
      ? `NestSu đang xử lý hợp đồng ${query}...`
      : `NestSu đang xử lý MAC ${query}...`;
  onProgress?.(progressText);

  const deadline = Date.now() + 92000;
  while (Date.now() < deadline) {
    await sleep(2000);
    let stRes: any;
    try {
      stRes = await callAppsScriptJsonApi<any>({
        action: 'nestsuStatus',
        token: '',
        email,
        jobId,
      });
    } catch {
      continue;
    }

    if (!stRes?.ok) {
      if (isKpi) return kpiUnavailable();
      if (isBill) return billUnavailable();
      return {
        tag: 'Chưa có kết quả',
        isError: true,
        text: 'NestSu gặp gián đoạn khi lấy kết quả. Bạn vui lòng gửi lại yêu cầu nhé!',
        actions: AFTER_LOOKUP_ACTIONS,
        actionLayout: 'grid',
      };
    }

    const st = String(stRes.status || '').toUpperCase();
    if (st === 'PENDING') {
      if (stRes.workerOnline === false) {
        if (isKpi) return kpiUnavailable();
        if (isBill) return billUnavailable();
        return {
          tag: 'NestSu tạm bận',
          isError: true,
          text: 'NestSu hiện đang tạm gián đoạn kết nối. Bạn vui lòng thử lại sau ít phút nhé!',
          actions: AFTER_LOOKUP_ACTIONS,
          actionLayout: 'grid',
        };
      }
      onProgress?.(
        isKpi
          ? 'NestSu đang tổng hợp KPIs...'
          : isBill
          ? `NestSu đang kiểm tra cước hợp đồng ${billShd}...`
          : 'NestSu đang xử lý...'
      );
      continue;
    }

    if (st === 'PROCESSING') {
      onProgress?.(progressText);
      continue;
    }

    if (st === 'DONE') {
      const payload = stRes.result;
      if (isKpi || (payload && typeof payload === 'object' && payload.type === 'kpi')) {
        return buildKpiReply(payload, {
          profile,
          requestedMonth: kpiMeta?.month,
          requestedScope: kpiMeta?.scope,
          retryActionKey: kpiMeta?.retryActionKey,
        });
      }
      if (isBill || (payload && typeof payload === 'object' && payload.type === 'bill')) {
        return buildBillingReply(payload, {
          shd: billShd,
          retryActionKey: billMeta?.retryActionKey,
        });
      }
      if (payload && typeof payload === 'object') {
        return payload.type === 'mac' ? buildMacReply(payload) : buildShdReply(payload);
      }
      return {
        tag: 'Không có dữ liệu',
        isError: true,
        text: stRes.errorMsg || 'NestSu chưa tìm thấy thông tin phù hợp cho mã này.',
        actions: AFTER_LOOKUP_ACTIONS,
        actionLayout: 'grid',
      };
    }

    if (st === 'ERROR') {
      if (isKpi) return kpiUnavailable();
      if (isBill) return billUnavailable();
      return {
        tag: 'Không có kết quả',
        isError: true,
        text: stRes.errorMsg || 'NestSu chưa tìm thấy kết quả phù hợp. Bạn kiểm tra lại mã giúp mình nhé!',
        actions: AFTER_LOOKUP_ACTIONS,
        actionLayout: 'grid',
      };
    }

    if (st === 'EXPIRED') {
      if (isKpi) return kpiUnavailable();
      if (isBill) return billUnavailable();
      return {
        tag: 'Hết thời gian chờ',
        isError: true,
        text: 'NestSu đang hơi quá tải nên chưa kịp xử lý yêu cầu này. Bạn thử gửi lại nhé!',
        actions: AFTER_LOOKUP_ACTIONS,
        actionLayout: 'grid',
      };
    }
  }

  if (isKpi) return kpiUnavailable();
  if (isBill) return billUnavailable();
  return {
    tag: 'Quá thời gian chờ',
    isError: true,
    text: 'NestSu đang xử lý lâu hơn dự kiến. Bạn vui lòng thử gửi lại sau ít giây nhé!',
    actions: AFTER_LOOKUP_ACTIONS,
    actionLayout: 'grid',
  };
}

async function runKpiLookup(
  month: string,
  scope: NestsuKpiScope,
  target: string,
  profile: EmployeeProfile,
  onProgress?: (label: string) => void
): Promise<NestsuReply> {
  const access = getKpiAccessLevel(profile);
  if (scope !== 'self' && access === 'self') {
    return buildKpiReply({ status: 'FORBIDDEN', month, scope }, { profile, requestedMonth: month, requestedScope: scope });
  }
  const cleanTarget = normNfc(target).replace(/[\x00-\x1f\x7f:]/g, '').replace(/\s+/g, ' ').trim();
  const retryActionKey = cleanTarget
    ? `kpi:run:${month}:${scope}:${encodeActionPart(cleanTarget)}`
    : `kpi:run:${month}:${scope}`;
  const query = buildKpiQueueQuery(month, scope, cleanTarget);
  // Đi thẳng qua Code.gs / NESTSU_QUEUE để đồng nhất trên cả Vercel và Localhost (không cần cookie mybae_session)
  return runSheetQueueLookup(query, 'kpi', profile, onProgress, { month, scope, retryActionKey });
}

async function runKpiDetailLookup(
  month: string,
  detailType: NestsuKpiDetailType,
  subScope: NestsuKpiScope,
  subTarget: string,
  profile: EmployeeProfile,
  onProgress?: (label: string) => void
): Promise<NestsuReply> {
  const access = getKpiAccessLevel(profile);
  if (subScope !== 'self' && access === 'self') {
    return buildKpiReply({ status: 'FORBIDDEN', month, scope: subScope }, { profile, requestedMonth: month, requestedScope: subScope });
  }
  const detailTarget = buildKpiDetailTarget(detailType, subScope, subTarget);
  const query = `kpi:${month}:detail:${detailTarget}`.slice(0, 160);
  const retryActionKey = buildKpiDetailActionKey(month, detailType, subScope, subTarget);
  const label =
    detailType === 'cll30n'
      ? 'Cls Lặp 30N'
      : detailType === 'both'
      ? 'Cls Trễ Hẹn & Lặp 30N'
      : 'Cls Trễ Hẹn';
  onProgress?.(`NestSu đang lấy danh sách ${label} tháng ${formatKpiMonthDisplay(month)}...`);
  return runSheetQueueLookup(query, 'kpi', profile, onProgress, {
    month,
    scope: subScope,
    retryActionKey,
  });
}

async function runBillingLookup(
  shd: string,
  profile: EmployeeProfile,
  onProgress?: (label: string) => void
): Promise<NestsuReply> {
  const cleanShd = String(shd || '').replace(/\s+/g, '').toUpperCase();
  if (!SHD_REGEX.test(cleanShd)) {
    return buildBillingShdPrompt(
      `"${shd.trim()}" chưa đúng định dạng Số Hợp Đồng (VD: SGAFN8012). Bạn kiểm tra lại hoặc gõ "hủy" để quay lại nhé.`
    );
  }
  // Đi thẳng qua Code.gs / NESTSU_QUEUE để đồng nhất trên cả Vercel và Localhost
  return runSheetQueueLookup(`bill:${cleanShd}`, 'bill', profile, onProgress, undefined, {
    shd: cleanShd,
    retryActionKey: `bill:run:${cleanShd}`,
  });
}

/** Thực thi các nút bất đồng bộ (`kpi:run:...`, `bill:run:...`, `shd:run:...`, `au:run:...`) */
export async function executeNestsuMenuAction(
  actionKey: string,
  profile: EmployeeProfile,
  onProgress?: (label: string) => void
): Promise<NestsuReply> {
  if (String(actionKey || '').startsWith('au:run:')) {
    const rest = actionKey.slice('au:run:'.length);
    const parts = rest.split(':');
    const op = parts[0] || '';
    const p1 = parts.length > 1 ? decodeActionPart(parts[1]) : '';
    const p2 = parts.length > 2 ? decodeActionPart(parts.slice(2).join(':')) : '';
    const target = parts.length > 1 ? decodeActionPart(parts.slice(1).join(':')) : '';
    if (op === 'shd') return target ? runAuByShdLookup(target, profile, onProgress) : buildAuShdPrompt();
    if (op === 'summary') return runAuSummaryLookup(profile, { target }, onProgress);
    if (op === 'summary_refresh') return runAuSummaryLookup(profile, { target, forceRefresh: true }, onProgress);
    if (op === 'streets') return runAuStreetsLookup(profile, { target }, onProgress);
    if (op === 'streets_all') return runAuStreetsLookup(profile, { target, includeSmall: true }, onProgress);
    if (op === 'streets_refresh') return runAuStreetsLookup(profile, { target, forceRefresh: true }, onProgress);
    if (op === 'streets_all_refresh') {
      return runAuStreetsLookup(profile, { target, includeSmall: true, forceRefresh: true }, onProgress);
    }
    if (op === 'street_q') {
      return runAuStreetsLookup(profile, { streetQuery: p1, target: p2 }, onProgress);
    }
    return buildAuMenuReply(profile);
  }
  if (String(actionKey || '').startsWith('bill:run:')) {
    const shd = actionKey.slice('bill:run:'.length).trim();
    return runBillingLookup(shd, profile, onProgress);
  }
  if (String(actionKey || '').startsWith('shd:run:')) {
    const shd = actionKey.slice('shd:run:'.length).trim().toUpperCase();
    if (!SHD_REGEX.test(shd)) return resolveNestsuMenuAction('tracuu:shd', profile);
    return runInsideLookup(shd, 'shd', profile, onProgress);
  }
  if (!isKpiAsyncAction(actionKey)) {
    return resolveNestsuMenuAction(actionKey, profile);
  }
  const rest = actionKey.slice('kpi:run:'.length);
  const parts = rest.split(':');
  const month = parts[0] || '';
  const scopeRaw = parts[1] || 'self';
  const target = parts.length > 2 ? decodeActionPart(parts.slice(2).join(':')) : '';
  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
    (scopeRaw !== 'self' && scopeRaw !== 'team' && scopeRaw !== 'staff' && scopeRaw !== 'detail')
  ) {
    return buildKpiScopePrompt(profile);
  }
  const today = getVnTodayParts();
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  if (y * 12 + m > today.year * 12 + today.month) {
    return buildKpiReply(
      {
        status: 'NO_DATA_MONTH',
        month,
        scope: scopeRaw === 'detail' ? 'self' : scopeRaw,
        is_future_month: true,
        available_months: [],
      },
      { profile, requestedMonth: month, requestedScope: scopeRaw === 'detail' ? 'self' : scopeRaw }
    );
  }
  if (scopeRaw === 'detail') {
    const spec = parseKpiDetailTargetClient(target);
    if (!spec) return buildKpiScopePrompt(profile);
    return runKpiDetailLookup(month, spec.detailType, spec.subScope, spec.subTarget, profile, onProgress);
  }
  if (scopeRaw === 'staff' && !target.trim()) {
    return buildKpiStaffPrompt(month);
  }
  return runKpiLookup(month, scopeRaw, target, profile, onProgress);
}

async function runInsideLookup(
  query: string,
  kind: NestsuQueryKind,
  profile: EmployeeProfile,
  onProgress?: (label: string) => void
): Promise<NestsuReply> {
  if (isLocalDevHost()) {
    onProgress?.(
      kind === 'shd'
        ? `NestSu đang xử lý hợp đồng ${query}...`
        : `NestSu đang xử lý MAC ${query}...`
    );
    const res = await platformRequest<any>('/api/nestsu/lookup', {
      method: 'POST',
      body: { query },
    });
    if (res.status !== 0 && res.status !== 404 && res.status !== 503) {
      const data = res.data;
      if (!res.ok || !data?.ok) {
        return {
          tag: 'Không có kết quả',
          isError: true,
          text: data?.error || res.error || 'NestSu chưa tìm thấy kết quả phù hợp. Bạn kiểm tra lại mã nhé!',
          actions: AFTER_LOOKUP_ACTIONS,
          actionLayout: 'grid',
        };
      }
      return data.type === 'mac' ? buildMacReply(data) : buildShdReply(data);
    }
  }

  return runSheetQueueLookup(query, kind, profile, onProgress);
}

async function resolveKpiIntentReply(
  intent: KpiIntent,
  profile: EmployeeProfile,
  onProgress?: (label: string) => void
): Promise<NestsuReply> {
  const access = getKpiAccessLevel(profile);
  if (intent.scope !== 'self' && access === 'self') {
    return buildKpiReply({ status: 'FORBIDDEN' }, { profile, requestedScope: intent.scope });
  }
  const mr = intent.monthResult;
  if ('reason' in mr && mr.reason === 'invalid_month') {
    return buildKpiMonthPrompt(intent.scope, {
      target: intent.target,
      invalidMsg: `Tháng "${mr.rawMonth}" không hợp lệ. Bạn vui lòng nhập tháng từ 1 đến 12 (VD: 11/2026 hoặc tháng 11), hoặc chọn nhanh bên dưới nhé.`,
    });
  }
  if (!mr.ok) {
    if (!intent.scopeExplicit && access !== 'self') {
      return buildKpiScopePrompt(profile);
    }
    return buildKpiMonthPrompt(intent.scope, { target: intent.target });
  }
  if (mr.isFuture) {
    return buildKpiReply(
      { status: 'NO_DATA_MONTH', month: mr.month, scope: intent.scope, is_future_month: true, available_months: [] },
      { profile, requestedMonth: mr.month, requestedScope: intent.scope }
    );
  }
  if (intent.scope === 'staff' && !intent.target) {
    return buildKpiStaffPrompt(mr.month);
  }
  return runKpiLookup(mr.month, intent.scope, intent.target, profile, onProgress);
}

/**
 * Điểm kết nối trung tâm cho Chatbot NestSu:
 * - Nhận diện tự động Số HĐ (SGxxxxxxx) hoặc MAC modem để tra cứu ngay.
 * - Hỗ trợ hỏi KPIs nhiều bước (hỏi lại tháng, chọn phạm vi cho Admin/Đội trưởng, tra hộ nhân sự).
 * - Nhận diện câu hỏi tự nhiên về Tra Cứu, Công Việc, Quy Trình, Bán Hàng để mở đúng menu tương tác.
 */
export async function requestNestsuReply(
  userText: string,
  context: {
    profile: EmployeeProfile;
    history: NestsuMessage[];
    pendingIntent?: NestsuPendingIntent;
    onProgress?: (label: string) => void;
  }
): Promise<NestsuReply> {
  const query = detectNestsuQuery(userText);
  if (query) {
    if (query.kind === 'shd' && context.pendingIntent?.type === 'billing_shd') {
      return runBillingLookup(query.value, context.profile, context.onProgress);
    }
    if (query.kind === 'shd' && context.pendingIntent?.type === 'au_shd') {
      return runAuByShdLookup(query.value, context.profile, context.onProgress);
    }
    if (query.kind === 'shd') {
      const email = String(context.profile?.email || '').trim().toLowerCase();
      const [shdRes, auData] = await Promise.all([
        runInsideLookup(query.value, 'shd', context.profile, context.onProgress),
        fetchAuByShdRaw(query.value, email),
      ]);
      const merged = mergeAuIntoShdReply(shdRes, auData, query.value);
      return 'pendingIntent' in merged ? merged : { ...merged, pendingIntent: null };
    }
    const res = await runInsideLookup(query.value, query.kind, context.profile, context.onProgress);
    return 'pendingIntent' in res ? res : { ...res, pendingIntent: null };
  }

  const normalized = userText.trim().toLowerCase();
  const isOtherTopic =
    normalized.includes('tra cứu') ||
    normalized.includes('tra cuu') ||
    normalized.includes('số hợp đồng') ||
    normalized.includes('shd') ||
    normalized.includes('thông tin hđ') ||
    /\bmac\b/.test(normalized) ||
    normalized.includes('cước') ||
    normalized.includes('cuoc') ||
    normalized.includes('công việc') ||
    normalized.includes('bypass') ||
    normalized.includes('port') ||
    normalized.includes('lịch trực') ||
    normalized.includes('quy trình') ||
    normalized.includes('quy trinh') ||
    normalized.includes('bán hàng') ||
    normalized.includes('ban hang') ||
    normalized.includes('gói cước') ||
    normalized.includes('tuyến đường') ||
    normalized.includes('tuyen duong') ||
    /\bau\b/.test(normalized);

  const pending = context.pendingIntent || null;
  if (pending && pending.type === 'au_shd') {
    if (isCancelText(userText)) {
      return {
        ...resolveNestsuMenuAction('menu:home', context.profile),
        text: 'Đã hủy thao tác tra KTV quản lý. Mình có thể hỗ trợ gì tiếp cho bạn nào?',
        pendingIntent: null,
      };
    }
    const freshKpi = detectKpiIntent(userText);
    if (freshKpi) return resolveKpiIntentReply(freshKpi, context.profile, context.onProgress);
    const freshBill = detectBillingIntent(userText);
    if (freshBill?.shd) return runBillingLookup(freshBill.shd, context.profile, context.onProgress);
    const flexShd = extractAuShdFromText(userText, true);
    if (flexShd) return runAuByShdLookup(flexShd, context.profile, context.onProgress);
    const freshAu = detectAuIntent(userText);
    if (freshAu && freshAu.kind !== 'shd') return resolveAuIntentReply(freshAu, context.profile, context.onProgress);
    if (!isOtherTopic) {
      return buildAuShdPrompt(
        `"${cleanAuInput(userText)}" chưa đúng định dạng Số Hợp Đồng (VD: SGAFN8012). Bạn nhập lại giúp mình hoặc gõ "hủy" để quay lại nhé.`
      );
    }
  } else if (pending && pending.type === 'au_shd_followup') {
    const freshKpi = detectKpiIntent(userText);
    if (freshKpi) return resolveKpiIntentReply(freshKpi, context.profile, context.onProgress);
    const billWithShd = detectBillingIntent(userText);
    if (billWithShd?.shd) return runBillingLookup(billWithShd.shd, context.profile, context.onProgress);
    const ch = parseAuShdFollowUpChoice(userText);
    if (ch === 'bill') return runBillingLookup(pending.shd, context.profile, context.onProgress);
    if (ch === 'info') {
      const res = await runInsideLookup(pending.shd, 'shd', context.profile, context.onProgress);
      return 'pendingIntent' in res ? res : { ...res, pendingIntent: null };
    }
    if (ch === 'no') {
      return {
        tag: 'Trợ lý NestSu',
        text: 'Dạ rõ rồi! Khi nào bạn cần xem Thông Tin HĐ, cước, AU hay KPIs thì cứ nhắn NestSu nhé 😊',
        pendingIntent: null,
        suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
        actionLayout: 'grid',
        actions: AFTER_LOOKUP_ACTIONS,
      };
    }
    if (parseAuYesNoChoice(userText) === 'yes') {
      return {
        tag: 'NestSu • Quản lý AU',
        text: `Bạn muốn mình xem Thông Tin HĐ hay Liệt Kê Cước cho hợp đồng ${pending.shd}? Chọn nhanh bên dưới nhé:`,
        pendingIntent: pending,
        actionLayout: 'grid',
        actions: [
          { id: 'au-fu-info', icon: '📄', label: 'Thông Tin HĐ', actionKey: `shd:run:${pending.shd}` },
          { id: 'au-fu-bill', icon: '💳', label: 'Liệt Kê Cước', actionKey: `bill:run:${pending.shd}` },
          { id: 'au-fu-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
        ],
      };
    }
  } else if (pending && pending.type === 'au_summary_followup') {
    const freshKpi = detectKpiIntent(userText);
    if (freshKpi) return resolveKpiIntentReply(freshKpi, context.profile, context.onProgress);
    const freshBill = detectBillingIntent(userText);
    if (freshBill?.shd) return runBillingLookup(freshBill.shd, context.profile, context.onProgress);
    const yn = parseAuYesNoChoice(userText);
    if (yn === 'yes') {
      return runAuStreetsLookup(context.profile, { target: pending.target }, context.onProgress);
    }
    const freshAu = detectAuIntent(userText);
    if (freshAu && freshAu.kind === 'streets' && !freshAu.target && pending.target) {
      return runAuStreetsLookup(
        context.profile,
        { target: pending.target, includeSmall: freshAu.includeSmall, streetQuery: freshAu.streetQuery },
        context.onProgress
      );
    }
    if (yn === 'no') {
      return {
        tag: 'Trợ lý NestSu',
        text: 'Dạ rõ rồi! Khi nào bạn cần xem tuyến đường, tra cứu Số HĐ / MAC hay KPIs thì cứ nhắn NestSu nhé 😊',
        pendingIntent: null,
        suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
        actionLayout: 'grid',
        actions: AFTER_LOOKUP_ACTIONS,
      };
    }
  } else if (pending && pending.type === 'au_streets_followup') {
    const freshKpi = detectKpiIntent(userText);
    if (freshKpi) return resolveKpiIntentReply(freshKpi, context.profile, context.onProgress);
    const freshBill = detectBillingIntent(userText);
    if (freshBill?.shd) return runBillingLookup(freshBill.shd, context.profile, context.onProgress);
    const yn = parseAuYesNoChoice(userText);
    if (yn === 'yes') {
      return runAuStreetsLookup(context.profile, { target: pending.target, includeSmall: true }, context.onProgress);
    }
    if (yn === 'no') {
      return {
        tag: 'Trợ lý NestSu',
        text: 'Dạ rõ rồi! Mình giữ danh sách gọn như trên. Khi nào bạn cần xem chi tiết tuyến nhỏ hoặc hỏi riêng 1 tên đường thì cứ nhắn NestSu nhé 😊',
        pendingIntent: null,
        suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
        actionLayout: 'grid',
        actions: AFTER_LOOKUP_ACTIONS,
      };
    }
    const freshAu = detectAuIntent(userText);
    if (freshAu && freshAu.kind === 'streets' && !freshAu.target && pending.target) {
      return runAuStreetsLookup(
        context.profile,
        { target: pending.target, includeSmall: freshAu.includeSmall, streetQuery: freshAu.streetQuery },
        context.onProgress
      );
    }
  } else if (pending && pending.type === 'au_staff_query') {
    if (isCancelText(userText)) {
      return {
        ...resolveNestsuMenuAction('menu:home', context.profile),
        text: 'Đã hủy thao tác tra cứu AU nhân sự. Mình có thể hỗ trợ gì tiếp cho bạn nào?',
        pendingIntent: null,
      };
    }
    const freshKpi = detectKpiIntent(userText);
    if (freshKpi) return resolveKpiIntentReply(freshKpi, context.profile, context.onProgress);
    const freshBill = detectBillingIntent(userText);
    if (freshBill?.shd) return runBillingLookup(freshBill.shd, context.profile, context.onProgress);
    const cleanKw = cleanAuInput(userText);
    if (!isOtherTopic) {
      if (!cleanKw || cleanKw.length < 2 || cleanKw.length > 80 || cleanKw.includes(':')) {
        return buildAuStaffPrompt(
          pending.mode,
          'Từ khóa chưa hợp lệ (cần từ 2 ký tự trở lên và không chứa dấu hai chấm). Bạn nhập lại tài khoản KTV, Mã NV hoặc họ tên, hoặc gõ "hủy" để quay lại nhé.'
        );
      }
      return pending.mode === 'streets'
        ? runAuStreetsLookup(context.profile, { target: cleanKw }, context.onProgress)
        : runAuSummaryLookup(context.profile, { target: cleanKw }, context.onProgress);
    }
  } else if (pending && pending.type === 'billing_shd') {
    if (isCancelText(userText)) {
      return {
        ...resolveNestsuMenuAction('menu:home', context.profile),
        text: 'Đã hủy thao tác tra cứu cước. Mình có thể hỗ trợ gì tiếp cho bạn nào?',
        pendingIntent: null,
      };
    }
    const freshKpi = detectKpiIntent(userText);
    if (freshKpi) {
      return resolveKpiIntentReply(freshKpi, context.profile, context.onProgress);
    }
    const billWithShd = detectBillingIntent(userText);
    if (billWithShd?.shd) {
      return runBillingLookup(billWithShd.shd, context.profile, context.onProgress);
    }
    if (!isOtherTopic) {
      return buildBillingShdPrompt(
        `"${userText.trim()}" chưa đúng định dạng Số Hợp Đồng (VD: SGAFN8012). Bạn nhập lại giúp mình hoặc gõ "hủy" để quay lại nhé.`
      );
    }
  } else if (pending && pending.type === 'shd_followup') {
    const freshKpi = detectKpiIntent(userText);
    if (freshKpi) {
      return resolveKpiIntentReply(freshKpi, context.profile, context.onProgress);
    }
    const billWithShd = detectBillingIntent(userText);
    if (billWithShd?.shd) {
      return runBillingLookup(billWithShd.shd, context.profile, context.onProgress);
    }
    const choice = parseBillingFollowUpChoice(userText);
    if (choice === 'yes') {
      return runBillingLookup(pending.shd, context.profile, context.onProgress);
    }
    if (choice === 'no') {
      return {
        tag: 'Trợ lý NestSu',
        text: 'Dạ rõ rồi! Khi nào bạn cần kiểm tra cước, tra cứu Số HĐ / MAC khác hay KPIs thì cứ nhắn NestSu nhé 😊',
        pendingIntent: null,
        suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
        actionLayout: 'grid',
        actions: AFTER_LOOKUP_ACTIONS,
      };
    }
  } else if (pending && pending.type === 'kpi_followup') {
    const freshKpi = detectKpiIntent(userText);
    if (freshKpi) {
      return resolveKpiIntentReply(freshKpi, context.profile, context.onProgress);
    }
    if (!isOtherTopic) {
      const choice = parseKpiFollowUpChoice(userText);
      const subTarget = pending.target || '';
      if (choice === 'late' || choice === 'cll30n' || choice === 'both') {
        return runKpiDetailLookup(pending.month, choice, pending.scope, subTarget, context.profile, context.onProgress);
      }
      if (choice === 'yes') {
        if (pending.offered === 'late' || pending.offered === 'cll30n') {
          return runKpiDetailLookup(
            pending.month,
            pending.offered,
            pending.scope,
            subTarget,
            context.profile,
            context.onProgress
          );
        }
        if (pending.offered === 'both') {
          if (pending.lateCount + pending.cllCount <= 10) {
            return runKpiDetailLookup(
              pending.month,
              'both',
              pending.scope,
              subTarget,
              context.profile,
              context.onProgress
            );
          }
          return {
            tag: 'Chọn danh sách Cls',
            text: `Bạn muốn mình gửi nhóm nào trước cho tháng ${formatKpiMonthDisplay(pending.month)}, hay gửi cả 2 luôn nhé?`,
            pendingIntent: pending,
            suggestedPlaceholder: 'Chọn nút hoặc gõ "trễ hẹn", "lặp 30N", "cả 2"...',
            actionLayout: 'grid',
            actions: [
              {
                id: 'kpi-fu-late',
                icon: '⏰',
                label: `Cls Trễ Hẹn (${pending.lateCount})`,
                actionKey: buildKpiDetailActionKey(pending.month, 'late', pending.scope, subTarget),
                accentBg: '#FEF2F2',
                accentBorder: '#FECACA',
                accentText: '#B91C1C',
              },
              {
                id: 'kpi-fu-cll',
                icon: '🔁',
                label: `Cls Lặp 30N (${pending.cllCount})`,
                actionKey: buildKpiDetailActionKey(pending.month, 'cll30n', pending.scope, subTarget),
                accentBg: '#FAF5FF',
                accentBorder: '#E9D5FF',
                accentText: '#7E22CE',
              },
              {
                id: 'kpi-fu-both',
                icon: '📋',
                label: 'Gửi cả 2',
                actionKey: buildKpiDetailActionKey(pending.month, 'both', pending.scope, subTarget),
                accentBg: '#EFF6FF',
                accentBorder: '#BFDBFE',
                accentText: '#1D4ED8',
              },
              { id: 'kpi-fu-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
            ],
          };
        }
      }
      if (choice === 'no') {
        return {
          tag: 'Trợ lý NestSu',
          text: 'Dạ rõ rồi! Khi nào bạn cần xem lại chi tiết Cls, tra cứu Số HĐ / MAC hay KPIs tháng khác thì cứ nhắn NestSu nhé 😊',
          pendingIntent: null,
          suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
          actionLayout: 'grid',
          actions: [
            { id: 'kpi-no-other', icon: '📅', label: 'Xem KPIs tháng khác', actionKey: 'tracuu:kpi' },
            { id: 'kpi-no-home', icon: '🏠', label: 'Menu chính', actionKey: 'menu:home' },
          ],
        };
      }
    }
    // Nếu người dùng chuyển sang chủ đề khác -> tự thoát kpi_followup và xử lý bình thường bên dưới
  } else if (pending) {
    if (isCancelText(userText)) {
      return {
        ...resolveNestsuMenuAction('menu:home', context.profile),
        text: 'Đã hủy thao tác tra cứu KPIs. Mình có thể hỗ trợ gì tiếp cho bạn nào?',
        pendingIntent: null,
      };
    }

    const freshKpi = detectKpiIntent(userText);
    if (freshKpi) {
      return resolveKpiIntentReply(freshKpi, context.profile, context.onProgress);
    }

    if (!isOtherTopic) {
      if (pending.type === 'kpi_month') {
        const mr = parseKpiMonth(userText, { allowBareNumber: true });
        if (mr.ok) {
          if (mr.isFuture) {
            return buildKpiReply(
              { status: 'NO_DATA_MONTH', month: mr.month, scope: pending.scope, is_future_month: true, available_months: [] },
              { profile: context.profile, requestedMonth: mr.month, requestedScope: pending.scope }
            );
          }
          if (pending.scope === 'staff' && !pending.target) {
            return buildKpiStaffPrompt(mr.month);
          }
          return runKpiLookup(mr.month, pending.scope, pending.target || '', context.profile, context.onProgress);
        }
        if ('reason' in mr && mr.reason === 'invalid_month') {
          return buildKpiMonthPrompt(pending.scope, {
            target: pending.target,
            invalidMsg: `Tháng "${mr.rawMonth}" không hợp lệ. Bạn vui lòng nhập tháng từ 1 đến 12 (VD: 11/2026 hoặc 11), hoặc gõ "hủy" để quay lại.`,
          });
        }
        return buildKpiMonthPrompt(pending.scope, {
          target: pending.target,
          invalidMsg: 'Mình chưa nhận ra tháng bạn muốn xem. Bạn chọn nhanh một nút bên dưới hoặc nhập dạng 11/2026, tháng 11 (gõ "hủy" để thoát).',
        });
      }

      if (pending.type === 'kpi_staff_query') {
        const cleanKw = normNfc(userText).replace(/[\x00-\x1f\x7f]/g, '').replace(/\s+/g, ' ').trim();
        if (!cleanKw || cleanKw.length < 2 || cleanKw.length > 80 || cleanKw.includes(':')) {
          return buildKpiStaffPrompt(
            pending.month,
            'Từ khóa chưa hợp lệ (cần từ 2 ký tự trở lên và không chứa dấu hai chấm). Bạn nhập lại Inside Account, Mã NV hoặc họ tên, hoặc gõ "hủy" để quay lại.'
          );
        }
        return runKpiLookup(pending.month, 'staff', cleanKw, context.profile, context.onProgress);
      }
    }
  }

  const kpiIntent = detectKpiIntent(userText);
  if (kpiIntent) {
    return resolveKpiIntentReply(kpiIntent, context.profile, context.onProgress);
  }

  const billingIntent = detectBillingIntent(userText);
  if (billingIntent) {
    return billingIntent.shd
      ? runBillingLookup(billingIntent.shd, context.profile, context.onProgress)
      : buildBillingShdPrompt();
  }

  const auIntent = detectAuIntent(userText);
  if (auIntent) {
    return resolveAuIntentReply(auIntent, context.profile, context.onProgress);
  }

  await new Promise((resolve) => setTimeout(resolve, 260));
  const withClear = (r: NestsuReply): NestsuReply => ({ ...r, pendingIntent: null });

  if (normalized.includes('tra cứu') || normalized.includes('tra cuu')) {
    return withClear(resolveNestsuMenuAction('menu:tracuu', context.profile));
  }
  if (normalized.includes('số hợp đồng') || normalized.includes('shd') || normalized.includes('thông tin hđ')) {
    return withClear(resolveNestsuMenuAction('tracuu:shd', context.profile));
  }
  if (normalized.includes('mac')) {
    return withClear(resolveNestsuMenuAction('tracuu:mac', context.profile));
  }
  if ((normalized.includes('cước') || normalized.includes('cuoc')) && !normalized.includes('gói cước') && !normalized.includes('goi cuoc')) {
    return withClear(resolveNestsuMenuAction('tracuu:cuoc', context.profile));
  }
  if (normalized.includes('công việc') || normalized.includes('bypass') || normalized.includes('port') || normalized.includes('lịch trực')) {
    return withClear(resolveNestsuMenuAction('menu:congviec', context.profile));
  }
  if (normalized.includes('quy trình') || normalized.includes('quy trinh')) {
    return withClear(resolveNestsuMenuAction('menu:quytrinh', context.profile));
  }
  if (normalized.includes('bán hàng') || normalized.includes('ban hang') || normalized.includes('gói cước')) {
    return withClear(resolveNestsuMenuAction('menu:banhang', context.profile));
  }
  if (normalized.includes('menu') || normalized.includes('giới thiệu') || normalized.includes('chào') || normalized.includes('hello') || normalized.includes('hi')) {
    return withClear(resolveNestsuMenuAction('menu:home', context.profile));
  }

  const looksLikeShd = /^sg/i.test(userText.trim());
  return {
    tag: 'Gợi ý từ NestSu',
    isError: looksLikeShd,
    pendingIntent: null,
    suggestedPlaceholder: DEFAULT_INPUT_PLACEHOLDER,
    text: looksLikeShd
      ? `"${userText.trim()}" chưa đúng định dạng Số Hợp Đồng (VD: SGAEH4810). Bạn kiểm tra lại hoặc chọn nhanh mục hỗ trợ bên dưới nhé!`
      : `Mình có thể hỗ trợ bạn theo các nhóm bên dưới — hoặc bạn gửi thẳng Số HĐ (VD: SGAEH4810), MAC modem hoặc gõ "xem kpi" để NestSu hỗ trợ ngay nhé!`,
    actions: NESTSU_MAIN_MENU,
    actionLayout: 'grid',
  };
}
