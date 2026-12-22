import { CONFIG } from '../config';
import { callAppsScriptJsonApi } from './sheetAuthService';

export type AssignedTaskStatus =
  | 'Đã giao'
  | 'Đã nhận'
  | 'Chưa xử lý xong'
  | 'Đã xử lý'
  | 'Đã hủy'
  | string;

export interface AssignedTask {
  maViec: string;
  ngayGiao: string;
  nguoiGiaoMail: string;
  nguoiGiaoTen: string;
  nhanSuMail: string;
  insideAccount: string;
  nhanSuTen: string;
  noiDungGiao: string;
  hanXuLy: string;
  tinhTrang: AssignedTaskStatus;
  thoiGianNhan: string;
  ketQuaXuLy: string;
  thoiGianHoanThanh: string;
}

export interface AppNotification {
  id: string;
  thoiGian: string;
  nguoiNhanMail: string;
  nguoiGuiMail: string;
  nguoiGuiTen: string;
  maViec: string;
  loai: 'GIAO_MOI' | 'DA_NHAN' | 'CHUA_XU_LY_XONG' | 'DA_XU_LY' | string;
  tieuDe: string;
  noiDung: string;
  daDoc: boolean;
}

export type TaskAssignmentScope = 'mine' | 'assigned' | 'all';

export type TaskDateFilterPreset =
  | 'today'
  | 'yesterday'
  | '7days'
  | 'month'
  | 'all'
  | 'custom';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayVnDateKey(now: Date = new Date()): string {
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) return formatted;
  } catch {
    // Fallback sang ngày thiết bị (UTC+7 hoặc local) nếu Hermes không hỗ trợ timeZone
  }
  const vnMs = now.getTime() + (now.getTimezoneOffset() + 420) * 60000;
  const vnDate = new Date(vnMs);
  return `${vnDate.getFullYear()}-${pad2(vnDate.getMonth() + 1)}-${pad2(vnDate.getDate())}`;
}

