import {
  ActiveInsideStaff,
  callAppsScriptJsonApi,
} from './sheetAuthService';

/**
 * Bản ghi giao dịch Hỗ trợ triển khai (Sheet 1XIkHDecRAsL5fq4ZtRDkyQiiDh0vDXz6mk607P_T1Qo, GID 1128124142).
 * TUYỆT ĐỐI không chứa cột ID nội bộ (cột A trên Google Sheet).
 */
export interface DeploySupportRow {
  soHopDong: string;
  loaiGiaoDich: string;
  nhanSuDong: string;
  nhanSuHoTro: string;
  soLuongAp: number;
  soLuongBox: number;
  soLuongNoBox: number;
  soLuongCamera: number;
  thanhTien: number;
  ngayCapNhat: string;     // dd/MM/yyyy
  ngayCapNhatIso: string;  // yyyy-MM-dd (giờ Việt Nam UTC+7)
  ngayCapNhatTs: number | null;
}

export type DeploySupportQtyField = 'ap' | 'box' | 'nobox' | 'cam';

export interface DeploySupportStaffOption {
  inside: string;
  name: string;
  block: string;
  partner: string;
}

export type DeploySupportPreset =
  | 'today'
  | 'week'
  | 'month'
  | 'lastmonth'
  | 'quarter'
  | 'all'
  | 'custom';

export interface DeploySupportFilters {
  preset: DeploySupportPreset;
  fromIso: string; // YYYY-MM-DD hoặc ''
  toIso: string;   // YYYY-MM-DD hoặc ''
  helper: string;  // Nhân sự Hỗ trợ (mặc định = Inside Account đăng nhập), '' = Tất cả
  staff: string;   // Nhân sự Đóng (Account Đóng), '' = Tất cả
  type: string;    // Loại giao dịch, '' = Tất cả
  search: string;  // Từ khóa tìm nhanh (SHD, nhân sự, loại GD)
}

export interface DeploySupportStats {
  totalCount: number;
  totalMoney: number;
  totalAp: number;
  totalBox: number;
  totalNoBox: number;
  totalCamera: number;
}

export interface DeploySupportMonthGroup {
  key: string; // YYYY-MM hoặc '____'
  label: string;
  rows: DeploySupportRow[];
  totalCount: number;
  totalMoney: number;
}

export interface DeploySupportCalcResult {
  loai: string;
  ap: number;
  box: number;
  nobox: number;
  cam: number;
  total: number;
  notice: string;
  breakdown: string;
}

export interface DeploySupportFetchResult {
  ok: boolean;
  rows: DeploySupportRow[];
  staffList: string[];
  helperList: string[];
  activeStaff: DeploySupportStaffOption[];
  typeList: string[];
  updatedAt: string;
  cached?: boolean;
  expired?: boolean;
  msg?: string;
}

export interface DeploySupportSubmitInput {
  email: string;
  token?: string;
  soHopDong: string;
  loaiGiaoDich: string;
  nhanSuDong: string;
  nhanSuHoTro: string;
  soLuongAp: number;
  soLuongBox: number;
  soLuongNoBox: number;
  soLuongCamera: number;
}

export interface DeploySupportSubmitResult {
  ok: boolean;
  msg: string;
  thanhTien: number;
  notice: string;
  row?: DeploySupportRow;
  expired?: boolean;
}

export const DEPLOY_SUPPORT_DEFAULT_TYPES: readonly string[] = [
  'Triển Khai Mới',
  'Chuyển Địa Điểm',
  'Khôi Phục Dịch Vụ',
  'Nâng Cấp Dịch Vụ Gia Tăng',
  'Swap',
  'Swap Box Only',
  'Gsafe',
];

export const DEPLOY_SUPPORT_PRICES = {
  MAC_DINH: 80000,
  AP: 45000,
  BOX_NOBOX: 60000,
  CAMERA: 80000,
  SWAP_MAC_DINH: 70000,
  SWAP_UNIT: 40000,
  GSAFE_MAC_DINH: 140000,
} as const;

export const DEPLOY_SUPPORT_CDD_NOTICE =
  'Thông tin đến CBQL Hợp Đồng Này Để Tính Lương Tay Camera/AP';

