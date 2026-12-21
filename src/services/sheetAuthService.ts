import AsyncStorage from '@react-native-async-storage/async-storage';
import { CONFIG } from '../config';
import {
  constantTimeEqual,
  hashPasswordWithEmail,
  isBcryptPasswordHash,
  isSha256PasswordHash,
  normalizeAuthEmail,
} from '../utils/passwordHash';

export interface CheckEmailResult {
  ok: boolean;
  msg?: string;
  hasPassword?: boolean;
  profile?: EmployeeProfile;
}

export interface AuthResult {
  ok: boolean;
  msg?: string;
  token?: string;
  profile?: EmployeeProfile;
  needCreate?: boolean;
}

export interface StoredSimpleSession {
  token: string;
  profile: EmployeeProfile;
  passwordHash?: string;
}

const SIMPLE_SESSION_KEY = '@nextsu_ai_simple_session_v1';
const SIMPLE_HASH_PREFIX = '@nextsu_ai_pwd_hash_v2_';

export interface EmployeeProfile {
  row: number;
  email: string;
  name: string;
  code: string;
  inside: string;
  region: string;
  partner: string;
  block: string;
  phone: string;
  title: string;
  area: string;
  avatar: string;
  status: string;
  role: 'Admin' | 'User';
}

export interface StaffOption {
  name: string;
  partner: string;
  block: string;
}

export interface ActiveInsideStaff {
  inside: string;
  name: string;
  block: string;
  partner: string;
}

export interface ScheduleMemberRow {
  mail: string;
  hoTen: string;
  msnv: string;
  isMe: boolean;
  days: Record<number, string>;
}

export interface BlockScheduleData {
  found: boolean;
  message?: string;
  mail: string;
  msnv: string;
  hoTen: string;
  doiTac: string;
  block: string;
  soLuongNhanSuTrongBlock: number;
  lichBlock: ScheduleMemberRow[];
}

export interface SuggestEmployeeItem {
  mail: string;
  hoTen: string;
  block: string;
}

/**
 * Phân tách dòng CSV chuẩn (hỗ trợ cả ô có dấu phẩy nằm trong ngoặc kép)
 */
function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentCell.trim());
        currentCell = '';
      } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
        if (ch === '\r') i++;
      } else if (ch !== '\r') {
        currentCell += ch;
      }
    }
  }
  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }
  return rows;
}

/**
 * Tải trực tiếp dữ liệu nhân sự
 */