export function shiftDateKey(baseKey: string, deltaDays: number): string {
  const m = String(baseKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return getTodayVnDateKey();
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function formatDateKeyVn(dateKey: string): string {
  const m = String(dateKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(dateKey || '');
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/**
 * Trích xuất khóa ngày (YYYY-MM-DD theo múi giờ VN) từ cột `ngayGiao` (thời gian được giao việc).
 * Hỗ trợ:
 * - dd/MM/yyyy HH:mm:ss, dd/MM/yyyy, dd-MM-yyyy (chuẩn GAS `fmtNowVn_`)
 * - HH:mm dd/MM/yyyy
 * - YYYY-MM-DD, YYYY-MM-DD HH:mm:ss, ISO-8601
 */
export function extractTaskAssignedDateKey(raw: string): string | null {
  const s = String(raw || '').trim();
  if (!s) return null;

  // 1. ISO: YYYY-MM-DD hoặc YYYY/MM/DD
  const isoMatch = s.match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (year >= 2000 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // 2. VN: dd/MM/yyyy hoặc dd-MM-yyyy (có thể đi kèm giờ trước hoặc sau)
  const vnMatch = s.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (vnMatch) {
    const day = Number(vnMatch[1]);
    const month = Number(vnMatch[2]);
    const year = Number(vnMatch[3]);
    if (year >= 2000 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // 3. Fallback Date.parse
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return getTodayVnDateKey(parsed);
  }
  return null;
}

export function resolveDateFilterBounds(options: {
  preset: TaskDateFilterPreset;
  fromDate?: string;
  toDate?: string;
  todayKey?: string;
}): { from: string | null; to: string | null } {
  const today = options.todayKey || getTodayVnDateKey();
  switch (options.preset) {
    case 'all':
      return { from: null, to: null };
    case 'today':
      return { from: today, to: today };
    case 'yesterday': {
      const yest = shiftDateKey(today, -1);
      return { from: yest, to: yest };
    }
    case '7days':
      return { from: shiftDateKey(today, -6), to: today };
    case 'month':
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case 'custom': {
      let f = (options.fromDate || '').trim() || null;
      let t = (options.toDate || '').trim() || null;
      if (f && !t) t = f;
      if (t && !f) f = t;
      if (f && t && f > t) {
        const tmp = f;
        f = t;
        t = tmp;
      }
      return { from: f, to: t };
    }
  }
}

export function filterTasksByAssignedDate(
  tasks: AssignedTask[],
  options: {
    preset: TaskDateFilterPreset;
    fromDate?: string;
    toDate?: string;
    todayKey?: string;
  }
): AssignedTask[] {
  if (options.preset === 'all') return tasks;
  const { from, to } = resolveDateFilterBounds(options);
  if (!from && !to) return tasks;

  return tasks.filter((task) => {
    const key = extractTaskAssignedDateKey(task.ngayGiao);
    if (!key) return false;
    if (from && key < from) return false;
    if (to && key > to) return false;
    return true;
  });
}

export function getTaskDateCounts(tasks: AssignedTask[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const task of tasks) {
    const key = extractTaskAssignedDateKey(task.ngayGiao);
    if (key) {
      counts[key] = (counts[key] || 0) + 1;
    }
  }
  return counts;
}

const GIAO_VIEC_ALIASES: Record<keyof AssignedTask, string[]> = {
  maViec: ['mã việc', 'ma viec', 'id', 'ma_viec'],
  ngayGiao: ['ngày giao', 'ngay giao', 'ngay_giao', 'created_at', 'ngày tạo'],
  nguoiGiaoMail: ['người giao mail', 'nguoi giao mail', 'nguoi_giao_mail', 'assigner_email'],
  nguoiGiaoTen: ['người giao tên', 'nguoi giao ten', 'nguoi_giao_ten', 'assigner_name'],
  nhanSuMail: ['nhân sự mail', 'nhan su mail', 'nhan_su_mail', 'mail', 'email', 'assignee_email'],
  insideAccount: ['inside account', 'inside_account', 'account inside', 'inside'],
  nhanSuTen: ['nhân sự tên', 'nhan su ten', 'nhan_su_ten', 'họ tên', 'tên nhân sự', 'assignee_name'],
  noiDungGiao: ['nội dung giao', 'noi dung giao', 'noi_dung_giao', 'nội dung', 'task_content'],
  hanXuLy: ['hạn xử lý', 'han xu ly', 'han_xu_ly', 'deadline', 'due_at'],
  tinhTrang: ['tình trạng', 'tinh trang', 'tinh_trang', 'trạng thái', 'status'],
  thoiGianNhan: ['thời gian nhận', 'thoi gian nhan', 'thoi_gian_nhan', 'accepted_at'],
  ketQuaXuLy: ['kết quả xử lý', 'ket qua xu ly', 'ket_qua_xu_ly', 'kết quả', 'resolution_note'],
  thoiGianHoanThanh: ['thời gian hoàn thành', 'thoi gian hoan thanh', 'thoi_gian_hoan_thanh', 'completed_at'],
};

const THONG_BAO_ALIASES: Record<keyof AppNotification, string[]> = {
  id: ['id', 'mã thông báo', 'ma thong bao'],
  thoiGian: ['thời gian', 'thoi gian', 'thoi_gian', 'created_at'],
  nguoiNhanMail: ['người nhận mail', 'nguoi nhan mail', 'nguoi_nhan_mail', 'mail', 'email'],
  nguoiGuiMail: ['người gửi mail', 'nguoi gui mail', 'nguoi_gui_mail'],
  nguoiGuiTen: ['người gửi tên', 'nguoi gui ten', 'nguoi_gui_ten'],
  maViec: ['mã việc', 'ma viec', 'ma_viec'],
  loai: ['loại', 'loai', 'type'],
  tieuDe: ['tiêu đề', 'tieu de', 'tieu_de', 'title'],
  noiDung: ['nội dung', 'noi dung', 'noi_dung', 'message'],
  daDoc: ['đã đọc', 'da doc', 'da_doc', 'is_read', 'read'],
};

function normHeader(val: string): string {
  return String(val || '')
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normEmail(val: string): string {
  return String(val || '').trim().toLowerCase();
}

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

async function fetchSheetCsvRows(sheetId: string, gid: number): Promise<string[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}&t=${Date.now()}`;
  const res = await fetch(url, { headers: { 'Cache-Control': 'no-cache' } });
  if (!res.ok) {
    throw new Error(`Không thể tải dữ liệu Google Sheet (HTTP ${res.status}).`);
  }
  const text = await res.text();
  return parseCsvRows(text);
}

function buildColumnMap<T extends string>(
  headerRow: string[],
  aliasesMap: Record<T, string[]>
): Partial<Record<T, number>> {
  const normalized = headerRow.map(normHeader);
  const map: Partial<Record<T, number>> = {};
  (Object.keys(aliasesMap) as T[]).forEach((key) => {
    const aliases = aliasesMap[key];
    for (const alias of aliases) {
      const idx = normalized.indexOf(normHeader(alias));
      if (idx >= 0) {
        map[key] = idx;
        break;
      }
    }
  });
  return map;
}

function readCell<T extends string>(
  row: string[],
  colMap: Partial<Record<T, number>>,
  key: T
): string {
  const idx = colMap[key];
  if (idx === undefined || idx < 0 || idx >= row.length) return '';
  return String(row[idx] || '').trim();
}

function formatGasMessage(msg?: string, fallback = 'Không thể thực hiện thao tác.'): string {
  const raw = String(msg || '').trim();
  if (/unsupported action|action không hợp lệ/i.test(raw)) {
    return 'Google Apps Script (Code.gs) chưa được deploy bản mới cho Giao/Nhận Việc. Vui lòng cập nhật Code.gs trên Apps Script.';
  }
  return raw || fallback;
}

export async function fetchAssignedTasks(params: {
  email: string;
  inside?: string;
  role?: 'Admin' | 'User';
  scope?: TaskAssignmentScope;
  token?: string;
}): Promise<{
  ok: boolean;
  items: AssignedTask[];
  source: 'gas' | 'csv';
  warning?: string;
  msg?: string;
}> {
  const scope = params.scope || 'mine';
  const myEmail = normEmail(params.email);
  const myInside = String(params.inside || '').trim().toLowerCase();

  try {
    const res = await callAppsScriptJsonApi<{
      ok?: boolean;
      items?: AssignedTask[];
      msg?: string;
    }>({
      action: 'assignTaskList',
      token: params.token || '',
      email: myEmail,
      scope,
    });

    if (res?.ok && Array.isArray(res.items)) {
      return { ok: true, items: res.items, source: 'gas' };
    }

    // Fallback sang CSV để người dùng vẫn xem được bảng Giao Việc kể cả khi chưa re-deploy GAS
    const csvRows = await fetchSheetCsvRows(CONFIG.GIAO_VIEC_SHEET_ID, CONFIG.GIAO_VIEC_GID);
    const items = parseTasksFromCsv(csvRows, myEmail, myInside, params.role || 'User', scope);
    return {
      ok: true,
      items,
      source: 'csv',
      warning: res?.msg ? formatGasMessage(res.msg) : undefined,
    };
  } catch (err) {
    try {
      const csvRows = await fetchSheetCsvRows(CONFIG.GIAO_VIEC_SHEET_ID, CONFIG.GIAO_VIEC_GID);
      const items = parseTasksFromCsv(csvRows, myEmail, myInside, params.role || 'User', scope);
      return {
        ok: true,
        items,
        source: 'csv',
        warning: err instanceof Error ? err.message : undefined,
      };
    } catch (csvErr) {
      return {
        ok: false,
        items: [],
        source: 'csv',
        msg:
          csvErr instanceof Error
            ? csvErr.message
            : 'Không thể tải danh sách công việc được giao.',
      };
    }
  }
}

function parseTasksFromCsv(
  rows: string[][],
  myEmail: string,
  myInside: string,
  role: 'Admin' | 'User',
  scope: TaskAssignmentScope
): AssignedTask[] {
  if (rows.length <= 1) return [];
  const colMap = buildColumnMap<keyof AssignedTask>(rows[0], GIAO_VIEC_ALIASES);
  if (Object.keys(colMap).length === 0) return [];

  const items: AssignedTask[] = [];
  for (let i = rows.length - 1; i >= 1; i--) {
    const r = rows[i];
    const maViec = readCell(r, colMap, 'maViec');
    const noiDungGiao = readCell(r, colMap, 'noiDungGiao');
    if (!maViec && !noiDungGiao) continue;

    const obj: AssignedTask = {
      maViec,
      ngayGiao: readCell(r, colMap, 'ngayGiao'),
      nguoiGiaoMail: normEmail(readCell(r, colMap, 'nguoiGiaoMail')),
      nguoiGiaoTen: readCell(r, colMap, 'nguoiGiaoTen'),
      nhanSuMail: normEmail(readCell(r, colMap, 'nhanSuMail')),
      insideAccount: readCell(r, colMap, 'insideAccount'),
      nhanSuTen: readCell(r, colMap, 'nhanSuTen'),
      noiDungGiao,
      hanXuLy: readCell(r, colMap, 'hanXuLy'),
      tinhTrang: readCell(r, colMap, 'tinhTrang') || 'Đã giao',
      thoiGianNhan: readCell(r, colMap, 'thoiGianNhan'),
      ketQuaXuLy: readCell(r, colMap, 'ketQuaXuLy'),
      thoiGianHoanThanh: readCell(r, colMap, 'thoiGianHoanThanh'),
    };

    const isMine =
      (obj.nhanSuMail && obj.nhanSuMail === myEmail) ||
      (myInside && obj.insideAccount && obj.insideAccount.toLowerCase() === myInside);
    const isAssignedByMe = obj.nguoiGiaoMail && obj.nguoiGiaoMail === myEmail;

    if (scope === 'all') {
      items.push(obj);
    } else if (scope === 'assigned') {
      if (isAssignedByMe || role === 'Admin') items.push(obj);
    } else if (isMine) {
      items.push(obj);
    }

    if (items.length >= 250) break;
  }
  return items;
}

export async function acceptAssignedTask(params: {
  taskId: string;
  email: string;
  token?: string;
}): Promise<{ ok: boolean; msg: string; task?: AssignedTask }> {
  const res = await callAppsScriptJsonApi<{
    ok?: boolean;
    msg?: string;
    task?: AssignedTask;
  }>({
    action: 'assignTaskAccept',
    token: params.token || '',
    email: normEmail(params.email),
    taskId: params.taskId,
  });

  if (res?.ok) {
    return {
      ok: true,
      msg: res.msg || `Đã nhận việc ${params.taskId} và gửi thông báo về người giao.`,
      task: res.task,
    };
  }
  return {
    ok: false,
    msg: formatGasMessage(res?.msg, 'Không thể nhận việc. Vui lòng thử lại.'),
  };
}

export function isActiveAssignedTaskStatus(status: string): boolean {
  return status === 'Đã giao' || status === 'Đã nhận' || status === 'Chưa xử lý xong';
}

export async function updateAssignedTaskProgress(params: {
  taskId: string;
  email: string;
  resultNote: string;
  token?: string;
}): Promise<{ ok: boolean; msg: string; task?: AssignedTask }> {
  const res = await callAppsScriptJsonApi<{
    ok?: boolean;
    msg?: string;
    task?: AssignedTask;
  }>({
    action: 'assignTaskProgress',
    token: params.token || '',
    email: normEmail(params.email),
    taskId: params.taskId,
    resultNote: params.resultNote.trim(),
  });

  if (res?.ok) {
    return {
      ok: true,
      msg: res.msg || 'Đã cập nhật Chưa xử lý xong và gửi thông báo về người giao.',
      task: res.task,
    };
  }
  return {
    ok: false,
    msg: formatGasMessage(res?.msg, 'Không thể cập nhật thông tin chưa xử lý xong.'),
  };
}

export async function completeAssignedTask(params: {
  taskId: string;
  email: string;
  resultNote: string;
  token?: string;
}): Promise<{ ok: boolean; msg: string; task?: AssignedTask }> {
  const res = await callAppsScriptJsonApi<{
    ok?: boolean;
    msg?: string;
    task?: AssignedTask;
  }>({
    action: 'assignTaskComplete',
    token: params.token || '',
    email: normEmail(params.email),
    taskId: params.taskId,
    resultNote: params.resultNote.trim(),
  });

  if (res?.ok) {
    return {
      ok: true,
      msg: res.msg || 'Đã chuyển sang Đã xử lý và gửi thông báo về người giao.',
      task: res.task,
    };
  }
  return {
    ok: false,
    msg: formatGasMessage(res?.msg, 'Không thể cập nhật kết quả xử lý.'),
  };
}

export async function fetchMyNotifications(params: {
  email: string;
  token?: string;
}): Promise<{ ok: boolean; items: AppNotification[]; unreadCount: number }> {
  const myEmail = normEmail(params.email);
  try {
    const res = await callAppsScriptJsonApi<{
      ok?: boolean;
      items?: AppNotification[];
      unreadCount?: number;
    }>({
      action: 'assignNotificationList',
      token: params.token || '',
      email: myEmail,
    });

    if (res?.ok && Array.isArray(res.items)) {
      return {
        ok: true,
        items: res.items,
        unreadCount: Number(res.unreadCount || 0),
      };
    }

    const csvRows = await fetchSheetCsvRows(CONFIG.GIAO_VIEC_SHEET_ID, CONFIG.THONG_BAO_GID);
    return parseNotificationsFromCsv(csvRows, myEmail);
  } catch {
    try {
      const csvRows = await fetchSheetCsvRows(CONFIG.GIAO_VIEC_SHEET_ID, CONFIG.THONG_BAO_GID);
      return parseNotificationsFromCsv(csvRows, myEmail);
    } catch {
      return { ok: false, items: [], unreadCount: 0 };
    }
  }
}

function parseNotificationsFromCsv(
  rows: string[][],
  myEmail: string
): { ok: boolean; items: AppNotification[]; unreadCount: number } {
  if (rows.length <= 1) return { ok: true, items: [], unreadCount: 0 };
  const colMap = buildColumnMap<keyof AppNotification>(rows[0], THONG_BAO_ALIASES);
  if (Object.keys(colMap).length === 0) return { ok: true, items: [], unreadCount: 0 };

  const items: AppNotification[] = [];
  let unreadCount = 0;
  for (let i = rows.length - 1; i >= 1; i--) {
    const r = rows[i];
    const toMail = normEmail(readCell(r, colMap, 'nguoiNhanMail'));
    if (toMail !== myEmail) continue;
    const isRead = readCell(r, colMap, 'daDoc').toUpperCase() === 'TRUE';
    if (!isRead) unreadCount++;
    if (items.length < 100) {
      items.push({
        id: readCell(r, colMap, 'id'),
        thoiGian: readCell(r, colMap, 'thoiGian'),
        nguoiNhanMail: toMail,
        nguoiGuiMail: normEmail(readCell(r, colMap, 'nguoiGuiMail')),
        nguoiGuiTen: readCell(r, colMap, 'nguoiGuiTen'),
        maViec: readCell(r, colMap, 'maViec'),
        loai: readCell(r, colMap, 'loai'),
        tieuDe: readCell(r, colMap, 'tieuDe'),
        noiDung: readCell(r, colMap, 'noiDung'),
        daDoc: isRead,
      });
    }
  }
  return { ok: true, items, unreadCount };
}

export async function markNotificationRead(params: {
  email: string;
  token?: string;
  notifId?: string;
  markAll?: boolean;
}): Promise<{ ok: boolean; updated: number }> {
  try {
    const res = await callAppsScriptJsonApi<{ ok?: boolean; updated?: number }>({
      action: 'assignNotificationRead',
      token: params.token || '',
      email: normEmail(params.email),
      notifId: params.notifId || '',
      markAll: Boolean(params.markAll),
    });
    return { ok: Boolean(res?.ok), updated: Number(res?.updated || 0) };
  } catch {
    return { ok: false, updated: 0 };
  }
}