export const DEPLOY_SUPPORT_QTY_FIELDS: Array<{
  key: DeploySupportQtyField;
  label: string;
  shortLabel: string;
}> = [
  { key: 'ap', label: 'Số Lượng AP', shortLabel: 'AP' },
  { key: 'box', label: 'Số Lượng Box', shortLabel: 'Box' },
  { key: 'nobox', label: 'Số Lượng NoBox', shortLabel: 'NoBox' },
  { key: 'cam', label: 'Số Lượng Camera', shortLabel: 'Camera' },
];

export const DEPLOY_SUPPORT_PRESETS: Array<{
  key: Exclude<DeploySupportPreset, 'custom'>;
  label: string;
}> = [
  { key: 'today', label: 'Hôm nay' },
  { key: 'week', label: 'Tuần này' },
  { key: 'month', label: 'Tháng này' },
  { key: 'lastmonth', label: 'Tháng trước' },
  { key: 'quarter', label: 'Quý này' },
  { key: 'all', label: 'Toàn bộ' },
];

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function formatGroupedNumber(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  const negative = num < 0;
  const abs = Math.abs(num);
  const rounded = Number.isInteger(abs) ? String(abs) : String(Math.round(abs));
  const grouped = rounded.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return negative ? `-${grouped}` : grouped;
}

export function formatVnd(amount: number): string {
  return `${formatGroupedNumber(Number(amount) || 0)} ₫`;
}

export function formatCount(amount: number): string {
  return formatGroupedNumber(Number(amount) || 0);
}

export function normalizeAccountKey(val: string): string {
  return String(val || '').replace(/\s+/g, '').toLowerCase();
}

export function normalizeInsideDisplay(val: string): string {
  return String(val || '').replace(/\s+/g, '').trim().toUpperCase();
}

export function normalizeTextKey(val: string): string {
  const s = String(val || '');
  const nfc = typeof s.normalize === 'function' ? s.normalize('NFC') : s;
  return nfc.replace(/\s+/g, ' ').trim().toLowerCase();
}

export function foldVietnamese(val: string): string {
  const base = normalizeTextKey(val).replace(/đ/g, 'd');
  return typeof base.normalize === 'function'
    ? base.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    : base;
}

function sortTextVi(a: string, b: string): number {
  try {
    return a.localeCompare(b, 'vi', { sensitivity: 'base' });
  } catch {
    const la = a.toLowerCase();
    const lb = b.toLowerCase();
    return la < lb ? -1 : la > lb ? 1 : 0;
  }
}

export function canonicalizeDeploySupportType(raw: string): string {
  const s = String(raw || '');
  const clean = (typeof s.normalize === 'function' ? s.normalize('NFC') : s)
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  const target = clean.toLowerCase();
  for (const item of DEPLOY_SUPPORT_DEFAULT_TYPES) {
    if (item.toLowerCase() === target) return item;
  }
  return clean;
}

export function mergeDeploySupportTypes(sheetTypes: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of DEPLOY_SUPPORT_DEFAULT_TYPES) {
    seen.add(t.toLowerCase());
    out.push(t);
  }
  const extras: string[] = [];
  for (const raw of sheetTypes || []) {
    const clean = canonicalizeDeploySupportType(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      extras.push(clean);
    }
  }
  extras.sort(sortTextVi);
  return out.concat(extras);
}

export function getVisibleDeploySupportQtyFields(
  loai: string
): DeploySupportQtyField[] {
  const key = canonicalizeDeploySupportType(loai);
  if (key === 'Swap') return ['ap', 'box'];
  if (key === 'Swap Box Only' || key === 'Gsafe') return [];
  return ['ap', 'box', 'nobox', 'cam'];
}

export function getQtyUnitPriceHint(
  loai: string,
  field: DeploySupportQtyField
): string {
  const key = canonicalizeDeploySupportType(loai);
  const P = DEPLOY_SUPPORT_PRICES;
  if (key === 'Swap') {
    if (field === 'ap' || field === 'box') return `+${formatVnd(P.SWAP_UNIT)}`;
    return '';
  }
  if (key === 'Chuyển Địa Điểm' && (field === 'ap' || field === 'cam')) {
    return 'Báo CBQL';
  }
  if (field === 'ap') return `+${formatVnd(P.AP)}`;
  if (field === 'box' || field === 'nobox') return `+${formatVnd(P.BOX_NOBOX)}`;
  return `+${formatVnd(P.CAMERA)}`;
}