export async function fetchEmployeeSheetRows(): Promise<string[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${CONFIG.EMPLOYEE_SHEET_ID}/export?format=csv&gid=${CONFIG.EMPLOYEE_SHEET_GID}&t=${Date.now()}`;
  const response = await fetch(url, {
    headers: {
      'Cache-Control': 'no-cache',
    },
  });
  if (!response.ok) {
    throw new Error(`Không thể kết nối hệ thống xác thực (${response.status}).`);
  }
  const csvText = await response.text();
  return parseCsvRows(csvText);
}

/**
 * Gửi request JSON thô tới Google Apps Script
 */
async function postToAppsScriptRaw<T = any>(
  payload: Record<string, any>
): Promise<T | null> {
  try {
    const res = await fetch(CONFIG.WEB_APP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    if (text && text.trim().startsWith('{')) {
      return JSON.parse(text) as T;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Gọi JSON API nghiệp vụ tới Google Apps Script (Công việc / Lịch trực / Hồ sơ).
 * Tuyệt đối không dùng Code.gs cho đăng nhập, không gửi JWT nền tảng sang GAS, và không lưu mật khẩu.
 */
export async function callAppsScriptJsonApi<T = any>(
  payload: Record<string, any>
): Promise<T | null> {
  const safePayload = { ...payload };
  if ('token' in safePayload) {
    safePayload.token = '';
  }
  return postToAppsScriptRaw<T>(safePayload);
}

/**
 * Lấy danh sách nhân sự đang hoạt động cho Phân Công Tay
 */
export async function fetchActiveStaffList(): Promise<StaffOption[]> {
  try {
    const rows = await fetchEmployeeSheetRows();
    const map = new Map<string, StaffOption>();
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const status = String(r[12] || '').trim().toLowerCase();
      if (status !== 'active') continue;
      const partner = String(r[2] || '').trim();
      const block = String(r[3] || '').trim();
      const staff = String(r[6] || '').trim();
      if (!partner || !block || !staff) continue;
      map.set(`${staff}|${partner}|${block}`, { name: staff, partner, block });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'vi')
    );
  } catch {
    return [];
  }
}

/**
 * Lấy danh sách Inside Account (cột G) của toàn bộ nhân sự đang Active kèm Họ tên & Block
 */
export async function fetchActiveInsideStaffList(): Promise<ActiveInsideStaff[]> {
  try {
    const rows = await fetchEmployeeSheetRows();
    const map = new Map<string, ActiveInsideStaff>();
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const status = String(r[12] || '').trim().toLowerCase();
      if (status !== 'active') continue;
      const inside = String(r[6] || '').replace(/\s+/g, '').trim().toUpperCase();
      if (!inside) continue;
      const key = inside.toLowerCase();
      if (map.has(key)) continue;
      map.set(key, {
        inside,
        name: String(r[4] || '').trim(),
        block: String(r[3] || '').trim(),
        partner: String(r[2] || '').trim(),
      });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.inside.localeCompare(b.inside, 'vi')
    );
  } catch {
    return [];
  }
}

/* ===================== HỒ SƠ NHÂN SỰ ĐẦY ĐỦ (TAB USER) ===================== */

export interface FullEmployeeProfile {
  code: string;      // F - Mã NV (col 6, index 5)
  name: string;      // E - Họ Tên NV (col 5, index 4)
  status: string;    // M - Tình trạng tài khoản (col 13, index 12)
  email: string;     // K - Email (col 11, index 10)
  title?: string;    // O - Chức danh (col 15, index 14)
  area: string;      // U - Vị trí phụ trách (col 21, index 20)
  partner: string;   // C - Đối tác (col 3, index 2)
  block: string;     // D - Block (col 4, index 3)
  inside: string;    // G - Inside Account (col 7, index 6)
  mobisale: string;  // AE - Mobisale (col 31, index 30)
  cccd: string;      // I - CCCD 12 số (col 9, index 8)
  address: string;   // J - Địa chỉ thường trú (col 10, index 9)
  phone: string;     // L - SĐT cá nhân (col 12, index 11)
  startDate: string; // AA - Ngày vô công ty (col 27, index 26)
  avatar: string;    // V - Hình ảnh (col 22, index 21)
}

/**
 * Đọc trực tiếp hồ sơ nhân sự đầy đủ từ Google Sheet (dùng làm nguồn dữ liệu chính hoặc fallback an toàn)
 */
export async function fetchFullEmployeeProfile(
  rawEmail: string
): Promise<FullEmployeeProfile | null> {
  const normEmail = String(rawEmail || '').trim().toLowerCase();
  if (!normEmail) return null;
  try {
    const rows = await fetchEmployeeSheetRows();
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const rowEmail = String(row[CONFIG.COL_INDEX_EMAIL] || '')
        .trim()
        .toLowerCase();
      if (rowEmail === normEmail) {
        return {
          code: String(row[5] || '').trim(),       // F
          name: String(row[4] || '').trim(),       // E
          status: String(row[12] || '').trim(),    // M
          email: String(row[10] || '').trim(),     // K
          title: String(row[14] || '').trim(),     // O
          area: String(row[20] || '').trim(),      // U
          partner: String(row[2] || '').trim(),    // C
          block: String(row[3] || '').trim(),      // D
          inside: String(row[6] || '').trim(),     // G
          mobisale: String(row[30] || '').trim(),  // AE
          cccd: String(row[8] || '').trim(),       // I
          address: String(row[9] || '').trim(),    // J
          phone: String(row[11] || '').trim(),     // L
          startDate: String(row[26] || '').trim(), // AA
          avatar: String(row[21] || '').trim(),    // V
        };
      }
    }
    return null;
  } catch (e) {
    console.warn('fetchFullEmployeeProfile error:', e);
    return null;
  }
}

/* ===================== HỆ THỐNG ĐĂNG KÝ LỊCH TRỰC / OFF THEO BLOCK ===================== */

const STORAGE_SCHEDULE_LOCAL_KEY = '@nextsu_ai_schedule_overrides_v1';

function normalizeBlockStr(s: string): string {
  return String(s || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function getDaysInMonth(month: number, year: number): number {
  return new Date(Number(year), Number(month), 0).getDate();
}

/**
 * Tải trực tiếp Sheet Lịch Trực (1qd8O1bqbtHmbPUO_HhZv07YS9c27bo1QMWh4yvmQr2U, gid=0)
 */
export async function fetchScheduleSheetRows(): Promise<string[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${CONFIG.SCHEDULE_SHEET_ID}/export?format=csv&gid=${CONFIG.SCHEDULE_SHEET_GID}&t=${Date.now()}`;
  const response = await fetch(url, {
    headers: { 'Cache-Control': 'no-cache' },
  });
  if (!response.ok) {
    throw new Error(`Không thể tải bảng Lịch trực (${response.status}).`);
  }
  const csvText = await response.text();
  return parseCsvRows(csvText);
}

/**
 * Lấy danh sách gợi ý nhân sự Active (mail, hoTen, block) để tìm kiếm trong Lịch trực
 */
export async function fetchScheduleSuggestions(): Promise<SuggestEmployeeItem[]> {
  try {
    const rows = await fetchEmployeeSheetRows();
    const list: SuggestEmployeeItem[] = [];
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      const mail = String(row[CONFIG.COL_INDEX_EMAIL] || '').trim();
      const status = String(row[12] || '').trim().toUpperCase();
      if (!mail || status !== 'ACTIVE') continue;
      list.push({
        mail,
        hoTen: String(row[CONFIG.COL_INDEX_NAME] || '').trim(),
        block: String(row[3] || '').trim(),
      });
    }
    return list;
  } catch {
    return [];
  }
}

/**
 * Tra cứu thông tin nhân viên + Lịch trực của cả Block trong tháng/năm
 */
