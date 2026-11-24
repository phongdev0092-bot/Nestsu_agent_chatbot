import AsyncStorage from '@react-native-async-storage/async-storage';
import { CONFIG } from '../config';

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

/* ===================== HỒ SƠ NHÂN SỰ ĐẦY ĐỦ (TAB USER) ===================== */

export interface FullEmployeeProfile {
  code: string;      // F - Mã NV (col 6, index 5)
  name: string;      // E - Họ Tên NV (col 5, index 4)
  status: string;    // M - Tình trạng tài khoản (col 13, index 12)
  email: string;     // K - Email (col 11, index 10)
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