export function getTypeBasePriceHint(loai: string): string {
  const key = canonicalizeDeploySupportType(loai);
  const P = DEPLOY_SUPPORT_PRICES;
  if (key === 'Triển Khai Mới' || key === 'Khôi Phục Dịch Vụ' || key === 'Chuyển Địa Điểm') {
    return formatVnd(P.MAC_DINH);
  }
  if (key === 'Swap' || key === 'Swap Box Only') return formatVnd(P.SWAP_MAC_DINH);
  if (key === 'Gsafe') return formatVnd(P.GSAFE_MAC_DINH);
  if (key === 'Nâng Cấp Dịch Vụ Gia Tăng') return 'Theo thiết bị';
  return '';
}

export function clampDeploySupportQty(raw: unknown): number {
  const n = Math.round(Number(raw) || 0);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n > 999 ? 999 : n;
}

/**
 * Tính Thành Tiền tạm tính khớp 100% logic Form Ghi Nhận Giao Dịch gốc & server Code.gs.
 */
export function calculateDeploySupportAmount(
  loaiRaw: string,
  apRaw: number,
  boxRaw: number,
  noboxRaw: number,
  camRaw: number
): DeploySupportCalcResult {
  const loai = canonicalizeDeploySupportType(loaiRaw);
  const visible = new Set(getVisibleDeploySupportQtyFields(loai));
  const ap = visible.has('ap') ? clampDeploySupportQty(apRaw) : 0;
  const box = visible.has('box') ? clampDeploySupportQty(boxRaw) : 0;
  const nobox = visible.has('nobox') ? clampDeploySupportQty(noboxRaw) : 0;
  const cam = visible.has('cam') ? clampDeploySupportQty(camRaw) : 0;

  if (!loai) {
    return { loai: '', ap, box, nobox, cam, total: 0, notice: '', breakdown: '' };
  }

  const P = DEPLOY_SUPPORT_PRICES;
  const apAmt = ap * P.AP;
  const boxAmt = (box + nobox) * P.BOX_NOBOX;
  const camAmt = cam * P.CAMERA;
  const parts: string[] = [];

  let total = 0;
  let notice = '';

  if (loai === 'Triển Khai Mới' || loai === 'Khôi Phục Dịch Vụ') {
    total = P.MAC_DINH + apAmt + boxAmt + camAmt;
    parts.push(`Cơ bản ${formatVnd(P.MAC_DINH)}`);
    if (ap > 0) parts.push(`${ap} AP (${formatVnd(apAmt)})`);
    if (box > 0) parts.push(`${box} Box (${formatVnd(box * P.BOX_NOBOX)})`);
    if (nobox > 0) parts.push(`${nobox} NoBox (${formatVnd(nobox * P.BOX_NOBOX)})`);
    if (cam > 0) parts.push(`${cam} Camera (${formatVnd(camAmt)})`);
  } else if (loai === 'Chuyển Địa Điểm') {
    total = P.MAC_DINH + boxAmt;
    parts.push(`Cơ bản ${formatVnd(P.MAC_DINH)}`);
    if (box > 0) parts.push(`${box} Box (${formatVnd(box * P.BOX_NOBOX)})`);
    if (nobox > 0) parts.push(`${nobox} NoBox (${formatVnd(nobox * P.BOX_NOBOX)})`);
    if (ap > 0 || cam > 0) notice = DEPLOY_SUPPORT_CDD_NOTICE;
  } else if (loai === 'Swap') {
    total = P.SWAP_MAC_DINH + ap * P.SWAP_UNIT + box * P.SWAP_UNIT;
    parts.push(`Cơ bản ${formatVnd(P.SWAP_MAC_DINH)}`);
    if (ap > 0) parts.push(`${ap} AP (${formatVnd(ap * P.SWAP_UNIT)})`);
    if (box > 0) parts.push(`${box} Box (${formatVnd(box * P.SWAP_UNIT)})`);
  } else if (loai === 'Swap Box Only') {
    total = P.SWAP_MAC_DINH;
    parts.push(`Đơn giá cố định ${formatVnd(P.SWAP_MAC_DINH)}`);
  } else if (loai === 'Gsafe') {
    total = P.GSAFE_MAC_DINH;
    parts.push(`Đơn giá cố định ${formatVnd(P.GSAFE_MAC_DINH)}`);
  } else {
    total = apAmt + boxAmt + camAmt;
    if (ap > 0) parts.push(`${ap} AP (${formatVnd(apAmt)})`);
    if (box > 0) parts.push(`${box} Box (${formatVnd(box * P.BOX_NOBOX)})`);
    if (nobox > 0) parts.push(`${nobox} NoBox (${formatVnd(nobox * P.BOX_NOBOX)})`);
    if (cam > 0) parts.push(`${cam} Camera (${formatVnd(camAmt)})`);
    if (parts.length === 0) parts.push('Chưa chọn số lượng thiết bị');
  }

  return {
    loai,
    ap,
    box,
    nobox,
    cam,
    total,
    notice,
    breakdown: parts.join(' + '),
  };
}