export async function fetchBlockSchedule(
  rawEmail: string,
  thang: number,
  nam: number
): Promise<BlockScheduleData> {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email) {
    return {
      found: false,
      message: 'Vui lòng nhập email nhân viên.',
      mail: '',
      msnv: '',
      hoTen: '',
      doiTac: '',
      block: '',
      soLuongNhanSuTrongBlock: 0,
      lichBlock: [],
    };
  }

  try {
    // 1. Ưu tiên gọi Google Apps Script Real-time (0 giây độ trễ, không bị cache CSV của Google)
    try {
      const [gasBlock, gasEmp] = await Promise.all([
        postToAppsScriptRaw<{
          found?: boolean;
          message?: string;
          mail?: string;
          msnv?: string;
          hoTen?: string;
          doiTac?: string;
          block?: string;
          soLuongNhanSuTrongBlock?: number;
          lichBlock?: ScheduleMemberRow[];
        }>({
          action: 'getLichTrucBlock',
          email,
          thang: Number(thang),
          nam: Number(nam),
        }),
        postToAppsScriptRaw<{
          found?: boolean;
          mail?: string;
          msnv?: string;
          hoTen?: string;
          doiTac?: string;
          block?: string;
          soLuongNhanSuTrongBlock?: number;
        }>({
          action: 'getThongTinNhanVien',
          email,
        }),
      ]);

      if (gasBlock && gasBlock.found && Array.isArray(gasBlock.lichBlock)) {
        const normalizedRows: ScheduleMemberRow[] = gasBlock.lichBlock.map((m) => {
          const days: Record<number, string> = {};
          for (let d = 1; d <= 31; d++) {
            const rawV = m.days ? (m.days[d] ?? (m.days as any)[String(d)]) : '';
            days[d] = rawV ? String(rawV).trim().toUpperCase() : '';
          }
          return {
            mail: String(m.mail || '').trim(),
            hoTen: String(m.hoTen || '').trim(),
            msnv: String(m.msnv || '').trim(),
            isMe: Boolean(m.isMe) || String(m.mail || '').trim().toLowerCase() === email,
            days,
          };
        });

        return {
          found: true,
          mail: String(gasBlock.mail || gasEmp?.mail || email),
          msnv: String(gasBlock.msnv || gasEmp?.msnv || ''),
          hoTen: String(gasBlock.hoTen || gasEmp?.hoTen || ''),
          doiTac: String(gasBlock.doiTac || gasEmp?.doiTac || ''),
          block: String(gasBlock.block || gasEmp?.block || ''),
          soLuongNhanSuTrongBlock: Number(
            gasBlock.soLuongNhanSuTrongBlock ?? gasEmp?.soLuongNhanSuTrongBlock ?? 0
          ),
          lichBlock: normalizedRows,
        };
      }

      if (gasBlock && gasBlock.found === false && gasBlock.message) {
        return {
          found: false,
          message: gasBlock.message,
          mail: '',
          msnv: '',
          hoTen: '',
          doiTac: '',
          block: '',
          soLuongNhanSuTrongBlock: 0,
          lichBlock: [],
        };
      }
    } catch {
      // Nếu GAS gặp sự cố mạng, tự động chuyển sang đọc CSV dự phòng bên dưới
    }

    // 2. Dự phòng: Đọc trực tiếp từ CSV Export của Google Sheets
    const [empRows, schedRows] = await Promise.all([
      fetchEmployeeSheetRows(),
      fetchScheduleSheetRows(),
    ]);

    // Xây dựng map Nhân sự theo mail (nguồn chuẩn xác định Block, Họ tên, MSNV, Đối tác)
    const empMap: Record<
      string,
      {
        mail: string;
        msnv: string;
        hoTen: string;
        doiTac: string;
        block: string;
        status: string;
      }
    > = {};

    for (let r = 1; r < empRows.length; r++) {
      const row = empRows[r];
      const mailGoc = String(row[CONFIG.COL_INDEX_EMAIL] || '').trim();
      const mailKey = mailGoc.toLowerCase();
      if (!mailKey) continue;
      empMap[mailKey] = {
        mail: mailGoc,
        msnv: String(row[5] || '').trim(),
        hoTen: String(row[CONFIG.COL_INDEX_NAME] || '').trim(),
        doiTac: String(row[2] || '').trim(),
        block: String(row[3] || '').trim(),
        status: String(row[12] || '').trim().toUpperCase(),
      };
    }

    const nv = empMap[email];
    if (!nv) {
      return {
        found: false,
        message: 'Không tìm thấy nhân viên với email này trong danh sách Nhân Sự.',
        mail: '',
        msnv: '',
        hoTen: '',
        doiTac: '',
        block: '',
        soLuongNhanSuTrongBlock: 0,
        lichBlock: [],
      };
    }

    const targetBlockNorm = normalizeBlockStr(nv.block);
    let soLuongNhanSuTrongBlock = 0;
    for (const k in empMap) {
      if (
        normalizeBlockStr(empMap[k].block) === targetBlockNorm &&
        empMap[k].status === 'ACTIVE'
      ) {
        soLuongNhanSuTrongBlock++;
      }
    }

    // Đọc các thay đổi vừa lưu tạm trên thiết bị (để giao diện phản hồi tức thì)
    let localOverrides: Record<string, Record<number, string>> = {};
    try {
      const rawLocal = await AsyncStorage.getItem(STORAGE_SCHEDULE_LOCAL_KEY);
      if (rawLocal) localOverrides = JSON.parse(rawLocal);
    } catch {}

    const lichBlock: ScheduleMemberRow[] = [];
    for (let r = 1; r < schedRows.length; r++) {
      const row = schedRows[r];
      const rowMailGoc = String(row[0] || '').trim();
      const rowMail = rowMailGoc.toLowerCase();
      if (!rowMail) continue;

      const rowThang = Number(row[36]); // Cột AK (index 36)
      const rowNam = Number(row[37]);   // Cột AL (index 37)
      if (rowThang !== Number(thang) || rowNam !== Number(nam)) continue;

      const infoNv = empMap[rowMail];
      if (!infoNv || infoNv.status !== 'ACTIVE') continue;
      const rowBlock = normalizeBlockStr(infoNv.block);

      if (rowBlock !== targetBlockNorm) continue;

      const days: Record<number, string> = {};
      for (let d = 1; d <= 31; d++) {
        const v = row[5 + (d - 1)]; // Cột F (index 5) là Ngày 1
        days[d] = v ? String(v).trim().toUpperCase() : '';
      }

      const overrideKey = `${rowMail}_${Number(thang)}_${Number(nam)}`;
      if (localOverrides[overrideKey]) {
        Object.keys(localOverrides[overrideKey]).forEach((dayKey) => {
          days[Number(dayKey)] = localOverrides[overrideKey][Number(dayKey)];
        });
      }

      lichBlock.push({
        mail: infoNv ? infoNv.mail : rowMailGoc,
        hoTen: infoNv ? infoNv.hoTen : String(row[2] || '').trim(),
        msnv: infoNv ? infoNv.msnv : String(row[1] || '').trim(),
        isMe: rowMail === email,
        days,
      });
    }

    // Nếu nhân viên đang tra cứu vừa đăng ký ở local mà chưa có dòng trên CSV export, bổ sung vào bảng hiển thị
    const myOverrideKey = `${email}_${Number(thang)}_${Number(nam)}`;
    if (
      !lichBlock.some((item) => item.isMe) &&
      localOverrides[myOverrideKey]
    ) {
      lichBlock.push({
        mail: nv.mail,
        hoTen: nv.hoTen,
        msnv: nv.msnv,
        isMe: true,
        days: localOverrides[myOverrideKey],
      });
    }

    return {
      found: true,
      mail: nv.mail,
      msnv: nv.msnv,
      hoTen: nv.hoTen,
      doiTac: nv.doiTac,
      block: nv.block,
      soLuongNhanSuTrongBlock,
      lichBlock,
    };
  } catch (err: any) {
    return {
      found: false,
      message: err?.message || 'Lỗi khi tải dữ liệu Lịch trực.',
      mail: '',
      msnv: '',
      hoTen: '',
      doiTac: '',
      block: '',
      soLuongNhanSuTrongBlock: 0,
      lichBlock: [],
    };
  }
}

/**
 * Kiểm tra xem ngày `day` trong Block đã có nhân sự khác đăng ký OFF ('O') chưa
 */
export function checkDayConflictFromBlockData(
  blockData: BlockScheduleData,
  day: number
): { coRangBuoc: boolean; allowO: boolean; nguoiDaOff: string | null } {
  if (blockData.soLuongNhanSuTrongBlock <= 1) {
    return { coRangBuoc: false, allowO: true, nguoiDaOff: null };
  }

  for (const member of blockData.lichBlock) {
    if (member.isMe) continue;
    const val = String(member.days[day] || '').trim().toUpperCase();
    if (val === 'O') {
      return {
        coRangBuoc: true,
        allowO: false,
        nguoiDaOff: member.hoTen || member.mail,
      };
    }
  }

  return { coRangBuoc: true, allowO: true, nguoiDaOff: null };
}

/**
 * Lưu đăng ký ngày CA1 hoặc O cho nhân viên
 * - Tự động điền mặc định CA1 cho các ngày còn trống trong phạm vi số ngày thực của tháng
 * - Ghi đè ngày đang chọn bằng giá trị (CA1 hoặc O)
 */
export async function submitScheduleRegistration(
  rawEmail: string,
  thang: number,
  nam: number,
  day: number,
  value: 'CA1' | 'O',
  matKhauBypass?: string,
  currentBlockData?: BlockScheduleData
): Promise<{ success: boolean; message: string }> {
  const email = String(rawEmail || '').trim().toLowerCase();
  const soNgayThuc = getDaysInMonth(thang, nam);

  if (day < 1 || day > soNgayThuc) {
    return {
      success: false,
      message: `Ngày không hợp lệ. Tháng ${thang}/${nam} chỉ có ${soNgayThuc} ngày.`,
    };
  }

  // Kiểm tra xung đột ngày OFF trong cùng Block (nếu không nhập mật khẩu CBQL)
  if (currentBlockData && value === 'O') {
    const conflict = checkDayConflictFromBlockData(currentBlockData, day);
    if (conflict.coRangBuoc && !conflict.allowO && !matKhauBypass?.trim()) {
      return {
        success: false,
        message: `Đã có nhân sự "${conflict.nguoiDaOff}" đăng ký OFF ngày ${day}. Ngày này chỉ có thể chọn CA1 hoặc nhập mật khẩu CBQL để cho phép trùng OFF.`,
      };
    }
  }

  // 1. Gửi lên Google Apps Script API
  const gasRes = await callAppsScriptJsonApi<{
    success?: boolean;
    message?: string;
  }>({
    action: 'dangKyNgayOff',
    email,
    thang: Number(thang),
    nam: Number(nam),
    day: Number(day),
    value,
    matKhauBypass: matKhauBypass || '',
  });

  if (gasRes && gasRes.success === false && gasRes.message) {
    return { success: false, message: gasRes.message };
  }

  // 2. Lưu trạng thái tức thì để bảng Lịch Block cập nhật ngay lập tức
  try {
    const rawLocal = await AsyncStorage.getItem(STORAGE_SCHEDULE_LOCAL_KEY);
    const localOverrides: Record<string, Record<number, string>> = rawLocal
      ? JSON.parse(rawLocal)
      : {};
    const key = `${email}_${Number(thang)}_${Number(nam)}`;
    const existingDays =
      currentBlockData?.lichBlock.find((m) => m.isMe)?.days ||
      localOverrides[key] ||
      {};

    const updatedDays: Record<number, string> = { ...existingDays };
    for (let d = 1; d <= soNgayThuc; d++) {
      if (!String(updatedDays[d] || '').trim()) {
        updatedDays[d] = 'CA1';
      }
    }
    updatedDays[day] = value;
    localOverrides[key] = updatedDays;
    await AsyncStorage.setItem(
      STORAGE_SCHEDULE_LOCAL_KEY,
      JSON.stringify(localOverrides)
    );
  } catch {}

  return {
    success: true,
    message:
      gasRes?.message ||
      `Đã lưu thành công: Ngày ${day}/${thang}/${nam} = ${value}`,
  };
}