export function mergeActiveStaffOptions(
  primary: Array<DeploySupportStaffOption | ActiveInsideStaff>,
  fallback: Array<DeploySupportStaffOption | ActiveInsideStaff>,
  extraInsides: string[] = []
): DeploySupportStaffOption[] {
  const map = new Map<string, DeploySupportStaffOption>();
  const addItem = (raw: DeploySupportStaffOption | ActiveInsideStaff) => {
    const inside = normalizeInsideDisplay(raw?.inside || '');
    const key = normalizeAccountKey(inside);
    if (!key) return;
    const prev = map.get(key);
    const next: DeploySupportStaffOption = {
      inside,
      name: String(raw?.name || '').trim() || prev?.name || '',
      block: String(raw?.block || '').trim() || prev?.block || '',
      partner: String(raw?.partner || '').trim() || prev?.partner || '',
    };
    map.set(key, next);
  };
  for (const item of fallback || []) addItem(item);
  for (const item of primary || []) addItem(item);
  for (const rawInside of extraInsides || []) {
    const inside = normalizeInsideDisplay(rawInside);
    const key = normalizeAccountKey(inside);
    if (key && !map.has(key)) {
      map.set(key, { inside, name: '', block: '', partner: '' });
    }
  }
  return Array.from(map.values()).sort((a, b) => sortTextVi(a.inside, b.inside));
}

export function getVnDateParts(now: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
} {
  const vn = new Date(now.getTime() + VN_OFFSET_MS);
  return {
    year: vn.getUTCFullYear(),
    month: vn.getUTCMonth() + 1,
    day: vn.getUTCDate(),
    dayOfWeek: vn.getUTCDay(),
  };
}

export function buildIsoDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function getTodayIsoVn(now: Date = new Date()): string {
  const p = getVnDateParts(now);
  return buildIsoDate(p.year, p.month, p.day);
}

export function isValidIsoDate(iso: string): boolean {
  const m = String(iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === mo - 1 &&
    dt.getUTCDate() === d
  );
}