/* ===================== ĐĂNG NHẬP & ĐỔI MẬT KHẨU ĐƠN GIẢN (GOOGLE SHEET + SHA-256) ===================== */

function resolveSimpleRole(email: string, colADValue?: string): 'Admin' | 'User' {
  if (normalizeAuthEmail(email) === CONFIG.DEFAULT_ADMIN_EMAIL) {
    return 'Admin';
  }
  if (String(colADValue || '').trim().toLowerCase() === 'admin') {
    return 'Admin';
  }
  return 'User';
}

function buildSimpleProfileFromRow(
  row: string[],
  rowNumber: number,
  email: string
): EmployeeProfile {
  return {
    row: rowNumber,
    email,
    region: row[1] || '',
    partner: row[2] || '',
    block: row[3] || '',
    name: row[CONFIG.COL_INDEX_NAME] || '',
    code: row[5] || '',
    inside: row[6] || '',
    phone: row[11] || '',
    status: row[12] || '',
    title: row[14] || '',
    area: row[20] || '',
    avatar: row[CONFIG.COL_INDEX_AVATAR] || '',
    role: resolveSimpleRole(email, row[CONFIG.COL_INDEX_ROLE]),
  };
}

function checkBlockedEmployeeRow(row: string[]): string | null {
  const status = String(row[12] || '').trim().toLowerCase();
  const lockStatus = String(row[13] || '').trim().toLowerCase();
  if (status && status !== 'active' && (status.includes('nghỉ') || status.includes('inactive') || status.includes('khóa'))) {
    return 'Tài khoản nhân sự này hiện không còn hoạt động.';
  }
  if (lockStatus && (lockStatus.includes('khóa') || lockStatus.includes('khoa') || lockStatus.includes('block'))) {
    return 'Tài khoản của bạn đang bị khóa. Vui lòng liên hệ quản trị viên.';
  }
  return null;
}

/**
 * Bước 1: Kiểm tra Email có nằm trong danh sách nhân viên (cột K) hay không
 * và xem tài khoản đã có mật khẩu tại cột H chưa.
 */
export async function checkEmployeeEmailSimple(
  rawEmail: string
): Promise<CheckEmailResult> {
  const email = normalizeAuthEmail(rawEmail);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, msg: 'Địa chỉ Email không đúng định dạng.' };
  }

  // 1. Ưu tiên hỏi trực tiếp Google Apps Script (nhanh & chính xác tuyệt đối với cột H mới nhất)
  const gasRes = await postToAppsScriptRaw<{
    ok?: boolean;
    msg?: string;
    name?: string;
    code?: string;
    partner?: string;
    hasPassword?: boolean;
  }>({
    action: 'checkEmail',
    email,
  });

  if (gasRes && typeof gasRes.ok === 'boolean') {
    if (!gasRes.ok) {
      return {
        ok: false,
        msg: gasRes.msg || 'Email này không có trong danh sách nhân viên.',
      };
    }
    const baseProfile: EmployeeProfile = {
      row: 0,
      email,
      name: gasRes.name || email.split('@')[0],
      code: gasRes.code || '',
      inside: '',
      region: '',
      partner: gasRes.partner || '',
      block: '',
      phone: '',
      title: '',
      area: '',
      avatar: '',
      status: 'Active',
      role: resolveSimpleRole(email),
    };
    return {
      ok: true,
      hasPassword: Boolean(gasRes.hasPassword),
      profile: baseProfile,
    };
  }

  // 2. Fallback đọc trực tiếp CSV danh sách nhân viên
  try {
    const rows = await fetchEmployeeSheetRows();
    for (let i = 1; i < rows.length; i++) {
      if (normalizeAuthEmail(rows[i][CONFIG.COL_INDEX_EMAIL]) === email) {
        const blocked = checkBlockedEmployeeRow(rows[i]);
        if (blocked) return { ok: false, msg: blocked };
        const sheetPass = String(rows[i][CONFIG.COL_INDEX_PASSWORD] || '').trim();
        const cachedHash = await AsyncStorage.getItem(SIMPLE_HASH_PREFIX + email);
        return {
          ok: true,
          hasPassword: Boolean(sheetPass || cachedHash),
          profile: buildSimpleProfileFromRow(rows[i], i + 1, email),
        };
      }
    }
    return {
      ok: false,
      msg: 'Email này không có trong danh sách nhân viên (cột K).',
    };
  } catch (err: any) {
    return {
      ok: false,
      msg: err?.message || 'Không thể kết nối danh sách nhân viên. Vui lòng thử lại.',
    };
  }
}

async function persistSimpleSession(
  token: string,
  profile: EmployeeProfile,
  passwordHash: string
): Promise<void> {
  const email = normalizeAuthEmail(profile.email);
  try {
    await AsyncStorage.setItem(SIMPLE_HASH_PREFIX + email, passwordHash);
    await AsyncStorage.setItem(
      SIMPLE_SESSION_KEY,
      JSON.stringify({ token, profile, passwordHash })
    );
  } catch {}
}

/**
 * Bước 2a: Đăng nhập bằng mật khẩu (mã hóa SHA-256 trước khi gửi lên Google Apps Script).
 * Nếu cột H trên Sheet đang lưu mật khẩu cũ dạng văn bản thuần, tự nâng cấp lên SHA-256 khi khớp.
 */
export async function loginWithSheetSha256(
  rawEmail: string,
  rawPassword: string
): Promise<AuthResult> {
  const email = normalizeAuthEmail(rawEmail);
  const pwd = String(rawPassword || '');
  if (!pwd) {
    return { ok: false, msg: 'Vui lòng nhập mật khẩu.' };
  }

  const pwdHash = await hashPasswordWithEmail(email, pwd);

  // 1. Gửi mã băm SHA-256 lên Apps Script để đăng nhập
  const gasRes = await postToAppsScriptRaw<AuthResult>({
    action: 'login',
    email,
    password: pwdHash,
  });

  if (gasRes && gasRes.ok && gasRes.profile) {
    let profile: EmployeeProfile = {
      ...gasRes.profile,
      email,
      role: resolveSimpleRole(email, gasRes.profile.role),
    };
    try {
      const full = await fetchFullEmployeeProfile(email);
      if (full) {
        profile = {
          ...profile,
          name: full.name || profile.name,
          code: full.code || profile.code,
          inside: full.inside || profile.inside,
          partner: full.partner || profile.partner,
          block: full.block || profile.block,
          area: full.area || profile.area,
          title: full.title !== undefined ? full.title : profile.title,
          avatar: full.avatar || profile.avatar,
          phone: full.phone || profile.phone,
          status: full.status || profile.status,
        };
      }
    } catch {}
    const token = gasRes.token || `NEXTSU_${Date.now()}`;
    await persistSimpleSession(token, profile, pwdHash);
    return { ok: true, token, profile };
  }

  if (gasRes && gasRes.needCreate) {
    return {
      ok: false,
      needCreate: true,
      msg: 'Tài khoản chưa có mật khẩu. Vui lòng tạo mật khẩu mới.',
    };
  }

  // 2. Kiểm tra fallback CSV (hỗ trợ nâng cấp mật khẩu cũ chưa mã hóa SHA-256 trên cột H)
  try {
    const rows = await fetchEmployeeSheetRows();
    let hitIdx = -1;
    for (let i = 1; i < rows.length; i++) {
      if (normalizeAuthEmail(rows[i][CONFIG.COL_INDEX_EMAIL]) === email) {
        hitIdx = i;
        break;
      }
    }
    if (hitIdx < 0) {
      return { ok: false, msg: 'Email này không có trong danh sách nhân viên.' };
    }

    const row = rows[hitIdx];
    const blocked = checkBlockedEmployeeRow(row);
    if (blocked) return { ok: false, msg: blocked };

    const sheetPass = String(row[CONFIG.COL_INDEX_PASSWORD] || '').trim();
    const cachedHash = await AsyncStorage.getItem(SIMPLE_HASH_PREFIX + email);

    if (!sheetPass && !cachedHash) {
      return {
        ok: false,
        needCreate: true,
        msg: 'Tài khoản chưa có mật khẩu. Vui lòng tạo mật khẩu mới.',
      };
    }

    if (isBcryptPasswordHash(sheetPass)) {
      return {
        ok: false,
        msg: 'Mật khẩu cũ trên Sheet đang là định dạng bcrypt. Hãy xóa ô cột H của bạn trên Sheet nhân sự rồi đăng nhập lại để tạo mật khẩu SHA-256 mới.',
      };
    }

    const matchedHash =
      (isSha256PasswordHash(sheetPass) && constantTimeEqual(sheetPass.toLowerCase(), pwdHash)) ||
      (Boolean(cachedHash) && isSha256PasswordHash(cachedHash) && constantTimeEqual(cachedHash!.toLowerCase(), pwdHash));

    const matchedLegacyPlain =
      !isSha256PasswordHash(sheetPass) && Boolean(sheetPass) && sheetPass === pwd;

    if (!matchedHash && !matchedLegacyPlain) {
      return {
        ok: false,
        msg: gasRes?.msg || 'Mật khẩu không chính xác. Vui lòng thử lại.',
      };
    }

    let token = `NEXTSU_${Date.now()}`;
    if (matchedLegacyPlain) {
      const upgradeRes = await postToAppsScriptRaw<AuthResult>({
        action: 'changePassword',
        email,
        oldPassword: pwd,
        newPassword: pwdHash,
        confirm: pwdHash,
      });
      if (upgradeRes?.ok && upgradeRes.token) {
        token = upgradeRes.token;
      }
    }

    const profile = buildSimpleProfileFromRow(row, hitIdx + 1, email);
    await persistSimpleSession(token, profile, pwdHash);
    return { ok: true, token, profile };
  } catch {
    return {
      ok: false,
      msg: gasRes?.msg || 'Mật khẩu không chính xác hoặc không thể kết nối máy chủ.',
    };
  }
}