export function formatIsoToDisplay(iso: string): string {
  const clean = String(iso || '').trim();
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return clean;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function getPresetDateRange(
  preset: DeploySupportPreset,
  now: Date = new Date()
): { fromIso: string; toIso: string } {
  const { year, month, day, dayOfWeek } = getVnDateParts(now);
  const todayIso = buildIsoDate(year, month, day);

  switch (preset) {
    case 'today':
      return { fromIso: todayIso, toIso: todayIso };
    case 'week': {
      const diffFromMonday = (dayOfWeek + 6) % 7;
      const monday = new Date(Date.UTC(year, month - 1, day - diffFromMonday));
      return {
        fromIso: buildIsoDate(
          monday.getUTCFullYear(),
          monday.getUTCMonth() + 1,
          monday.getUTCDate()
        ),
        toIso: todayIso,
      };
    }
    case 'month':
      return { fromIso: buildIsoDate(year, month, 1), toIso: todayIso };
    case 'lastmonth': {
      const start = new Date(Date.UTC(year, month - 2, 1));
      const end = new Date(Date.UTC(year, month - 1, 0));
      return {
        fromIso: buildIsoDate(
          start.getUTCFullYear(),
          start.getUTCMonth() + 1,
          start.getUTCDate()
        ),
        toIso: buildIsoDate(
          end.getUTCFullYear(),
          end.getUTCMonth() + 1,
          end.getUTCDate()
        ),
      };
    }
    case 'quarter': {
      const qStartMonth = Math.floor((month - 1) / 3) * 3 + 1;
      return { fromIso: buildIsoDate(year, qStartMonth, 1), toIso: todayIso };
    }
    case 'all':
    case 'custom':
    default:
      return { fromIso: '', toIso: '' };
  }
}

/**
 * Bộ lọc mặc định cho tab Lịch sử & Tổng tiền:
 * - Thời gian: Hôm nay
 * - Nhân sự Hỗ trợ: Inside Account của tài khoản đang đăng nhập
 * - Account Đóng: Tất cả
 */
export function buildDefaultFilters(
  profileInside?: string,
  now: Date = new Date()
): DeploySupportFilters {
  const { fromIso, toIso } = getPresetDateRange('today', now);
  return {
    preset: 'today',
    fromIso,
    toIso,
    helper: normalizeInsideDisplay(profileInside || ''),
    staff: '',
    type: '',
    search: '',
  };
}

export function filterDeploySupportRows(
  rows: DeploySupportRow[],
  filters: DeploySupportFilters
): DeploySupportRow[] {
  const fromIso = isValidIsoDate(filters.fromIso) ? filters.fromIso.trim() : '';
  const toIso = isValidIsoDate(filters.toIso) ? filters.toIso.trim() : '';
  const helperKey = normalizeAccountKey(filters.helper);
  const staffKey = normalizeAccountKey(filters.staff);
  const typeKey = normalizeTextKey(filters.type);
  const searchFold = foldVietnamese(filters.search);

  return (rows || []).filter((r) => {
    if (fromIso || toIso) {
      const rowIso = String(r.ngayCapNhatIso || '').trim();
      if (!isValidIsoDate(rowIso)) return false;
      if (fromIso && rowIso < fromIso) return false;
      if (toIso && rowIso > toIso) return false;
    }

    if (helperKey && normalizeAccountKey(r.nhanSuHoTro) !== helperKey) {
      return false;
    }

    if (staffKey && normalizeAccountKey(r.nhanSuDong) !== staffKey) {
      return false;
    }

    if (typeKey && normalizeTextKey(r.loaiGiaoDich) !== typeKey) {
      return false;
    }

    if (searchFold) {
      const haystack = [
        r.soHopDong,
        r.loaiGiaoDich,
        r.nhanSuDong,
        r.nhanSuHoTro,
      ]
        .map(foldVietnamese)
        .join(' ');
      if (!haystack.includes(searchFold)) return false;
    }

    return true;
  });
}

export function computeDeploySupportStats(
  rows: DeploySupportRow[]
): DeploySupportStats {
  let totalMoney = 0;
  let totalAp = 0;
  let totalBox = 0;
  let totalNoBox = 0;
  let totalCamera = 0;

  for (const r of rows || []) {
    totalMoney += Number(r.thanhTien) || 0;
    totalAp += Number(r.soLuongAp) || 0;
    totalBox += Number(r.soLuongBox) || 0;
    totalNoBox += Number(r.soLuongNoBox) || 0;
    totalCamera += Number(r.soLuongCamera) || 0;
  }

  return {
    totalCount: (rows || []).length,
    totalMoney,
    totalAp,
    totalBox,
    totalNoBox,
    totalCamera,
  };
}

function getMonthKey(row: DeploySupportRow): string {
  const iso = String(row.ngayCapNhatIso || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso.slice(0, 7);
  return '____';
}

function getMonthLabel(key: string): string {
  if (key === '____') return 'Không rõ ngày';
  const [y, m] = key.split('-');
  return `Tháng ${Number(m)}/${y}`;
}

export function groupRowsByMonth(
  rows: DeploySupportRow[]
): DeploySupportMonthGroup[] {
  const indexed = (rows || []).map((row, idx) => ({ row, idx }));
  indexed.sort((a, b) => {
    const ka = getMonthKey(a.row);
    const kb = getMonthKey(b.row);
    if (ka !== kb) {
      if (ka === '____') return 1;
      if (kb === '____') return -1;
      return kb.localeCompare(ka);
    }
    const ta = a.row.ngayCapNhatTs ?? -1;
    const tb = b.row.ngayCapNhatTs ?? -1;
    if (tb !== ta) return tb - ta;
    return a.idx - b.idx;
  });

  const groupMap = new Map<string, DeploySupportMonthGroup>();
  const order: string[] = [];

  for (const { row } of indexed) {
    const key = getMonthKey(row);
    let grp = groupMap.get(key);
    if (!grp) {
      grp = {
        key,
        label: getMonthLabel(key),
        rows: [],
        totalCount: 0,
        totalMoney: 0,
      };
      groupMap.set(key, grp);
      order.push(key);
    }
    grp.rows.push(row);
    grp.totalCount += 1;
    grp.totalMoney += Number(row.thanhTien) || 0;
  }

  return order.map((k) => groupMap.get(k)!);
}

function escapeCsvCell(value: unknown): string {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/**
 * Xuất CSV UTF-8 BOM gồm đúng 10 cột dữ liệu (KHÔNG bao gồm cột ID).
 */
export function buildDeploySupportCsv(rows: DeploySupportRow[]): string {
  const headers = [
    'Số Hợp Đồng',
    'Loại Giao Dịch',
    'Nhân Sự Đóng',
    'Nhân Sự Hỗ Trợ',
    'SL Ap',
    'SL Box',
    'SL NoBox',
    'SL Camera',
    'Thành Tiền',
    'Ngày Cập Nhật',
  ];
  const lines = [headers.join(',')];
  for (const r of rows || []) {
    lines.push(
      [
        escapeCsvCell(r.soHopDong),
        escapeCsvCell(r.loaiGiaoDich),
        escapeCsvCell(r.nhanSuDong),
        escapeCsvCell(r.nhanSuHoTro),
        Number(r.soLuongAp) || 0,
        Number(r.soLuongBox) || 0,
        Number(r.soLuongNoBox) || 0,
        Number(r.soLuongCamera) || 0,
        Number(r.thanhTien) || 0,
        escapeCsvCell(r.ngayCapNhat),
      ].join(',')
    );
  }
  return `\ufeff${lines.join('\n')}`;
}

function deriveIsoFromDisplay(display: string): string {
  const m = String(display || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return '';
  return buildIsoDate(Number(m[3]), Number(m[2]), Number(m[1]));
}

/**
 * Whitelist đúng 12 trường hợp lệ — chặn tuyệt đối mọi trường `id` ngoài ý muốn.
 */
export function sanitizeDeploySupportRow(raw: any): DeploySupportRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const soHopDong = String(raw.soHopDong ?? '').trim();
  if (!soHopDong) return null;

  const ngayCapNhat = String(raw.ngayCapNhat ?? '').trim();
  const rawIso = String(raw.ngayCapNhatIso ?? '').trim();
  const ngayCapNhatIso = isValidIsoDate(rawIso)
    ? rawIso
    : deriveIsoFromDisplay(ngayCapNhat);

  const rawTs = raw.ngayCapNhatTs;
  const ngayCapNhatTs =
    typeof rawTs === 'number' && Number.isFinite(rawTs) ? rawTs : null;

  return {
    soHopDong,
    loaiGiaoDich: canonicalizeDeploySupportType(String(raw.loaiGiaoDich ?? '')),
    nhanSuDong: normalizeInsideDisplay(String(raw.nhanSuDong ?? '')),
    nhanSuHoTro: normalizeInsideDisplay(String(raw.nhanSuHoTro ?? '')),
    soLuongAp: Number(raw.soLuongAp) || 0,
    soLuongBox: Number(raw.soLuongBox) || 0,
    soLuongNoBox: Number(raw.soLuongNoBox) || 0,
    soLuongCamera: Number(raw.soLuongCamera) || 0,
    thanhTien: Number(raw.thanhTien) || 0,
    ngayCapNhat,
    ngayCapNhatIso,
    ngayCapNhatTs,
  };
}

function formatGasError(msg?: string, fallback?: string): string {
  const raw = String(msg || '').trim();
  if (/unsupported action|action không hợp lệ/i.test(raw)) {
    return 'Hệ thống Apps Script chưa được deploy phiên bản mới nhất cho mục Hỗ trợ triển khai. Vui lòng cập nhật Code.gs và Deploy bản mới.';
  }
  return raw || fallback || 'Không thể xử lý yêu cầu. Vui lòng thử lại.';
}

/**
 * Lấy danh sách giao dịch Hỗ trợ triển khai qua Google Apps Script (đã ẩn cột ID phía server).
 */
export async function fetchDeploySupportData(params: {
  email: string;
  token?: string;
  forceRefresh?: boolean;
}): Promise<DeploySupportFetchResult> {
  const email = String(params.email || '').trim().toLowerCase();
  const empty: DeploySupportFetchResult = {
    ok: false,
    rows: [],
    staffList: [],
    helperList: [],
    activeStaff: [],
    typeList: [...DEPLOY_SUPPORT_DEFAULT_TYPES],
    updatedAt: '',
  };

  if (!email) {
    return { ...empty, msg: 'Không xác định được tài khoản đăng nhập.' };
  }

  try {
    const res = await callAppsScriptJsonApi<any>({
      action: 'deploySupportList',
      token: params.token || '',
      email,
      forceRefresh: Boolean(params.forceRefresh),
    });

    if (!res) {
      return {
        ...empty,
        msg: 'Không thể kết nối máy chủ dữ liệu. Vui lòng kiểm tra mạng và thử lại.',
      };
    }

    if (!res.ok) {
      return {
        ...empty,
        expired: Boolean(res.expired),
        msg: formatGasError(res.msg, 'Không thể tải dữ liệu Hỗ trợ triển khai.'),
      };
    }

    const rawRows = Array.isArray(res.rows) ? res.rows : [];
    const rows: DeploySupportRow[] = [];
    const derivedStaff = new Map<string, string>();
    const derivedHelper = new Map<string, string>();
    const derivedTypes: string[] = [];

    for (const item of rawRows) {
      const clean = sanitizeDeploySupportRow(item);
      if (!clean) continue;
      rows.push(clean);
      if (clean.nhanSuDong) {
        const k = normalizeAccountKey(clean.nhanSuDong);
        if (k && !derivedStaff.has(k)) derivedStaff.set(k, clean.nhanSuDong);
      }
      if (clean.nhanSuHoTro) {
        const k = normalizeAccountKey(clean.nhanSuHoTro);
        if (k && !derivedHelper.has(k)) derivedHelper.set(k, clean.nhanSuHoTro);
      }
      if (clean.loaiGiaoDich) derivedTypes.push(clean.loaiGiaoDich);
    }

    const serverStaff: string[] = Array.isArray(res.staffList)
      ? res.staffList.map((s: any) => normalizeInsideDisplay(String(s || ''))).filter(Boolean)
      : [];
    const serverHelper: string[] = Array.isArray(res.helperList)
      ? res.helperList.map((s: any) => normalizeInsideDisplay(String(s || ''))).filter(Boolean)
      : [];
    const serverTypes: string[] = Array.isArray(res.typeList)
      ? res.typeList.map((t: any) => String(t || '').trim()).filter(Boolean)
      : [];
    const rawActiveStaff = Array.isArray(res.activeStaff) ? res.activeStaff : [];
    const activeStaff: DeploySupportStaffOption[] = rawActiveStaff
      .map((item: any) => ({
        inside: normalizeInsideDisplay(String(item?.inside || '')),
        name: String(item?.name || '').trim(),
        block: String(item?.block || '').trim(),
        partner: String(item?.partner || '').trim(),
      }))
      .filter((item: DeploySupportStaffOption) => Boolean(item.inside));

    return {
      ok: true,
      rows,
      staffList: (serverStaff.length > 0 ? serverStaff : Array.from(derivedStaff.values())).sort(sortTextVi),
      helperList: (serverHelper.length > 0 ? serverHelper : Array.from(derivedHelper.values())).sort(sortTextVi),
      activeStaff,
      typeList: mergeDeploySupportTypes(serverTypes.length > 0 ? serverTypes : derivedTypes),
      updatedAt: String(res.updatedAt || '').trim(),
      cached: Boolean(res.cached),
    };
  } catch {
    return {
      ...empty,
      msg: 'Không thể tải dữ liệu Hỗ trợ triển khai. Vui lòng thử lại.',
    };
  }
}

/**
 * Lưu giao dịch Hỗ trợ triển khai mới trực tiếp lên Sheet qua Google Apps Script.
 * Thành Tiền & cột A (ID) được tính/ghi hoàn toàn phía server.
 */
export async function submitDeploySupportEntry(
  input: DeploySupportSubmitInput
): Promise<DeploySupportSubmitResult> {
  const email = String(input.email || '').trim().toLowerCase();
  const soHopDong = String(input.soHopDong || '').replace(/\s+/g, '').trim().toUpperCase();
  const loaiGiaoDich = canonicalizeDeploySupportType(input.loaiGiaoDich);
  const nhanSuDong = normalizeInsideDisplay(input.nhanSuDong);
  const nhanSuHoTro = normalizeInsideDisplay(input.nhanSuHoTro);

  if (!email) {
    return { ok: false, msg: 'Không xác định được tài khoản đăng nhập.', thanhTien: 0, notice: '' };
  }
  if (!soHopDong || soHopDong.length < 3 || /^[=+\-@\t\r]/.test(soHopDong)) {
    return { ok: false, msg: 'Vui lòng nhập Số Hợp Đồng hợp lệ.', thanhTien: 0, notice: '' };
  }
  if (!loaiGiaoDich) {
    return { ok: false, msg: 'Vui lòng chọn Loại Giao Dịch.', thanhTien: 0, notice: '' };
  }
  if (!nhanSuDong || /^[=+\-@\t\r]/.test(nhanSuDong)) {
    return { ok: false, msg: 'Vui lòng chọn Nhân Sự Đóng (Inside Account).', thanhTien: 0, notice: '' };
  }
  if (!nhanSuHoTro || /^[=+\-@\t\r]/.test(nhanSuHoTro)) {
    return { ok: false, msg: 'Vui lòng chọn Nhân Sự Hỗ Trợ (Inside Account).', thanhTien: 0, notice: '' };
  }

  const calc = calculateDeploySupportAmount(
    loaiGiaoDich,
    input.soLuongAp,
    input.soLuongBox,
    input.soLuongNoBox,
    input.soLuongCamera
  );

  try {
    const res = await callAppsScriptJsonApi<any>({
      action: 'deploySupportSubmit',
      token: input.token || '',
      email,
      soHopDong,
      loaiGiaoDich: calc.loai,
      nhanSuDong,
      nhanSuHoTro,
      soLuongAp: calc.ap,
      soLuongBox: calc.box,
      soLuongNoBox: calc.nobox,
      soLuongCamera: calc.cam,
    });

    if (!res) {
      return {
        ok: false,
        msg: 'Không thể kết nối máy chủ để lưu giao dịch. Vui lòng thử lại.',
        thanhTien: 0,
        notice: '',
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        expired: Boolean(res.expired),
        msg: formatGasError(res.msg, 'Không thể lưu giao dịch. Vui lòng thử lại.'),
        thanhTien: 0,
        notice: '',
      };
    }

    const row = sanitizeDeploySupportRow(res.row) || undefined;
    return {
      ok: true,
      msg: String(res.msg || 'Đã lưu giao dịch thành công!'),
      thanhTien: Number(res.thanhTien ?? row?.thanhTien ?? calc.total) || 0,
      notice: String(res.notice ?? calc.notice ?? ''),
      row,
    };
  } catch {
    return {
      ok: false,
      msg: 'Lỗi mạng khi lưu giao dịch. Vui lòng thử lại.',
      thanhTien: 0,
      notice: '',
    };
  }
}