/**
 * Bước 2b: Tạo mật khẩu lần đầu (không cần OTP — mã hóa SHA-256 và lưu thẳng lên cột H Sheet).
 */
export async function createFirstPasswordSha256(
  rawEmail: string,
  rawPassword: string,
  rawConfirm: string
): Promise<AuthResult> {
  const email = normalizeAuthEmail(rawEmail);
  const pwd = String(rawPassword || '');
  const confirm = String(rawConfirm || '');

  if (pwd.length < 6) {
    return { ok: false, msg: 'Mật khẩu phải có tối thiểu 6 ký tự.' };
  }
  if (pwd !== confirm) {
    return { ok: false, msg: 'Mật khẩu xác nhận không khớp.' };
  }

  const check = await checkEmployeeEmailSimple(email);
  if (!check.ok || !check.profile) {
    return { ok: false, msg: check.msg || 'Email không có trong danh sách nhân viên.' };
  }

  const pwdHash = await hashPasswordWithEmail(email, pwd);
  const gasRes = await postToAppsScriptRaw<AuthResult>({
    action: 'setPassword',
    email,
    password: pwdHash,
    confirm: pwdHash,
  });

  if (gasRes && gasRes.ok === false && gasRes.msg) {
    return { ok: false, msg: gasRes.msg };
  }

  let profile = gasRes?.profile || check.profile;
  try {
    const full = await fetchFullEmployeeProfile(email);
    if (full) {
      profile = {
        ...profile,
        name: full.name || profile.name,
        code: full.code || profile.code,
        inside: full.inside || profile.inside,
        partner: full.partner || profile.partner,
        block: full.block || profile.block,
        area: full.area || profile.area,
        title: full.title !== undefined ? full.title : profile.title,
        avatar: full.avatar || profile.avatar,
        phone: full.phone || profile.phone,
        status: full.status || profile.status,
      };
    }
  } catch {}

  const token = gasRes?.token || `NEXTSU_${Date.now()}`;
  await persistSimpleSession(token, profile, pwdHash);
  return { ok: true, token, profile };
}

/**
 * Bước 2c: Đổi mật khẩu đơn giản (chỉ cần nhập mật khẩu cũ + mật khẩu mới, mã hóa SHA-256 gửi lên Sheet).
 */
export async function changePasswordSha256(
  rawEmail: string,
  oldPassword: string,
  newPassword: string,
  confirmPassword: string
): Promise<AuthResult> {
  const email = normalizeAuthEmail(rawEmail);
  const oldPwd = String(oldPassword || '');
  const newPwd = String(newPassword || '');
  const confirmPwd = String(confirmPassword || '');

  if (!email) {
    return { ok: false, msg: 'Thiếu thông tin Email tài khoản.' };
  }
  if (!oldPwd) {
    return { ok: false, msg: 'Vui lòng nhập mật khẩu cũ.' };
  }
  if (newPwd.length < 6) {
    return { ok: false, msg: 'Mật khẩu mới phải có tối thiểu 6 ký tự.' };
  }
  if (newPwd === oldPwd) {
    return { ok: false, msg: 'Mật khẩu mới phải khác mật khẩu cũ.' };
  }
  if (newPwd !== confirmPwd) {
    return { ok: false, msg: 'Mật khẩu xác nhận không khớp.' };
  }

  const oldHash = await hashPasswordWithEmail(email, oldPwd);
  const newHash = await hashPasswordWithEmail(email, newPwd);

  // 1. Thử đổi trực tiếp bằng SHA-256 trên Apps Script
  let gasRes = await postToAppsScriptRaw<AuthResult>({
    action: 'changePassword',
    email,
    oldPassword: oldHash,
    newPassword: newHash,
    confirm: newHash,
  });

  // 2. Nếu cột H đang là mật khẩu legacy cũ (chưa băm SHA-256) -> đối chiếu & nâng cấp sang SHA-256
  if (!gasRes || !gasRes.ok) {
    try {
      const rows = await fetchEmployeeSheetRows();
      const hitRow = rows
        .slice(1)
        .find((r) => normalizeAuthEmail(r[CONFIG.COL_INDEX_EMAIL]) === email);
      if (hitRow) {
        const sheetPass = String(hitRow[CONFIG.COL_INDEX_PASSWORD] || '').trim();
        if (isBcryptPasswordHash(sheetPass)) {
          return {
            ok: false,
            msg: 'Mật khẩu cũ trên Sheet đang là định dạng bcrypt. Hãy xóa ô cột H trên Sheet để đặt mật khẩu SHA-256 mới.',
          };
        }
        if (sheetPass && !isSha256PasswordHash(sheetPass) && sheetPass === oldPwd) {
          gasRes = await postToAppsScriptRaw<AuthResult>({
            action: 'changePassword',
            email,
            oldPassword: oldPwd,
            newPassword: newHash,
            confirm: newHash,
          });
        }
      }
    } catch {}
  }

  if (!gasRes || !gasRes.ok) {
    return {
      ok: false,
      msg: gasRes?.msg || 'Mật khẩu cũ không đúng hoặc không thể cập nhật lên Sheet.',
    };
  }

  try {
    const rawSession = await AsyncStorage.getItem(SIMPLE_SESSION_KEY);
    const parsed = rawSession ? JSON.parse(rawSession) : null;
    const nextToken = gasRes.token || parsed?.token || `NEXTSU_${Date.now()}`;
    const nextProfile = gasRes.profile || parsed?.profile;
    if (nextProfile) {
      await persistSimpleSession(nextToken, nextProfile, newHash);
    } else {
      await AsyncStorage.setItem(SIMPLE_HASH_PREFIX + email, newHash);
    }
  } catch {}

  return {
    ok: true,
    msg: gasRes.msg || 'Đổi mật khẩu thành công (SHA-256).',
    token: gasRes.token,
    profile: gasRes.profile,
  };
}

/**
 * Khôi phục phiên đăng nhập đã lưu trên thiết bị/trình duyệt (không cần Backend /api/auth/me).
 */
export async function restoreSimpleSession(): Promise<StoredSimpleSession | null> {
  try {
    const raw = await AsyncStorage.getItem(SIMPLE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSimpleSession;
    if (!parsed?.profile?.email) return null;

    const email = normalizeAuthEmail(parsed.profile.email);
    let profile: EmployeeProfile = {
      ...parsed.profile,
      email,
      role: resolveSimpleRole(email, parsed.profile.role),
    };

    // Làm mới nhẹ thông tin hồ sơ từ Sheet (nếu mạng sẵn sàng)
    try {
      const full = await fetchFullEmployeeProfile(email);
      if (full) {
        const status = String(full.status || '').trim().toLowerCase();
        if (status && status !== 'active' && (status.includes('nghỉ') || status.includes('inactive') || status.includes('khóa'))) {
          await AsyncStorage.removeItem(SIMPLE_SESSION_KEY);
          return null;
        }
        profile = {
          ...profile,
          name: full.name || profile.name,
          code: full.code || profile.code,
          inside: full.inside || profile.inside,
          partner: full.partner || profile.partner,
          block: full.block || profile.block,
          area: full.area || profile.area,
          title: full.title !== undefined ? full.title : profile.title,
          avatar: full.avatar || profile.avatar,
          phone: full.phone || profile.phone,
          status: full.status || profile.status,
        };
        try {
          await AsyncStorage.setItem(
            SIMPLE_SESSION_KEY,
            JSON.stringify({
              token: parsed.token || '',
              profile,
              passwordHash: parsed.passwordHash,
            })
          );
        } catch {}
      }
    } catch {}

    return {
      token: parsed.token || '',
      profile,
      passwordHash: parsed.passwordHash,
    };
  } catch {
    return null;
  }
}

export async function logoutSimpleSession(token?: string): Promise<void> {
  try {
    if (token && !token.startsWith('NEXTSU_')) {
      await postToAppsScriptRaw({ action: 'logout', token });
    }
  } catch {}
  try {
    await AsyncStorage.removeItem(SIMPLE_SESSION_KEY);
  } catch {}
}


