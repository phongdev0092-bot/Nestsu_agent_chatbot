/**
 * Nextsu AI - FPT Telecom (Cổng nhân viên)
 *
 * CẬP NHẬT MỚI:
 * 1. Đăng nhập xác thực bằng cột K (cột 11 - Email) trong sheet nhân sự:
 *    SHEET_ID = '17QLc9SlfpPPrR-d1R2BkBxA7DmCI5ZCuhmQffP5F6pY', GID = 32204814.
 * 2. Mật khẩu của nhân viên lưu trực tiếp tại cột H (cột 8 - Password) trên cùng dòng nhân sự đó.
 *    - Nếu cột H đang trống -> bắt buộc khởi tạo mật khẩu lần đầu và lưu vào cột H.
 *    - Hỗ trợ cả mật khẩu đã băm ("salt$hash") lẫn mật khẩu text có sẵn trong cột H (tự động nâng cấp lên băm khi đăng nhập).
 * 3. Hỗ trợ thêm doPost(e) trả về JSON API trực tiếp cho Mobile App React Native (Nextsu AI - FPT Telecom),
 *    đồng thời giữ nguyên toàn bộ hàm api... cho giao diện Web HTML.
 */

const CONFIG = {
  SHEET_ID: '17QLc9SlfpPPrR-d1R2BkBxA7DmCI5ZCuhmQffP5F6pY',
  GID: 32204814,               // gid của tab dữ liệu nhân viên
  HEADER_ROW: 1,               // dòng tiêu đề
  COL_NAME: 5,                 // Cột E (1 = A -> 5 = E): Họ và tên nhân viên
  COL_PASS: 8,                 // Cột H (1 = A -> 8 = H): cột lưu mật khẩu
  COL_EMAIL: 11,               // Cột K (1 = A -> 11 = K): cột Email đăng nhập
  COL_AVATAR: 22,              // Cột V (1 = A -> 22 = V): cột lưu hình ảnh nhân viên
  COL_ROLE: 30,                // Cột AD (1 = A -> 30 = AD): cột lưu Roles (User / Admin)
  SESSION_TTL: 6 * 60 * 60,    // giây (tối đa 21600 với CacheService)
  MAX_FAIL: 5,                 // sai tối đa
  LOCK_SEC: 10 * 60,           // khóa tạm (giây)
  MIN_PASSWORD: 6,
  // true: chặn đăng nhập nếu "Ngày làm Việc Cuối" đã có và <= hôm nay
  BLOCK_RESIGNED: false
};

// Bảng phân quyền Admin
const ACCOUNTS = {
  SHEET_ID: '1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M',
  GID: 249541322,
  HEADER_ROW: 1,
  DEFAULT_ADMINS: ['phuongnam.phongnh5@fpt.net']   // luôn là Admin, không thể hạ quyền / xóa
};

// Sheet nhận yêu cầu Bypass
const BYPASS = {
  SHEET_ID: '1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M',
  GID: 0,
  HEADER_ROW: 1,
  TASK: 'Bypass',
  CAUSE1: 'Bo Gong',
  CAUSE2_OPTIONS: ['Kh di day am tuong', 'Ha tang doi tac'],
  STATUS_NEW: 'Chưa cập nhật',
  PENDING_VALUES: ['chưa cập nhật', 'chưa xử lý'],
  DATE_FMT: 'dd/MM/yyyy HH:mm:ss'
};

// Sheet nhận yêu cầu Clear Cls có SR
const CLEARCLS = {
  SHEET_ID: '1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M',
  GID: 987552880,
  HEADER_ROW: 1,
  TASK: 'Clear Cls có SR',
  CAUSE1_OPTIONS: ['KH có nhu cầu chuyển địa điểm', 'Tạo nhầm hợp đồng', 'KH không có nhu cầu bảo trì'],
  STATUS_NEW: 'Chưa cập nhật',
  RESULT_NEW: 'Chưa xử lý'
};

// Sheet nhận yêu cầu Bypass MyBAE (Mỹ Bảo)
const MYBAE = {
  SHEET_ID: '1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M',
  GID: 1795923064,
  HEADER_ROW: 1,
  TASK: 'Bypass MyBAE',
  CAUSE1_OPTIONS: [
    'Không kết nối được hệ thống Mỹ Bảo',
    'Không đăng nhập được MobiX',
    'Không kết nối được wifi khách hàng',
    'Khách hàng không sử dụng wifi',
    'Điện thoại KTV không hỗ trợ đo kiểm'
  ],
  STATUS_NEW: 'Chưa cập nhật',
  RESULT_NEW: 'Chưa cập nhật',
  MAX_IMG_CHARS: 2800000,
  ROW_HEIGHT: 140
};

// Sheet nhận yêu cầu Hoàn Tất TKM/XMTT (Triển Khai Mới / Xác Minh Thông Tin)
const TKM_XMTT = {
  SHEET_ID: '1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M',
  GID: 1668046687,
  HEADER_ROW: 1,
  TASK_OPTIONS: ['Triển Khai Mới', 'Xác Minh Thông Tin'],
  TASK_TKM: 'Triển Khai Mới',
  TASK_XMTT: 'Xác Minh Thông Tin',
  RESULT_NEW: 'Chưa cập nhật',
  NOTE_NEW: '',
  EVAL_NEW: 'Chưa đánh giá',
  DATE_FMT: 'dd/MM/yyyy HH:mm:ss',
  MAX_IMG_CHARS: 6000000,
  DRIVE_FOLDER_NAME: 'NextSu_XMTT_Images',
  ALLOWED_TITLES: [
    'CB Kỹ thuật TKBT',
    'CB Hỗ trợ kỹ thuật tại nhà KH',
    'Đội trưởng Triển khai bảo trì',
    'QL Quản lý đối tác'
  ]
};

// Sheet nhận yêu cầu Phân Công Tay
const MANUAL = {
  SHEET_ID: '1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M',
  GID: 909147347,
  HEADER_ROW: 1,
  TASK: 'Phân Công Tay',
  TYPE_OPTIONS: ['TRIỂN KHAI', 'BẢO TRÌ'],
  STATUS_NEW: 'Chưa cập nhật',
  COL_PARTNER: 3,
  COL_BLOCK: 4,
  COL_STAFF: 7,
  COL_STATUS: 13,
  STATUS_ACTIVE: 'active',
  LIMIT_HOURS: 24,
  MAX_BATCH: 30
};

// Sheet nhận yêu cầu Tối Ưu Kênh Truyền (SpamPool Ưu Tiên, Bypass IPNAT, Deactive IP 0.0.0.0)
const SPAMPOOL = {
  SHEET_ID: '1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M',
  GID: 2070394876,               // SpamPool và Deactive IPV6 (Pool Ưu Tiên & Deactive IP 0.0.0.0)
  GID_BYPASS_NAT: 1907537423,   // BYPASS NAT (Bỏ IP NAT)
  HEADER_ROW: 1,
  TASK: 'Spampool Ưu Tiên',
  TASK_BYPASS_NAT: 'Bỏ IP NAT',
  TASK_DEACTIVE_IP: 'Deactive IP 0.0.0.0',
  CAUSE_OPTIONS: [
    'Facebook, youtube, tiktok load cham',
    'KH yeu cau',
    'PS5, vpn, web gov'
  ],
  CAUSE_OTHER: 'Khác',
  OTHER_MIN: 1,
  OTHER_MAX: 200,
  STATUS_NEW: 'Chưa cập nhật',
  RESULT_NEW: 'Chưa cập nhật'
};

// Sheet nhận yêu cầu Reset MAC
const RESETMAC = {
  SHEET_ID: '1dXsWnon9myjDlcWM6BRLqDt_pxWBmTYFgb17k7R24vc',
  GID: 1100152201,
  HEADER_ROW: 1,
  RESULT_NEW: 'Chưa cập nhật'
};

// Sheet Thu/Cấp Port
const RECALL_PORT = {
  SHEET_ID: '1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M',
  GID: 966043489,
  HEADER_ROW: 1,
  TASK: 'Thu Hồi Port',
  TASK_CAP: 'Cấp Port',
  CAUSE_OPTIONS: ['KH cũ dọn đi', 'HD cũ đã hủy'],
  CAP_CAUSE_OPTIONS: ['Triển Khai Mới- CDD', 'KPDV'],
  CAUSE_OTHER: 'Khác',
  OTHER_MIN: 1,
  OTHER_MAX: 200,
  STATUS_NEW: 'Chưa xử lý',
  RESULT_NEW: 'Chưa xử lý'
};

// Sheet Giao / Nhận Việc & Thông Báo
const GIAO_VIEC = {
  SHEET_ID: '1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M',
  GID: 144919615,
  HEADER_ROW: 1,
  STATUS_ASSIGNED: 'Đã giao',
  STATUS_ACCEPTED: 'Đã nhận',
  STATUS_INCOMPLETE: 'Chưa xử lý xong',
  STATUS_DONE: 'Đã xử lý',
  STATUS_CANCELLED: 'Đã hủy'
};

const THONG_BAO = {
  SHEET_ID: '1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M',
  GID: 1123737105,
  HEADER_ROW: 1
};

// Sheet hàng đợi trung gian Chatbot NESTSU (Vercel <-> PC Inside Worker)
const NESTSU_QUEUE = {
  SHEET_ID: '1rpRloJZkKHCkagAp38eOFrVmk_zwBTNCgfUVuM7IfwU',
  GID: 0,
  HEADER_ROW: 1,
  STATUS_PENDING: 'PENDING',
  STATUS_PROCESSING: 'PROCESSING',
  STATUS_DONE: 'DONE',
  STATUS_ERROR: 'ERROR',
  STATUS_EXPIRED: 'EXPIRED',
  PENDING_TTL_SEC: 90,
  PROCESSING_TTL_SEC: 120,
  HEARTBEAT_TTL_SEC: 90,
  HEARTBEAT_CACHE_KEY: 'NESTSU_WORKER_HEARTBEAT_V1',
  SECRET_PROP_KEY: 'NESTSU_WORKER_SECRET',
  MAX_KEEP_ROWS: 200,
  PII_PURGE_HOURS: 24
};

// Sheet quản lý AU / KTV & Tuyến đường (tra cứu trực tiếp 24/7, không cần PC)
const NESTSU_AU = {
  SHEET_ID: '17QLc9SlfpPPrR-d1R2BkBxA7DmCI5ZCuhmQffP5F6pY',
  GID: 1939803573,
  HEADER_ROW: 1,
  COL_SHD: 2,                  // B: Số hợp đồng
  COL_BLOCK: 5,                // E: Block
  COL_KTV_MAIN: 8,             // H: KTV Chính
  COL_KTV_SUB: 9,              // I: KTV Kiêm nhiệm
  COL_WARD: 15,                // O: Phường/Xã
  COL_STREET: 16,              // P: Tên đường
  COL_SERVICE: 17,             // Q: Loại dịch vụ
  COL_STATUS: 18,              // R: Tình trạng HĐ
  COL_TAP_DIEM: 20,            // T: Tập điểm
  CACHE_TTL_SEC: 600,          // 10 phút cho từng KTV
  EMP_CACHE_TTL_SEC: 600,      // 10 phút cho danh bạ nhân sự
  REFRESH_COOLDOWN_SEC: 60,    // Cooldown làm mới tránh quét 21k dòng liên tục
  MAX_CACHE_BYTES: 90000,      // An toàn dưới giới hạn 100 KB/key của CacheService
  CACHE_PREFIX_KTV: 'AU_KTV_V1_',
  CACHE_KEY_META: 'AU_META_V1',
  CACHE_KEY_KEYS: 'AU_KEYS_V1',
  CACHE_KEY_EMP: 'AU_EMP_DIR_V1',
  CACHE_KEY_REFRESH: 'AU_REFRESH_CD_V1',
  STREET_MAJOR_THRESHOLD: 10,  // > 10 KH hiện ngay, <= 10 KH gom gọn
  BLANK_STREET_LABEL: 'Chưa cập nhật tuyến đường',
  MAX_SHD_MATCHES: 10,
  MAX_SMALL_STREETS: 120
};

// Sheet Hỗ trợ triển khai (TUYỆT ĐỐI không đọc/trả cột A = ID trong API danh sách)
const DEPLOY_SUPPORT = {
  SHEET_ID: '1XIkHDecRAsL5fq4ZtRDkyQiiDh0vDXz6mk607P_T1Qo',
  GID: 1128124142,
  HEADER_ROW: 1,
  START_COL: 2, // Bắt đầu từ cột B (bỏ qua cột A = ID nội bộ)
  MIN_LAST_COL: 11, // B..K = 10 cột dữ liệu
  CACHE_KEY: 'DEPLOY_SUPPORT_V2',
  CACHE_TTL_SEC: 120,
  MAX_CACHE_BYTES: 90000,
  STAFF_CACHE_KEY: 'DEPLOY_SUPPORT_STAFF_V1',
  STAFF_CACHE_TTL_SEC: 300,
  DEFAULT_TYPES: [
    'Triển Khai Mới',
    'Chuyển Địa Điểm',
    'Khôi Phục Dịch Vụ',
    'Nâng Cấp Dịch Vụ Gia Tăng',
    'Swap',
    'Swap Box Only',
    'Gsafe'
  ],
  DON_GIA: {
    MAC_DINH: 80000,
    AP: 45000,
    BOX_NOBOX: 60000,
    CAMERA: 80000,
    SWAP_MAC_DINH: 70000,
    SWAP_UNIT: 40000,
    GSAFE_MAC_DINH: 140000
  },
  CDD_NOTICE: 'Thông tin đến CBQL Hợp Đồng Này Để Tính Lương Tay Camera/AP'
};

// Sheet Lịch trực / Off theo Block
const LICHTRUC = {
  SHEET_ID: '1qd8O1bqbtHmbPUO_HhZv07YS9c27bo1QMWh4yvmQr2U',
  GID: 0,
  COL_MAIL: 1,      // A - Mail
  COL_MSNV: 2,      // B - MSNV
  COL_HOTEN: 3,     // C - Họ và tên
  COL_DOITAC: 4,    // D - Đối tác
  COL_BLOCK: 5,     // E - Block
  COL_DAY1: 6,      // F -> Ngày 1 (F..AJ = 1..31)
  COL_MONTH: 37,    // AK -> Tháng
  COL_YEAR: 38,     // AL -> Năm
  MAX_DAYS: 31,
  VAL_OFF: 'O',
  VAL_CA1: 'CA1'
};

// Sheet Phối Hợp Thu Bill (Clear Tín Hiệu & Cấp Lại Tín Hiệu)
const BILL_COLLECTION = {
  SHEET_ID: '1dXsWnon9myjDlcWM6BRLqDt_pxWBmTYFgb17k7R24vc',
  CLEAR_GID: 0,
  REISSUE_GID: 1100152201,
  HEADER_ROW: 1,
  RESULT_NEW: 'Chưa xử lý',
  DATE_FMT: 'dd/MM/yyyy HH:mm:ss',
  PENDING_VALUES: ['chưa xử lý', 'chưa cập nhật'],
  ALLOWED_TITLES: [
    'CB Chăm sóc & PT khách hàng',
    'QL Quản lý đối tác',
    'Đội trưởng Triển khai bảo trì'
  ]
};

/** Trang chính Web hoặc JSON API khi truyền ?api=1 */
function doGet(e) {
  if (e && e.parameter && e.parameter.action) {
    return handleJsonApi_(e.parameter);
  }
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('Nextsu AI - FPT Telecom')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Endpoint JSON API cho ứng dụng di động React Native (Nextsu AI - FPT Telecom) */
function doPost(e) {
  try {
    const body = e && e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : {};
    return handleJsonApi_(body);
  } catch (err) {
    return jsonOut_(serverError_(err));
  }
}

function handleJsonApi_(req) {
  const action = String(req.action || '');
  let res;
  switch (action) {
    case 'checkEmail':       res = apiCheckEmail(req.email); break;
    case 'login':            res = apiLogin(req.email, req.password); break;
    case 'setPassword':      res = apiSetPassword(req.email, req.password, req.confirm); break;
    case 'changePassword':   res = apiChangePassword(req.email, req.oldPassword, req.newPassword, req.confirm); break;
    case 'session':          res = apiSession(req.token); break;
    case 'logout':           res = apiLogout(req.token); break;
    case 'bypassSubmit':     res = apiBypassSubmit(req.token, req.shd, req.cause2, req.email); break;
    case 'bypassStatus':     res = apiBypassStatus(req.token, req.id, req.email); break;
    case 'clearSubmit':      res = apiClearSubmit(req.token, req.shd, req.cause1, req.email); break;
    case 'clearStatus':      res = apiClearStatus(req.token, req.id, req.email); break;
    case 'myBaeSubmit':      res = apiMyBaeSubmit(req.token, req.shd, req.cause1, req.image, req.email); break;
    case 'myBaeStatus':      res = apiMyBaeStatus(req.token, req.id, req.email); break;
    case 'tkmXmttSubmit':    res = apiTkmXmttSubmit(req.token, req.task, req.shd, req.image1, req.image2, req.location, req.email); break;
    case 'tkmXmttStatus':    res = apiTkmXmttStatus(req.token, req.id, req.email); break;
    case 'manualOptions':    res = apiManualOptions(req.token, req.email); break;
    case 'manualSubmit':     res = apiManualSubmit(req.token, req.items, req.email); break;
    case 'manualStatus':     res = apiManualStatus(req.token, req.id, req.email); break;
    case 'manualStatusMany': res = apiManualStatusMany(req.token, req.ids, req.email); break;
    case 'spamSubmit':       res = apiSpamSubmit(req.token, req.shd, req.cause, req.other, req.email, req.targetType || req.spamType, req.taskName, req.gid); break;
    case 'spamStatus':       res = apiSpamStatus(req.token, req.id, req.email); break;
    case 'resetMacSubmit':   res = apiResetMacSubmit(req.token, req.shd, req.email); break;
    case 'resetMacStatus':   res = apiResetMacStatus(req.token, req.id, req.email); break;
    case 'recallPortSubmit': res = apiRecallPortSubmit(req.token, req.searchBy, req.shd, req.tapDiem, req.port, req.cause, req.other, req.email, req.task); break;
    case 'recallPortStatus': res = apiRecallPortStatus(req.token, req.id, req.email); break;
    case 'getTapDiemList':   res = apiGetTapDiemList(req.token); break;
    case 'getHeaderTheme':   res = apiGetHeaderTheme(); break;
    case 'setHeaderTheme':   res = apiSetHeaderTheme(req.token, req.theme); break;
    case 'adminList':        res = apiAdminList(req.token); break;
    case 'adminSave':        res = apiAdminSave(req.token, req.data); break;
    case 'adminDelete':      res = apiAdminDelete(req.token, req.id); break;
    // API Lịch trực / Off theo Block
    case 'getThongTinNhanVien': res = getThongTinNhanVien(req.email); break;
    case 'getLichTrucBlock':    res = getLichTrucBlock(req.email, req.thang, req.nam); break;
    case 'kiemTraNgay':         res = kiemTraNgay(req.email, req.thang, req.nam, req.day); break;
    case 'layDanhSachGoiY':     res = layDanhSachGoiY(); break;
    case 'dangKyNgayOff':       res = dangKyNgayOff(req.email, req.thang, req.nam, req.day, req.value, req.matKhauBypass); break;
    // API Hồ sơ nhân sự (Tab User)
    case 'getMyProfile':           res = apiGetMyProfile(req.token, req.email); break;
    case 'updateMyProfile':        res = apiUpdateMyProfile(req.token, req.data, req.email); break;
    // API Giao / Nhận Việc & Thông Báo
    case 'assignTaskCreate':       res = apiAssignTaskCreate(req.token, req, req.email); break;
    case 'assignTaskList':         res = apiAssignTaskList(req.token, req.scope, req.email); break;
    case 'assignTaskAccept':       res = apiAssignTaskAccept(req.token, req.taskId, req.email); break;
    case 'assignTaskProgress':     res = apiAssignTaskProgress(req.token, req.taskId, req.resultNote || req.note, req.email); break;
    case 'assignTaskComplete':     res = apiAssignTaskComplete(req.token, req.taskId, req.resultNote, req.email); break;
    case 'assignTaskCancel':       res = apiAssignTaskCancel(req.token, req.taskId, req.email); break;
    case 'assignNotificationList': res = apiAssignNotificationList(req.token, req.email); break;
    case 'assignNotificationRead': res = apiAssignNotificationRead(req.token, req.notifId, req.markAll, req.email); break;
    // API Chatbot NESTSU (Google Sheet Queue Bridge cho Vercel <-> PC Inside)
    case 'nestsuHealth':           res = apiNestsuHealth(req.token, req.email); break;
    case 'nestsuEnqueue':          res = apiNestsuEnqueue(req.token, req.query, req.email); break;
    case 'nestsuStatus':           res = apiNestsuStatus(req.token, req.jobId, req.email); break;
    case 'nestsuClaim':            res = apiNestsuClaim(req.workerSecret, req.workerId); break;
    case 'nestsuComplete':         res = apiNestsuComplete(req.workerSecret, req.jobId, req.status, req.resultJson, req.errorMsg, req.workerId); break;
    // API Chatbot NESTSU — Tra cứu Quản lý AU / KTV & Tuyến đường trực tiếp 24/7
    case 'nestsuAuByShd':          res = apiNestsuAuByShd(req.token, req.shd, req.email); break;
    case 'nestsuAuSummary':        res = apiNestsuAuSummary(req.token, req.target, req.forceRefresh, req.email); break;
    case 'nestsuAuStreets':        res = apiNestsuAuStreets(req.token, req.target, req.includeSmall, req.streetQuery, req.forceRefresh, req.email); break;
    // API Hỗ trợ triển khai (nhập trực tiếp + lịch sử, ẩn hoàn toàn cột ID)
    case 'deploySupportList':      res = apiDeploySupportList(req.token, req.forceRefresh, req.email); break;
    case 'deploySupportSubmit':    res = apiDeploySupportSubmit(req.token, req, req.email); break;
    // API Phối Hợp Thu Bill (Clear Tín Hiệu & Cấp Lại Tín Hiệu)
    case 'billClearSubmit':        res = apiBillClearSubmit(req.token, req.shd, req.email); break;
    case 'billReissueSubmit':      res = apiBillReissueSubmit(req.token, req.shd, req.email); break;
    case 'billClearStatus':        res = apiBillClearStatus(req.token, req.id, req.shd, req.email); break;
    case 'billReissueStatus':      res = apiBillReissueStatus(req.token, req.id, req.shd, req.email); break;
    // API Kho Firmware Modem (đọc Sheet + giải mã link rút gọn bit.ly sang link tải thẳng)
    case 'firmwareModemList':      res = apiFirmwareModemList(req.token, req.forceRefresh, req.email); break;
    // API Hoàn Tất Trước - Bảo Trì Sau (HT Trước - BT Sau)
    case 'htTruocBtSauSubmit':     res = apiHtTruocBtSauSubmit(req.token, req.shd, req.cause, req.image1, req.image2, req.email, req.rescheduleDate || req.ngayHenLai, req.rescheduleTime || req.gioHenLai); break;
    default:                 res = { ok: false, msg: 'Action không hợp lệ: ' + action };
  }
  return jsonOut_(res);
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/* ===================== API đăng nhập (Xác thực cột K - Email, Mật khẩu cột H) ===================== */

/** Bước 1: kiểm tra email ở cột K (Email) có trong sheet không, và cột H (Password) đã có mật khẩu chưa */
function apiCheckEmail(email) {
  try {
    email = normEmail_(email);
    if (!isEmail_(email)) return { ok: false, msg: 'Email không hợp lệ.' };
    const emp = findEmployeeFresh_(email);
    if (!emp) return { ok: false, msg: 'Email này không có trong danh sách nhân viên (cột K).' };
    const blocked = checkBlocked_(emp);
    if (blocked) return { ok: false, msg: blocked };
    return {
      ok: true,
      name: emp.profile.name,
      code: emp.profile.code,
      partner: emp.profile.partner,
      hasPassword: !!emp.storedPass
    };
  } catch (e) {
    return serverError_(e);
  }
}

/** Bước 2a: đăng nhập (kiểm tra mật khẩu tại cột H) */
function apiLogin(email, password) {
  try {
    email = normEmail_(email);
    password = String(password || '');
    const emp = findEmployeeFresh_(email);
    if (!emp) return { ok: false, msg: 'Email này không có trong danh sách nhân viên (cột K).' };
    const blocked = checkBlocked_(emp);
    if (blocked) return { ok: false, msg: blocked };

    const lockMsg = lockMessage_(email);
    if (lockMsg) return { ok: false, msg: lockMsg };

    if (!emp.storedPass) {
      return { ok: false, msg: 'Tài khoản chưa khởi tạo mật khẩu.', needCreate: true };
    }

    let matched = false;
    let sessionHash = '';
    const sp = splitStored_(emp.storedPass);
    if (sp.hash) {
      // Mật khẩu đã băm dạng salt$hash ở cột H
      if (hash_(sp.salt, password) === sp.hash) {
        matched = true;
        sessionHash = sp.hash;
      }
    } else {
      // Nếu cột H đang lưu mật khẩu dạng văn bản thuần (plain text) -> so khớp và lưu chuẩn hóa
      if (emp.storedPass === password) {
        matched = true;
        sessionHash = hash_('plain', password);
      }
    }

    if (!matched) {
      const left = registerFail_(email);
      return { ok: false, msg: left > 0 ? 'Mật khẩu không đúng. Còn ' + left + ' lần thử.' : lockMessage_(email) };
    }

    clearFail_(email);
    const assignedRole = ensureEmployeeRoleColAD_(emp);
    emp.role = assignedRole;
    updateEmployeeCache_(email, emp);
    return { ok: true, token: newSession_(email, sessionHash), profile: withRole_(emp.profile, assignedRole) };
  } catch (e) {
    return serverError_(e);
  }
}

/** Bước 2b: khởi tạo mật khẩu lần đầu và lưu vào cột H trên sheet nhân sự (đồng thời gán Role vào cột AD) */
function apiSetPassword(email, password, confirm) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    lock.waitLock(15000);
    locked = true;
    email = normEmail_(email);
    password = String(password || '');
    const emp = findEmployeeFresh_(email);
    if (!emp) return { ok: false, msg: 'Email này không có trong danh sách nhân viên (cột K).' };
    const blocked = checkBlocked_(emp);
    if (blocked) return { ok: false, msg: blocked };

    if (emp.storedPass) {
      return { ok: false, msg: 'Tài khoản đã có mật khẩu, vui lòng đăng nhập.', hasPassword: true };
    }
    if (password.length < CONFIG.MIN_PASSWORD) {
      return { ok: false, msg: 'Mật khẩu tối thiểu ' + CONFIG.MIN_PASSWORD + ' ký tự.' };
    }
    if (password !== String(confirm || '')) {
      return { ok: false, msg: 'Mật khẩu nhập lại không khớp.' };
    }

    // Lưu mật khẩu vào cột H (cột 8) và Role vào cột AD (cột 30)
    const assignedRole = isDefaultAdmin_(email) ? 'Admin' : (emp.role === 'Admin' ? 'Admin' : 'User');
    setEmployeePassAndRole_(emp.row, password, assignedRole);
    emp.storedPass = password;
    emp.role = assignedRole;
    updateEmployeeCache_(email, emp);

    const sessionHash = hash_('plain', password);
    return { ok: true, token: newSession_(email, sessionHash), profile: withRole_(emp.profile, assignedRole) };
  } catch (e) {
    return serverError_(e);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

/** Bước 2c: Đổi mật khẩu (kiểm tra mật khẩu cũ đang có và cập nhật mật khẩu mới vào đúng ô trên dòng của nhân viên đó) */
function apiChangePassword(email, oldPassword, newPassword, confirm) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    lock.waitLock(15000);
    locked = true;
    email = normEmail_(email);
    oldPassword = String(oldPassword || '');
    newPassword = String(newPassword || '');
    confirm = String(confirm || '');

    const emp = findEmployeeFresh_(email);
    if (!emp) return { ok: false, msg: 'Tài khoản không tồn tại trong hệ thống.' };
    const blocked = checkBlocked_(emp);
    if (blocked) return { ok: false, msg: blocked };

    const lockMsg = lockMessage_(email);
    if (lockMsg) return { ok: false, msg: lockMsg };

    if (!emp.storedPass) {
      return { ok: false, msg: 'Tài khoản chưa có mật khẩu. Vui lòng khởi tạo mật khẩu trước.', needCreate: true };
    }

    // Kiểm tra mật khẩu cũ
    let oldMatched = false;
    const sp = splitStored_(emp.storedPass);
    if (sp.hash) {
      if (hash_(sp.salt, oldPassword) === sp.hash) oldMatched = true;
    } else {
      if (emp.storedPass === oldPassword) oldMatched = true;
    }

    if (!oldMatched) {
      const left = registerFail_(email);
      return { ok: false, msg: left > 0 ? 'Mật khẩu hiện tại không đúng. Còn ' + left + ' lần thử.' : lockMessage_(email) };
    }

    if (newPassword.length < CONFIG.MIN_PASSWORD) {
      return { ok: false, msg: 'Mật khẩu mới phải từ ' + CONFIG.MIN_PASSWORD + ' ký tự trở lên.' };
    }
    if (newPassword === oldPassword) {
      return { ok: false, msg: 'Mật khẩu mới phải khác mật khẩu hiện tại.' };
    }
    if (newPassword !== confirm) {
      return { ok: false, msg: 'Mật khẩu xác nhận không khớp.' };
    }

    clearFail_(email);
    // Cập nhật mật khẩu mới vào đúng ô trên dòng nhân sự của người dùng
    setEmployeePassColH_(emp.row, newPassword);
    emp.storedPass = newPassword;
    updateEmployeeCache_(email, emp);

    const sessionHash = hash_('plain', newPassword);
    return {
      ok: true,
      msg: 'Đổi mật khẩu thành công.',
      token: newSession_(email, sessionHash),
      profile: withRole_(emp.profile, emp.role)
    };
  } catch (e) {
    return serverError_(e);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

/* ===================== Hồ sơ nhân sự (Tab User) ===================== */

// Cột chỉ đọc (1-based)
const PROFILE_READONLY_COLS = {
  code: 6,      // F - Mã NV
  name: 5,      // E - Họ Tên NV
  status: 13,   // M - Tình trạng tài khoản
  email: 11,    // K - Email
  area: 21,     // U - Vị trí phụ trách
  partner: 3,   // C - Đối tác
  block: 4,     // D - Block
  inside: 7,    // G - Inside Account
  mobisale: 31  // AE - Mobisale
};
// Cột cho phép nhân viên tự chỉnh sửa (1-based)
const PROFILE_EDITABLE_COLS = {
  cccd: 9,       // I - CCCD 12 số
  address: 10,   // J - Địa chỉ thường trú
  phone: 12,     // L - SĐT cá nhân
  startDate: 27  // AA - Ngày vô công ty
};

function apiGetMyProfile(token, email) {
  try {
    let empEmail = sessionEmailFast_(token);
    if (!empEmail && email) empEmail = normEmail_(email);
    if (!empEmail) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    const emp = findEmployeeFresh_(empEmail);
    if (!emp) return { ok: false, msg: 'Không tìm thấy nhân viên.' };
    const sh = getDataSheet_();
    const width = Math.max(sh.getLastColumn(), PROFILE_READONLY_COLS.mobisale);
    const row = sh.getRange(emp.row, 1, 1, width).getDisplayValues()[0];
    const out = {};
    Object.keys(PROFILE_READONLY_COLS).forEach(function (k) { out[k] = String(row[PROFILE_READONLY_COLS[k] - 1] || '').trim(); });
    Object.keys(PROFILE_EDITABLE_COLS).forEach(function (k) { out[k] = String(row[PROFILE_EDITABLE_COLS[k] - 1] || '').trim(); });
    out.avatar = String(row[CONFIG.COL_AVATAR - 1] || '').trim();
    return { ok: true, profile: out };
  } catch (e) {
    return serverError_(e);
  }
}

function apiUpdateMyProfile(token, data, email) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    let empEmail = sessionEmailFast_(token);
    if (!empEmail && email) empEmail = normEmail_(email);
    if (!empEmail) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    data = data || {};
    const cccd = String(data.cccd || '').trim();
    const address = String(data.address || '').trim();
    const phone = String(data.phone || '').trim();
    const startDate = String(data.startDate || '').trim();

    if (cccd && !/^\d{12}$/.test(cccd)) return { ok: false, msg: 'CCCD phải gồm đúng 12 chữ số.' };
    if (phone && !/^0?\d{9,10}$/.test(phone)) return { ok: false, msg: 'Số điện thoại không hợp lệ.' };
    if (startDate && !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(startDate)) return { ok: false, msg: 'Ngày vô công ty phải có dạng dd/MM/yyyy.' };
    if (address.length > 300) return { ok: false, msg: 'Địa chỉ quá dài (tối đa 300 ký tự).' };

    lock.waitLock(15000);
    locked = true;
    const emp = findEmployeeFresh_(empEmail);
    if (!emp) return { ok: false, msg: 'Không tìm thấy nhân viên.' };
    const sh = getDataSheet_();
    // Chỉ ghi vào đúng 4 ô được phép trên dòng của chính nhân viên đang đăng nhập
    sh.getRange(emp.row, PROFILE_EDITABLE_COLS.cccd).setNumberFormat('@').setValue(cccd);
    sh.getRange(emp.row, PROFILE_EDITABLE_COLS.address).setValue(address);
    sh.getRange(emp.row, PROFILE_EDITABLE_COLS.phone).setNumberFormat('@').setValue(phone);
    sh.getRange(emp.row, PROFILE_EDITABLE_COLS.startDate).setNumberFormat('@').setValue(startDate);
    SpreadsheetApp.flush();
    try { CacheService.getScriptCache().remove('E_' + empEmail); } catch (x) {}
    return { ok: true, msg: 'Đã cập nhật thông tin cá nhân.' };
  } catch (e) {
    return serverError_(e);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

/** Ghi mật khẩu vào cột H (cột thứ 8) của sheet nhân viên */
function setEmployeePassColH_(rowNumber, value) {
  const sh = getDataSheet_();
  sh.getRange(rowNumber, CONFIG.COL_PASS).setNumberFormat('@').setValue(value);
  SpreadsheetApp.flush();
}

/** Ghi đồng thời mật khẩu vào cột H (8) và Role vào cột AD (30) */
function setEmployeePassAndRole_(rowNumber, passValue, roleValue) {
  const sh = getDataSheet_();
  if (sh.getMaxColumns() < CONFIG.COL_ROLE) {
    sh.insertColumnsAfter(sh.getMaxColumns(), CONFIG.COL_ROLE - sh.getMaxColumns());
  }
  const hdrCell = sh.getRange(CONFIG.HEADER_ROW, CONFIG.COL_ROLE);
  if (!String(hdrCell.getValue() || '').trim()) {
    hdrCell.setValue('Roles');
  }
  sh.getRange(rowNumber, CONFIG.COL_PASS).setNumberFormat('@').setValue(passValue);
  sh.getRange(rowNumber, CONFIG.COL_ROLE).setNumberFormat('@').setValue(roleValue);
  SpreadsheetApp.flush();
}

/** Đảm bảo cột AD (30) có lưu Role (phuongnam.phongnh5@fpt.net mặc định là Admin, còn lại là User) */
function ensureEmployeeRoleColAD_(emp) {
  const targetRole = isDefaultAdmin_(emp.profile.email) ? 'Admin' : (emp.role === 'Admin' ? 'Admin' : 'User');
  if (emp.rawRoleColAD !== targetRole) {
    try {
      const sh = getDataSheet_();
      if (sh.getMaxColumns() < CONFIG.COL_ROLE) {
        sh.insertColumnsAfter(sh.getMaxColumns(), CONFIG.COL_ROLE - sh.getMaxColumns());
      }
      const hdrCell = sh.getRange(CONFIG.HEADER_ROW, CONFIG.COL_ROLE);
      if (!String(hdrCell.getValue() || '').trim()) {
        hdrCell.setValue('Roles');
      }
      sh.getRange(emp.row, CONFIG.COL_ROLE).setNumberFormat('@').setValue(targetRole);
      SpreadsheetApp.flush();
    } catch (e) {}
  }
  return targetRole;
}

/** Khôi phục phiên đăng nhập từ token lưu ở thiết bị */
function apiSession(token) {
  try {
    const s = requireSession_(token);
    if (!s) return { ok: false };
    return { ok: true, profile: withRole_(s.emp.profile, s.emp.role) };
  } catch (e) {
    return { ok: false };
  }
}

function apiLogout(token) {
  try { if (token) CacheService.getScriptCache().remove('S_' + token); } catch (e) {}
  return { ok: true };
}

/* ===================== Dữ liệu nhân viên (Cột K = Email, Cột H = Password) ===================== */

function getDataSheet_() {
  const ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
  const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === CONFIG.GID; })[0];
  if (!sh) throw new Error('Không tìm thấy tab nhân sự có gid=' + CONFIG.GID);
  return sh;
}

function normHeader_(s) {
  return String(s || '').normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

function updateEmployeeCache_(email, emp) {
  try {
    CacheService.getScriptCache().put('E_' + email, JSON.stringify(emp), 300);
  } catch (e) {}
}

function findEmployee_(email) {
  const cache = CacheService.getScriptCache();
  const key = 'E_' + email;
  const hit = cache.get(key);
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  const emp = findEmployeeFresh_(email);
  if (emp) updateEmployeeCache_(email, emp);
  return emp;
}

/**
 * Tìm nhân viên theo cột K (Email - cột 11) và đọc mật khẩu tại cột H (Password - cột 8)
 */
function findEmployeeFresh_(email) {
  const sh = getDataSheet_();
  const lastCol = sh.getLastColumn();
  const lastRow = sh.getLastRow();
  if (lastRow <= CONFIG.HEADER_ROW) return null;

  const headers = sh.getRange(CONFIG.HEADER_ROW, 1, 1, lastCol).getValues()[0].map(normHeader_);
  const col = function (name) { return headers.indexOf(normHeader_(name)); };

  // Ưu tiên đúng cột K (index 10) hoặc cột có tên "Email"
  const cEmail = CONFIG.COL_EMAIL - 1;
  const cPass = CONFIG.COL_PASS - 1;

  const n = lastRow - CONFIG.HEADER_ROW;
  const emails = sh.getRange(CONFIG.HEADER_ROW + 1, cEmail + 1, n, 1).getValues();
  let idx = -1;
  for (let i = 0; i < n; i++) {
    if (normEmail_(emails[i][0]) === email) { idx = i; break; }
  }
  if (idx < 0) return null;

  const rowNumber = CONFIG.HEADER_ROW + 1 + idx;
  const width = Math.max(lastCol, CONFIG.COL_ROLE);
  const row = sh.getRange(rowNumber, 1, 1, width).getDisplayValues()[0];
  const get = function (name) { const c = col(name); return c < 0 ? '' : String(row[c] || '').trim(); };

  const storedPass = String(row[cPass] || '').trim();
  const rawRoleColAD = String(row[CONFIG.COL_ROLE - 1] || '').trim();
  const resolvedRole = isDefaultAdmin_(email)
    ? 'Admin'
    : (rawRoleColAD.toLowerCase() === 'admin' ? 'Admin' : 'User');

  // Cột E (index 4) là Họ và tên nhân viên, Cột V (index 21) là Hình ảnh nhân viên
  const empName = String(row[CONFIG.COL_NAME - 1] || get('Họ Tên NV') || '').trim();
  const empAvatar = String(row[CONFIG.COL_AVATAR - 1] || get('Hình ảnh') || '').trim();

  return {
    row: rowNumber,
    storedPass: storedPass,
    rawRoleColAD: rawRoleColAD,
    role: resolvedRole,
    lastWorkDay: get('Ngày làm Việc Cuối'),
    profile: {
      email: email,
      name: empName,
      code: get('Mã NV'),
      title: col('Chức danh') >= 0 ? get('Chức danh') : String(row[14] || '').trim(),
      region: get('Vùng'),
      partner: get('Đối tác'),
      block: get('Block'),
      phone: get('Số điện thoại'),
      area: get('Vị trí phụ trách'),
      inside: get('Inside Account'),
      avatar: empAvatar,
      role: resolvedRole
    }
  };
}

function checkBlocked_(emp) {
  if (!CONFIG.BLOCK_RESIGNED || !emp.lastWorkDay) return null;
  const d = parseDate_(emp.lastWorkDay);
  if (d && d.getTime() <= Date.now()) return 'Tài khoản đã ngưng hoạt động.';
  return null;
}

function parseDate_(s) {
  const m = String(s).match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

/* ===================== Vai trò / phiên ===================== */

function isDefaultAdmin_(email) {
  return ACCOUNTS.DEFAULT_ADMINS.map(normEmail_).indexOf(normEmail_(email)) >= 0;
}

function roleOf_(email, stored) {
  if (isDefaultAdmin_(email)) return 'Admin';
  return String(stored || '').trim().toLowerCase() === 'admin' ? 'Admin' : 'User';
}

function withRole_(profile, storedRole) {
  const p = {};
  Object.keys(profile).forEach(function (k) { p[k] = profile[k]; });
  p.role = roleOf_(profile.email, storedRole);
  return p;
}

function splitStored_(stored) {
  const i = String(stored).indexOf('$');
  if (i < 0) return { salt: '', hash: '' };
  return { salt: stored.slice(0, i), hash: stored.slice(i + 1) };
}

function newSession_(email, hash) {
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  CacheService.getScriptCache().put('S_' + token, email + '|' + String(hash || '').slice(0, 16), Math.min(CONFIG.SESSION_TTL, 21600));
  return token;
}

function requireSession_(token, emailHint) {
  if (token) {
    const v = CacheService.getScriptCache().get('S_' + token);
    if (v) {
      const i = v.indexOf('|');
      if (i >= 0) {
        const email = v.slice(0, i);
        const emp = findEmployee_(email);
        if (emp && !checkBlocked_(emp) && emp.storedPass) {
          return { email: email, emp: emp, role: roleOf_(email, emp.role) };
        }
      }
    }
  }
  // Dự phòng: Xác thực nhân sự hợp lệ trực tiếp từ Sheet khi token hết hạn trên Cache
  if (emailHint) {
    const norm = normEmail_(emailHint);
    const emp = findEmployeeFresh_(norm);
    if (emp && !checkBlocked_(emp)) {
      return { email: norm, emp: emp, role: roleOf_(norm, emp.role) };
    }
  }
  return null;
}

function requireAdmin_(token) {
  const s = requireSession_(token);
  if (!s) return { err: { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' } };
  if (s.role !== 'Admin') return { err: { ok: false, msg: 'Bạn không có quyền thực hiện thao tác này.' } };
  return { s: s };
}

/* ===================== Các API Quản trị & Nghiệp vụ (Bypass, Clear Cls, MyBAE, Phân Công Tay, SpamPool, Reset MAC) ===================== */
/* (Giữ nguyên toàn bộ các hàm getBypassSheet_, getClearSheet_, getMyBaeSheet_, getManualSheet_, getSpamSheet_, getResetMacSheet_,
   submitRequest_, submitMyBae_, submitManualBatch_, submitSpam_, submitResetMac_, requestStatus_, spamStatus_, resetMacStatus_
   như trong file gốc của bạn) */

function getBypassSheet_() {
  const ss = SpreadsheetApp.openById(BYPASS.SHEET_ID);
  const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === BYPASS.GID; })[0];
  if (!sh) throw new Error('Không tìm thấy tab Bypass (gid=' + BYPASS.GID + ')');
  return sh;
}

function getClearSheet_() {
  const ss = SpreadsheetApp.openById(CLEARCLS.SHEET_ID);
  const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === CLEARCLS.GID; })[0];
  if (!sh) throw new Error('Không tìm thấy tab Clear Cls (gid=' + CLEARCLS.GID + ')');
  return sh;
}

function getMyBaeSheet_() {
  const ss = SpreadsheetApp.openById(MYBAE.SHEET_ID);
  const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === MYBAE.GID; })[0];
  if (!sh) throw new Error('Không tìm thấy tab Bypass MyBAE (gid=' + MYBAE.GID + ')');
  return sh;
}

function getManualSheet_() {
  const ss = SpreadsheetApp.openById(MANUAL.SHEET_ID);
  const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === MANUAL.GID; })[0];
  if (!sh) throw new Error('Không tìm thấy tab Phân Công Tay (gid=' + MANUAL.GID + ')');
  return sh;
}

function apiBypassSubmit(token, shd, cause2, emailHint) { return submitRequest_('bypass', token, shd, cause2, emailHint); }
function apiClearSubmit(token, shd, cause1, emailHint) { return submitRequest_('clear', token, shd, cause1, emailHint); }
function apiMyBaeSubmit(token, shd, cause1, image, emailHint) { return submitMyBae_(token, shd, cause1, image, emailHint); }
function apiManualSubmit(token, items, emailHint) { return submitManualBatch_(token, items, emailHint); }

function getManualTree_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('MANUAL_TREE_ACTIVE');
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }

  const sh = getDataSheet_();
  const H = CONFIG.HEADER_ROW;
  const n = sh.getLastRow() - H;
  const map = {};
  if (n > 0) {
    const width = Math.max(MANUAL.COL_PARTNER, MANUAL.COL_BLOCK, MANUAL.COL_STAFF, MANUAL.COL_STATUS);
    const vals = sh.getRange(H + 1, 1, n, width).getDisplayValues();
    vals.forEach(function (r) {
      if (String(r[MANUAL.COL_STATUS - 1]).normalize('NFC').trim().toLowerCase() !== MANUAL.STATUS_ACTIVE) return;
      const p = String(r[MANUAL.COL_PARTNER - 1]).normalize('NFC').trim();
      const b = String(r[MANUAL.COL_BLOCK - 1]).normalize('NFC').trim();
      const s = String(r[MANUAL.COL_STAFF - 1]).normalize('NFC').trim();
      if (!p || !b || !s) return;
      map[p] = map[p] || {};
      map[p][b] = map[p][b] || {};
      map[p][b][s] = true;
    });
  }
  const tree = Object.keys(map).sort().map(function (p) {
    return {
      name: p,
      blocks: Object.keys(map[p]).sort().map(function (b) {
        return { name: b, staff: Object.keys(map[p][b]).sort() };
      })
    };
  });
  try { cache.put('MANUAL_TREE_ACTIVE', JSON.stringify(tree), 300); } catch (e) {}
  return tree;
}

function apiManualOptions(token) {
  try {
    if (!sessionEmailFast_(token)) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    const staff = [];
    getManualTree_().forEach(function (p) {
      p.blocks.forEach(function (b) {
        b.staff.forEach(function (s) { staff.push([s, p.name, b.name]); });
      });
    });
    staff.sort(function (a, b) { return a[0].localeCompare(b[0], 'vi'); });
    return { ok: true, types: MANUAL.TYPE_OPTIONS, staff: staff };
  } catch (e) {
    return serverError_(e);
  }
}

function validateManual_(d, tree) {
  d = d || {};
  tree = tree || getManualTree_();
  const type = String(d.type || '').trim();
  const partner = String(d.partner || '').normalize('NFC').trim();
  const block = String(d.block || '').normalize('NFC').trim();
  const staff = String(d.staff || '').normalize('NFC').trim();
  if (MANUAL.TYPE_OPTIONS.indexOf(type) < 0) return { err: { ok: false, msg: 'Loại tác vụ không hợp lệ.' } };
  const p = tree.filter(function (x) { return x.name === partner; })[0];
  if (!p) return { err: { ok: false, msg: 'Đối tác đến không hợp lệ.' } };
  const b = p.blocks.filter(function (x) { return x.name === block; })[0];
  if (!b) return { err: { ok: false, msg: 'Block đến không thuộc đối tác đã chọn.' } };
  if (b.staff.indexOf(staff) < 0) return { err: { ok: false, msg: 'Nhân viên đến không thuộc block đã chọn.' } };
  return { val: { type: type, partner: partner, block: block, staff: staff } };
}

function submitManualBatch_(token, items, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    const email = s.email;
    const emp = s.emp;
    if (!emp.profile.code) return { ok: false, msg: 'Tài khoản chưa có Mã NV trong danh sách.' };
    if (!emp.profile.inside) return { ok: false, msg: 'Tài khoản chưa có Inside Account trong danh sách.' };
    if (!Array.isArray(items) || !items.length) return { ok: false, msg: 'Chưa có hợp đồng nào để gửi.' };
    if (items.length > MANUAL.MAX_BATCH) return { ok: false, msg: 'Tối đa ' + MANUAL.MAX_BATCH + ' hợp đồng mỗi lần gửi.' };

    const tree = getManualTree_();
    const results = [];
    const good = [];
    const seen = {};
    items.forEach(function (it, idx) {
      it = it || {};
      const shd = String(it.shd || '').trim().toUpperCase();
      const res = { shd: shd, ok: false };
      results[idx] = res;
      if (!/^[A-Z0-9][A-Z0-9._\-\/]{3,29}$/.test(shd)) { res.msg = 'SHD không hợp lệ.'; return; }
      const v = validateManual_(it, tree);
      if (v.err) { res.msg = v.err.msg; return; }
      res.type = v.val.type;
      const key = shd + '|' + v.val.type;
      if (seen[key]) { res.msg = 'Trùng SHD + Loại tác vụ trong cùng lần gửi.'; return; }
      seen[key] = true;
      good.push({ idx: idx, shd: shd, v: v.val });
    });
    if (!good.length) return { ok: true, results: results, saved: 0 };

    lock.waitLock(20000);
    locked = true;

    const sh = getManualSheet_();
    const lastCol = sh.getLastColumn();
    const headers = sh.getRange(MANUAL.HEADER_ROW, 1, 1, lastCol).getValues()[0].map(normHeader_);
    const names = ['ID', 'Tác Vụ', 'Email', 'MSNV', 'Account Inside', 'SHD', 'Loại Tác Vụ', 'Đối tác đến', 'Block Đến', 'Nhân Viên Đến', 'Ngày Cập Nhật', 'Thao Tác'];
    const c = {};
    names.forEach(function (n) {
      const i = headers.indexOf(normHeader_(n));
      if (i < 0) throw new Error('Sheet thiếu cột "' + n + '"');
      c[n] = i;
    });

    const H = MANUAL.HEADER_ROW;
    const n = sh.getLastRow() - H;
    let maxId = 0;
    let lastDataRow = H;
    const hist = {};
    if (n > 0) {
      const col = function (name) { return sh.getRange(H + 1, c[name] + 1, n, 1); };
      const ids = col('ID').getValues();
      const shds = col('SHD').getDisplayValues();
      const types = col('Loại Tác Vụ').getDisplayValues();
      const staffs = col('Nhân Viên Đến').getDisplayValues();
      const dates = col('Ngày Cập Nhật').getValues();
      const sts = col('Thao Tác').getDisplayValues();
      const mails = col('Email').getDisplayValues();
      const want = {};
      good.forEach(function (g) { want[g.shd] = true; });
      for (let i = 0; i < n; i++) {
        const v = parseInt(ids[i][0], 10);
        if (!isNaN(v) && v > maxId) maxId = v;
        if (ids[i][0] !== '') lastDataRow = H + 1 + i;
        const shd = String(shds[i][0]).normalize('NFC').trim().toUpperCase();
        if (!want[shd]) continue;
        (hist[shd] = hist[shd] || []).push({
          type: String(types[i][0]).normalize('NFC').trim().toUpperCase(),
          staff: String(staffs[i][0]).normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase(),
          ms: toTime_(dates[i][0]),
          pending: isPendingStatus_(sts[i][0]),
          id: String(ids[i][0]),
          email: normEmail_(mails[i][0])
        });
      }
    }

    const limitMs = MANUAL.LIMIT_HOURS * 3600 * 1000;
    const nowMs = Date.now();
    const fmt = function (ms) { return Utilities.formatDate(new Date(ms), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy HH:mm'); };
    const accepted = [];
    good.forEach(function (g) {
      const res = results[g.idx];
      const myType = g.v.type.toUpperCase();
      const myStaff = String(g.v.staff).normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
      const rel = (hist[g.shd] || []).filter(function (h) { return !h.type || h.type === myType; });

      const pend = rel.filter(function (h) { return h.pending; })[0];
      if (pend) {
        if (pend.email === email) { res.ok = true; res.resumed = true; res.id = pend.id; return; }
        res.msg = 'SHD ' + g.shd + ' (' + g.v.type + ') đã được gửi và đang chờ xử lý.';
        return;
      }
      let lastMs = 0;
      rel.forEach(function (h) {
        if (h.ms && nowMs - h.ms < limitMs && h.staff !== myStaff && h.ms > lastMs) lastMs = h.ms;
      });
      if (lastMs) {
        res.blocked = true;
        res.msg = 'Đã PTC ' + g.v.type + ' lúc ' + fmt(lastMs) + ' cho nhân sự khác. Mỗi hợp đồng chỉ PTC 1 lần/' + MANUAL.LIMIT_HOURS +
          'H cho mỗi loại tác vụ (trừ khi PTC lại cho cùng nhân sự đến), gửi lại sau ' + fmt(lastMs + limitMs) + ' hoặc liên hệ đội trưởng.';
        return;
      }
      accepted.push(g);
    });

    if (accepted.length) {
      const k = accepted.length;
      const newRow = lastDataRow + 1;
      const needMax = newRow + k - 1;
      if (needMax > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), needMax - sh.getMaxRows());
      const now = new Date();
      const TEXT_COLS = ['MSNV', 'SHD', 'Account Inside', 'Đối tác đến', 'Block Đến', 'Nhân Viên Đến'];
      const valOf = function (name, g, i) {
        switch (name) {
          case 'ID': return maxId + 1 + i;
          case 'Tác Vụ': return MANUAL.TASK;
          case 'Email': return email;
          case 'MSNV': return emp.profile.code;
          case 'Account Inside': return emp.profile.inside;
          case 'SHD': return g.shd;
          case 'Loại Tác Vụ': return g.v.type;
          case 'Đối tác đến': return g.v.partner;
          case 'Block Đến': return g.v.block;
          case 'Nhân Viên Đến': return g.v.staff;
          case 'Ngày Cập Nhật': return now;
          case 'Thao Tác': return MANUAL.STATUS_NEW;
        }
        return '';
      };
      names.forEach(function (nm) {
        const rg = sh.getRange(newRow, c[nm] + 1, k, 1);
        if (TEXT_COLS.indexOf(nm) >= 0) rg.setNumberFormat('@');
        if (nm === 'Ngày Cập Nhật') rg.setNumberFormat(BYPASS.DATE_FMT);
        rg.setValues(accepted.map(function (g, i) { return [valOf(nm, g, i)]; }));
      });
      SpreadsheetApp.flush();
      accepted.forEach(function (g, i) {
        const res = results[g.idx];
        res.ok = true;
        res.id = String(maxId + 1 + i);
      });
    }
    return { ok: true, results: results, saved: accepted.length };
  } catch (e) {
    console.error(e);
    return { ok: false, msg: 'Lỗi hệ thống: ' + (e && e.message ? e.message : e) };
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function submitRequest_(kind, token, shd, cause, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    const email = s.email;
    const emp = s.emp;
    const isClear = kind === 'clear';
    if (!emp.profile.code) return { ok: false, msg: 'Tài khoản chưa có Mã NV trong danh sách.' };
    if (!emp.profile.inside) return { ok: false, msg: 'Tài khoản chưa có Inside Account trong danh sách.' };

    shd = String(shd || '').trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._\-\/]{3,29}$/.test(shd)) return { ok: false, msg: 'SHD không hợp lệ.' };

    const cfg = isClear ? CLEARCLS : BYPASS;
    cause = String(cause || '').trim();
    if (isClear) {
      if (CLEARCLS.CAUSE1_OPTIONS.indexOf(cause) < 0) return { ok: false, msg: 'Nguyên nhân 1 không hợp lệ.' };
    } else {
      if (BYPASS.CAUSE2_OPTIONS.indexOf(cause) < 0) return { ok: false, msg: 'Nguyên nhân 2 không hợp lệ.' };
    }

    lock.waitLock(20000);
    locked = true;

    const sh = isClear ? getClearSheet_() : getBypassSheet_();
    const lastCol = sh.getLastColumn();
    const headers = sh.getRange(cfg.HEADER_ROW, 1, 1, lastCol).getValues()[0].map(normHeader_);
    const names = isClear
      ? ['ID', 'Tác Vụ', 'Email', 'MSNV', 'Account Inside', 'SHD', 'Nguyên Nhân 1', 'Ngày Cập Nhật', 'Thao Tác', 'Kết quả']
      : ['ID', 'Tác Vụ', 'Email', 'MSNV', 'Account Inside', 'SHD', 'Nguyên Nhân 1', 'Nguyên Nhân 2', 'Ngày Cập Nhật', 'Thao Tác'];
    const c = {};
    names.forEach(function (n) {
      const i = headers.indexOf(normHeader_(n));
      if (i < 0) throw new Error('Sheet thiếu cột "' + n + '"');
      c[n] = i;
    });
    const cResult = isClear ? c['Kết quả'] : -1;

    const H = cfg.HEADER_ROW;
    const lastRow = sh.getLastRow();
    let maxId = 0;
    let lastDataRow = H;
    if (lastRow > H) {
      const n = lastRow - H;
      const first = H + 1;
      const ids = sh.getRange(first, c['ID'] + 1, n, 1).getValues();
      for (let i = 0; i < n; i++) {
        const v = parseInt(ids[i][0], 10);
        if (!isNaN(v) && v > maxId) maxId = v;
        if (ids[i][0] !== '') lastDataRow = first + i;
      }
      const hits = sh.getRange(first, c['SHD'] + 1, n, 1).createTextFinder(shd).matchEntireCell(true).findAll();
      for (let k = 0; k < hits.length && k < 20; k++) {
        const rv = sh.getRange(hits[k].getRow(), 1, 1, lastCol).getDisplayValues()[0];
        if (isPendingStatus_(isClear ? rv[c['Kết quả']] : rv[c['Thao Tác']])) {
          if (normEmail_(rv[c['Email']]) === email) {
            return { ok: true, resumed: true, id: String(rv[c['ID']]), shd: shd };
          }
          return { ok: false, msg: 'SHD ' + shd + ' đã được gửi và đang chờ xử lý.' };
        }
      }
    }

    const newId = maxId + 1;
    const newRow = lastDataRow + 1;
    if (newRow > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), newRow - sh.getMaxRows());

    const vals = {
      'ID': newId,
      'Tác Vụ': cfg.TASK,
      'Email': email,
      'MSNV': emp.profile.code,
      'Account Inside': emp.profile.inside,
      'SHD': shd,
      'Ngày Cập Nhật': new Date(),
      'Thao Tác': cfg.STATUS_NEW
    };
    vals['Nguyên Nhân 1'] = isClear ? cause : BYPASS.CAUSE1;
    if (!isClear) vals['Nguyên Nhân 2'] = cause;

    const TEXT_COLS = ['MSNV', 'SHD', 'Account Inside'];
    Object.keys(vals).forEach(function (n) {
      const cell = sh.getRange(newRow, c[n] + 1);
      if (TEXT_COLS.indexOf(n) >= 0) cell.setNumberFormat('@');
      if (n === 'Ngày Cập Nhật') cell.setNumberFormat(BYPASS.DATE_FMT);
      cell.setValue(vals[n]);
    });
    if (cResult >= 0) sh.getRange(newRow, cResult + 1).setValue(CLEARCLS.RESULT_NEW);
    SpreadsheetApp.flush();

    return { ok: true, id: newId, shd: shd };
  } catch (e) {
    console.error(e);
    return { ok: false, msg: 'Lỗi hệ thống: ' + (e && e.message ? e.message : e) };
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function submitMyBae_(token, shd, cause1, image, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    const email = s.email;
    const emp = s.emp;
    if (!emp.profile.code) return { ok: false, msg: 'Tài khoản chưa có Mã NV trong danh sách.' };
    if (!emp.profile.inside) return { ok: false, msg: 'Tài khoản chưa có Inside Account trong danh sách.' };

    shd = String(shd || '').trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._\-\/]{3,29}$/.test(shd)) return { ok: false, msg: 'SHD không hợp lệ.' };
    cause1 = String(cause1 || '').trim();
    if (MYBAE.CAUSE1_OPTIONS.indexOf(cause1) < 0) return { ok: false, msg: 'Nguyên nhân 1 không hợp lệ.' };
    image = String(image || '');
    if (!/^data:image\/(jpeg|png);base64,[A-Za-z0-9+\/=]+$/.test(image)) return { ok: false, msg: 'Vui lòng đính kèm hình ảnh hợp lệ.' };
    if (image.length > MYBAE.MAX_IMG_CHARS) return { ok: false, msg: 'Hình ảnh quá lớn, vui lòng chọn ảnh nhỏ hơn.' };

    lock.waitLock(20000);
    locked = true;

    const sh = getMyBaeSheet_();
    const lastCol = sh.getLastColumn();
    const headers = sh.getRange(MYBAE.HEADER_ROW, 1, 1, lastCol).getValues()[0].map(normHeader_);
    const names = ['ID', 'Tác Vụ', 'Email', 'MSNV', 'Account Inside', 'SHD', 'Nguyên Nhân 1', 'Hình ảnh', 'Ngày Cập Nhật', 'Kết Quả', 'Thao Tác'];
    const c = {};
    names.forEach(function (n) {
      const i = headers.indexOf(normHeader_(n));
      if (i < 0) throw new Error('Sheet thiếu cột "' + n + '"');
      c[n] = i;
    });

    const H = MYBAE.HEADER_ROW;
    const lastRow = sh.getLastRow();
    let maxId = 0;
    let lastDataRow = H;
    if (lastRow > H) {
      const n = lastRow - H;
      const first = H + 1;
      const ids = sh.getRange(first, c['ID'] + 1, n, 1).getValues();
      for (let i = 0; i < n; i++) {
        const v = parseInt(ids[i][0], 10);
        if (!isNaN(v) && v > maxId) maxId = v;
        if (ids[i][0] !== '') lastDataRow = first + i;
      }
      const hits = sh.getRange(first, c['SHD'] + 1, n, 1).createTextFinder(shd).matchEntireCell(true).findAll();
      for (let k = 0; k < hits.length && k < 20; k++) {
        const rv = sh.getRange(hits[k].getRow(), 1, 1, lastCol).getDisplayValues()[0];
        if (isPendingStatus_(rv[c['Kết Quả']])) {
          if (normEmail_(rv[c['Email']]) === email) {
            return { ok: true, resumed: true, id: String(rv[c['ID']]), shd: shd };
          }
          return { ok: false, msg: 'SHD ' + shd + ' đã được gửi và đang chờ xử lý.' };
        }
      }
    }

    const newId = maxId + 1;
    const newRow = lastDataRow + 1;
    if (newRow > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), newRow - sh.getMaxRows());

    const vals = {
      'ID': newId,
      'Tác Vụ': MYBAE.TASK,
      'Email': email,
      'MSNV': emp.profile.code,
      'Account Inside': emp.profile.inside,
      'SHD': shd,
      'Nguyên Nhân 1': cause1,
      'Ngày Cập Nhật': new Date(),
      'Kết Quả': MYBAE.RESULT_NEW,
      'Thao Tác': MYBAE.STATUS_NEW
    };
    const TEXT_COLS = ['MSNV', 'SHD', 'Account Inside'];
    Object.keys(vals).forEach(function (n) {
      const cell = sh.getRange(newRow, c[n] + 1);
      if (TEXT_COLS.indexOf(n) >= 0) cell.setNumberFormat('@');
      if (n === 'Ngày Cập Nhật') cell.setNumberFormat(BYPASS.DATE_FMT);
      cell.setValue(vals[n]);
    });

    const img = SpreadsheetApp.newCellImage().setSourceUrl(image).setAltTextTitle('SHD ' + shd).build();
    sh.getRange(newRow, c['Hình ảnh'] + 1).setValue(img);
    sh.setRowHeight(newRow, MYBAE.ROW_HEIGHT);
    SpreadsheetApp.flush();

    return { ok: true, id: newId, shd: shd };
  } catch (e) {
    console.error(e);
    return { ok: false, msg: 'Lỗi hệ thống: ' + (e && e.message ? e.message : e) };
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function toTime_(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? 0 : v.getTime();
  const s = String(v || '').trim();
  if (!s) return 0;
  try { return Utilities.parseDate(s, 'Asia/Ho_Chi_Minh', BYPASS.DATE_FMT).getTime(); } catch (e) {}
  const d = new Date(s);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

function isPendingStatus_(s) {
  const v = normHeader_(s);
  return v === '' || BYPASS.PENDING_VALUES.indexOf(v) >= 0;
}

function sessionEmailFast_(token, emailHint) {
  if (token) {
    const v = CacheService.getScriptCache().get('S_' + token);
    if (v) {
      const i = v.indexOf('|');
      if (i >= 0) return v.slice(0, i);
    }
  }
  if (emailHint) return normEmail_(emailHint);
  return null;
}

function apiBypassStatus(token, id, emailHint) { return requestStatus_('bypass', token, id, emailHint); }
function apiClearStatus(token, id, emailHint) { return requestStatus_('clear', token, id, emailHint); }
function apiMyBaeStatus(token, id, emailHint) { return requestStatus_('mybae', token, id, emailHint); }
function apiManualStatus(token, id, emailHint) { return requestStatus_('manual', token, id, emailHint); }

function apiManualStatusMany(token, ids, emailHint) {
  try {
    const email = sessionEmailFast_(token, emailHint);
    if (!email) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    if (!Array.isArray(ids) || !ids.length || ids.length > MANUAL.MAX_BATCH) return { ok: false, msg: 'Danh sách mã yêu cầu không hợp lệ.' };
    const want = {};
    ids.forEach(function (id) { id = String(id || '').trim(); if (/^\d{1,12}$/.test(id)) want[id] = true; });

    const sh = getManualSheet_();
    const H = MANUAL.HEADER_ROW;
    const headers = sh.getRange(H, 1, 1, sh.getLastColumn()).getValues()[0].map(normHeader_);
    const cId = headers.indexOf(normHeader_('ID'));
    const cMail = headers.indexOf(normHeader_('Email'));
    const cSt = headers.indexOf(normHeader_('Thao Tác'));
    if (cId < 0 || cMail < 0 || cSt < 0) throw new Error('Sheet thiếu cột ID / Email / Thao Tác');

    const lastRow = sh.getLastRow();
    const out = {};
    if (lastRow > H) {
      const start = Math.max(H + 1, lastRow - 1999);
      const cnt = lastRow - start + 1;
      const rd = function (ci) { return sh.getRange(start, ci + 1, cnt, 1).getDisplayValues(); };
      const a = rd(cId), b = rd(cMail), d = rd(cSt);
      for (let i = 0; i < cnt; i++) {
        const id = String(a[i][0]).trim();
        if (!want[id] || normEmail_(b[i][0]) !== email) continue;
        out[id] = { status: String(d[i][0] || '').normalize('NFC').trim(), pending: isPendingStatus_(d[i][0]) };
      }
    }
    return { ok: true, items: out };
  } catch (e) {
    return serverError_(e);
  }
}

function requestStatus_(kind, token, id, emailHint) {
  try {
    const email = sessionEmailFast_(token, emailHint);
    if (!email) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    id = String(id || '').trim();
    if (!/^\d{1,12}$/.test(id)) return { ok: false, notFound: true, msg: 'Mã yêu cầu không hợp lệ.' };

    const isClear = kind === 'clear';
    const isMyBae = kind === 'mybae';
    const isManual = kind === 'manual';
    const isResult = isClear || isMyBae;
    const sh = isClear ? getClearSheet_() : (isMyBae ? getMyBaeSheet_() : (isManual ? getManualSheet_() : getBypassSheet_()));
    const H = (isClear ? CLEARCLS : (isMyBae ? MYBAE : (isManual ? MANUAL : BYPASS))).HEADER_ROW;
    const lastCol = sh.getLastColumn();
    const headers = sh.getRange(H, 1, 1, lastCol).getValues()[0].map(normHeader_);
    const cId = headers.indexOf(normHeader_('ID'));
    const cMail = headers.indexOf(normHeader_('Email'));
    const cSt = headers.indexOf(normHeader_('Thao Tác'));
    const cRes = headers.indexOf(normHeader_('Kết quả'));
    if (cId < 0 || cMail < 0 || cSt < 0) throw new Error('Sheet thiếu cột ID / Email / Thao Tác');
    if (isResult && cRes < 0) throw new Error('Sheet thiếu cột Kết quả');

    const lastRow = sh.getLastRow();
    if (lastRow <= H) return { ok: false, notFound: true, msg: 'Không tìm thấy yêu cầu #' + id + '.' };
    const hits = sh.getRange(H + 1, cId + 1, lastRow - H, 1).createTextFinder(id).matchEntireCell(true).findAll();
    for (let i = 0; i < hits.length && i < 5; i++) {
      const rv = sh.getRange(hits[i].getRow(), 1, 1, lastCol).getDisplayValues()[0];
      if (normEmail_(rv[cMail]) === email) {
        const thaoTac = String(rv[cSt] || '').normalize('NFC').trim();
        if (isResult) {
          const result = String(rv[cRes] || '').normalize('NFC').trim();
          const note = isPendingStatus_(thaoTac) ? '' : thaoTac;
          return { ok: true, status: result, note: note, pending: isPendingStatus_(result) };
        }
        return { ok: true, status: thaoTac, note: '', pending: isPendingStatus_(thaoTac) };
      }
    }
    return { ok: false, notFound: true, msg: 'Không tìm thấy yêu cầu #' + id + '.' };
  } catch (e) {
    return serverError_(e);
  }
}

/* ===================== SpamPool Ưu Tiên ===================== */

function getSpamSheet_() {
  const ss = SpreadsheetApp.openById(SPAMPOOL.SHEET_ID);
  const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === SPAMPOOL.GID; })[0];
  if (!sh) throw new Error('Không tìm thấy tab Spampool (gid=' + SPAMPOOL.GID + ')');
  return sh;
}

function apiSpamSubmit(token, shd, cause, other, emailHint, targetType, taskName, targetGid) {
  return submitSpam_(token, shd, cause, other, emailHint, targetType, taskName, targetGid);
}
function apiSpamStatus(token, id, emailHint) { return spamStatus_(token, id, emailHint); }

function submitSpam_(token, shd, cause, other, emailHint, targetType, taskName, targetGid) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    const email = s.email;
    const emp = s.emp;
    if (!emp.profile.code) return { ok: false, msg: 'Tài khoản chưa có Mã NV trong danh sách.' };
    if (!emp.profile.inside) return { ok: false, msg: 'Tài khoản chưa có Inside Account trong danh sách.' };

    shd = String(shd || '').trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._\-\/]{3,29}$/.test(shd)) return { ok: false, msg: 'SHD không hợp lệ.' };

    // Phân loại Tác Vụ và GID mục tiêu:
    // 1. Pool Ưu Tiên -> GID 2070394876, Tác Vụ: 'Spampool Ưu Tiên'
    // 2. Bypass IPNAT -> GID 1907537423, Tác Vụ: 'Bỏ IP NAT'
    // 3. Deactive IP 0.0.0.0 -> GID 2070394876, Tác Vụ: 'Deactive IP 0.0.0.0'
    let effectiveGid = SPAMPOOL.GID; // 2070394876
    let effectiveTask = SPAMPOOL.TASK; // 'Spampool Ưu Tiên'

    const t = String(targetType || taskName || '').trim();
    if (t === 'BYPASS_IPNAT' || t === 'Bỏ IP NAT' || t === 'Bypass IPNAT' || Number(targetGid) === 1907537423) {
      effectiveGid = SPAMPOOL.GID_BYPASS_NAT; // 1907537423
      effectiveTask = SPAMPOOL.TASK_BYPASS_NAT; // 'Bỏ IP NAT'
    } else if (t === 'DEACTIVE_IP' || t === 'Deactive IP 0.0.0.0') {
      effectiveGid = SPAMPOOL.GID; // 2070394876
      effectiveTask = SPAMPOOL.TASK_DEACTIVE_IP; // 'Deactive IP 0.0.0.0'
    } else {
      effectiveGid = SPAMPOOL.GID; // 2070394876
      effectiveTask = SPAMPOOL.TASK; // 'Spampool Ưu Tiên'
    }

    cause = String(cause || '').trim();
    let cause1;
    if (cause === SPAMPOOL.CAUSE_OTHER || cause === 'Khác' || cause.indexOf('Khác') === 0) {
      other = String(other || cause.replace(/^Khác[:\s]*/i, '') || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!other || other.length < 1) return { ok: false, msg: 'Vui lòng điền nội dung nguyên nhân khác.' };
      if (other.length > SPAMPOOL.OTHER_MAX) return { ok: false, msg: 'Nội dung tối đa ' + SPAMPOOL.OTHER_MAX + ' ký tự.' };
      // Kiểm tra không dấu
      if (/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/.test(other)) {
        return { ok: false, msg: 'Nguyên nhân khác phải nhập KHÔNG DẤU theo quy định!' };
      }
      cause1 = other;
    } else {
      cause1 = cause;
    }

    lock.waitLock(20000);
    locked = true;

    const ss = SpreadsheetApp.openById(SPAMPOOL.SHEET_ID);
    const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === effectiveGid; })[0];
    if (!sh) throw new Error('Không tìm thấy tab dữ liệu với GID=' + effectiveGid);

    const lastCol = sh.getLastColumn();
    const headers = sh.getRange(SPAMPOOL.HEADER_ROW, 1, 1, lastCol).getValues()[0].map(normHeader_);
    const names = ['ID', 'Tác Vụ', 'Email', 'MSNV', 'Account Inside', 'SHD', 'Nguyên Nhân 1', 'Ngày Cập Nhật', 'Kết Quả', 'Thao Tác'];
    const c = {};
    names.forEach(function (n) {
      const i = headers.indexOf(normHeader_(n));
      if (i < 0) throw new Error('Sheet (GID=' + effectiveGid + ') thiếu cột "' + n + '"');
      c[n] = i;
    });

    const H = SPAMPOOL.HEADER_ROW;
    const lastRow = sh.getLastRow();
    let maxId = 0;
    let lastDataRow = H;
    if (lastRow > H) {
      const n = lastRow - H;
      const first = H + 1;
      const ids = sh.getRange(first, c['ID'] + 1, n, 1).getValues();
      for (let i = 0; i < n; i++) {
        const v = parseInt(ids[i][0], 10);
        if (!isNaN(v) && v > maxId) maxId = v;
        if (ids[i][0] !== '') lastDataRow = first + i;
      }
      const hits = sh.getRange(first, c['SHD'] + 1, n, 1).createTextFinder(shd).matchEntireCell(true).findAll();
      for (let k = 0; k < hits.length && k < 20; k++) {
        const rv = sh.getRange(hits[k].getRow(), 1, 1, lastCol).getDisplayValues()[0];
        if (isPendingStatus_(rv[c['Kết Quả']])) {
          if (normEmail_(rv[c['Email']]) === email) {
            return { ok: true, resumed: true, id: String(rv[c['ID']]), shd: shd, task: effectiveTask };
          }
          return { ok: false, msg: 'SHD ' + shd + ' đã được gửi và đang chờ xử lý.' };
        }
      }
    }

    const newId = maxId + 1;
    const newRow = lastDataRow + 1;
    if (newRow > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), newRow - sh.getMaxRows());

    const vals = {
      'ID': newId,
      'Tác Vụ': effectiveTask,
      'Email': email,
      'MSNV': emp.profile.code,
      'Account Inside': emp.profile.inside,
      'SHD': shd,
      'Nguyên Nhân 1': cause1,
      'Ngày Cập Nhật': new Date(),
      'Kết Quả': 'Chưa cập nhật',
      'Thao Tác': 'Chưa cập nhật'
    };
    const TEXT_COLS = ['MSNV', 'SHD', 'Account Inside', 'Nguyên Nhân 1'];
    Object.keys(vals).forEach(function (n) {
      const cell = sh.getRange(newRow, c[n] + 1);
      if (TEXT_COLS.indexOf(n) >= 0) cell.setNumberFormat('@');
      if (n === 'Ngày Cập Nhật') cell.setNumberFormat(BYPASS.DATE_FMT);
      cell.setValue(vals[n]);
    });
    SpreadsheetApp.flush();

    return { ok: true, id: newId, shd: shd, task: effectiveTask };
  } catch (e) {
    console.error(e);
    return { ok: false, msg: 'Lỗi hệ thống: ' + (e && e.message ? e.message : e) };
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function spamStatus_(token, id, emailHint) {
  try {
    const email = sessionEmailFast_(token, emailHint);
    if (!email) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    id = String(id || '').trim();
    if (!/^\d{1,12}$/.test(id)) return { ok: false, notFound: true, msg: 'Mã yêu cầu không hợp lệ.' };

    const ss = SpreadsheetApp.openById(SPAMPOOL.SHEET_ID);
    const gids = [SPAMPOOL.GID, SPAMPOOL.GID_BYPASS_NAT];

    for (let g = 0; g < gids.length; g++) {
      const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === gids[g]; })[0];
      if (!sh) continue;

      const H = SPAMPOOL.HEADER_ROW;
      const lastCol = sh.getLastColumn();
      const headers = sh.getRange(H, 1, 1, lastCol).getValues()[0].map(normHeader_);
      const cId = headers.indexOf(normHeader_('ID'));
      const cMail = headers.indexOf(normHeader_('Email'));
      const cSt = headers.indexOf(normHeader_('Thao Tác'));
      const cRes = headers.indexOf(normHeader_('Kết Quả'));
      if (cId < 0 || cMail < 0 || cSt < 0 || cRes < 0) continue;

      const lastRow = sh.getLastRow();
      if (lastRow <= H) continue;

      const hits = sh.getRange(H + 1, cId + 1, lastRow - H, 1).createTextFinder(id).matchEntireCell(true).findAll();
      for (let i = 0; i < hits.length && i < 5; i++) {
        const rv = sh.getRange(hits[i].getRow(), 1, 1, lastCol).getDisplayValues()[0];
        if (normEmail_(rv[cMail]) === email) {
          const thaoTac = String(rv[cSt] || '').normalize('NFC').trim();
          const result = String(rv[cRes] || '').normalize('NFC').trim();
          return { ok: true, status: result, note: isPendingStatus_(thaoTac) ? '' : thaoTac, pending: isPendingStatus_(result) };
        }
      }
    }
    return { ok: false, notFound: true, msg: 'Không tìm thấy yêu cầu #' + id + '.' };
  } catch (e) {
    return serverError_(e);
  }
}

/* ===================== Reset MAC ===================== */

function getResetMacSheet_() {
  const ss = SpreadsheetApp.openById(RESETMAC.SHEET_ID);
  const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === RESETMAC.GID; })[0];
  if (!sh) throw new Error('Không tìm thấy tab Reset MAC (gid=' + RESETMAC.GID + ')');
  return sh;
}

function apiResetMacSubmit(token, shd, emailHint) { return submitResetMac_(token, shd, emailHint); }
function apiResetMacStatus(token, id, emailHint) { return resetMacStatus_(token, id, emailHint); }

function resetMacCols_(sh) {
  const headers = sh.getRange(RESETMAC.HEADER_ROW, 1, 1, sh.getLastColumn()).getValues()[0].map(normHeader_);
  const c = {};
  ['Ho va Ten', 'Mail', 'SHD', 'Ket Qua', 'Ngay Cap Nhat'].forEach(function (n) {
    const i = headers.indexOf(normHeader_(n));
    if (i < 0) throw new Error('Sheet Reset MAC thiếu cột "' + n + '"');
    c[n] = i;
  });
  return c;
}

function submitResetMac_(token, shd, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    const email = s.email;
    const name = s.emp.profile.name;
    if (!name) return { ok: false, msg: 'Tài khoản chưa có Họ tên trong danh sách.' };

    shd = String(shd || '').trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._\-\/]{3,29}$/.test(shd)) return { ok: false, msg: 'SHD không hợp lệ.' };

    lock.waitLock(20000);
    locked = true;

    const sh = getResetMacSheet_();
    const c = resetMacCols_(sh);
    const H = RESETMAC.HEADER_ROW;
    const lastRow = sh.getLastRow();

    let lastDataRow = H;
    if (lastRow > H) {
      const n = lastRow - H;
      const first = H + 1;
      const mails = sh.getRange(first, c['Mail'] + 1, n, 1).getValues();
      for (let i = n - 1; i >= 0; i--) {
        if (String(mails[i][0]).trim() !== '') { lastDataRow = first + i; break; }
      }
      const hits = sh.getRange(first, c['SHD'] + 1, n, 1).createTextFinder(shd).matchEntireCell(true).findAll();
      const lastCol = sh.getLastColumn();
      for (let k = 0; k < hits.length && k < 20; k++) {
        const row = hits[k].getRow();
        const rv = sh.getRange(row, 1, 1, lastCol).getDisplayValues()[0];
        if (isPendingStatus_(rv[c['Ket Qua']])) {
          if (normEmail_(rv[c['Mail']]) === email) return { ok: true, resumed: true, id: String(row), shd: shd };
          return { ok: false, msg: 'SHD ' + shd + ' đã được gửi và đang chờ xử lý.' };
        }
      }
    }

    const newRow = lastDataRow + 1;
    if (newRow > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), newRow - sh.getMaxRows());

    const put = function (col, val, text) {
      const cell = sh.getRange(newRow, c[col] + 1);
      if (text) cell.setNumberFormat('@');
      cell.setValue(val);
    };
    put('Ho va Ten', name, true);
    put('Mail', email, true);
    put('SHD', shd, true);
    put('Ket Qua', RESETMAC.RESULT_NEW, false);
    const dc = sh.getRange(newRow, c['Ngay Cap Nhat'] + 1);
    dc.setNumberFormat(BYPASS.DATE_FMT);
    dc.setValue(new Date());
    SpreadsheetApp.flush();

    return { ok: true, id: String(newRow), shd: shd };
  } catch (e) {
    console.error(e);
    return { ok: false, msg: 'Lỗi hệ thống: ' + (e && e.message ? e.message : e) };
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function resetMacStatus_(token, id, emailHint) {
  try {
    const email = sessionEmailFast_(token, emailHint);
    if (!email) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    id = String(id || '').trim();
    if (!/^\d{1,9}$/.test(id)) return { ok: false, notFound: true, msg: 'Mã yêu cầu không hợp lệ.' };
    const row = parseInt(id, 10);

    const sh = getResetMacSheet_();
    const c = resetMacCols_(sh);
    if (row <= RESETMAC.HEADER_ROW || row > sh.getLastRow()) return { ok: false, notFound: true, msg: 'Không tìm thấy yêu cầu.' };
    const rv = sh.getRange(row, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
    if (normEmail_(rv[c['Mail']]) !== email) return { ok: false, notFound: true, msg: 'Không tìm thấy yêu cầu.' };

    const result = String(rv[c['Ket Qua']] || '').normalize('NFC').trim();
    return { ok: true, status: result, note: '', pending: isPendingStatus_(result) };
  } catch (e) {
    return serverError_(e);
  }
}

/* ===================== Thu/Cấp Port ===================== */

function getRecallPortSheet_() {
  const ss = SpreadsheetApp.openById(RECALL_PORT.SHEET_ID);
  const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === RECALL_PORT.GID; })[0];
  if (!sh) throw new Error('Không tìm thấy tab Thu/Cấp Port (gid=' + RECALL_PORT.GID + ')');
  return sh;
}

function apiRecallPortSubmit(token, searchBy, shd, tapDiem, port, cause, other, emailHint, taskOpt) {
  return submitRecallPort_(token, searchBy, shd, tapDiem, port, cause, other, emailHint, taskOpt);
}

function apiRecallPortStatus(token, id, emailHint) {
  return recallPortStatus_(token, id, emailHint);
}

function apiGetTapDiemList(token) {
  try {
    const s = requireSession_(token);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn.' };
    const ss = SpreadsheetApp.openById('17QLc9SlfpPPrR-d1R2BkBxA7DmCI5ZCuhmQffP5F6pY');
    const sh = ss.getSheets().filter(function(x) { return x.getSheetId() === 1396352881; })[0];
    if (!sh) return { ok: false, msg: 'Không tìm thấy sheet Tập Điểm' };
    const lastRow = sh.getLastRow();
    if (lastRow <= 1) return { ok: true, items: [] };
    const values = sh.getRange(2, 1, lastRow - 1, 1).getValues().map(function(r) { return String(r[0] || '').trim(); }).filter(Boolean);
    return { ok: true, items: values };
  } catch(e) {
    return serverError_(e);
  }
}

function submitRecallPort_(token, searchBy, shd, tapDiem, port, cause, other, emailHint, taskOpt) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    const email = s.email;
    const emp = s.emp;
    if (!emp.profile.code) return { ok: false, msg: 'Tài khoản chưa có Mã NV trong danh sách.' };
    if (!emp.profile.inside) return { ok: false, msg: 'Tài khoản chưa có Inside Account trong danh sách.' };

    searchBy = String(searchBy || 'SHD').trim().toUpperCase();
    const rawTask = String(taskOpt || '').normalize('NFC').trim();
    const isCapPort = searchBy === 'TAP_DIEM' || normHeader_(rawTask) === normHeader_(RECALL_PORT.TASK_CAP);
    const taskName = isCapPort ? RECALL_PORT.TASK_CAP : RECALL_PORT.TASK;

    const finalShd = String(shd || '').trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._\-\/]{3,29}$/.test(finalShd)) {
      return { ok: false, msg: 'SHD không hợp lệ (từ 4 đến 30 ký tự).' };
    }

    let finalTapDiem = '';
    let finalPort = '';
    if (isCapPort) {
      finalTapDiem = String(tapDiem || '').split(',')[0].trim().toUpperCase();
      if (!finalTapDiem) return { ok: false, msg: 'Vui lòng chọn hoặc nhập Tập Điểm.' };

      const p = parseInt(port, 10);
      if (isNaN(p) || p < 1 || p > 16) {
        return { ok: false, msg: 'Vui lòng chọn Port từ 1 đến 16.' };
      }
      finalPort = String(p);
    }

    const allowedCauses = isCapPort ? RECALL_PORT.CAP_CAUSE_OPTIONS : RECALL_PORT.CAUSE_OPTIONS;
    cause = String(cause || '').normalize('NFC').trim();
    const normCause = cause.replace(/\s*-\s*/g, '- ').replace(/\s+/g, ' ');
    let cause1 = '';
    if (cause === RECALL_PORT.CAUSE_OTHER || cause === 'Khác' || /^Khác(?:\s*:|\s|$)/i.test(cause)) {
      other = String(other || cause.replace(/^Khác[:\s]*/i, '') || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!other || other.length < RECALL_PORT.OTHER_MIN) return { ok: false, msg: 'Vui lòng điền rõ nội dung nguyên nhân khác.' };
      if (other.length > RECALL_PORT.OTHER_MAX) return { ok: false, msg: 'Nội dung tối đa ' + RECALL_PORT.OTHER_MAX + ' ký tự.' };
      cause1 = 'Khác: ' + other;
    } else {
      let matchedCause = '';
      for (let ci = 0; ci < allowedCauses.length; ci++) {
        const opt = allowedCauses[ci];
        if (normHeader_(opt) === normHeader_(cause) || normHeader_(opt) === normHeader_(normCause)) {
          matchedCause = opt;
          break;
        }
      }
      if (!matchedCause) {
        return { ok: false, msg: 'Nguyên nhân không hợp lệ cho tác vụ ' + taskName + '.' };
      }
      cause1 = matchedCause;
    }

    lock.waitLock(20000);
    locked = true;

    const sh = getRecallPortSheet_();
    const lastCol = sh.getLastColumn();
    const headers = sh.getRange(RECALL_PORT.HEADER_ROW, 1, 1, lastCol).getValues()[0].map(normHeader_);
    const names = ['ID', 'Tác Vụ', 'Email', 'MSNV', 'Account Inside', 'SHD', 'Tập Điểm', 'Port', 'Nguyên Nhân 1', 'Ngày Cập Nhật', 'Kết Quả', 'Thao Tác'];
    const c = {};
    names.forEach(function (n) {
      const i = headers.indexOf(normHeader_(n));
      if (i < 0) throw new Error('Sheet Thu/Cấp Port thiếu cột "' + n + '"');
      c[n] = i;
    });

    const H = RECALL_PORT.HEADER_ROW;
    const lastRow = sh.getLastRow();
    let maxId = 0;
    let lastDataRow = H;
    if (lastRow > H) {
      const n = lastRow - H;
      const first = H + 1;
      const ids = sh.getRange(first, c['ID'] + 1, n, 1).getValues();
      for (let i = 0; i < n; i++) {
        const v = parseInt(ids[i][0], 10);
        if (!isNaN(v) && v > maxId) maxId = v;
        if (String(ids[i][0] || '').trim() !== '') lastDataRow = first + i;
      }
    }

    const newId = String(maxId + 1);
    const newRow = lastDataRow + 1;
    if (newRow > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), newRow - sh.getMaxRows());

    const vals = {
      'ID': newId,
      'Tác Vụ': taskName,
      'Email': email,
      'MSNV': emp.profile.code,
      'Account Inside': emp.profile.inside,
      'SHD': finalShd,
      'Tập Điểm': finalTapDiem,
      'Port': finalPort,
      'Nguyên Nhân 1': cause1,
      'Ngày Cập Nhật': new Date(),
      'Kết Quả': RECALL_PORT.RESULT_NEW,
      'Thao Tác': RECALL_PORT.STATUS_NEW
    };
    const TEXT_COLS = ['MSNV', 'SHD', 'Account Inside', 'Tập Điểm', 'Port', 'Nguyên Nhân 1'];
    Object.keys(vals).forEach(function (n) {
      const cell = sh.getRange(newRow, c[n] + 1);
      if (TEXT_COLS.indexOf(n) >= 0) cell.setNumberFormat('@');
      if (n === 'Ngày Cập Nhật') {
        cell.setNumberFormat(BYPASS.DATE_FMT);
        cell.setValue(vals[n]);
      } else {
        cell.setValue(vals[n]);
      }
    });
    SpreadsheetApp.flush();

    const displayShd = isCapPort
      ? (finalShd + ' • ' + finalTapDiem + ' (P.' + finalPort + ')')
      : finalShd;
    return { ok: true, id: newId, shd: displayShd, task: taskName, status: RECALL_PORT.RESULT_NEW };
  } catch (e) {
    console.error(e);
    return { ok: false, msg: 'Lỗi hệ thống: ' + (e && e.message ? e.message : e) };
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function recallPortStatus_(token, id, emailHint) {
  try {
    const email = sessionEmailFast_(token, emailHint);
    if (!email) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    id = String(id || '').trim();
    if (!/^\d{1,12}$/.test(id)) return { ok: false, notFound: true, msg: 'Mã yêu cầu không hợp lệ.' };

    const sh = getRecallPortSheet_();
    const H = RECALL_PORT.HEADER_ROW;
    const lastCol = sh.getLastColumn();
    const headers = sh.getRange(H, 1, 1, lastCol).getValues()[0].map(normHeader_);
    const cId = headers.indexOf(normHeader_('ID'));
    const cMail = headers.indexOf(normHeader_('Email'));
    const cSt = headers.indexOf(normHeader_('Thao Tác'));
    const cRes = headers.indexOf(normHeader_('Kết Quả'));
    if (cId < 0 || cMail < 0 || cSt < 0 || cRes < 0) throw new Error('Sheet thiếu cột ID / Email / Thao Tác / Kết Quả');

    const lastRow = sh.getLastRow();
    if (lastRow <= H) return { ok: false, notFound: true, msg: 'Không tìm thấy yêu cầu #' + id + '.' };
    const hits = sh.getRange(H + 1, cId + 1, lastRow - H, 1).createTextFinder(id).matchEntireCell(true).findAll();
    for (let i = 0; i < hits.length && i < 5; i++) {
      const rv = sh.getRange(hits[i].getRow(), 1, 1, lastCol).getDisplayValues()[0];
      if (normEmail_(rv[cMail]) === email) {
        const thaoTac = String(rv[cSt] || '').normalize('NFC').trim();
        const result = String(rv[cRes] || '').normalize('NFC').trim();
        const effectiveStatus = !isPendingStatus_(result)
          ? result
          : (!isPendingStatus_(thaoTac) ? thaoTac : (result || thaoTac || RECALL_PORT.RESULT_NEW));
        const effectivePending = isPendingStatus_(result) && isPendingStatus_(thaoTac);
        const noteText = (isPendingStatus_(thaoTac) || normHeader_(thaoTac) === normHeader_(effectiveStatus)) ? '' : thaoTac;
        return { ok: true, status: effectiveStatus, note: noteText, pending: effectivePending };
      }
    }
    return { ok: false, notFound: true, msg: 'Không tìm thấy yêu cầu #' + id + '.' };
  } catch (e) {
    return serverError_(e);
  }
}

/* ===================== Băm mật khẩu / chống dò ===================== */

function hash_(salt, password) {
  const pepper = getPepper_();
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pepper + salt + password, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function getPepper_() {
  const props = PropertiesService.getScriptProperties();
  let p = props.getProperty('PEPPER');
  if (!p) { p = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('PEPPER', p); }
  return p;
}

function registerFail_(email) {
  const cache = CacheService.getScriptCache();
  const key = 'F_' + email;
  const n = (parseInt(cache.get(key), 10) || 0) + 1;
  cache.put(key, String(n), CONFIG.LOCK_SEC);
  return Math.max(0, CONFIG.MAX_FAIL - n);
}

function clearFail_(email) {
  CacheService.getScriptCache().remove('F_' + email);
}

function lockMessage_(email) {
  const n = parseInt(CacheService.getScriptCache().get('F_' + email), 10) || 0;
  return n >= CONFIG.MAX_FAIL
    ? 'Nhập sai quá nhiều lần. Vui lòng thử lại sau ' + Math.round(CONFIG.LOCK_SEC / 60) + ' phút.'
    : null;
}

function normEmail_(s) { return String(s || '').trim().toLowerCase(); }
function isEmail_(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s); }

function serverError_(e) {
  console.error(e);
  return { ok: false, msg: 'Lỗi hệ thống, vui lòng thử lại.' };
}


/* ===================== HỆ THỐNG ĐĂNG KÝ LỊCH TRỰC / OFF THEO BLOCK ===================== */

function getLichTrucSheet_() {
  const ss = SpreadsheetApp.openById(LICHTRUC.SHEET_ID);
  const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === LICHTRUC.GID; })[0];
  if (!sh) throw new Error('Không tìm thấy sheet Lịch trực với GID ' + LICHTRUC.GID);
  return sh;
}

function chuanHoaChuoiLT_(s) {
  return String(s || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function soNgayTrongThangLT_(thang, nam) {
  return new Date(Number(nam), Number(thang), 0).getDate();
}

function layMapNhanSuLT_() {
  const sh = getDataSheet_();
  const data = sh.getDataRange().getValues();
  const map = {};
  for (let r = 1; r < data.length; r++) {
    const mailGoc = data[r][CONFIG.COL_EMAIL - 1];
    const mailChuanHoa = normEmail_(mailGoc);
    if (!mailChuanHoa) continue;
    map[mailChuanHoa] = {
      mail: mailGoc,
      msnv: data[r][5],   // F - MSNV
      hoTen: data[r][4],  // E - Họ và tên
      doiTac: String(data[r][2] || '').trim(), // C - Đối tác
      block: String(data[r][3] || '').trim(),  // D - Block
      status: String(data[r][12] || '').trim().toUpperCase() // M - Status
    };
  }
  return map;
}

function timNhanVienTheoMailLT_(email) {
  const map = layMapNhanSuLT_();
  const nv = map[normEmail_(email)];
  if (!nv) return { found: false };
  return {
    found: true,
    mail: nv.mail,
    msnv: nv.msnv,
    hoTen: nv.hoTen,
    doiTac: nv.doiTac,
    block: nv.block,
    status: nv.status
  };
}

function demSoNhanVienTrongBlockLT_(block) {
  const map = layMapNhanSuLT_();
  const blockChuanHoa = chuanHoaChuoiLT_(block);
  let count = 0;
  for (const key in map) {
    const nv = map[key];
    if (chuanHoaChuoiLT_(nv.block) === blockChuanHoa && nv.status === 'ACTIVE') count++;
  }
  return count;
}

function timHoacTaoDongLT_(sheet, nv, thang, nam) {
  const data = sheet.getDataRange().getValues();
  const mailChuanHoa = normEmail_(nv.mail);

  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    const rowMail = normEmail_(row[LICHTRUC.COL_MAIL - 1]);
    const rowThang = Number(row[LICHTRUC.COL_MONTH - 1]);
    const rowNam = Number(row[LICHTRUC.COL_YEAR - 1]);
    if (rowMail === mailChuanHoa && rowThang === Number(thang) && rowNam === Number(nam)) {
      const rowIndex = r + 1;
      sheet.getRange(rowIndex, LICHTRUC.COL_MSNV, 1, 4)
           .setValues([[nv.msnv, nv.hoTen, nv.doiTac, nv.block]]);
      return rowIndex;
    }
  }

  const newRowIndex = sheet.getLastRow() + 1;
  const newRow = new Array(LICHTRUC.COL_YEAR).fill('');
  newRow[LICHTRUC.COL_MAIL - 1]   = nv.mail;
  newRow[LICHTRUC.COL_MSNV - 1]   = nv.msnv;
  newRow[LICHTRUC.COL_HOTEN - 1]  = nv.hoTen;
  newRow[LICHTRUC.COL_DOITAC - 1] = nv.doiTac;
  newRow[LICHTRUC.COL_BLOCK - 1]  = nv.block;
  newRow[LICHTRUC.COL_MONTH - 1]  = thang;
  newRow[LICHTRUC.COL_YEAR - 1]   = nam;
  sheet.getRange(newRowIndex, 1, 1, newRow.length).setValues([newRow]);
  return newRowIndex;
}

function dienMacDinhCA1LT_(sheet, rowIndex, thang, nam) {
  const soNgay = soNgayTrongThangLT_(thang, nam);
  const rowRange = sheet.getRange(rowIndex, LICHTRUC.COL_DAY1, 1, soNgay);
  const values = rowRange.getValues()[0];
  let daThayDoi = false;
  for (let i = 0; i < soNgay; i++) {
    if (!String(values[i] || '').trim()) {
      values[i] = LICHTRUC.VAL_CA1;
      daThayDoi = true;
    }
  }
  if (daThayDoi) {
    rowRange.setValues([values]);
  }
}

function timNguoiDaOffNgayLT_(sheet, nv, thang, nam, day, mapNhanSu) {
  const map = mapNhanSu || layMapNhanSuLT_();
  const data = sheet.getDataRange().getValues();
  const mailChuanHoa = normEmail_(nv.mail);
  const blockChuanHoa = chuanHoaChuoiLT_(nv.block);

  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    const rowMail = normEmail_(row[LICHTRUC.COL_MAIL - 1]);
    if (!rowMail || rowMail === mailChuanHoa) continue;

    const rowThang = Number(row[LICHTRUC.COL_MONTH - 1]);
    const rowNam = Number(row[LICHTRUC.COL_YEAR - 1]);
    if (rowThang !== Number(thang) || rowNam !== Number(nam)) continue;

    const thongTinNv = map[rowMail];
    if (!thongTinNv || thongTinNv.status !== 'ACTIVE') continue;
    const rowBlock = chuanHoaChuoiLT_(thongTinNv.block);

    if (rowBlock === blockChuanHoa) {
      const giaTriNgay = String(row[LICHTRUC.COL_DAY1 - 1 + (Number(day) - 1)] || '').trim().toUpperCase();
      if (giaTriNgay === LICHTRUC.VAL_OFF) {
        return thongTinNv.hoTen || row[LICHTRUC.COL_HOTEN - 1] || row[LICHTRUC.COL_MAIL - 1];
      }
    }
  }
  return null;
}

function getThongTinNhanVien(email) {
  const nv = timNhanVienTheoMailLT_(email);
  if (!nv.found) {
    return { found: false, message: 'Không tìm thấy nhân viên với email này trong danh sách Nhân Sự.' };
  }
  return {
    found: true,
    mail: nv.mail,
    msnv: nv.msnv,
    hoTen: nv.hoTen,
    doiTac: nv.doiTac,
    block: nv.block,
    soLuongNhanSuTrongBlock: demSoNhanVienTrongBlockLT_(nv.block)
  };
}

function getLichTrucBlock(email, thang, nam) {
  const nv = timNhanVienTheoMailLT_(email);
  if (!nv.found) return { found: false, message: 'Không tìm thấy nhân viên.' };

  const map = layMapNhanSuLT_();
  const sheet = getLichTrucSheet_();
  const data = sheet.getDataRange().getValues();
  const blockChuanHoa = chuanHoaChuoiLT_(nv.block);

  const lichBlock = [];
  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    const rowMail = normEmail_(row[LICHTRUC.COL_MAIL - 1]);
    if (!rowMail) continue;

    const rowThang = Number(row[LICHTRUC.COL_MONTH - 1]);
    const rowNam = Number(row[LICHTRUC.COL_YEAR - 1]);
    if (rowThang !== Number(thang) || rowNam !== Number(nam)) continue;

    const thongTinNv = map[rowMail];
    if (!thongTinNv || thongTinNv.status !== 'ACTIVE') continue;
    const rowBlock = chuanHoaChuoiLT_(thongTinNv.block);
    if (rowBlock !== blockChuanHoa) continue;

    const days = {};
    for (let d = 1; d <= LICHTRUC.MAX_DAYS; d++) {
      const v = row[LICHTRUC.COL_DAY1 - 1 + (d - 1)];
      days[d] = v ? String(v).trim().toUpperCase() : '';
    }
    lichBlock.push({
      mail: thongTinNv.mail || row[LICHTRUC.COL_MAIL - 1],
      hoTen: thongTinNv.hoTen || row[LICHTRUC.COL_HOTEN - 1],
      msnv: thongTinNv.msnv || row[LICHTRUC.COL_MSNV - 1],
      isMe: rowMail === normEmail_(email),
      days: days
    });
  }

  return {
    found: true,
    mail: nv.mail,
    msnv: nv.msnv,
    hoTen: nv.hoTen,
    doiTac: nv.doiTac,
    block: nv.block,
    soLuongNhanSuTrongBlock: demSoNhanVienTrongBlockLT_(nv.block),
    lichBlock: lichBlock
  };
}

function kiemTraNgay(email, thang, nam, day) {
  const nv = timNhanVienTheoMailLT_(email);
  if (!nv.found) return { success: false, message: 'Không tìm thấy nhân viên.' };

  const soLuongBlock = demSoNhanVienTrongBlockLT_(nv.block);
  if (soLuongBlock <= 1) {
    return { success: true, coRangBuoc: false, allowO: true };
  }

  const sheet = getLichTrucSheet_();
  const nguoiDaOff = timNguoiDaOffNgayLT_(sheet, nv, thang, nam, day);

  return {
    success: true,
    coRangBuoc: true,
    allowO: !nguoiDaOff,
    nguoiDaOff: nguoiDaOff || null
  };
}

function layDanhSachGoiY() {
  const map = layMapNhanSuLT_();
  const ds = [];
  for (const key in map) {
    const nv = map[key];
    if (nv.status === 'ACTIVE') {
      ds.push({ mail: nv.mail, hoTen: nv.hoTen, block: nv.block });
    }
  }
  return ds;
}

function dangKyNgayOff(email, thang, nam, day, value) {
  value = String(value || '').trim().toUpperCase();
  day = Number(day);
  thang = Number(thang);
  nam = Number(nam);

  if (value !== LICHTRUC.VAL_CA1 && value !== LICHTRUC.VAL_OFF) {
    return { success: false, message: 'Giá trị không hợp lệ. Chỉ chấp nhận CA1 hoặc O.' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const map = layMapNhanSuLT_();
    const nvRaw = map[normEmail_(email)];
    const nv = nvRaw
      ? { found: true, mail: nvRaw.mail, msnv: nvRaw.msnv, hoTen: nvRaw.hoTen,
          doiTac: nvRaw.doiTac, block: nvRaw.block }
      : { found: false };
    if (!nv.found) return { success: false, message: 'Không tìm thấy nhân viên.' };

    const soNgayThucCuaThang = soNgayTrongThangLT_(thang, nam);
    if (!day || day < 1 || day > soNgayThucCuaThang) {
      return { success: false, message: 'Ngày không hợp lệ. Tháng ' + thang + '/' + nam + ' chỉ có ' + soNgayThucCuaThang + ' ngày.' };
    }

    const sheet = getLichTrucSheet_();

    let soLuongBlock = 0;
    const blockChuanHoa = chuanHoaChuoiLT_(nv.block);
    for (const key in map) {
      if (chuanHoaChuoiLT_(map[key].block) === blockChuanHoa && map[key].status === 'ACTIVE') soLuongBlock++;
    }

    if (soLuongBlock > 1) {
      const nguoiDaOff = timNguoiDaOffNgayLT_(sheet, nv, thang, nam, day, map);
      if (nguoiDaOff && value === LICHTRUC.VAL_OFF) {
        return {
          success: false,
          forceCA1: true,
          message: 'Đã có nhân sự "' + nguoiDaOff + '" đăng ký OFF ngày ' + day +
                    '. Ngày này chỉ có thể chọn CA1. Vui lòng liên hệ CBQL để sắp xếp thêm.'
        };
      }
    }

    const rowIndex = timHoacTaoDongLT_(sheet, nv, thang, nam);
    dienMacDinhCA1LT_(sheet, rowIndex, thang, nam);
    sheet.getRange(rowIndex, LICHTRUC.COL_DAY1 + (day - 1)).setValue(value);
    SpreadsheetApp.flush();

    return {
      success: true,
      message: 'Đã lưu thành công: Ngày ' + day + '/' + thang + '/' + nam + ' = ' + value
    };
  } finally {
    lock.releaseLock();
  }
}

/* ===================== Bộ API Quản Lý Giao Diện Lễ Hội / Header Theme ===================== */

function apiGetHeaderTheme() {
  try {
    const props = PropertiesService.getScriptProperties();
    const custom = props.getProperty('HEADER_THEME');
    if (custom) {
      return { ok: true, theme: JSON.parse(custom) };
    }

    const now = new Date();
    const month = now.getMonth() + 1;
    const day = now.getDate();

    let autoTheme = {
      festivalId: 'default',
      festivalName: 'NextSu AI',
      gradientColors: ['#070F26', '#0D235A', '#1E1B5E'],
      backgroundImage: null,
      particleType: 'stars',
      greetingBadge: null
    };

    if (month === 12 && day >= 15 && day <= 26) {
      autoTheme = {
        festivalId: 'noel',
        festivalName: 'Giáng Sinh An Lành',
        gradientColors: ['#064E3B', '#047857', '#0F766E'],
        backgroundImage: null,
        particleType: 'snow',
        greetingBadge: '🎄 Merry Christmas'
      };
    } else if ((month === 12 && day >= 30) || (month === 1 && day <= 5)) {
      autoTheme = {
        festivalId: 'new_year',
        festivalName: 'Chào Năm Mới',
        gradientColors: ['#312E81', '#4F46E5', '#7C3AED'],
        backgroundImage: null,
        particleType: 'confetti',
        greetingBadge: '🎆 Happy New Year'
      };
    } else if ((month === 1 && day >= 15) || (month === 2 && day <= 25)) {
      autoTheme = {
        festivalId: 'tet',
        festivalName: 'Mừng Xuân & Tết Cổ Truyền',
        gradientColors: ['#7F1D1D', '#991B1B', '#D97706'],
        backgroundImage: null,
        particleType: 'apricot',
        greetingBadge: '🧧 Chúc Mừng Năm Mới'
      };
    } else if (month === 9 && day >= 10 && day <= 16) {
      autoTheme = {
        festivalId: 'fpt_day',
        festivalName: 'Mừng Sinh Nhật FPT',
        gradientColors: ['#1E3A8A', '#0284C7', '#EA580C'],
        backgroundImage: null,
        particleType: 'confetti',
        greetingBadge: '🧡 Sinh Nhật FPT'
      };
    } else if (month === 9 && day >= 1 && day <= 3) {
      autoTheme = {
        festivalId: 'quoc_khanh',
        festivalName: 'Mừng Quốc Khánh 2/9',
        gradientColors: ['#991B1B', '#B91C1C', '#DC2626'],
        backgroundImage: null,
        particleType: 'confetti',
        greetingBadge: '🇻🇳 Tự Hào Việt Nam'
      };
    }

    return { ok: true, theme: autoTheme };
  } catch (e) {
    return { ok: false, msg: String(e && e.message ? e.message : e) };
  }
}

function apiSetHeaderTheme(token, themeObj) {
  try {
    const s = requireSession_(token);
    if (!s) return { ok: false, expired: true, msg: 'Phiên hết hạn.' };
    if (s.emp.profile.role !== 'Admin') return { ok: false, msg: 'Chỉ Admin mới có quyền đổi theme giao diện.' };

    const props = PropertiesService.getScriptProperties();
    if (!themeObj || themeObj.reset) {
      props.deleteProperty('HEADER_THEME');
      return { ok: true, msg: 'Đã khôi phục giao diện mặc định.' };
    }
    props.setProperty('HEADER_THEME', JSON.stringify(themeObj));
    return { ok: true, msg: 'Cập nhật chủ đề giao diện thành công!', theme: themeObj };
  } catch (e) {
    return { ok: false, msg: String(e && e.message ? e.message : e) };
  }
}

/* ===================== GIAO / NHẬN VIỆC & THÔNG BÁO (GID 144919615 & 1123737105) ===================== */

const GIAO_VIEC_SCHEMA_ = [
  { key: 'maViec', label: 'Mã Việc', aliases: ['mã việc', 'ma viec', 'id', 'ma_viec'] },
  { key: 'ngayGiao', label: 'Ngày Giao', aliases: ['ngày giao', 'ngay giao', 'ngay_giao', 'created_at', 'ngày tạo'] },
  { key: 'nguoiGiaoMail', label: 'Người Giao Mail', aliases: ['người giao mail', 'nguoi giao mail', 'nguoi_giao_mail', 'assigner_email'] },
  { key: 'nguoiGiaoTen', label: 'Người Giao Tên', aliases: ['người giao tên', 'nguoi giao ten', 'nguoi_giao_ten', 'assigner_name'] },
  { key: 'nhanSuMail', label: 'Nhân Sự Mail', aliases: ['nhân sự mail', 'nhan su mail', 'nhan_su_mail', 'mail', 'email', 'assignee_email'] },
  { key: 'insideAccount', label: 'Inside Account', aliases: ['inside account', 'inside_account', 'account inside', 'inside'] },
  { key: 'nhanSuTen', label: 'Nhân Sự Tên', aliases: ['nhân sự tên', 'nhan su ten', 'nhan_su_ten', 'họ tên', 'tên nhân sự', 'assignee_name'] },
  { key: 'noiDungGiao', label: 'Nội Dung Giao', aliases: ['nội dung giao', 'noi dung giao', 'noi_dung_giao', 'nội dung', 'task_content'] },
  { key: 'hanXuLy', label: 'Hạn Xử Lý', aliases: ['hạn xử lý', 'han xu ly', 'han_xu_ly', 'deadline', 'due_at'] },
  { key: 'tinhTrang', label: 'Tình Trạng', aliases: ['tình trạng', 'tinh trang', 'tinh_trang', 'trạng thái', 'status'] },
  { key: 'thoiGianNhan', label: 'Thời Gian Nhận', aliases: ['thời gian nhận', 'thoi gian nhan', 'thoi_gian_nhan', 'accepted_at'] },
  { key: 'ketQuaXuLy', label: 'Kết Quả Xử Lý', aliases: ['kết quả xử lý', 'ket qua xu ly', 'ket_qua_xu_ly', 'kết quả', 'resolution_note'] },
  { key: 'thoiGianHoanThanh', label: 'Thời Gian Hoàn Thành', aliases: ['thời gian hoàn thành', 'thoi gian hoan thanh', 'thoi_gian_hoan_thanh', 'completed_at'] }
];

const THONG_BAO_SCHEMA_ = [
  { key: 'id', label: 'ID', aliases: ['id', 'mã thông báo', 'ma thong bao'] },
  { key: 'thoiGian', label: 'Thời Gian', aliases: ['thời gian', 'thoi gian', 'thoi_gian', 'created_at'] },
  { key: 'nguoiNhanMail', label: 'Người Nhận Mail', aliases: ['người nhận mail', 'nguoi nhan mail', 'nguoi_nhan_mail', 'mail', 'email'] },
  { key: 'nguoiGuiMail', label: 'Người Gửi Mail', aliases: ['người gửi mail', 'nguoi gui mail', 'nguoi_gui_mail'] },
  { key: 'nguoiGuiTen', label: 'Người Gửi Tên', aliases: ['người gửi tên', 'nguoi gui ten', 'nguoi_gui_ten'] },
  { key: 'maViec', label: 'Mã Việc', aliases: ['mã việc', 'ma viec', 'ma_viec'] },
  { key: 'loai', label: 'Loại', aliases: ['loại', 'loai', 'type'] },
  { key: 'tieuDe', label: 'Tiêu Đề', aliases: ['tiêu đề', 'tieu de', 'tieu_de', 'title'] },
  { key: 'noiDung', label: 'Nội Dung', aliases: ['nội dung', 'noi dung', 'noi_dung', 'message'] },
  { key: 'daDoc', label: 'Đã Đọc', aliases: ['đã đọc', 'da doc', 'da_doc', 'is_read', 'read'] }
];

function getSheetByGidRequired_(sheetId, gid, label) {
  const ss = SpreadsheetApp.openById(sheetId);
  const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === Number(gid); })[0];
  if (!sh) throw new Error('Không tìm thấy tab ' + label + ' (gid=' + gid + ')');
  return sh;
}

function ensureSchemaColumns_(sh, headerRow, schema) {
  let lastCol = sh.getLastColumn();
  if (sh.getLastRow() === 0 || lastCol === 0) {
    const labels = schema.map(function (f) { return f.label; });
    if (sh.getMaxColumns() < labels.length) {
      sh.insertColumnsAfter(sh.getMaxColumns(), labels.length - sh.getMaxColumns());
    }
    sh.getRange(headerRow, 1, 1, labels.length).setValues([labels]);
    SpreadsheetApp.flush();
    const map = {};
    schema.forEach(function (f, i) { map[f.key] = i; });
    return { colMap: map, width: labels.length };
  }

  const rawHeaders = sh.getRange(headerRow, 1, 1, lastCol).getDisplayValues()[0];
  const hasAny = rawHeaders.some(function (h) { return String(h || '').trim() !== ''; });
  if (!hasAny) {
    const labels = schema.map(function (f) { return f.label; });
    if (sh.getMaxColumns() < labels.length) {
      sh.insertColumnsAfter(sh.getMaxColumns(), labels.length - sh.getMaxColumns());
    }
    sh.getRange(headerRow, 1, 1, labels.length).setValues([labels]);
    SpreadsheetApp.flush();
    const map = {};
    schema.forEach(function (f, i) { map[f.key] = i; });
    return { colMap: map, width: labels.length };
  }

  const normHeaders = rawHeaders.map(normHeader_);
  const colMap = {};
  const missing = [];
  schema.forEach(function (f) {
    let idx = -1;
    for (let i = 0; i < f.aliases.length; i++) {
      const hit = normHeaders.indexOf(normHeader_(f.aliases[i]));
      if (hit >= 0) { idx = hit; break; }
    }
    if (idx >= 0) {
      colMap[f.key] = idx;
    } else {
      missing.push(f);
    }
  });

  if (missing.length > 0) {
    let curCol = lastCol;
    if (sh.getMaxColumns() < curCol + missing.length) {
      sh.insertColumnsAfter(sh.getMaxColumns(), curCol + missing.length - sh.getMaxColumns());
    }
    const newLabels = missing.map(function (f) { return f.label; });
    sh.getRange(headerRow, curCol + 1, 1, newLabels.length).setValues([newLabels]);
    missing.forEach(function (f, idx) {
      colMap[f.key] = curCol + idx;
    });
    lastCol = curCol + missing.length;
    SpreadsheetApp.flush();
  }

  return { colMap: colMap, width: lastCol };
}

function fmtNowVn_() {
  return Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy HH:mm:ss');
}

function appendTaskProgressNote_(existingNote, statusLabel, newNote, nowStr) {
  const prev = String(existingNote || '').trim();
  const clean = String(newNote || '').trim();
  const shortTime = nowStr && nowStr.length >= 16
    ? nowStr.slice(0, 5) + ' ' + nowStr.slice(11, 16)
    : Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM HH:mm');
  const entry = '[' + shortTime + ' - ' + statusLabel + '] ' + clean;
  if (!prev) return entry;
  const combined = prev + '\n' + entry;
  return combined.length > 4000 ? combined.slice(combined.length - 4000) : combined;
}

function appendNotificationRow_(payload) {
  const sh = getSheetByGidRequired_(THONG_BAO.SHEET_ID, THONG_BAO.GID, 'Thông Báo');
  const meta = ensureSchemaColumns_(sh, THONG_BAO.HEADER_ROW, THONG_BAO_SCHEMA_);
  const c = meta.colMap;
  const row = new Array(meta.width);
  for (let i = 0; i < row.length; i++) row[i] = '';

  const id = 'TB-' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyyMMddHHmmss') + '-' + String(Math.floor(Math.random() * 9000) + 1000);
  row[c.id] = id;
  row[c.thoiGian] = fmtNowVn_();
  row[c.nguoiNhanMail] = normEmail_(payload.toEmail || '');
  row[c.nguoiGuiMail] = normEmail_(payload.fromEmail || '');
  row[c.nguoiGuiTen] = String(payload.fromName || '').trim();
  row[c.maViec] = String(payload.maViec || '').trim();
  row[c.loai] = String(payload.loai || '').trim();
  row[c.tieuDe] = String(payload.tieuDe || '').trim();
  row[c.noiDung] = String(payload.noiDung || '').trim();
  row[c.daDoc] = 'FALSE';

  const targetRow = Math.max(THONG_BAO.HEADER_ROW + 1, sh.getLastRow() + 1);
  if (targetRow > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), targetRow - sh.getMaxRows());
  sh.getRange(targetRow, 1, 1, meta.width).setNumberFormat('@').setValues([row]);
  return id;
}

function rowToTaskObj_(row, colMap) {
  const g = function (k) {
    const idx = colMap[k];
    return idx === undefined ? '' : String(row[idx] || '').trim();
  };
  return {
    maViec: g('maViec'),
    ngayGiao: g('ngayGiao'),
    nguoiGiaoMail: normEmail_(g('nguoiGiaoMail')),
    nguoiGiaoTen: g('nguoiGiaoTen'),
    nhanSuMail: normEmail_(g('nhanSuMail')),
    insideAccount: g('insideAccount'),
    nhanSuTen: g('nhanSuTen'),
    noiDungGiao: g('noiDungGiao'),
    hanXuLy: g('hanXuLy'),
    tinhTrang: g('tinhTrang') || GIAO_VIEC.STATUS_ASSIGNED,
    thoiGianNhan: g('thoiGianNhan'),
    ketQuaXuLy: g('ketQuaXuLy'),
    thoiGianHoanThanh: g('thoiGianHoanThanh')
  };
}

function apiAssignTaskCreate(token, req, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    req = req || {};

    const assigneeEmail = normEmail_(req.assigneeEmail || req.nhanSuMail || '');
    const assigneeInside = String(req.assigneeInside || req.insideAccount || '').trim();
    const assigneeName = String(req.assigneeName || req.nhanSuTen || '').trim();
    const content = String(req.content || req.noiDungGiao || '').trim();
    const dueAt = String(req.dueAt || req.hanXuLy || '').trim();

    if (!assigneeEmail && !assigneeInside) {
      return { ok: false, msg: 'Vui lòng chọn nhân sự nhận việc (Email hoặc Inside Account).' };
    }
    if (!content) {
      return { ok: false, msg: 'Vui lòng nhập nội dung giao việc.' };
    }
    if (content.length > 2000) {
      return { ok: false, msg: 'Nội dung giao việc tối đa 2000 ký tự.' };
    }

    lock.waitLock(20000);
    locked = true;

    const sh = getSheetByGidRequired_(GIAO_VIEC.SHEET_ID, GIAO_VIEC.GID, 'Giao Việc');
    const meta = ensureSchemaColumns_(sh, GIAO_VIEC.HEADER_ROW, GIAO_VIEC_SCHEMA_);
    const c = meta.colMap;

    const now = new Date();
    const datePart = Utilities.formatDate(now, 'Asia/Ho_Chi_Minh', 'yyyyMMdd');
    const existingCount = Math.max(0, sh.getLastRow() - GIAO_VIEC.HEADER_ROW);
    let maxSeq = existingCount;
    if (existingCount > 0) {
      const idVals = sh.getRange(GIAO_VIEC.HEADER_ROW + 1, c.maViec + 1, existingCount, 1).getDisplayValues();
      idVals.forEach(function (r) {
        const m = String(r[0] || '').match(/(\d+)$/);
        if (m) {
          const n = parseInt(m[1], 10);
          if (!isNaN(n) && n > maxSeq) maxSeq = n;
        }
      });
    }
    const seqStr = ('0000' + (maxSeq + 1)).slice(-4);
    const maViec = 'GV-' + datePart + '-' + seqStr;
    const nowStr = fmtNowVn_();

    const row = new Array(meta.width);
    for (let i = 0; i < row.length; i++) row[i] = '';
    row[c.maViec] = maViec;
    row[c.ngayGiao] = nowStr;
    row[c.nguoiGiaoMail] = s.email;
    row[c.nguoiGiaoTen] = s.emp.profile.name || s.email;
    row[c.nhanSuMail] = assigneeEmail;
    row[c.insideAccount] = assigneeInside;
    row[c.nhanSuTen] = assigneeName || assigneeInside || assigneeEmail;
    row[c.noiDungGiao] = content;
    row[c.hanXuLy] = dueAt;
    row[c.tinhTrang] = GIAO_VIEC.STATUS_ASSIGNED;
    row[c.thoiGianNhan] = '';
    row[c.ketQuaXuLy] = '';
    row[c.thoiGianHoanThanh] = '';

    const targetRow = Math.max(GIAO_VIEC.HEADER_ROW + 1, sh.getLastRow() + 1);
    if (targetRow > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), targetRow - sh.getMaxRows());
    sh.getRange(targetRow, 1, 1, meta.width).setNumberFormat('@').setValues([row]);

    if (assigneeEmail) {
      appendNotificationRow_({
        toEmail: assigneeEmail,
        fromEmail: s.email,
        fromName: s.emp.profile.name || s.email,
        maViec: maViec,
        loai: 'GIAO_MOI',
        tieuDe: 'Bạn có việc mới #' + maViec,
        noiDung: (s.emp.profile.name || s.email) + ' đã giao việc: ' + content.slice(0, 180)
      });
    }

    SpreadsheetApp.flush();
    return {
      ok: true,
      msg: 'Đã giao việc ' + maViec + ' cho ' + (assigneeName || assigneeEmail || assigneeInside),
      task: rowToTaskObj_(row, c)
    };
  } catch (e) {
    return serverError_(e);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function apiAssignTaskList(token, scope, emailHint) {
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };

    const sh = getSheetByGidRequired_(GIAO_VIEC.SHEET_ID, GIAO_VIEC.GID, 'Giao Việc');
    const meta = ensureSchemaColumns_(sh, GIAO_VIEC.HEADER_ROW, GIAO_VIEC_SCHEMA_);
    const totalRows = sh.getLastRow() - GIAO_VIEC.HEADER_ROW;
    if (totalRows <= 0) return { ok: true, items: [] };

    const vals = sh.getRange(GIAO_VIEC.HEADER_ROW + 1, 1, totalRows, meta.width).getDisplayValues();
    const myEmail = s.email;
    const myInside = String(s.emp.profile.inside || '').trim().toLowerCase();
    const normScope = String(scope || 'mine').trim().toLowerCase();

    const items = [];
    for (let i = vals.length - 1; i >= 0; i--) {
      const obj = rowToTaskObj_(vals[i], meta.colMap);
      if (!obj.maViec && !obj.noiDungGiao) continue;

      const isMine = (obj.nhanSuMail && obj.nhanSuMail === myEmail) ||
        (myInside && obj.insideAccount && obj.insideAccount.toLowerCase() === myInside);
      const isAssignedByMe = obj.nguoiGiaoMail && obj.nguoiGiaoMail === myEmail;

      if (normScope === 'all') {
        items.push(obj);
      } else if (normScope === 'assigned') {
        if (isAssignedByMe || s.role === 'Admin') items.push(obj);
      } else {
        if (isMine) items.push(obj);
      }
      if (items.length >= 250) break;
    }

    return { ok: true, items: items };
  } catch (e) {
    return serverError_(e);
  }
}

function apiAssignTaskAccept(token, taskId, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    const cleanId = String(taskId || '').trim();
    if (!cleanId) return { ok: false, msg: 'Thiếu Mã Việc.' };

    lock.waitLock(20000);
    locked = true;

    const sh = getSheetByGidRequired_(GIAO_VIEC.SHEET_ID, GIAO_VIEC.GID, 'Giao Việc');
    const meta = ensureSchemaColumns_(sh, GIAO_VIEC.HEADER_ROW, GIAO_VIEC_SCHEMA_);
    const c = meta.colMap;
    const totalRows = sh.getLastRow() - GIAO_VIEC.HEADER_ROW;
    if (totalRows <= 0) return { ok: false, msg: 'Không tìm thấy đầu việc ' + cleanId };

    const vals = sh.getRange(GIAO_VIEC.HEADER_ROW + 1, 1, totalRows, meta.width).getDisplayValues();
    const myEmail = s.email;
    const myInside = String(s.emp.profile.inside || '').trim().toLowerCase();

    let hitIdx = -1;
    for (let i = 0; i < vals.length; i++) {
      if (String(vals[i][c.maViec] || '').trim() === cleanId) {
        hitIdx = i;
        break;
      }
    }
    if (hitIdx < 0) return { ok: false, msg: 'Không tìm thấy đầu việc ' + cleanId };

    const row = vals[hitIdx];
    const obj = rowToTaskObj_(row, c);
    const isAssignee = (obj.nhanSuMail && obj.nhanSuMail === myEmail) ||
      (myInside && obj.insideAccount && obj.insideAccount.toLowerCase() === myInside);
    if (!isAssignee && s.role !== 'Admin') {
      return { ok: false, msg: 'Bạn không phải nhân sự được giao đầu việc này.' };
    }
    if (obj.tinhTrang === GIAO_VIEC.STATUS_DONE) {
      return { ok: false, msg: 'Đầu việc này đã được xử lý xong trước đó.' };
    }
    if (obj.tinhTrang === GIAO_VIEC.STATUS_CANCELLED) {
      return { ok: false, msg: 'Đầu việc này đã bị hủy.' };
    }
    if (obj.tinhTrang === GIAO_VIEC.STATUS_ACCEPTED) {
      return { ok: true, msg: 'Bạn đã nhận việc này trước đó.', task: obj };
    }
    if (obj.tinhTrang === GIAO_VIEC.STATUS_INCOMPLETE) {
      return { ok: true, msg: 'Đầu việc này đã được nhận và đang ở trạng thái Chưa xử lý xong.', task: obj };
    }

    const rowNum = GIAO_VIEC.HEADER_ROW + 1 + hitIdx;
    const nowStr = fmtNowVn_();
    sh.getRange(rowNum, c.tinhTrang + 1).setNumberFormat('@').setValue(GIAO_VIEC.STATUS_ACCEPTED);
    sh.getRange(rowNum, c.thoiGianNhan + 1).setNumberFormat('@').setValue(nowStr);

    obj.tinhTrang = GIAO_VIEC.STATUS_ACCEPTED;
    obj.thoiGianNhan = nowStr;

    const notifyTarget = obj.nguoiGiaoMail || ACCOUNTS.DEFAULT_ADMINS[0];
    if (notifyTarget) {
      const actorLabel = (s.emp.profile.name || s.email) + (s.emp.profile.inside ? ' (' + s.emp.profile.inside + ')' : '');
      appendNotificationRow_({
        toEmail: notifyTarget,
        fromEmail: s.email,
        fromName: s.emp.profile.name || s.email,
        maViec: obj.maViec,
        loai: 'DA_NHAN',
        tieuDe: actorLabel + ' đã nhận việc #' + obj.maViec,
        noiDung: actorLabel + ' đã bấm nhận việc #' + obj.maViec + ': ' + obj.noiDungGiao.slice(0, 160)
      });
    }

    SpreadsheetApp.flush();
    return { ok: true, msg: 'Đã nhận việc ' + obj.maViec + ' và gửi thông báo về người giao.', task: obj };
  } catch (e) {
    return serverError_(e);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function apiAssignTaskProgress(token, taskId, resultNote, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    const cleanId = String(taskId || '').trim();
    const note = String(resultNote || '').trim();
    if (!cleanId) return { ok: false, msg: 'Thiếu Mã Việc.' };
    if (!note) return { ok: false, msg: 'Vui lòng nhập lý do / thông tin chưa xử lý xong trước khi gửi.' };
    if (note.length > 2000) return { ok: false, msg: 'Nội dung cập nhật tối đa 2000 ký tự.' };

    lock.waitLock(20000);
    locked = true;

    const sh = getSheetByGidRequired_(GIAO_VIEC.SHEET_ID, GIAO_VIEC.GID, 'Giao Việc');
    const meta = ensureSchemaColumns_(sh, GIAO_VIEC.HEADER_ROW, GIAO_VIEC_SCHEMA_);
    const c = meta.colMap;
    const totalRows = sh.getLastRow() - GIAO_VIEC.HEADER_ROW;
    if (totalRows <= 0) return { ok: false, msg: 'Không tìm thấy đầu việc ' + cleanId };

    const vals = sh.getRange(GIAO_VIEC.HEADER_ROW + 1, 1, totalRows, meta.width).getDisplayValues();
    const myEmail = s.email;
    const myInside = String(s.emp.profile.inside || '').trim().toLowerCase();

    let hitIdx = -1;
    for (let i = 0; i < vals.length; i++) {
      if (String(vals[i][c.maViec] || '').trim() === cleanId) {
        hitIdx = i;
        break;
      }
    }
    if (hitIdx < 0) return { ok: false, msg: 'Không tìm thấy đầu việc ' + cleanId };

    const row = vals[hitIdx];
    const obj = rowToTaskObj_(row, c);
    const isAssignee = (obj.nhanSuMail && obj.nhanSuMail === myEmail) ||
      (myInside && obj.insideAccount && obj.insideAccount.toLowerCase() === myInside);
    if (!isAssignee && s.role !== 'Admin') {
      return { ok: false, msg: 'Bạn không phải nhân sự được giao đầu việc này.' };
    }
    if (obj.tinhTrang === GIAO_VIEC.STATUS_DONE) {
      return { ok: false, msg: 'Đầu việc này đã được xử lý xong trước đó.' };
    }
    if (obj.tinhTrang === GIAO_VIEC.STATUS_CANCELLED) {
      return { ok: false, msg: 'Đầu việc này đã bị hủy.' };
    }

    const rowNum = GIAO_VIEC.HEADER_ROW + 1 + hitIdx;
    const nowStr = fmtNowVn_();
    if (!obj.thoiGianNhan) {
      sh.getRange(rowNum, c.thoiGianNhan + 1).setNumberFormat('@').setValue(nowStr);
      obj.thoiGianNhan = nowStr;
    }
    const updatedNote = appendTaskProgressNote_(obj.ketQuaXuLy, GIAO_VIEC.STATUS_INCOMPLETE, note, nowStr);
    sh.getRange(rowNum, c.tinhTrang + 1).setNumberFormat('@').setValue(GIAO_VIEC.STATUS_INCOMPLETE);
    sh.getRange(rowNum, c.ketQuaXuLy + 1).setNumberFormat('@').setValue(updatedNote);

    obj.tinhTrang = GIAO_VIEC.STATUS_INCOMPLETE;
    obj.ketQuaXuLy = updatedNote;

    const notifyTarget = obj.nguoiGiaoMail || ACCOUNTS.DEFAULT_ADMINS[0];
    if (notifyTarget) {
      const actorLabel = (s.emp.profile.name || s.email) + (s.emp.profile.inside ? ' (' + s.emp.profile.inside + ')' : '');
      appendNotificationRow_({
        toEmail: notifyTarget,
        fromEmail: s.email,
        fromName: s.emp.profile.name || s.email,
        maViec: obj.maViec,
        loai: 'CHUA_XU_LY_XONG',
        tieuDe: actorLabel + ' cập nhật chưa xử lý xong #' + obj.maViec,
        noiDung: 'Chưa xong: ' + note.slice(0, 220)
      });
    }

    SpreadsheetApp.flush();
    return { ok: true, msg: 'Đã cập nhật Chưa xử lý xong và gửi thông báo về người giao.', task: obj };
  } catch (e) {
    return serverError_(e);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function apiAssignTaskComplete(token, taskId, resultNote, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    const cleanId = String(taskId || '').trim();
    const note = String(resultNote || '').trim();
    if (!cleanId) return { ok: false, msg: 'Thiếu Mã Việc.' };
    if (!note) return { ok: false, msg: 'Vui lòng nhập thông tin / kết quả xử lý trước khi hoàn thành.' };
    if (note.length > 2000) return { ok: false, msg: 'Kết quả xử lý tối đa 2000 ký tự.' };

    lock.waitLock(20000);
    locked = true;

    const sh = getSheetByGidRequired_(GIAO_VIEC.SHEET_ID, GIAO_VIEC.GID, 'Giao Việc');
    const meta = ensureSchemaColumns_(sh, GIAO_VIEC.HEADER_ROW, GIAO_VIEC_SCHEMA_);
    const c = meta.colMap;
    const totalRows = sh.getLastRow() - GIAO_VIEC.HEADER_ROW;
    if (totalRows <= 0) return { ok: false, msg: 'Không tìm thấy đầu việc ' + cleanId };

    const vals = sh.getRange(GIAO_VIEC.HEADER_ROW + 1, 1, totalRows, meta.width).getDisplayValues();
    const myEmail = s.email;
    const myInside = String(s.emp.profile.inside || '').trim().toLowerCase();

    let hitIdx = -1;
    for (let i = 0; i < vals.length; i++) {
      if (String(vals[i][c.maViec] || '').trim() === cleanId) {
        hitIdx = i;
        break;
      }
    }
    if (hitIdx < 0) return { ok: false, msg: 'Không tìm thấy đầu việc ' + cleanId };

    const row = vals[hitIdx];
    const obj = rowToTaskObj_(row, c);
    const isAssignee = (obj.nhanSuMail && obj.nhanSuMail === myEmail) ||
      (myInside && obj.insideAccount && obj.insideAccount.toLowerCase() === myInside);
    if (!isAssignee && s.role !== 'Admin') {
      return { ok: false, msg: 'Bạn không phải nhân sự được giao đầu việc này.' };
    }
    if (obj.tinhTrang === GIAO_VIEC.STATUS_CANCELLED) {
      return { ok: false, msg: 'Đầu việc này đã bị hủy.' };
    }

    const rowNum = GIAO_VIEC.HEADER_ROW + 1 + hitIdx;
    const nowStr = fmtNowVn_();
    if (!obj.thoiGianNhan) {
      sh.getRange(rowNum, c.thoiGianNhan + 1).setNumberFormat('@').setValue(nowStr);
      obj.thoiGianNhan = nowStr;
    }
    const finalNote = obj.ketQuaXuLy
      ? appendTaskProgressNote_(obj.ketQuaXuLy, GIAO_VIEC.STATUS_DONE, note, nowStr)
      : note;
    sh.getRange(rowNum, c.tinhTrang + 1).setNumberFormat('@').setValue(GIAO_VIEC.STATUS_DONE);
    sh.getRange(rowNum, c.ketQuaXuLy + 1).setNumberFormat('@').setValue(finalNote);
    sh.getRange(rowNum, c.thoiGianHoanThanh + 1).setNumberFormat('@').setValue(nowStr);

    obj.tinhTrang = GIAO_VIEC.STATUS_DONE;
    obj.ketQuaXuLy = finalNote;
    obj.thoiGianHoanThanh = nowStr;

    const notifyTarget = obj.nguoiGiaoMail || ACCOUNTS.DEFAULT_ADMINS[0];
    if (notifyTarget) {
      const actorLabel = (s.emp.profile.name || s.email) + (s.emp.profile.inside ? ' (' + s.emp.profile.inside + ')' : '');
      appendNotificationRow_({
        toEmail: notifyTarget,
        fromEmail: s.email,
        fromName: s.emp.profile.name || s.email,
        maViec: obj.maViec,
        loai: 'DA_XU_LY',
        tieuDe: actorLabel + ' đã xử lý xong #' + obj.maViec,
        noiDung: 'Kết quả: ' + note.slice(0, 220)
      });
    }

    SpreadsheetApp.flush();
    return { ok: true, msg: 'Đã cập nhật Đã xử lý và gửi thông báo về người giao.', task: obj };
  } catch (e) {
    return serverError_(e);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function apiAssignTaskCancel(token, taskId, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    const cleanId = String(taskId || '').trim();
    if (!cleanId) return { ok: false, msg: 'Thiếu Mã Việc.' };

    lock.waitLock(15000);
    locked = true;

    const sh = getSheetByGidRequired_(GIAO_VIEC.SHEET_ID, GIAO_VIEC.GID, 'Giao Việc');
    const meta = ensureSchemaColumns_(sh, GIAO_VIEC.HEADER_ROW, GIAO_VIEC_SCHEMA_);
    const c = meta.colMap;
    const totalRows = sh.getLastRow() - GIAO_VIEC.HEADER_ROW;
    if (totalRows <= 0) return { ok: false, msg: 'Không tìm thấy đầu việc ' + cleanId };

    const vals = sh.getRange(GIAO_VIEC.HEADER_ROW + 1, 1, totalRows, meta.width).getDisplayValues();
    let hitIdx = -1;
    for (let i = 0; i < vals.length; i++) {
      if (String(vals[i][c.maViec] || '').trim() === cleanId) {
        hitIdx = i;
        break;
      }
    }
    if (hitIdx < 0) return { ok: false, msg: 'Không tìm thấy đầu việc ' + cleanId };

    const obj = rowToTaskObj_(vals[hitIdx], c);
    if (obj.nguoiGiaoMail !== s.email && s.role !== 'Admin') {
      return { ok: false, msg: 'Chỉ người giao việc hoặc Admin mới được hủy đầu việc này.' };
    }
    if (obj.tinhTrang === GIAO_VIEC.STATUS_DONE) {
      return { ok: false, msg: 'Đầu việc đã xử lý xong, không thể hủy.' };
    }

    const rowNum = GIAO_VIEC.HEADER_ROW + 1 + hitIdx;
    sh.getRange(rowNum, c.tinhTrang + 1).setNumberFormat('@').setValue(GIAO_VIEC.STATUS_CANCELLED);
    SpreadsheetApp.flush();
    obj.tinhTrang = GIAO_VIEC.STATUS_CANCELLED;
    return { ok: true, msg: 'Đã hủy đầu việc ' + cleanId, task: obj };
  } catch (e) {
    return serverError_(e);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function apiAssignNotificationList(token, emailHint) {
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };

    const sh = getSheetByGidRequired_(THONG_BAO.SHEET_ID, THONG_BAO.GID, 'Thông Báo');
    const meta = ensureSchemaColumns_(sh, THONG_BAO.HEADER_ROW, THONG_BAO_SCHEMA_);
    const c = meta.colMap;
    const totalRows = sh.getLastRow() - THONG_BAO.HEADER_ROW;
    if (totalRows <= 0) return { ok: true, items: [], unreadCount: 0 };

    const vals = sh.getRange(THONG_BAO.HEADER_ROW + 1, 1, totalRows, meta.width).getDisplayValues();
    const myEmail = s.email;
    const items = [];
    let unreadCount = 0;

    for (let i = vals.length - 1; i >= 0; i--) {
      const r = vals[i];
      const toMail = normEmail_(r[c.nguoiNhanMail] || '');
      if (toMail !== myEmail) continue;
      const isRead = String(r[c.daDoc] || '').trim().toUpperCase() === 'TRUE';
      if (!isRead) unreadCount++;
      if (items.length < 100) {
        items.push({
          id: String(r[c.id] || '').trim(),
          thoiGian: String(r[c.thoiGian] || '').trim(),
          nguoiNhanMail: toMail,
          nguoiGuiMail: normEmail_(r[c.nguoiGuiMail] || ''),
          nguoiGuiTen: String(r[c.nguoiGuiTen] || '').trim(),
          maViec: String(r[c.maViec] || '').trim(),
          loai: String(r[c.loai] || '').trim(),
          tieuDe: String(r[c.tieuDe] || '').trim(),
          noiDung: String(r[c.noiDung] || '').trim(),
          daDoc: isRead
        });
      }
    }

    return { ok: true, items: items, unreadCount: unreadCount };
  } catch (e) {
    return serverError_(e);
  }
}

function apiAssignNotificationRead(token, notifId, markAll, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };

    lock.waitLock(15000);
    locked = true;

    const sh = getSheetByGidRequired_(THONG_BAO.SHEET_ID, THONG_BAO.GID, 'Thông Báo');
    const meta = ensureSchemaColumns_(sh, THONG_BAO.HEADER_ROW, THONG_BAO_SCHEMA_);
    const c = meta.colMap;
    const totalRows = sh.getLastRow() - THONG_BAO.HEADER_ROW;
    if (totalRows <= 0) return { ok: true, updated: 0 };

    const vals = sh.getRange(THONG_BAO.HEADER_ROW + 1, 1, totalRows, meta.width).getDisplayValues();
    const myEmail = s.email;
    const targetId = String(notifId || '').trim();
    const all = markAll === true || String(markAll || '').toLowerCase() === 'true';
    let updated = 0;

    for (let i = 0; i < vals.length; i++) {
      const r = vals[i];
      if (normEmail_(r[c.nguoiNhanMail] || '') !== myEmail) continue;
      const isRead = String(r[c.daDoc] || '').trim().toUpperCase() === 'TRUE';
      if (isRead) continue;
      if (all || (targetId && String(r[c.id] || '').trim() === targetId)) {
        sh.getRange(THONG_BAO.HEADER_ROW + 1 + i, c.daDoc + 1).setNumberFormat('@').setValue('TRUE');
        updated++;
        if (!all) break;
      }
    }

    if (updated > 0) SpreadsheetApp.flush();
    return { ok: true, updated: updated };
  } catch (e) {
    return serverError_(e);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

/* ===================== CHATBOT NESTSU - GOOGLE SHEET QUEUE BRIDGE (VERCEL <-> PC INSIDE) ===================== */

const NESTSU_QUEUE_SCHEMA_ = [
  { key: 'jobId', label: 'Job ID', aliases: ['job id', 'job_id', 'ma job', 'id'] },
  { key: 'createdAt', label: 'Thời Gian Tạo', aliases: ['thời gian tạo', 'thoi gian tao', 'created_at', 'thời gian'] },
  { key: 'userEmail', label: 'Người Hỏi Mail', aliases: ['người hỏi mail', 'nguoi hoi mail', 'user_email', 'email'] },
  { key: 'userName', label: 'Người Hỏi Tên', aliases: ['người hỏi tên', 'nguoi hoi ten', 'user_name', 'họ tên'] },
  { key: 'kind', label: 'Loại Tra Cứu', aliases: ['loại tra cứu', 'loai tra cuu', 'kind', 'type'] },
  { key: 'query', label: 'Giá Trị Tra Cứu', aliases: ['giá trị tra cứu', 'gia tri tra cuu', 'query', 'shd/mac'] },
  { key: 'status', label: 'Trạng Thái', aliases: ['trạng thái', 'trang thai', 'status', 'tình trạng'] },
  { key: 'workerId', label: 'Worker ID', aliases: ['worker id', 'worker_id', 'máy xử lý'] },
  { key: 'startedAt', label: 'Thời Gian Bắt Đầu', aliases: ['thời gian bắt đầu', 'thoi gian bat dau', 'started_at'] },
  { key: 'completedAt', label: 'Thời Gian Hoàn Thành', aliases: ['thời gian hoàn thành', 'thoi gian hoan thanh', 'completed_at'] },
  { key: 'resultJson', label: 'Kết Quả JSON', aliases: ['kết quả json', 'ket qua json', 'result_json', 'kết quả'] },
  { key: 'errorMsg', label: 'Lỗi / Ghi Chú', aliases: ['lỗi / ghi chú', 'loi / ghi chu', 'error', 'error_msg', 'ghi chú'] }
];

/**
 * Chạy hàm này 1 LẦN trong trình soạn thảo Apps Script (chọn "setupNestsuWorkerSecret" -> bấm Run):
 * - Tự tạo 12 cột tiêu đề trên Sheet Nestsu_Queue (1rpRloJZkKHCkagAp38eOFrVmk_zwBTNCgfUVuM7IfwU).
 * - Tự sinh mã bí mật NESTSU_WORKER_SECRET (nếu chưa có) và in ra Execution Log để dán vào file .env trên PC.
 */
function setupNestsuWorkerSecret() {
  const props = PropertiesService.getScriptProperties();
  let secret = String(props.getProperty(NESTSU_QUEUE.SECRET_PROP_KEY) || '').trim();
  if (!secret) {
    secret = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
    props.setProperty(NESTSU_QUEUE.SECRET_PROP_KEY, secret);
    Logger.log('=== DA TAO MOI NESTSU_WORKER_SECRET ===');
  } else {
    Logger.log('=== NESTSU_WORKER_SECRET HIEN TAI ===');
  }
  Logger.log('Copy dong duoi day dan vao file .env cua MobileApp_v2 tren PC:');
  Logger.log('NESTSU_WORKER_SECRET=' + secret);

  const sh = getSheetByGidRequired_(NESTSU_QUEUE.SHEET_ID, NESTSU_QUEUE.GID, 'Nestsu_Queue');
  ensureSchemaColumns_(sh, NESTSU_QUEUE.HEADER_ROW, NESTSU_QUEUE_SCHEMA_);
  Logger.log('Da khoi tao san 12 cot tieu de cho Sheet Nestsu_Queue (GID=' + NESTSU_QUEUE.GID + ').');
  return secret;
}

function verifyNestsuWorkerSecret_(providedSecret) {
  const expected = String(PropertiesService.getScriptProperties().getProperty(NESTSU_QUEUE.SECRET_PROP_KEY) || '').trim();
  if (!expected) {
    return {
      ok: false,
      msg: 'Chưa khởi tạo NESTSU_WORKER_SECRET trên Apps Script. Hãy chạy hàm setupNestsuWorkerSecret() 1 lần trong Apps Script.'
    };
  }
  const actual = String(providedSecret || '').trim();
  if (!actual || actual.length !== expected.length) {
    return { ok: false, msg: 'Sai NESTSU_WORKER_SECRET.' };
  }
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  }
  if (diff !== 0) {
    return { ok: false, msg: 'Sai NESTSU_WORKER_SECRET.' };
  }
  return { ok: true };
}

function normalizeKpiTitle_(raw) {
  const s = String(raw || '');
  const nfc = typeof s.normalize === 'function' ? s.normalize('NFC') : s;
  return nfc.replace(/\s+/g, ' ').trim().toLowerCase();
}

function kpiAccessLevel_(emp, role) {
  if (String(role || '').trim().toLowerCase() === 'admin') return 'admin';
  const title = normalizeKpiTitle_(emp && emp.profile ? emp.profile.title : '');
  if (title === 'ql quản lý đối tác') return 'admin';
  if (title === 'đội trưởng triển khai bảo trì') return 'team_lead';
  return 'self';
}

function detectNestsuQuery_(raw) {
  const rawBase = String(raw || '');
  const rawNfc = (typeof rawBase.normalize === 'function' ? rawBase.normalize('NFC') : rawBase).trim();
  if (/^kpi:/i.test(rawNfc)) {
    if (rawNfc.length > 160 || /[\x00-\x1f\x7f]/.test(rawNfc)) return null;
    const km = rawNfc.match(/^kpi:(\d{4})-(0[1-9]|1[0-2])(?::(self|team|staff|detail)(?::([^:\x00-\x1f\x7f]+))?)?$/i);
    if (!km) return null;
    const month = km[1] + '-' + km[2];
    const scope = (km[3] || 'self').toLowerCase();
    const target = km[4] ? km[4].replace(/\s+/g, ' ').trim() : '';
    if (scope === 'self' && target) return null;
    if (scope === 'staff' && !target) return null;
    if (scope === 'detail') {
      const parts = target.split('|');
      if (!target || parts.length > 3) return null;
      const detailType = String(parts[0] || '').trim().toLowerCase();
      if (detailType !== 'late' && detailType !== 'cll30n' && detailType !== 'both') return null;
      const subScope = (parts.length >= 2 && String(parts[1] || '').trim())
        ? String(parts[1]).trim().toLowerCase()
        : 'self';
      if (subScope !== 'self' && subScope !== 'team' && subScope !== 'staff') return null;
      const subTarget = parts.length === 3 ? String(parts[2] || '').replace(/\s+/g, ' ').trim() : '';
      if (subScope === 'self' && subTarget) return null;
      if (subScope === 'staff' && !subTarget) return null;
      const normDetail = subScope === 'self'
        ? detailType
        : (subTarget ? (detailType + '|' + subScope + '|' + subTarget) : (detailType + '|' + subScope));
      return {
        kind: 'kpi',
        value: 'kpi:' + month + ':detail:' + normDetail,
        month: month,
        scope: 'detail',
        detailType: detailType,
        subScope: subScope,
        subTarget: subTarget,
        target: normDetail
      };
    }
    const normalized = scope === 'self'
      ? ('kpi:' + month + ':self')
      : (target ? ('kpi:' + month + ':' + scope + ':' + target) : ('kpi:' + month + ':' + scope));
    return { kind: 'kpi', value: normalized, month: month, scope: scope, target: target };
  }
  const compact = rawBase.replace(/\s+/g, '').toUpperCase();
  const billMatch = compact.match(/^BILL:(SG[A-Z0-9]{5,12})$/);
  if (billMatch) {
    return { kind: 'bill', value: 'bill:' + billMatch[1], shd: billMatch[1] };
  }
  if (/^SG[A-Z0-9]{5,12}$/.test(compact)) {
    return { kind: 'shd', value: compact };
  }
  const lower = rawBase.trim().toLowerCase();
  if (/^[0-9a-f:\-.\s]+$/.test(lower)) {
    const hex = lower.replace(/[^0-9a-f]/g, '');
    if (hex.length === 12) {
      const mac = hex.match(/.{2}/g).join(':');
      return { kind: 'mac', value: mac };
    }
  }
  return null;
}

function parseVnDateMs_(str) {
  const m = String(str || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{1,2}):(\d{1,2})$/);
  if (!m) return 0;
  const iso = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) + 'T' +
    ('0' + m[4]).slice(-2) + ':' + ('0' + m[5]).slice(-2) + ':' + ('0' + m[6]).slice(-2) + '+07:00';
  const ts = Date.parse(iso);
  return isNaN(ts) ? 0 : ts;
}

function recordNestsuHeartbeat_(workerId) {
  try {
    const payload = JSON.stringify({
      workerId: String(workerId || 'PC-WORKER').trim().slice(0, 60),
      ts: Date.now()
    });
    CacheService.getScriptCache().put(
      NESTSU_QUEUE.HEARTBEAT_CACHE_KEY,
      payload,
      NESTSU_QUEUE.HEARTBEAT_TTL_SEC
    );
  } catch (x) {}
}

function getNestsuHeartbeat_() {
  try {
    const raw = CacheService.getScriptCache().get(NESTSU_QUEUE.HEARTBEAT_CACHE_KEY);
    if (!raw) return { online: false, workerId: '', lastSeenMs: 0 };
    const parsed = JSON.parse(raw);
    const ts = Number(parsed.ts || 0);
    const ageSec = (Date.now() - ts) / 1000;
    return {
      online: ageSec >= 0 && ageSec <= NESTSU_QUEUE.HEARTBEAT_TTL_SEC,
      workerId: String(parsed.workerId || ''),
      lastSeenMs: ts
    };
  } catch (x) {
    return { online: false, workerId: '', lastSeenMs: 0 };
  }
}

function pruneNestsuQueue_(sh, meta) {
  try {
    const c = meta.colMap;
    const totalRows = sh.getLastRow() - NESTSU_QUEUE.HEADER_ROW;
    if (totalRows <= 0) return;

    // 1. Xóa bớt các dòng quá cũ vượt quá MAX_KEEP_ROWS để Sheet luôn nhẹ & nhanh
    if (totalRows > NESTSU_QUEUE.MAX_KEEP_ROWS) {
      const delCount = totalRows - NESTSU_QUEUE.MAX_KEEP_ROWS;
      sh.deleteRows(NESTSU_QUEUE.HEADER_ROW + 1, delCount);
    }

    // 2. Xóa nội dung kết quả JSON chứa PII (CCCD/Địa chỉ) cũ hơn PII_PURGE_HOURS
    const remainRows = sh.getLastRow() - NESTSU_QUEUE.HEADER_ROW;
    if (remainRows <= 0) return;
    const vals = sh.getRange(NESTSU_QUEUE.HEADER_ROW + 1, 1, remainRows, meta.width).getDisplayValues();
    const cutoffMs = Date.now() - NESTSU_QUEUE.PII_PURGE_HOURS * 3600 * 1000;
    for (let i = 0; i < vals.length; i++) {
      const resJson = String(vals[i][c.resultJson] || '').trim();
      if (!resJson || resJson === '[PURGED]') continue;
      const ts = parseVnDateMs_(vals[i][c.createdAt]);
      if (ts > 0 && ts < cutoffMs) {
        sh.getRange(NESTSU_QUEUE.HEADER_ROW + 1 + i, c.resultJson + 1).setNumberFormat('@').setValue('[PURGED]');
      }
    }
  } catch (x) {}
}

function apiNestsuHealth(token, emailHint) {
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn.' };
    const hb = getNestsuHeartbeat_();
    let pendingCount = 0;
    try {
      const sh = getSheetByGidRequired_(NESTSU_QUEUE.SHEET_ID, NESTSU_QUEUE.GID, 'Nestsu_Queue');
      const totalRows = sh.getLastRow() - NESTSU_QUEUE.HEADER_ROW;
      if (totalRows > 0) {
        const meta = ensureSchemaColumns_(sh, NESTSU_QUEUE.HEADER_ROW, NESTSU_QUEUE_SCHEMA_);
        const startRow = Math.max(NESTSU_QUEUE.HEADER_ROW + 1, sh.getLastRow() - 30);
        const count = sh.getLastRow() - startRow + 1;
        const stVals = sh.getRange(startRow, meta.colMap.status + 1, count, 1).getDisplayValues();
        for (let i = 0; i < stVals.length; i++) {
          const st = String(stVals[i][0] || '').trim().toUpperCase();
          if (st === NESTSU_QUEUE.STATUS_PENDING || st === NESTSU_QUEUE.STATUS_PROCESSING) {
            pendingCount++;
          }
        }
      }
    } catch (x) {}

    return {
      ok: true,
      workerOnline: hb.online,
      workerId: hb.workerId,
      lastSeenMs: hb.lastSeenMs,
      pendingCount: pendingCount
    };
  } catch (e) {
    return serverError_(e);
  }
}

function apiNestsuEnqueue(token, rawQuery, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };

    const parsed = detectNestsuQuery_(rawQuery);
    if (!parsed) {
      return {
        ok: false,
        msg: 'Định dạng không hợp lệ. Gửi Số HĐ dạng SGxxxxxxx, MAC modem dạng 5c:18:dd:27:d2:11, tra cứu cước hoặc KPIs.'
      };
    }

    if (parsed.kind === 'kpi') {
      const access = kpiAccessLevel_(s.emp, s.role);
      const effScope = parsed.scope === 'detail' ? (parsed.subScope || 'self') : parsed.scope;
      const effTarget = parsed.scope === 'detail' ? (parsed.subTarget || '') : (parsed.target || '');
      if (effScope !== 'self' && access === 'self') {
        return {
          ok: false,
          forbidden: true,
          msg: 'Bạn chỉ có quyền xem KPIs cá nhân của mình.'
        };
      }
      if (effScope === 'team' && String(effTarget).toUpperCase() === '__SG01__' && access !== 'admin') {
        return {
          ok: false,
          forbidden: true,
          msg: 'Đội trưởng chỉ có quyền xem tổng quan team do mình quản lý.'
        };
      }
    }

    const hb = getNestsuHeartbeat_();
    if (!hb.online) {
      return {
        ok: false,
        workerOffline: true,
        workerOnline: false,
        msg: 'NestSu hiện đang tạm bận hoặc bảo trì kết nối. Bạn vui lòng thử lại sau ít phút nhé!'
      };
    }

    lock.waitLock(15000);
    locked = true;

    const sh = getSheetByGidRequired_(NESTSU_QUEUE.SHEET_ID, NESTSU_QUEUE.GID, 'Nestsu_Queue');
    const meta = ensureSchemaColumns_(sh, NESTSU_QUEUE.HEADER_ROW, NESTSU_QUEUE_SCHEMA_);
    const c = meta.colMap;

    const now = new Date();
    const jobId = 'NS-' + Utilities.formatDate(now, 'Asia/Ho_Chi_Minh', 'yyyyMMddHHmmss') + '-' + String(Math.floor(Math.random() * 9000) + 1000);
    const nowStr = fmtNowVn_();

    const row = new Array(meta.width);
    for (let i = 0; i < row.length; i++) row[i] = '';
    row[c.jobId] = jobId;
    row[c.createdAt] = nowStr;
    row[c.userEmail] = s.email;
    row[c.userName] = s.emp.profile.name || s.email;
    row[c.kind] = parsed.kind;
    row[c.query] = parsed.value;
    row[c.status] = NESTSU_QUEUE.STATUS_PENDING;

    const targetRow = Math.max(NESTSU_QUEUE.HEADER_ROW + 1, sh.getLastRow() + 1);
    if (targetRow > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), targetRow - sh.getMaxRows());
    sh.getRange(targetRow, 1, 1, meta.width).setNumberFormat('@').setValues([row]);
    SpreadsheetApp.flush();

    return {
      ok: true,
      jobId: jobId,
      kind: parsed.kind,
      query: parsed.value,
      status: NESTSU_QUEUE.STATUS_PENDING,
      workerOnline: true,
      workerId: hb.workerId
    };
  } catch (e) {
    return serverError_(e);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function apiNestsuStatus(token, jobId, emailHint) {
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn.' };
    const cleanId = String(jobId || '').trim();
    if (!cleanId) return { ok: false, msg: 'Thiếu Job ID.' };

    const sh = getSheetByGidRequired_(NESTSU_QUEUE.SHEET_ID, NESTSU_QUEUE.GID, 'Nestsu_Queue');
    const meta = ensureSchemaColumns_(sh, NESTSU_QUEUE.HEADER_ROW, NESTSU_QUEUE_SCHEMA_);
    const c = meta.colMap;
    const totalRows = sh.getLastRow() - NESTSU_QUEUE.HEADER_ROW;
    if (totalRows <= 0) return { ok: false, msg: 'Không tìm thấy yêu cầu ' + cleanId };

    const vals = sh.getRange(NESTSU_QUEUE.HEADER_ROW + 1, 1, totalRows, meta.width).getDisplayValues();
    let hitIdx = -1;
    for (let i = vals.length - 1; i >= 0; i--) {
      if (String(vals[i][c.jobId] || '').trim() === cleanId) {
        hitIdx = i;
        break;
      }
    }
    if (hitIdx < 0) return { ok: false, msg: 'Không tìm thấy yêu cầu ' + cleanId };

    const r = vals[hitIdx];
    const ownerEmail = normEmail_(r[c.userEmail] || '');
    if (ownerEmail !== s.email && s.role !== 'Admin') {
      return { ok: false, msg: 'Bạn không có quyền xem kết quả yêu cầu này.' };
    }

    let status = String(r[c.status] || NESTSU_QUEUE.STATUS_PENDING).trim().toUpperCase();
    const createdMs = parseVnDateMs_(r[c.createdAt]);
    if (status === NESTSU_QUEUE.STATUS_PENDING && createdMs > 0 && (Date.now() - createdMs) > NESTSU_QUEUE.PENDING_TTL_SEC * 1000) {
      status = NESTSU_QUEUE.STATUS_EXPIRED;
      sh.getRange(NESTSU_QUEUE.HEADER_ROW + 1 + hitIdx, c.status + 1).setNumberFormat('@').setValue(NESTSU_QUEUE.STATUS_EXPIRED);
    }

    let parsedResult = null;
    const rawJson = String(r[c.resultJson] || '').trim();
    if (rawJson && rawJson !== '[PURGED]' && rawJson.charAt(0) === '{') {
      try { parsedResult = JSON.parse(rawJson); } catch (x) {}
    }

    const hb = getNestsuHeartbeat_();
    return {
      ok: true,
      jobId: cleanId,
      kind: String(r[c.kind] || '').trim(),
      query: String(r[c.query] || '').trim(),
      status: status,
      workerId: String(r[c.workerId] || '').trim(),
      startedAt: String(r[c.startedAt] || '').trim(),
      completedAt: String(r[c.completedAt] || '').trim(),
      result: parsedResult,
      errorMsg: String(r[c.errorMsg] || '').trim(),
      workerOnline: hb.online
    };
  } catch (e) {
    return serverError_(e);
  }
}

function apiNestsuClaim(workerSecret, workerId) {
  const auth = verifyNestsuWorkerSecret_(workerSecret);
  if (!auth.ok) return auth;

  const cleanWorker = String(workerId || 'PC-WORKER').trim().slice(0, 60);
  recordNestsuHeartbeat_(cleanWorker);

  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    lock.waitLock(12000);
    locked = true;

    const sh = getSheetByGidRequired_(NESTSU_QUEUE.SHEET_ID, NESTSU_QUEUE.GID, 'Nestsu_Queue');
    const meta = ensureSchemaColumns_(sh, NESTSU_QUEUE.HEADER_ROW, NESTSU_QUEUE_SCHEMA_);
    const c = meta.colMap;
    const totalRows = sh.getLastRow() - NESTSU_QUEUE.HEADER_ROW;
    if (totalRows <= 0) return { ok: true, job: null };

    const vals = sh.getRange(NESTSU_QUEUE.HEADER_ROW + 1, 1, totalRows, meta.width).getDisplayValues();
    const nowMs = Date.now();
    const nowStr = fmtNowVn_();

    let pickedIdx = -1;
    for (let i = 0; i < vals.length; i++) {
      const st = String(vals[i][c.status] || '').trim().toUpperCase();
      if (st === NESTSU_QUEUE.STATUS_PENDING) {
        const createdMs = parseVnDateMs_(vals[i][c.createdAt]);
        if (createdMs > 0 && (nowMs - createdMs) > NESTSU_QUEUE.PENDING_TTL_SEC * 1000) {
          sh.getRange(NESTSU_QUEUE.HEADER_ROW + 1 + i, c.status + 1).setNumberFormat('@').setValue(NESTSU_QUEUE.STATUS_EXPIRED);
          continue;
        }
        if (pickedIdx < 0) pickedIdx = i;
      } else if (st === NESTSU_QUEUE.STATUS_PROCESSING) {
        const startedMs = parseVnDateMs_(vals[i][c.startedAt]) || parseVnDateMs_(vals[i][c.createdAt]);
        if (startedMs > 0 && (nowMs - startedMs) > NESTSU_QUEUE.PROCESSING_TTL_SEC * 1000) {
          const rowNum = NESTSU_QUEUE.HEADER_ROW + 1 + i;
          sh.getRange(rowNum, c.status + 1).setNumberFormat('@').setValue(NESTSU_QUEUE.STATUS_ERROR);
          sh.getRange(rowNum, c.errorMsg + 1).setNumberFormat('@').setValue('NestSu đang xử lý quá thời gian chờ, bạn vui lòng thử lại.');
          sh.getRange(rowNum, c.completedAt + 1).setNumberFormat('@').setValue(nowStr);
        }
      }
    }

    if (pickedIdx < 0) return { ok: true, job: null };

    const rowNum = NESTSU_QUEUE.HEADER_ROW + 1 + pickedIdx;
    sh.getRange(rowNum, c.status + 1).setNumberFormat('@').setValue(NESTSU_QUEUE.STATUS_PROCESSING);
    sh.getRange(rowNum, c.workerId + 1).setNumberFormat('@').setValue(cleanWorker);
    sh.getRange(rowNum, c.startedAt + 1).setNumberFormat('@').setValue(nowStr);
    SpreadsheetApp.flush();

    const r = vals[pickedIdx];
    const jobKind = String(r[c.kind] || '').trim();
    const jobEmail = normEmail_(r[c.userEmail] || '');
    const jobObj = {
      jobId: String(r[c.jobId] || '').trim(),
      kind: jobKind,
      query: String(r[c.query] || '').trim(),
      userEmail: jobEmail,
      userName: String(r[c.userName] || '').trim(),
      createdAt: String(r[c.createdAt] || '').trim()
    };
    if (jobKind.toLowerCase() === 'kpi' && jobEmail) {
      try {
        const emp = findEmployee_(jobEmail);
        const prof = emp && emp.profile ? emp.profile : {};
        jobObj.userInside = String(prof.inside || '').trim();
        jobObj.userCode = String(prof.code || '').trim();
        jobObj.userRole = emp ? roleOf_(jobEmail, emp.role) : 'User';
        jobObj.userTitle = String(prof.title || '').trim();
        if (prof.name) jobObj.userName = String(prof.name).trim();
      } catch (empErr) {
        jobObj.userInside = '';
        jobObj.userCode = '';
        jobObj.userRole = 'User';
        jobObj.userTitle = '';
      }
    }
    return { ok: true, job: jobObj };
  } catch (e) {
    return serverError_(e);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function apiNestsuComplete(workerSecret, jobId, status, resultJson, errorMsg, workerId) {
  const auth = verifyNestsuWorkerSecret_(workerSecret);
  if (!auth.ok) return auth;

  recordNestsuHeartbeat_(workerId);
  const cleanId = String(jobId || '').trim();
  if (!cleanId) return { ok: false, msg: 'Thiếu Job ID.' };

  const normStatus = String(status || NESTSU_QUEUE.STATUS_DONE).trim().toUpperCase();
  const finalStatus = normStatus === NESTSU_QUEUE.STATUS_ERROR ? NESTSU_QUEUE.STATUS_ERROR : NESTSU_QUEUE.STATUS_DONE;

  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    lock.waitLock(15000);
    locked = true;

    const sh = getSheetByGidRequired_(NESTSU_QUEUE.SHEET_ID, NESTSU_QUEUE.GID, 'Nestsu_Queue');
    const meta = ensureSchemaColumns_(sh, NESTSU_QUEUE.HEADER_ROW, NESTSU_QUEUE_SCHEMA_);
    const c = meta.colMap;
    const totalRows = sh.getLastRow() - NESTSU_QUEUE.HEADER_ROW;
    if (totalRows <= 0) return { ok: false, msg: 'Không tìm thấy Job ' + cleanId };

    const vals = sh.getRange(NESTSU_QUEUE.HEADER_ROW + 1, 1, totalRows, meta.width).getDisplayValues();
    let hitIdx = -1;
    for (let i = vals.length - 1; i >= 0; i--) {
      if (String(vals[i][c.jobId] || '').trim() === cleanId) {
        hitIdx = i;
        break;
      }
    }
    if (hitIdx < 0) return { ok: false, msg: 'Không tìm thấy Job ' + cleanId };

    const rowNum = NESTSU_QUEUE.HEADER_ROW + 1 + hitIdx;
    const nowStr = fmtNowVn_();
    const jsonText = typeof resultJson === 'string'
      ? resultJson
      : (resultJson ? JSON.stringify(resultJson) : '');

    sh.getRange(rowNum, c.status + 1).setNumberFormat('@').setValue(finalStatus);
    sh.getRange(rowNum, c.completedAt + 1).setNumberFormat('@').setValue(nowStr);
    if (jsonText) {
      sh.getRange(rowNum, c.resultJson + 1).setNumberFormat('@').setValue(jsonText.slice(0, 48000));
    }
    if (errorMsg) {
      sh.getRange(rowNum, c.errorMsg + 1).setNumberFormat('@').setValue(String(errorMsg).slice(0, 1000));
    }
    SpreadsheetApp.flush();

    pruneNestsuQueue_(sh, meta);
    return { ok: true, jobId: cleanId, status: finalStatus };
  } catch (e) {
    return serverError_(e);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

/* ===================== Chatbot NESTSU: Quản lý AU / KTV & Tuyến đường (GID 1939803573) ===================== */

const AU_PLACEHOLDER_SET_ = {
  '': true, '-': true, '—': true, '–': true, '0': true,
  'n/a': true, '#n/a': true, 'na': true, 'null': true, 'none': true,
  'trong': true, 'chua phan cong': true, 'chua co': true, 'khong co': true,
  'chua cap nhat': true, 'khong xac dinh': true
};

function auFoldVi_(val) {
  const s = String(val === null || val === undefined ? '' : val);
  const nfc = typeof s.normalize === 'function' ? s.normalize('NFC') : s;
  const low = nfc.toLowerCase().replace(/đ/g, 'd');
  const stripped = typeof low.normalize === 'function'
    ? low.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    : low;
  return stripped.replace(/\s+/g, ' ').trim();
}

function auCleanText_(val) {
  const s = String(val === null || val === undefined ? '' : val);
  const nfc = typeof s.normalize === 'function' ? s.normalize('NFC') : s;
  return nfc.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim();
}

function auCleanKtv_(val) {
  const raw = auCleanText_(val);
  if (!raw) return null;
  const folded = auFoldVi_(raw);
  if (AU_PLACEHOLDER_SET_[folded]) return null;
  const key = raw.replace(/\s+/g, '').toLowerCase();
  if (!key || AU_PLACEHOLDER_SET_[key]) return null;
  return { raw: raw, key: key };
}

function auNormStreet_(val) {
  const clean = auCleanText_(val);
  if (!clean) {
    return { key: '__BLANK__', label: NESTSU_AU.BLANK_STREET_LABEL, isBlank: true };
  }
  const folded = auFoldVi_(clean);
  if (AU_PLACEHOLDER_SET_[folded] || clean === '?' || clean === '.') {
    return { key: '__BLANK__', label: NESTSU_AU.BLANK_STREET_LABEL, isBlank: true };
  }
  return { key: clean.toLowerCase(), label: clean, isBlank: false };
}

function auStatusKind_(val) {
  const f = auFoldVi_(val);
  if (!f) return 'other';
  if (f === 'active' || f.indexOf('dang hoat dong') >= 0 || f.indexOf('hoat dong') >= 0) return 'active';
  if (f.indexOf('tam ngung') >= 0 || f.indexOf('ngung') >= 0 || f.indexOf('suspend') >= 0) return 'suspended';
  return 'other';
}

function auEscapeRegex_(s) {
  return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function auByteLength_(str) {
  const s = String(str || '');
  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.newBlob === 'function') {
    try { return Utilities.newBlob(s).getBytes().length; } catch (e) {}
  }
  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) { bytes += 4; i++; }
    else bytes += 3;
  }
  return bytes;
}

function auResolveColumns_(sh) {
  const lastCol = Math.max(sh.getLastColumn(), 1);
  const rawHeaders = sh.getRange(NESTSU_AU.HEADER_ROW, 1, 1, lastCol).getDisplayValues()[0];
  const folded = rawHeaders.map(function (h) { return auFoldVi_(h); });
  const findCol = function (aliases, fallback) {
    for (let a = 0; a < aliases.length; a++) {
      const idx = folded.indexOf(aliases[a]);
      if (idx >= 0) return idx + 1;
    }
    return fallback <= lastCol ? fallback : 0;
  };
  return {
    lastCol: lastCol,
    shd: findCol(['so hop dong', 'shd', 'so hd', 'contract'], NESTSU_AU.COL_SHD),
    block: findCol(['block'], NESTSU_AU.COL_BLOCK),
    ktvMain: findCol(['ktv chinh', 'ktv phu trach'], NESTSU_AU.COL_KTV_MAIN),
    ktvSub: findCol(['ktv kiem nhiem'], NESTSU_AU.COL_KTV_SUB),
    ward: findCol(['phuong/xa', 'phuong xa', 'phuong'], NESTSU_AU.COL_WARD),
    street: findCol(['ten duong', 'tuyen duong', 'duong'], NESTSU_AU.COL_STREET),
    service: findCol(['loai dich vu', 'dich vu'], NESTSU_AU.COL_SERVICE),
    status: findCol(['tinh trang hd', 'trang thai hd', 'tinh trang', 'trang thai'], NESTSU_AU.COL_STATUS),
    tapDiem: findCol(['tap diem'], NESTSU_AU.COL_TAP_DIEM)
  };
}

function auLoadEmployeeDir_() {
  let cache = null;
  try { cache = CacheService.getScriptCache(); } catch (e) {}
  if (cache) {
    try {
      const hit = cache.get(NESTSU_AU.CACHE_KEY_EMP);
      if (hit) {
        const parsed = JSON.parse(hit);
        if (parsed && parsed.byInside && Array.isArray(parsed.list)) return parsed;
      }
    } catch (e) {}
  }

  const sh = getDataSheet_();
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  const dir = { byInside: {}, list: [] };
  if (lastRow <= CONFIG.HEADER_ROW || lastCol <= 0) return dir;

  const headers = sh.getRange(CONFIG.HEADER_ROW, 1, 1, lastCol).getDisplayValues()[0].map(auFoldVi_);
  const colIdx = function (aliases, fallback1) {
    for (let a = 0; a < aliases.length; a++) {
      const idx = headers.indexOf(aliases[a]);
      if (idx >= 0) return idx;
    }
    return fallback1 && fallback1 <= lastCol ? (fallback1 - 1) : -1;
  };

  const cName = colIdx(['ho ten nv', 'ho va ten'], 5);
  const cCode = colIdx(['ma nv', 'msnv'], 6);
  const cInside = colIdx(['inside account', 'account inside', 'tai khoan inside'], 7);
  const cBlock = colIdx(['block'], 4);
  const cStatus = colIdx(['tinh trang tai khoan'], 13);
  const cLeaderCode = colIdx(['ma nv doi truong', 'ma doi truong'], 24);
  const cLeaderName = colIdx(['ho ten doi truong', 'doi truong'], 25);

  const maxIdx = Math.max(cName, cCode, cInside, cBlock, cStatus, cLeaderCode, cLeaderName);
  if (maxIdx < 0) return dir;

  const n = lastRow - CONFIG.HEADER_ROW;
  const rows = sh.getRange(CONFIG.HEADER_ROW + 1, 1, n, maxIdx + 1).getDisplayValues();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const name = cName >= 0 ? auCleanText_(r[cName]) : '';
    const code = cCode >= 0 ? auCleanText_(r[cCode]).toUpperCase() : '';
    const insideRaw = cInside >= 0 ? auCleanText_(r[cInside]) : '';
    const insideCleaned = auCleanKtv_(insideRaw);
    const ik = insideCleaned ? insideCleaned.key : '';
    if (!name && !code && !ik) continue;
    const rec = {
      i: insideCleaned ? insideCleaned.raw : '',
      ik: ik,
      n: name,
      c: code,
      b: cBlock >= 0 ? auCleanText_(r[cBlock]) : '',
      lc: cLeaderCode >= 0 ? auCleanText_(r[cLeaderCode]).toUpperCase() : '',
      ln: cLeaderName >= 0 ? auCleanText_(r[cLeaderName]) : '',
      st: cStatus >= 0 ? auCleanText_(r[cStatus]) : ''
    };
    dir.list.push(rec);
    if (ik && !dir.byInside[ik]) {
      dir.byInside[ik] = rec;
    }
  }

  if (cache) {
    try {
      const json = JSON.stringify(dir);
      if (auByteLength_(json) <= NESTSU_AU.MAX_CACHE_BYTES) {
        cache.put(NESTSU_AU.CACHE_KEY_EMP, json, NESTSU_AU.EMP_CACHE_TTL_SEC);
      }
    } catch (e) {}
  }
  return dir;
}

function auFormatKtv_(cleaned, dir) {
  if (!cleaned) return null;
  const rec = dir && dir.byInside ? dir.byInside[cleaned.key] : null;
  const name = rec && rec.n ? rec.n : '';
  return {
    account: cleaned.raw,
    name: name,
    label: name ? (name + ' (' + cleaned.raw + ')') : cleaned.raw
  };
}

function auIsInLeaderTeam_(rec, callerInsideKey, callerCode, callerNameFold) {
  if (!rec) return false;
  if (callerInsideKey && rec.ik && rec.ik === callerInsideKey) return true;
  if (callerCode && rec.lc && rec.lc === callerCode) return true;
  if (callerNameFold && rec.ln && auFoldVi_(rec.ln) === callerNameFold) return true;
  return false;
}

function auResolveTarget_(callerEmp, callerRole, rawTarget, dir) {
  const level = kpiAccessLevel_(callerEmp, callerRole);
  const profile = callerEmp && callerEmp.profile ? callerEmp.profile : {};
  const callerInside = auCleanKtv_(profile.inside);
  const callerInsideKey = callerInside ? callerInside.key : '';
  const callerCode = auCleanText_(profile.code).toUpperCase();
  const callerName = auCleanText_(profile.name);
  const callerNameFold = auFoldVi_(callerName);

  const cleanTarget = auCleanText_(rawTarget);
  const selfResult = function () {
    if (!callerInside) {
      return {
        ok: false,
        status: 'NO_IDENTITY',
        msg: 'Tài khoản của bạn chưa được gắn mã tài khoản kỹ thuật trong danh sách nhân sự nên NestSu chưa thể đếm AU.'
      };
    }
    const rec = dir && dir.byInside ? dir.byInside[callerInside.key] : null;
    return {
      ok: true,
      isSelf: true,
      access: level,
      insideKey: callerInside.key,
      account: callerInside.raw,
      name: callerName || (rec ? rec.n : ''),
      code: callerCode || (rec ? rec.c : ''),
      block: auCleanText_(profile.block) || (rec ? rec.b : ''),
      unmappedAccount: false
    };
  };

  if (!cleanTarget) return selfResult();

  const targetKey = cleanTarget.replace(/\s+/g, '').toLowerCase();
  const targetUpper = cleanTarget.toUpperCase();
  const targetFold = auFoldVi_(cleanTarget);

  if (
    (callerInsideKey && targetKey === callerInsideKey) ||
    (callerCode && targetUpper === callerCode) ||
    (callerNameFold && targetFold === callerNameFold)
  ) {
    return selfResult();
  }

  if (level === 'self') {
    return {
      ok: false,
      status: 'FORBIDDEN',
      msg: 'Bạn chỉ có quyền xem thống kê AU và tuyến đường của chính mình.'
    };
  }

  const list = (dir && Array.isArray(dir.list)) ? dir.list : [];
  const wordRe = targetFold ? new RegExp('(^|\\s)' + auEscapeRegex_(targetFold) + '(\\s|$)') : null;
  const isSingleWord = targetFold && targetFold.indexOf(' ') < 0;
  const tiers = [[], [], [], [], [], []];
  for (let i = 0; i < list.length; i++) {
    const rec = list[i];
    const nameFold = auFoldVi_(rec.n);
    const words = nameFold ? nameFold.split(' ') : [];
    const lastWord = words.length > 0 ? words[words.length - 1] : '';
    if (rec.ik && rec.ik === targetKey) {
      tiers[0].push(rec);
    } else if (rec.c && rec.c === targetUpper) {
      tiers[1].push(rec);
    } else if (nameFold && nameFold === targetFold) {
      tiers[2].push(rec);
    } else if (isSingleWord && lastWord && lastWord === targetFold) {
      tiers[3].push(rec);
    } else if (wordRe && nameFold && wordRe.test(nameFold)) {
      tiers[4].push(rec);
    } else if (targetKey.length >= 3 && rec.ik && rec.ik.indexOf(targetKey) >= 0) {
      tiers[5].push(rec);
    }
  }

  let matched = [];
  for (let t = 0; t < tiers.length; t++) {
    if (tiers[t].length > 0) { matched = tiers[t]; break; }
  }

  // Khử trùng lặp theo insideKey (hoặc mã NV nếu chưa có inside)
  const seen = Object.create(null);
  const uniq = [];
  for (let i = 0; i < matched.length; i++) {
    const m = matched[i];
    const dk = m.ik || ('code:' + m.c) || ('name:' + auFoldVi_(m.n));
    if (seen[dk]) continue;
    seen[dk] = true;
    uniq.push(m);
  }
  matched = uniq;

  if (level === 'team_lead' && matched.length > 0) {
    const inTeam = matched.filter(function (m) {
      return auIsInLeaderTeam_(m, callerInsideKey, callerCode, callerNameFold);
    });
    if (inTeam.length === 0) {
      return {
        ok: false,
        status: 'FORBIDDEN',
        msg: 'Đội trưởng chỉ có quyền xem thống kê AU và tuyến đường của nhân sự thuộc đội mình quản lý.'
      };
    }
    matched = inTeam;
  }

  if (matched.length === 0) {
    if (level === 'admin' && /^[a-z0-9._\-]{3,40}$/i.test(cleanTarget) && cleanTarget.indexOf('.') >= 0) {
      return {
        ok: true,
        isSelf: false,
        access: level,
        insideKey: targetKey,
        account: cleanTarget,
        name: '',
        code: '',
        block: '',
        unmappedAccount: true
      };
    }
    return {
      ok: false,
      status: 'NO_DATA',
      target: cleanTarget,
      msg: 'Không tìm thấy nhân sự nào khớp với "' + cleanTarget + '" trong danh sách nhân sự.'
    };
  }

  if (matched.length > 1) {
    return {
      ok: false,
      status: 'AMBIGUOUS',
      target: cleanTarget,
      msg: 'Tìm thấy ' + matched.length + ' nhân sự khớp với "' + cleanTarget + '". Bạn chọn đúng một người bên dưới nhé.',
      candidates: matched.slice(0, 8).map(function (m) {
        return { account: m.i, name: m.n, code: m.c, block: m.b };
      })
    };
  }

  const one = matched[0];
  if (!one.ik) {
    return {
      ok: false,
      status: 'NO_IDENTITY',
      targetName: one.n,
      msg: 'Nhân sự ' + (one.n || cleanTarget) + ' chưa được gắn mã tài khoản kỹ thuật trong danh sách nhân sự.'
    };
  }
  return {
    ok: true,
    isSelf: one.ik === callerInsideKey,
    access: level,
    insideKey: one.ik,
    account: one.i,
    name: one.n,
    code: one.c,
    block: one.b,
    unmappedAccount: false
  };
}

function auEmptyRecord_() {
  return { m: 0, a: 0, s: 0, o: 0, d: 0, k: 0, st: [] };
}

function auRebuildAllKtvCache_(sh, cols, cache) {
  const n = sh.getLastRow() - NESTSU_AU.HEADER_ROW;
  const updatedAt = fmtNowVn_();
  const records = Object.create(null);

  if (n > 0 && cols.shd > 0 && cols.ktvMain > 0) {
    const startRow = NESTSU_AU.HEADER_ROW + 1;
    const shdCol = sh.getRange(startRow, cols.shd, n, 1).getValues();
    let ktvMainCol = null;
    let ktvSubCol = null;
    let ktvPair = null;
    if (cols.ktvSub === cols.ktvMain + 1) {
      ktvPair = sh.getRange(startRow, cols.ktvMain, n, 2).getValues();
    } else {
      ktvMainCol = sh.getRange(startRow, cols.ktvMain, n, 1).getValues();
      ktvSubCol = cols.ktvSub > 0 ? sh.getRange(startRow, cols.ktvSub, n, 1).getValues() : null;
    }
    const streetCol = cols.street > 0 ? sh.getRange(startRow, cols.street, n, 1).getValues() : null;
    const statusCol = cols.status > 0 ? sh.getRange(startRow, cols.status, n, 1).getValues() : null;

    const buckets = Object.create(null);
    const getBucket = function (key) {
      if (!buckets[key]) {
        buckets[key] = {
          mainShds: Object.create(null),
          subShds: Object.create(null),
          dupMain: 0
        };
      }
      return buckets[key];
    };

    for (let i = 0; i < n; i++) {
      const shd = String(shdCol[i][0] === null || shdCol[i][0] === undefined ? '' : shdCol[i][0])
        .replace(/\s+/g, '')
        .toUpperCase();
      if (!shd) continue;

      const rawMain = ktvPair ? ktvPair[i][0] : ktvMainCol[i][0];
      const rawSub = ktvPair ? ktvPair[i][1] : (ktvSubCol ? ktvSubCol[i][0] : '');
      const mainKtv = auCleanKtv_(rawMain);
      const subKtv = auCleanKtv_(rawSub);

      if (mainKtv) {
        const b = getBucket(mainKtv.key);
        const stInfo = auNormStreet_(streetCol ? streetCol[i][0] : '');
        const stKind = auStatusKind_(statusCol ? statusCol[i][0] : '');
        const prev = b.mainShds[shd];
        if (!prev) {
          b.mainShds[shd] = { sk: stInfo.key, sl: stInfo.label, sb: stInfo.isBlank, st: stKind };
        } else {
          b.dupMain++;
          // Ưu tiên giữ tuyến đường hợp lệ & trạng thái Active nếu có dòng trùng SHD
          if (prev.sb && !stInfo.isBlank) {
            prev.sk = stInfo.key;
            prev.sl = stInfo.label;
            prev.sb = false;
          }
          if (prev.st !== 'active' && stKind === 'active') {
            prev.st = 'active';
          }
        }
      }

      if (subKtv) {
        const bs = getBucket(subKtv.key);
        bs.subShds[shd] = true;
      }
    }

    const keys = Object.keys(buckets);
    for (let ki = 0; ki < keys.length; ki++) {
      const k = keys[ki];
      const b = buckets[k];
      let totalMain = 0;
      let activeMain = 0;
      let suspendedMain = 0;
      let otherMain = 0;
      const streetMap = Object.create(null);

      const mainIds = Object.keys(b.mainShds);
      for (let j = 0; j < mainIds.length; j++) {
        const info = b.mainShds[mainIds[j]];
        totalMain++;
        if (info.st === 'active') activeMain++;
        else if (info.st === 'suspended') suspendedMain++;
        else otherMain++;

        let entry = streetMap[info.sk];
        if (!entry) {
          entry = { k: info.sk, l: info.sl, b: info.sb ? 1 : 0, c: 0 };
          streetMap[info.sk] = entry;
        }
        entry.c++;
      }

      let totalSub = 0;
      const subIds = Object.keys(b.subShds);
      for (let j = 0; j < subIds.length; j++) {
        if (!b.mainShds[subIds[j]]) totalSub++;
      }

      const streetList = Object.keys(streetMap).map(function (sk) { return streetMap[sk]; });
      streetList.sort(function (x, y) {
        if (y.c !== x.c) return y.c - x.c;
        if (x.b !== y.b) return x.b - y.b;
        return x.l < y.l ? -1 : (x.l > y.l ? 1 : 0);
      });

      records[k] = {
        m: totalMain,
        a: activeMain,
        s: suspendedMain,
        o: otherMain,
        d: b.dupMain,
        k: totalSub,
        st: streetList.map(function (x) { return [x.l, x.c, x.b]; })
      };
    }
  }

  const allKeys = Object.keys(records);
  const meta = { updatedAt: updatedAt, totalRows: Math.max(n, 0), ktvCount: allKeys.length };

  if (cache) {
    try {
      const batch = {};
      let batchBytes = 0;
      let batchCount = 0;
      const flushBatch = function () {
        if (batchCount === 0) return;
        if (typeof cache.putAll === 'function') {
          cache.putAll(batch, NESTSU_AU.CACHE_TTL_SEC);
        } else {
          Object.keys(batch).forEach(function (bk) { cache.put(bk, batch[bk], NESTSU_AU.CACHE_TTL_SEC); });
        }
        Object.keys(batch).forEach(function (bk) { delete batch[bk]; });
        batchBytes = 0;
        batchCount = 0;
      };

      for (let i = 0; i < allKeys.length; i++) {
        const k = allKeys[i];
        const json = JSON.stringify(records[k]);
        const bytes = auByteLength_(json);
        if (bytes > NESTSU_AU.MAX_CACHE_BYTES) {
          continue;
        }
        if (batchCount >= 180 || batchBytes + bytes > 450000) {
          flushBatch();
        }
        batch[NESTSU_AU.CACHE_PREFIX_KTV + k] = json;
        batchBytes += bytes;
        batchCount++;
      }
      flushBatch();

      const keysJson = JSON.stringify(allKeys);
      if (auByteLength_(keysJson) <= NESTSU_AU.MAX_CACHE_BYTES) {
        cache.put(NESTSU_AU.CACHE_KEY_KEYS, keysJson, NESTSU_AU.CACHE_TTL_SEC);
      }
      cache.put(NESTSU_AU.CACHE_KEY_META, JSON.stringify(meta), NESTSU_AU.CACHE_TTL_SEC);
    } catch (e) {}
  }

  return { records: records, meta: meta };
}

function auReadCachedRecord_(cache, insideKey) {
  if (!cache) return null;
  try {
    const metaRaw = cache.get(NESTSU_AU.CACHE_KEY_META);
    if (!metaRaw) return null;
    const meta = JSON.parse(metaRaw);
    const raw = cache.get(NESTSU_AU.CACHE_PREFIX_KTV + insideKey);
    if (raw) {
      return { record: JSON.parse(raw), meta: meta };
    }
    const keysRaw = cache.get(NESTSU_AU.CACHE_KEY_KEYS);
    if (keysRaw) {
      const keys = JSON.parse(keysRaw);
      if (Array.isArray(keys) && keys.indexOf(insideKey) < 0) {
        return { record: auEmptyRecord_(), meta: meta };
      }
    }
  } catch (e) {}
  return null;
}

function auGetKtvRecord_(insideKey, forceRefresh) {
  let cache = null;
  try { cache = CacheService.getScriptCache(); } catch (e) {}

  let shouldForce = !!forceRefresh;
  let refreshCooldown = false;
  if (shouldForce && cache) {
    try {
      if (cache.get(NESTSU_AU.CACHE_KEY_REFRESH)) {
        shouldForce = false;
        refreshCooldown = true;
      }
    } catch (e) {}
  }

  if (!shouldForce) {
    const cached = auReadCachedRecord_(cache, insideKey);
    if (cached) {
      return {
        record: cached.record,
        meta: cached.meta,
        fromCache: true,
        refreshCooldown: refreshCooldown
      };
    }
  }

  let lock = null;
  let locked = false;
  try {
    if (typeof LockService !== 'undefined' && LockService && typeof LockService.getScriptLock === 'function') {
      lock = LockService.getScriptLock();
      locked = lock.tryLock(15000);
    }
    if (!shouldForce) {
      const cachedAgain = auReadCachedRecord_(cache, insideKey);
      if (cachedAgain) {
        return {
          record: cachedAgain.record,
          meta: cachedAgain.meta,
          fromCache: true,
          refreshCooldown: refreshCooldown
        };
      }
    } else if (cache) {
      try { cache.put(NESTSU_AU.CACHE_KEY_REFRESH, '1', NESTSU_AU.REFRESH_COOLDOWN_SEC); } catch (e) {}
    }

    const sh = getSheetByGidRequired_(NESTSU_AU.SHEET_ID, NESTSU_AU.GID, 'Quản lý AU');
    const cols = auResolveColumns_(sh);
    if (cols.shd <= 0 || cols.ktvMain <= 0) {
      throw new Error('Không tìm thấy cột Số hợp đồng hoặc KTV Chính');
    }
    const built = auRebuildAllKtvCache_(sh, cols, cache);
    return {
      record: built.records[insideKey] || auEmptyRecord_(),
      meta: built.meta,
      fromCache: false,
      refreshCooldown: false
    };
  } finally {
    if (locked && lock) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function apiNestsuAuByShd(token, rawShd, emailHint) {
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };

    const shd = String(rawShd || '').replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._\-\/]{4,24}$/.test(shd)) {
      return { ok: true, status: 'INVALID', shd: shd, msg: 'Số Hợp Đồng không hợp lệ.' };
    }

    const sh = getSheetByGidRequired_(NESTSU_AU.SHEET_ID, NESTSU_AU.GID, 'Quản lý AU');
    const cols = auResolveColumns_(sh);
    if (cols.shd <= 0 || cols.ktvMain <= 0) {
      return { ok: true, status: 'UNAVAILABLE', shd: shd };
    }

    const n = sh.getLastRow() - NESTSU_AU.HEADER_ROW;
    const nowStr = fmtNowVn_();
    if (n <= 0) {
      return { ok: true, status: 'NO_DATA', shd: shd, matches: [], matchCount: 0, updatedAt: nowStr };
    }

    const pattern = '^\\s*' + auEscapeRegex_(shd) + '\\s*$';
    const foundRanges = sh.getRange(NESTSU_AU.HEADER_ROW + 1, cols.shd, n, 1)
      .createTextFinder(pattern)
      .useRegularExpression(true)
      .matchCase(false)
      .findAll();

    if (!foundRanges || foundRanges.length === 0) {
      return { ok: true, status: 'NO_DATA', shd: shd, matches: [], matchCount: 0, updatedAt: nowStr };
    }

    const readWidth = Math.max(
      cols.shd, cols.block, cols.ktvMain, cols.ktvSub,
      cols.ward, cols.street, cols.service, cols.status, cols.tapDiem
    );
    const seenRows = Object.create(null);
    const rawMatches = [];
    for (let i = 0; i < foundRanges.length && rawMatches.length < NESTSU_AU.MAX_SHD_MATCHES; i++) {
      const rowNum = foundRanges[i].getRow();
      if (seenRows[rowNum]) continue;
      seenRows[rowNum] = true;
      const row = sh.getRange(rowNum, 1, 1, readWidth).getDisplayValues()[0];
      const cellShd = String(row[cols.shd - 1] || '').replace(/\s+/g, '').toUpperCase();
      if (cellShd !== shd) continue;
      rawMatches.push({ rowNum: rowNum, row: row });
    }

    if (rawMatches.length === 0) {
      return { ok: true, status: 'NO_DATA', shd: shd, matches: [], matchCount: 0, updatedAt: nowStr };
    }

    const dir = auLoadEmployeeDir_();
    const pick = function (row, col) { return col > 0 ? auCleanText_(row[col - 1]) : ''; };
    const matches = rawMatches.map(function (item) {
      const r = item.row;
      return {
        shd: shd,
        ktvMain: auFormatKtv_(auCleanKtv_(cols.ktvMain > 0 ? r[cols.ktvMain - 1] : ''), dir),
        ktvSub: auFormatKtv_(auCleanKtv_(cols.ktvSub > 0 ? r[cols.ktvSub - 1] : ''), dir),
        street: pick(r, cols.street),
        ward: pick(r, cols.ward),
        block: pick(r, cols.block),
        service: pick(r, cols.service),
        status: pick(r, cols.status),
        tapDiem: pick(r, cols.tapDiem),
        rowNum: item.rowNum
      };
    });

    return {
      ok: true,
      status: 'FOUND',
      shd: shd,
      matches: matches,
      matchCount: matches.length,
      truncated: foundRanges.length > NESTSU_AU.MAX_SHD_MATCHES,
      updatedAt: nowStr
    };
  } catch (e) {
    return serverError_(e);
  }
}

function auBuildKtvInfo_(resolved) {
  return {
    account: resolved.account,
    name: resolved.name,
    label: resolved.name ? (resolved.name + ' (' + resolved.account + ')') : resolved.account,
    code: resolved.code,
    block: resolved.block,
    isSelf: resolved.isSelf
  };
}

function apiNestsuAuSummary(token, rawTarget, forceRefresh, emailHint) {
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };

    const dir = auLoadEmployeeDir_();
    const resolved = auResolveTarget_(s.emp, s.role, rawTarget, dir);
    if (!resolved.ok) {
      return {
        ok: true,
        status: resolved.status,
        msg: resolved.msg,
        target: resolved.target,
        targetName: resolved.targetName,
        candidates: resolved.candidates
      };
    }

    const got = auGetKtvRecord_(resolved.insideKey, !!forceRefresh);
    const rec = got.record || auEmptyRecord_();
    const threshold = NESTSU_AU.STREET_MAJOR_THRESHOLD;
    let majorStreetCount = 0;
    let majorCustomerCount = 0;
    let smallStreetCount = 0;
    let smallCustomerCount = 0;
    const streets = Array.isArray(rec.st) ? rec.st : [];
    for (let i = 0; i < streets.length; i++) {
      const cnt = Number(streets[i][1]) || 0;
      if (cnt > threshold) {
        majorStreetCount++;
        majorCustomerCount += cnt;
      } else {
        smallStreetCount++;
        smallCustomerCount += cnt;
      }
    }

    if (resolved.unmappedAccount && rec.m === 0 && rec.k === 0) {
      return {
        ok: true,
        status: 'NO_DATA',
        target: resolved.account,
        msg: 'Không tìm thấy hợp đồng nào gắn với tài khoản "' + resolved.account + '".',
        updatedAt: got.meta ? got.meta.updatedAt : fmtNowVn_()
      };
    }

    return {
      ok: true,
      status: 'FOUND',
      access: resolved.access,
      ktv: auBuildKtvInfo_(resolved),
      totalMain: rec.m,
      activeMain: rec.a,
      suspendedMain: rec.s,
      otherMain: rec.o,
      duplicateMain: rec.d,
      totalSub: rec.k,
      threshold: threshold,
      totalStreets: streets.length,
      majorStreetCount: majorStreetCount,
      majorCustomerCount: majorCustomerCount,
      smallStreetCount: smallStreetCount,
      smallCustomerCount: smallCustomerCount,
      updatedAt: got.meta ? got.meta.updatedAt : fmtNowVn_(),
      fromCache: got.fromCache,
      refreshCooldown: got.refreshCooldown
    };
  } catch (e) {
    return serverError_(e);
  }
}

function apiNestsuAuStreets(token, rawTarget, includeSmall, rawStreetQuery, forceRefresh, emailHint) {
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };

    const dir = auLoadEmployeeDir_();
    const resolved = auResolveTarget_(s.emp, s.role, rawTarget, dir);
    if (!resolved.ok) {
      return {
        ok: true,
        status: resolved.status,
        msg: resolved.msg,
        target: resolved.target,
        targetName: resolved.targetName,
        candidates: resolved.candidates
      };
    }

    const got = auGetKtvRecord_(resolved.insideKey, !!forceRefresh);
    const rec = got.record || auEmptyRecord_();
    const threshold = NESTSU_AU.STREET_MAJOR_THRESHOLD;

    if (resolved.unmappedAccount && rec.m === 0 && rec.k === 0) {
      return {
        ok: true,
        status: 'NO_DATA',
        target: resolved.account,
        msg: 'Không tìm thấy hợp đồng nào gắn với tài khoản "' + resolved.account + '".',
        updatedAt: got.meta ? got.meta.updatedAt : fmtNowVn_()
      };
    }

    const rawStreets = Array.isArray(rec.st) ? rec.st : [];
    const streetQuery = auCleanText_(rawStreetQuery);
    const base = {
      ok: true,
      status: 'FOUND',
      access: resolved.access,
      ktv: auBuildKtvInfo_(resolved),
      threshold: threshold,
      totalMain: rec.m,
      activeMain: rec.a,
      suspendedMain: rec.s,
      otherMain: rec.o,
      duplicateMain: rec.d,
      totalSub: rec.k,
      totalStreets: rawStreets.length,
      updatedAt: got.meta ? got.meta.updatedAt : fmtNowVn_(),
      fromCache: got.fromCache,
      refreshCooldown: got.refreshCooldown
    };

    if (streetQuery) {
      const qFold = auFoldVi_(streetQuery);
      const qAlt = qFold.replace(/^duong\s+/, '').trim();
      const runStreetSearch = function (needle) {
        const exact = [];
        const partial = [];
        if (!needle) return exact;
        for (let i = 0; i < rawStreets.length; i++) {
          const label = String(rawStreets[i][0] || '');
          const count = Number(rawStreets[i][1]) || 0;
          const isBlank = !!rawStreets[i][2];
          const lFold = auFoldVi_(label);
          if (lFold === needle) exact.push({ street: label, count: count, isBlank: isBlank });
          else if (lFold.indexOf(needle) >= 0) partial.push({ street: label, count: count, isBlank: isBlank });
        }
        return exact.length > 0 ? exact : partial;
      };
      let matched = runStreetSearch(qFold);
      if (matched.length === 0 && qAlt && qAlt !== qFold) {
        matched = runStreetSearch(qAlt);
      }
      let matchedTotal = 0;
      for (let i = 0; i < matched.length; i++) matchedTotal += matched[i].count;
      base.mode = 'search';
      base.streetQuery = streetQuery;
      base.matched = matched.slice(0, 40);
      base.matchedCount = matched.length;
      base.matchedTotal = matchedTotal;
      return base;
    }

    const major = [];
    const smallAll = [];
    let smallCustomerCount = 0;
    for (let i = 0; i < rawStreets.length; i++) {
      const item = {
        street: String(rawStreets[i][0] || ''),
        count: Number(rawStreets[i][1]) || 0,
        isBlank: !!rawStreets[i][2]
      };
      if (item.count > threshold) {
        major.push(item);
      } else {
        smallAll.push(item);
        smallCustomerCount += item.count;
      }
    }

    base.mode = 'list';
    base.major = major;
    base.smallSummary = {
      streetCount: smallAll.length,
      customerCount: smallCustomerCount
    };
    base.includeSmall = !!includeSmall;
    base.small = includeSmall ? smallAll.slice(0, NESTSU_AU.MAX_SMALL_STREETS) : [];
    base.smallTruncated = !!includeSmall && smallAll.length > NESTSU_AU.MAX_SMALL_STREETS;
    return base;
  } catch (e) {
    return serverError_(e);
  }
}

/* ===================== BÁO CÁO GIAO DỊCH - HỖ TRỢ TRIỂN KHAI ===================== */
/* Sheet nguồn: DEPLOY_SUPPORT (GID 1128124142).                                      */
/* LƯU Ý BẢO MẬT: Cột A (ID) là cột hệ thống nội bộ — KHÔNG đọc, KHÔNG trả ra API.    */

function dsPad2_(n) {
  return n < 10 ? '0' + n : String(n);
}

function dsParseNumber_(raw) {
  if (typeof raw === 'number') return isFinite(raw) ? raw : 0;
  if (raw === null || raw === undefined || raw === '') return 0;
  let s = String(raw).trim().replace(/[₫đ\s]/gi, '').replace(/vnd/gi, '');
  if (!s) return 0;
  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  } else if (/^-?\d{1,3}(,\d{3})+$/.test(s)) {
    s = s.replace(/,/g, '');
  } else if (s.indexOf('.') >= 0 && s.indexOf(',') >= 0) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.indexOf(',') >= 0) {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return isFinite(n) ? n : 0;
}

function dsBuildVnDateResult_(y, m, d, hh, mm, ss) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  const h = isFinite(hh) ? hh : 0;
  const mi = isFinite(mm) ? mm : 0;
  const se = isFinite(ss) ? ss : 0;
  const ts = Date.UTC(y, m - 1, d, h, mi, se) - 7 * 3600 * 1000;
  return {
    display: dsPad2_(d) + '/' + dsPad2_(m) + '/' + String(y),
    iso: String(y) + '-' + dsPad2_(m) + '-' + dsPad2_(d),
    ts: ts
  };
}

function dsFormatDateObjVn_(dt) {
  if (Object.prototype.toString.call(dt) !== '[object Date]' || isNaN(dt.getTime())) return null;
  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
    try {
      const tz = 'Asia/Ho_Chi_Minh';
      return {
        display: Utilities.formatDate(dt, tz, 'dd/MM/yyyy'),
        iso: Utilities.formatDate(dt, tz, 'yyyy-MM-dd'),
        ts: dt.getTime()
      };
    } catch (e) {}
  }
  const vn = new Date(dt.getTime() + 7 * 3600 * 1000);
  const y = vn.getUTCFullYear();
  const m = vn.getUTCMonth() + 1;
  const d = vn.getUTCDate();
  return {
    display: dsPad2_(d) + '/' + dsPad2_(m) + '/' + String(y),
    iso: String(y) + '-' + dsPad2_(m) + '-' + dsPad2_(d),
    ts: dt.getTime()
  };
}

function dsParseDate_(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (Object.prototype.toString.call(raw) === '[object Date]') return dsFormatDateObjVn_(raw);
  const s = auCleanText_(raw);
  if (!s) return null;

  // dd/MM/yyyy hoặc dd-MM-yyyy hoặc dd.MM.yyyy (có thể kèm HH:mm[:ss])
  let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})(?:[,\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
  if (m) {
    return dsBuildVnDateResult_(
      Number(m[3]), Number(m[2]), Number(m[1]),
      m[4] ? Number(m[4]) : 0, m[5] ? Number(m[5]) : 0, m[6] ? Number(m[6]) : 0
    );
  }

  // yyyy-MM-dd hoặc yyyy/MM/dd không kèm múi giờ
  m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})(?:[\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
  if (m) {
    return dsBuildVnDateResult_(
      Number(m[1]), Number(m[2]), Number(m[3]),
      m[4] ? Number(m[4]) : 0, m[5] ? Number(m[5]) : 0, m[6] ? Number(m[6]) : 0
    );
  }

  const parsed = parseDate_(s);
  return parsed ? dsFormatDateObjVn_(parsed) : null;
}

function dsResolveColumnMap_(headerRowFromColB) {
  const folded = (headerRowFromColB || []).map(function (h) { return auFoldVi_(h); });
  const findCol = function (aliases, fallbackIdx) {
    for (let i = 0; i < aliases.length; i++) {
      const target = auFoldVi_(aliases[i]);
      for (let j = 0; j < folded.length; j++) {
        if (folded[j] === 'id') continue; // Luôn bỏ qua cột ID nếu có
        if (folded[j] === target) return j;
      }
    }
    return (fallbackIdx < folded.length && folded[fallbackIdx] === 'id') ? -1 : fallbackIdx;
  };
  return {
    soHopDong: findCol(['Số Hợp Đồng', 'So Hop Dong', 'SHD'], 0),
    loaiGiaoDich: findCol(['Loại Giao Dịch', 'Loai Giao Dich'], 1),
    nhanSuDong: findCol(['Nhân Sự Đóng', 'Nhan Su Dong', 'Account Đóng', 'Account Dong'], 2),
    nhanSuHoTro: findCol(['Nhân Sự Hỗ Trợ', 'Nhan Su Ho Tro'], 3),
    soLuongAp: findCol(['Số Lượng Ap', 'So Luong Ap', 'SL Ap'], 4),
    soLuongBox: findCol(['Số Lượng Box', 'So Luong Box', 'SL Box'], 5),
    soLuongNoBox: findCol(['Số Lượng NoBox', 'So Luong NoBox', 'SL NoBox'], 6),
    soLuongCamera: findCol(['Số Lượng Camera', 'So Luong Camera', 'SL Camera'], 7),
    thanhTien: findCol(['Thành Tiền', 'Thanh Tien'], 8),
    ngayCapNhat: findCol(['Ngày Cập Nhật', 'Ngay Cap Nhat'], 9)
  };
}

function dsReadCell_(row, idx) {
  if (idx === undefined || idx < 0 || idx >= row.length) return '';
  return row[idx];
}

function dsSortTextVi_(a, b) {
  try {
    return String(a).localeCompare(String(b), 'vi', { sensitivity: 'base' });
  } catch (e) {
    const la = String(a).toLowerCase();
    const lb = String(b).toLowerCase();
    return la < lb ? -1 : (la > lb ? 1 : 0);
  }
}

function dsCanonicalType_(raw) {
  const clean = auCleanText_(raw);
  if (!clean) return '';
  const target = clean.toLowerCase();
  for (let i = 0; i < DEPLOY_SUPPORT.DEFAULT_TYPES.length; i++) {
    if (DEPLOY_SUPPORT.DEFAULT_TYPES[i].toLowerCase() === target) {
      return DEPLOY_SUPPORT.DEFAULT_TYPES[i];
    }
  }
  return clean;
}

function dsVisibleQtyFields_(loai) {
  const key = dsCanonicalType_(loai);
  if (key === 'Swap') return { ap: true, box: true, nobox: false, cam: false };
  if (key === 'Swap Box Only' || key === 'Gsafe') return { ap: false, box: false, nobox: false, cam: false };
  return { ap: true, box: true, nobox: true, cam: true };
}

function dsClampQty_(raw) {
  const n = Math.round(Number(raw) || 0);
  if (!isFinite(n) || n < 0) return 0;
  return n > 999 ? 999 : n;
}

function dsCalcAmount_(loaiRaw, apRaw, boxRaw, noboxRaw, camRaw) {
  const loai = dsCanonicalType_(loaiRaw);
  const vis = dsVisibleQtyFields_(loai);
  const ap = vis.ap ? dsClampQty_(apRaw) : 0;
  const box = vis.box ? dsClampQty_(boxRaw) : 0;
  const nobox = vis.nobox ? dsClampQty_(noboxRaw) : 0;
  const cam = vis.cam ? dsClampQty_(camRaw) : 0;
  const P = DEPLOY_SUPPORT.DON_GIA;

  const apAmt = ap * P.AP;
  const boxAmt = (box + nobox) * P.BOX_NOBOX;
  const camAmt = cam * P.CAMERA;

  let total = 0;
  let notice = '';
  if (loai === 'Triển Khai Mới' || loai === 'Khôi Phục Dịch Vụ') {
    total = P.MAC_DINH + apAmt + boxAmt + camAmt;
  } else if (loai === 'Chuyển Địa Điểm') {
    total = P.MAC_DINH + boxAmt;
    if (ap > 0 || cam > 0) notice = DEPLOY_SUPPORT.CDD_NOTICE;
  } else if (loai === 'Swap') {
    total = P.SWAP_MAC_DINH + ap * P.SWAP_UNIT + box * P.SWAP_UNIT;
  } else if (loai === 'Swap Box Only') {
    total = P.SWAP_MAC_DINH;
  } else if (loai === 'Gsafe') {
    total = P.GSAFE_MAC_DINH;
  } else {
    total = apAmt + boxAmt + camAmt;
  }

  return {
    loai: loai,
    ap: ap,
    box: box,
    nobox: nobox,
    cam: cam,
    total: total,
    notice: notice
  };
}

function dsMergeTypes_(typeMap) {
  const seen = {};
  const out = [];
  for (let i = 0; i < DEPLOY_SUPPORT.DEFAULT_TYPES.length; i++) {
    const t = DEPLOY_SUPPORT.DEFAULT_TYPES[i];
    seen[t.toLowerCase()] = true;
    out.push(t);
  }
  const extras = [];
  const keys = Object.keys(typeMap || {});
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (!seen[k]) extras.push(typeMap[k]);
  }
  extras.sort(dsSortTextVi_);
  return out.concat(extras);
}

/**
 * Lấy danh sách nhân sự đang hoạt động (Inside Account - cột G) từ sheet nhân sự hiện tại.
 */
function dsGetActiveStaffDirectory_(skipCache) {
  try {
    const cache = CacheService.getScriptCache();
    if (!skipCache) {
      const hit = cache.get(DEPLOY_SUPPORT.STAFF_CACHE_KEY);
      if (hit) {
        const parsed = JSON.parse(hit);
        if (Array.isArray(parsed)) return parsed;
      }
    }
    const sh = getDataSheet_();
    const headerRow = CONFIG.HEADER_ROW;
    const count = sh.getLastRow() - headerRow;
    if (count <= 0) return [];
    const width = Math.max(MANUAL.COL_PARTNER, MANUAL.COL_BLOCK, CONFIG.COL_NAME, MANUAL.COL_STAFF, MANUAL.COL_STATUS);
    const vals = sh.getRange(headerRow + 1, 1, count, width).getDisplayValues();
    const seen = {};
    const list = [];
    for (let i = 0; i < vals.length; i++) {
      const r = vals[i];
      const status = auCleanText_(r[MANUAL.COL_STATUS - 1]).toLowerCase();
      if (status !== MANUAL.STATUS_ACTIVE) continue;
      const inside = auCleanText_(r[MANUAL.COL_STAFF - 1]).replace(/\s+/g, '').toUpperCase();
      if (!inside) continue;
      const key = inside.toLowerCase();
      if (seen[key]) continue;
      seen[key] = true;
      list.push({
        inside: inside,
        name: auCleanText_(r[CONFIG.COL_NAME - 1]),
        block: auCleanText_(r[MANUAL.COL_BLOCK - 1]),
        partner: auCleanText_(r[MANUAL.COL_PARTNER - 1])
      });
    }
    list.sort(function (a, b) { return dsSortTextVi_(a.inside, b.inside); });
    try {
      const raw = JSON.stringify(list);
      if (auByteLength_(raw) <= DEPLOY_SUPPORT.MAX_CACHE_BYTES) {
        cache.put(DEPLOY_SUPPORT.STAFF_CACHE_KEY, raw, DEPLOY_SUPPORT.STAFF_CACHE_TTL_SEC);
      }
    } catch (e) {}
    return list;
  } catch (e) {
    return [];
  }
}

function dsSanitizePlainField_(raw, maxLen) {
  const clean = auCleanText_(raw);
  if (!clean) return '';
  if (/^[=+\-@\t\r]/.test(clean)) return '';
  return maxLen && clean.length > maxLen ? clean.slice(0, maxLen) : clean;
}

/**
 * Lấy danh sách giao dịch Hỗ trợ triển khai (đọc từ cột B trở đi, TUYỆT ĐỐI ẩn cột A = ID).
 */
function apiDeploySupportList(token, forceRefresh, emailHint) {
  try {
    const sess = requireSession_(token, emailHint);
    if (!sess) {
      return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    }

    const skipCache = forceRefresh === true || String(forceRefresh || '') === '1' || String(forceRefresh || '').toLowerCase() === 'true';
    const activeStaff = dsGetActiveStaffDirectory_(skipCache);
    const cache = CacheService.getScriptCache();
    if (!skipCache) {
      try {
        const cached = cache.get(DEPLOY_SUPPORT.CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && parsed.ok === true && Array.isArray(parsed.rows)) {
            parsed.activeStaff = activeStaff;
            parsed.cached = true;
            return parsed;
          }
        }
      } catch (e) {}
    }

    const sh = getSheetByGidRequired_(DEPLOY_SUPPORT.SHEET_ID, DEPLOY_SUPPORT.GID, 'Hỗ trợ triển khai');
    const lastRow = sh.getLastRow();
    const lastCol = Math.max(sh.getLastColumn(), DEPLOY_SUPPORT.MIN_LAST_COL);
    const readCols = Math.max(10, lastCol - DEPLOY_SUPPORT.START_COL + 1);
    const updatedAt = fmtNowVn_();

    if (lastRow <= DEPLOY_SUPPORT.HEADER_ROW) {
      if (skipCache) {
        try { cache.remove(DEPLOY_SUPPORT.CACHE_KEY); } catch (e) {}
      }
      return {
        ok: true,
        rows: [],
        staffList: [],
        helperList: [],
        activeStaff: activeStaff,
        typeList: DEPLOY_SUPPORT.DEFAULT_TYPES.slice(),
        updatedAt: updatedAt,
        cached: false
      };
    }

    const headerRow = sh.getRange(DEPLOY_SUPPORT.HEADER_ROW, DEPLOY_SUPPORT.START_COL, 1, readCols).getDisplayValues()[0];
    const colMap = dsResolveColumnMap_(headerRow);
    const values = sh.getRange(
      DEPLOY_SUPPORT.HEADER_ROW + 1,
      DEPLOY_SUPPORT.START_COL,
      lastRow - DEPLOY_SUPPORT.HEADER_ROW,
      readCols
    ).getValues();

    const staffMap = {};  // Nhân Sự Đóng (Account Đóng)
    const helperMap = {}; // Nhân Sự Hỗ Trợ
    const typeMap = {};
    const indexedRows = [];

    for (let i = 0; i < values.length; i++) {
      const r = values[i];
      const soHopDong = auCleanText_(dsReadCell_(r, colMap.soHopDong));
      if (!soHopDong) continue;

      const loaiGiaoDich = dsCanonicalType_(dsReadCell_(r, colMap.loaiGiaoDich));
      const nhanSuDong = auCleanText_(dsReadCell_(r, colMap.nhanSuDong));
      const nhanSuHoTro = auCleanText_(dsReadCell_(r, colMap.nhanSuHoTro));
      const soLuongAp = dsParseNumber_(dsReadCell_(r, colMap.soLuongAp));
      const soLuongBox = dsParseNumber_(dsReadCell_(r, colMap.soLuongBox));
      const soLuongNoBox = dsParseNumber_(dsReadCell_(r, colMap.soLuongNoBox));
      const soLuongCamera = dsParseNumber_(dsReadCell_(r, colMap.soLuongCamera));
      const thanhTien = dsParseNumber_(dsReadCell_(r, colMap.thanhTien));
      const dateInfo = dsParseDate_(dsReadCell_(r, colMap.ngayCapNhat));

      if (nhanSuDong) {
        const sKey = nhanSuDong.replace(/\s+/g, '').toLowerCase();
        if (!staffMap[sKey]) staffMap[sKey] = nhanSuDong;
      }
      if (nhanSuHoTro) {
        const hKey = nhanSuHoTro.replace(/\s+/g, '').toLowerCase();
        if (!helperMap[hKey]) helperMap[hKey] = nhanSuHoTro;
      }
      if (loaiGiaoDich) {
        const tKey = loaiGiaoDich.toLowerCase();
        if (!typeMap[tKey]) typeMap[tKey] = loaiGiaoDich;
      }

      indexedRows.push({
        idx: i,
        item: {
          soHopDong: soHopDong,
          loaiGiaoDich: loaiGiaoDich,
          nhanSuDong: nhanSuDong,
          nhanSuHoTro: nhanSuHoTro,
          soLuongAp: soLuongAp,
          soLuongBox: soLuongBox,
          soLuongNoBox: soLuongNoBox,
          soLuongCamera: soLuongCamera,
          thanhTien: thanhTien,
          ngayCapNhat: dateInfo ? dateInfo.display : '',
          ngayCapNhatIso: dateInfo ? dateInfo.iso : '',
          ngayCapNhatTs: dateInfo ? dateInfo.ts : null
        }
      });
    }

    // Sắp xếp mới nhất lên đầu; cùng ngày/timestamp ưu tiên dòng ghi sau
    indexedRows.sort(function (a, b) {
      const ta = a.item.ngayCapNhatTs !== null ? a.item.ngayCapNhatTs : -1;
      const tb = b.item.ngayCapNhatTs !== null ? b.item.ngayCapNhatTs : -1;
      if (tb !== ta) return tb - ta;
      return b.idx - a.idx;
    });

    const rows = indexedRows.map(function (entry) { return entry.item; });
    const staffList = Object.keys(staffMap).map(function (k) { return staffMap[k]; }).sort(dsSortTextVi_);
    const helperList = Object.keys(helperMap).map(function (k) { return helperMap[k]; }).sort(dsSortTextVi_);
    const typeList = dsMergeTypes_(typeMap);

    const cachePayload = {
      ok: true,
      rows: rows,
      staffList: staffList,
      helperList: helperList,
      typeList: typeList,
      updatedAt: updatedAt,
      cached: false
    };

    try {
      const rawJson = JSON.stringify(cachePayload);
      if (auByteLength_(rawJson) <= DEPLOY_SUPPORT.MAX_CACHE_BYTES) {
        cache.put(DEPLOY_SUPPORT.CACHE_KEY, rawJson, DEPLOY_SUPPORT.CACHE_TTL_SEC);
      } else {
        cache.remove(DEPLOY_SUPPORT.CACHE_KEY);
      }
    } catch (e) {}

    cachePayload.activeStaff = activeStaff;
    return cachePayload;
  } catch (e) {
    const rawMsg = String(e && e.message ? e.message : e);
    if (/permission|access|quyền/i.test(rawMsg)) {
      console.error(e);
      return {
        ok: false,
        msg: 'Chưa có quyền đọc sheet Hỗ trợ triển khai. Vui lòng cấp quyền cho tài khoản chạy Apps Script.'
      };
    }
    return serverError_(e);
  }
}

/**
 * Ghi nhận giao dịch Hỗ trợ triển khai mới trực tiếp vào Sheet (GID 1128124142).
 * Cột A (ID) được tự tăng hoàn toàn phía server và KHÔNG trả ra client.
 */
function apiDeploySupportSubmit(token, req, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const sess = requireSession_(token, emailHint);
    if (!sess) {
      return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    }

    req = req || {};
    const soHopDong = dsSanitizePlainField_(req.soHopDong, 40).replace(/\s+/g, '').toUpperCase();
    if (!soHopDong || soHopDong.length < 3) {
      return { ok: false, msg: 'Vui lòng nhập Số Hợp Đồng hợp lệ.' };
    }

    const loaiRaw = dsSanitizePlainField_(req.loaiGiaoDich, 80);
    if (!loaiRaw) {
      return { ok: false, msg: 'Vui lòng chọn Loại Giao Dịch.' };
    }

    const nhanSuDong = dsSanitizePlainField_(req.nhanSuDong, 60).replace(/\s+/g, '').toUpperCase();
    if (!nhanSuDong) {
      return { ok: false, msg: 'Vui lòng chọn Nhân Sự Đóng (Inside Account).' };
    }

    const profileInside = sess.emp && sess.emp.profile
      ? dsSanitizePlainField_(sess.emp.profile.inside, 60).replace(/\s+/g, '').toUpperCase()
      : '';
    const requestedHelper = dsSanitizePlainField_(req.nhanSuHoTro, 60).replace(/\s+/g, '').toUpperCase();
    const nhanSuHoTro = requestedHelper || profileInside;
    if (!nhanSuHoTro) {
      return { ok: false, msg: 'Vui lòng chọn Nhân Sự Hỗ Trợ (Inside Account).' };
    }

    const calc = dsCalcAmount_(
      loaiRaw,
      req.soLuongAp,
      req.soLuongBox,
      req.soLuongNoBox,
      req.soLuongCamera
    );

    locked = lock.tryLock(15000);
    if (!locked) {
      return { ok: false, msg: 'Hệ thống đang bận lưu dữ liệu khác, vui lòng thử lại sau vài giây.' };
    }

    const sh = getSheetByGidRequired_(DEPLOY_SUPPORT.SHEET_ID, DEPLOY_SUPPORT.GID, 'Hỗ trợ triển khai');
    const lastRow = sh.getLastRow();
    const lastCol = Math.max(sh.getLastColumn(), DEPLOY_SUPPORT.MIN_LAST_COL);
    const readCols = Math.max(10, lastCol - DEPLOY_SUPPORT.START_COL + 1);
    const headerRow = sh.getRange(DEPLOY_SUPPORT.HEADER_ROW, DEPLOY_SUPPORT.START_COL, 1, readCols).getDisplayValues()[0];
    const colMap = dsResolveColumnMap_(headerRow);

    // Tính ID tự tăng (cột A) chỉ ở phía server
    let maxId = 0;
    if (lastRow > DEPLOY_SUPPORT.HEADER_ROW) {
      const idVals = sh.getRange(DEPLOY_SUPPORT.HEADER_ROW + 1, 1, lastRow - DEPLOY_SUPPORT.HEADER_ROW, 1).getValues();
      for (let i = 0; i < idVals.length; i++) {
        const v = Number(idVals[i][0]);
        if (isFinite(v) && v > maxId) maxId = Math.floor(v);
      }
    }
    const nextId = maxId + 1;

    const nowDate = new Date();
    const dateInfo = dsFormatDateObjVn_(nowDate);
    const targetRow = Math.max(DEPLOY_SUPPORT.HEADER_ROW + 1, lastRow + 1);
    const totalCols = Math.max(lastCol, DEPLOY_SUPPORT.MIN_LAST_COL);
    if (targetRow > sh.getMaxRows()) {
      sh.insertRowsAfter(sh.getMaxRows(), targetRow - sh.getMaxRows());
    }

    const rowArr = new Array(totalCols);
    for (let i = 0; i < totalCols; i++) rowArr[i] = '';
    rowArr[0] = nextId;
    const put = function (colIdxFromB, val) {
      if (colIdxFromB === undefined || colIdxFromB < 0) return;
      const absIdx = (DEPLOY_SUPPORT.START_COL - 1) + colIdxFromB;
      if (absIdx >= 1 && absIdx < totalCols) rowArr[absIdx] = val;
    };
    put(colMap.soHopDong, soHopDong);
    put(colMap.loaiGiaoDich, calc.loai);
    put(colMap.nhanSuDong, nhanSuDong);
    put(colMap.nhanSuHoTro, nhanSuHoTro);
    put(colMap.soLuongAp, calc.ap);
    put(colMap.soLuongBox, calc.box);
    put(colMap.soLuongNoBox, calc.nobox);
    put(colMap.soLuongCamera, calc.cam);
    put(colMap.thanhTien, calc.total);
    put(colMap.ngayCapNhat, nowDate);

    const writeRange = sh.getRange(targetRow, 1, 1, totalCols);
    writeRange.setValues([rowArr]);
    try {
      const fmtNum = function (colIdxFromB) {
        if (colIdxFromB !== undefined && colIdxFromB >= 0) {
          sh.getRange(targetRow, DEPLOY_SUPPORT.START_COL + colIdxFromB).setNumberFormat('0');
        }
      };
      sh.getRange(targetRow, 1).setNumberFormat('0');
      fmtNum(colMap.soLuongAp);
      fmtNum(colMap.soLuongBox);
      fmtNum(colMap.soLuongNoBox);
      fmtNum(colMap.soLuongCamera);
      fmtNum(colMap.thanhTien);
      if (colMap.ngayCapNhat !== undefined && colMap.ngayCapNhat >= 0) {
        sh.getRange(targetRow, DEPLOY_SUPPORT.START_COL + colMap.ngayCapNhat).setNumberFormat('dd/MM/yyyy HH:mm:ss');
      }
    } catch (fmtErr) {}

    SpreadsheetApp.flush();
    try { CacheService.getScriptCache().remove(DEPLOY_SUPPORT.CACHE_KEY); } catch (e) {}

    return {
      ok: true,
      msg: 'Đã lưu giao dịch thành công!',
      thanhTien: calc.total,
      notice: calc.notice,
      row: {
        soHopDong: soHopDong,
        loaiGiaoDich: calc.loai,
        nhanSuDong: nhanSuDong,
        nhanSuHoTro: nhanSuHoTro,
        soLuongAp: calc.ap,
        soLuongBox: calc.box,
        soLuongNoBox: calc.nobox,
        soLuongCamera: calc.cam,
        thanhTien: calc.total,
        ngayCapNhat: dateInfo ? dateInfo.display : '',
        ngayCapNhatIso: dateInfo ? dateInfo.iso : '',
        ngayCapNhatTs: dateInfo ? dateInfo.ts : nowDate.getTime()
      }
    };
  } catch (e) {
    const rawMsg = String(e && e.message ? e.message : e);
    if (/permission|access|quyền|read-only|protected/i.test(rawMsg)) {
      console.error(e);
      return {
        ok: false,
        msg: 'Chưa có quyền ghi (Editor) vào sheet Hỗ trợ triển khai. Vui lòng cấp quyền Chỉnh sửa cho tài khoản chạy Apps Script.'
      };
    }
    return serverError_(e);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

/* ===================== Phối Hợp Thu Bill (Clear Tín Hiệu / Cấp Lại Tín Hiệu) ===================== */

function getBillSheetByGid_(gid, label) {
  const ss = SpreadsheetApp.openById(BILL_COLLECTION.SHEET_ID);
  const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === gid; })[0];
  if (!sh) throw new Error('Không tìm thấy tab ' + label + ' (gid=' + gid + ')');
  return sh;
}
function getBillClearSheet_() { return getBillSheetByGid_(BILL_COLLECTION.CLEAR_GID, 'Clear Tín Hiệu'); }
function getBillReissueSheet_() { return getBillSheetByGid_(BILL_COLLECTION.REISSUE_GID, 'Cấp Lại Tín Hiệu'); }

function billHdr_(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function billColMap_(sh, headerRow, names) {
  const headers = sh.getRange(headerRow, 1, 1, sh.getLastColumn()).getValues()[0].map(billHdr_);
  const c = {};
  names.forEach(function (n) {
    const i = headers.indexOf(billHdr_(n));
    if (i < 0) throw new Error('Sheet thiếu cột "' + n + '"');
    c[n] = i;
  });
  return c;
}

function billRandomMac_() {
  const b = [];
  for (let i = 0; i < 6; i++) b.push(Math.floor(Math.random() * 256));
  b[0] = (b[0] & 0xfe) & 0xfc; // unicast, universally administered
  return b.map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(':');
}

function isBillPending_(s) {
  const v = normHeader_(s);
  return v === '' || BILL_COLLECTION.PENDING_VALUES.indexOf(v) >= 0;
}

function normBillJobTitle_(s) {
  return String(s || '').normalize('NFC').toLowerCase().replace(/\s*&\s*/g, ' & ').replace(/\s+/g, ' ').trim();
}

function hasAllowedJobTitle_(emp, _role, allowedTitles) {
  const userTitle = normBillJobTitle_(emp && emp.profile ? emp.profile.title : '');
  // Quy tắc 4: Cột Chức danh trống -> không cấp quyền tác vụ vận hành
  if (!userTitle) return false;
  return allowedTitles.some(function (t) {
    return normBillJobTitle_(t) === userTitle;
  });
}

function canUseBillCollection_(emp, role) {
  return hasAllowedJobTitle_(emp, role, BILL_COLLECTION.ALLOWED_TITLES);
}

function canUseTkmXmtt_(emp, role) {
  return hasAllowedJobTitle_(emp, role, TKM_XMTT.ALLOWED_TITLES);
}

function apiBillClearSubmit(token, shd, emailHint) { return submitBillSignal_('clear', token, shd, emailHint); }
function apiBillReissueSubmit(token, shd, emailHint) { return submitBillSignal_('reissue', token, shd, emailHint); }
function apiBillClearStatus(token, id, shd, emailHint) { return billSignalStatus_('clear', token, id, shd, emailHint); }
function apiBillReissueStatus(token, id, shd, emailHint) { return billSignalStatus_('reissue', token, id, shd, emailHint); }

function submitBillSignal_(kind, token, shd, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    if (!canUseBillCollection_(s.emp, s.role)) {
      return { ok: false, forbidden: true, msg: 'Chức danh của bạn không có quyền thực hiện Phối Hợp Thu Bill.' };
    }

    shd = String(shd || '').trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._\-\/]{3,29}$/.test(shd)) {
      return { ok: false, msg: 'SHD không hợp lệ.' };
    }

    const isClear = kind === 'clear';
    lock.waitLock(20000);
    locked = true;

    const sh = isClear ? getBillClearSheet_() : getBillReissueSheet_();
    const H = BILL_COLLECTION.HEADER_ROW;
    const names = isClear
      ? ['ID', 'Ho va Ten', 'Mail', 'SHD', 'MAC', 'Ket qua', 'Ngay cap nhat']
      : ['ID', 'Ho va Ten', 'Mail', 'SHD', 'Ket qua', 'Ngay cap nhat'];
    const c = billColMap_(sh, H, names);

    const lastRow = sh.getLastRow();
    let maxId = 0;
    let lastDataRow = H;
    if (lastRow > H) {
      const n = lastRow - H;
      const ids = sh.getRange(H + 1, c['ID'] + 1, n, 1).getValues();
      const shds = sh.getRange(H + 1, c['SHD'] + 1, n, 1).getDisplayValues();
      const res = sh.getRange(H + 1, c['Ket qua'] + 1, n, 1).getDisplayValues();
      for (let i = 0; i < n; i++) {
        const v = parseInt(ids[i][0], 10);
        if (!isNaN(v) && v > maxId) maxId = v;
        if (ids[i][0] !== '' || String(shds[i][0]).trim() !== '') lastDataRow = H + 1 + i;
      }
      for (let i = n - 1; i >= 0; i--) {
        if (String(shds[i][0]).normalize('NFC').trim().toUpperCase() === shd && isBillPending_(res[i][0])) {
          return { ok: true, resumed: true, id: String(ids[i][0]), shd: shd };
        }
      }
    }

    let newId;
    if (isClear) {
      newId = maxId + 1;
    } else {
      const cs = getBillClearSheet_();
      const cc = billColMap_(cs, BILL_COLLECTION.HEADER_ROW, ['ID', 'SHD']);
      const cl = cs.getLastRow();
      let found = '';
      if (cl > BILL_COLLECTION.HEADER_ROW) {
        const n2 = cl - BILL_COLLECTION.HEADER_ROW;
        const cIds = cs.getRange(BILL_COLLECTION.HEADER_ROW + 1, cc['ID'] + 1, n2, 1).getValues();
        const cShd = cs.getRange(BILL_COLLECTION.HEADER_ROW + 1, cc['SHD'] + 1, n2, 1).getDisplayValues();
        for (let i = n2 - 1; i >= 0; i--) {
          if (String(cShd[i][0]).normalize('NFC').trim().toUpperCase() === shd) {
            found = cIds[i][0];
            break;
          }
        }
      }
      if (found === '') {
        return {
          ok: false,
          msg: 'SHD ' + shd + ' chưa có bên Clear Tín Hiệu nên chưa thể Cấp lại tín hiệu.'
        };
      }
      newId = found;
    }

    const newRow = lastDataRow + 1;
    if (newRow > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), newRow - sh.getMaxRows());

    sh.getRange(newRow, c['ID'] + 1).setValue(newId);
    sh.getRange(newRow, c['Ho va Ten'] + 1).setValue(s.emp.profile.name || '');
    sh.getRange(newRow, c['Mail'] + 1).setNumberFormat('@').setValue(s.email);
    sh.getRange(newRow, c['SHD'] + 1).setNumberFormat('@').setValue(shd);
    if (isClear) sh.getRange(newRow, c['MAC'] + 1).setNumberFormat('@').setValue(billRandomMac_());
    sh.getRange(newRow, c['Ket qua'] + 1).setValue(BILL_COLLECTION.RESULT_NEW);
    sh.getRange(newRow, c['Ngay cap nhat'] + 1).setNumberFormat(BILL_COLLECTION.DATE_FMT).setValue(new Date());
    SpreadsheetApp.flush();

    return { ok: true, id: String(newId), shd: shd };
  } catch (e) {
    console.error(e);
    return { ok: false, msg: 'Lỗi hệ thống: ' + (e && e.message ? e.message : e) };
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function billSignalStatus_(kind, token, id, shd, emailHint) {
  try {
    if (!sessionEmailFast_(token, emailHint)) {
      return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    }
    id = String(id || '').trim();
    shd = String(shd || '').normalize('NFC').trim().toUpperCase();
    if (!/^\d{1,12}$/.test(id)) return { ok: false, notFound: true, msg: 'Mã yêu cầu không hợp lệ.' };

    const isClear = kind === 'clear';
    const sh = isClear ? getBillClearSheet_() : getBillReissueSheet_();
    const H = BILL_COLLECTION.HEADER_ROW;
    const c = billColMap_(sh, H, ['ID', 'SHD', 'Ket qua']);
    const lastRow = sh.getLastRow();
    if (lastRow <= H) return { ok: false, notFound: true, msg: 'Không tìm thấy yêu cầu #' + id + '.' };

    const start = Math.max(H + 1, lastRow - 1999);
    const cnt = lastRow - start + 1;
    const rd = function (ci) { return sh.getRange(start, ci + 1, cnt, 1).getDisplayValues(); };
    const ids = rd(c['ID']);
    const shds = rd(c['SHD']);
    const res = rd(c['Ket qua']);
    for (let i = cnt - 1; i >= 0; i--) {
      if (String(ids[i][0]).trim() !== id) continue;
      if (shd && String(shds[i][0]).normalize('NFC').trim().toUpperCase() !== shd) continue;
      const st = String(res[i][0] || '').normalize('NFC').trim();
      return { ok: true, status: st, pending: isBillPending_(st) };
    }
    return { ok: false, notFound: true, msg: 'Không tìm thấy yêu cầu #' + id + '.' };
  } catch (e) {
    return serverError_(e);
  }
}

/* ===================== Hoàn Tất TKM/XMTT (Triển Khai Mới / Xác Minh Thông Tin) ===================== */

/**
 * Hàm chạy 1 lần trong Google Apps Script Editor để cấp quyền truy cập Sheet + Google Drive
 * (phục vụ lưu Hình Ảnh 1 & Hình Ảnh 2 dưới dạng đường dẫn URL công khai cho Web).
 */
function authorizeTkmXmttDrive() {
  const sh = getTkmXmttSheet_();
  const folder = getTkmImageFolder_();
  return {
    ok: true,
    sheetName: sh.getName(),
    folderId: folder.getId(),
    folderName: folder.getName()
  };
}

function getTkmXmttSheet_() {
  const ss = SpreadsheetApp.openById(TKM_XMTT.SHEET_ID);
  const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === TKM_XMTT.GID; })[0];
  if (!sh) throw new Error('Không tìm thấy tab Hoàn Tất TKM/XMTT (gid=' + TKM_XMTT.GID + ')');
  return sh;
}

function getTkmImageFolder_() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty('TKM_XMTT_FOLDER_ID');
  if (savedId) {
    try {
      const existing = DriveApp.getFolderById(savedId);
      if (existing && !existing.isTrashed()) return existing;
    } catch (e) {}
  }
  const it = DriveApp.getFoldersByName(TKM_XMTT.DRIVE_FOLDER_NAME);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(TKM_XMTT.DRIVE_FOLDER_NAME);
  try {
    folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {}
  props.setProperty('TKM_XMTT_FOLDER_ID', folder.getId());
  return folder;
}

/**
 * Lưu ảnh base64 lên Google Drive công khai (ANYONE_WITH_LINK / VIEW) và trả về URL ảnh trực tiếp
 * (`https://lh3.googleusercontent.com/d/<FILE_ID>`) để phục vụ hiển thị trực tiếp trên Web (<img src>).
 */
function uploadTkmImageToDrive_(dataUri, shd, slotTag) {
  const m = String(dataUri || '').match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+\/=\r\n]+)$/i);
  if (!m) throw new Error('Định dạng hình ảnh không hợp lệ (' + slotTag + ').');
  const rawExt = m[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const mime = rawExt === 'jpg' ? 'image/jpeg' : ('image/' + rawExt);
  const b64 = m[2].replace(/\s+/g, '');
  const bytes = Utilities.base64Decode(b64);
  const safeShd = String(shd || 'SHD').replace(/[^A-Z0-9_-]/gi, '_');
  const ts = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyyMMdd_HHmmss');
  const fileName = safeShd + '_' + slotTag + '_' + ts + '.' + ext;

  const folder = getTkmImageFolder_();
  const blob = Utilities.newBlob(bytes, mime, fileName);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://lh3.googleusercontent.com/d/' + file.getId();
}

/**
 * Khớp tiêu đề cột linh hoạt (hỗ trợ cả NFC lẫn NFD như "Tác Vụ" và fallback không dấu)
 */
function tkmColMap_(sh, headerRow, names) {
  const rawHeaders = sh.getRange(headerRow, 1, 1, sh.getLastColumn()).getValues()[0];
  const nfcHeaders = rawHeaders.map(normHeader_);
  const asciiHeaders = rawHeaders.map(billHdr_);
  const c = {};
  names.forEach(function (n) {
    let i = nfcHeaders.indexOf(normHeader_(n));
    if (i < 0) i = asciiHeaders.indexOf(billHdr_(n));
    if (i < 0) throw new Error('Sheet Hoàn Tất TKM/XMTT thiếu cột "' + n + '"');
    c[n] = i;
  });
  return c;
}

function isValidLocationCoord_(loc) {
  const m = String(loc || '').trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return false;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return isFinite(lat) && isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

function apiTkmXmttSubmit(token, task, shd, image1, image2, location, emailHint) {
  return submitTkmXmtt_(token, task, shd, image1, image2, location, emailHint);
}

function apiTkmXmttStatus(token, id, emailHint) {
  return tkmXmttStatus_(token, id, emailHint);
}

function submitTkmXmtt_(token, task, shd, image1, image2, location, emailHint) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    if (!canUseTkmXmtt_(s.emp, s.role)) {
      return { ok: false, forbidden: true, msg: 'Chức danh của bạn không có quyền thực hiện Hoàn Tất TKM/XMTT.' };
    }
    const email = s.email;
    const emp = s.emp;
    if (!emp.profile.code) return { ok: false, msg: 'Tài khoản chưa có Mã NV trong danh sách.' };
    if (!emp.profile.inside) return { ok: false, msg: 'Tài khoản chưa có Inside Account trong danh sách.' };

    task = String(task || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (TKM_XMTT.TASK_OPTIONS.indexOf(task) < 0) {
      return { ok: false, msg: 'Tác vụ không hợp lệ. Vui lòng chọn Triển Khai Mới hoặc Xác Minh Thông Tin.' };
    }

    shd = String(shd || '').trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._\-\/]{3,29}$/.test(shd)) {
      return { ok: false, msg: 'SHD không hợp lệ.' };
    }

    const isXmtt = task === TKM_XMTT.TASK_XMTT;
    let img1Data = '';
    let img2Data = '';
    let cleanLocation = '';

    if (isXmtt) {
      img1Data = String(image1 || '').trim();
      img2Data = String(image2 || '').trim();
      if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+\/=\r\n]+$/i.test(img1Data)) {
        return { ok: false, msg: 'Vui lòng chụp hoặc đính kèm Hình Ảnh 1 (Nhà KHG) hợp lệ.' };
      }
      if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+\/=\r\n]+$/i.test(img2Data)) {
        return { ok: false, msg: 'Vui lòng chụp hoặc đính kèm Hình Ảnh 2 (Biển Nhà / Trước Nhà Góc Rộng) hợp lệ.' };
      }
      if (img1Data.length > TKM_XMTT.MAX_IMG_CHARS || img2Data.length > TKM_XMTT.MAX_IMG_CHARS) {
        return { ok: false, msg: 'Kích thước hình ảnh quá lớn, vui lòng chụp lại ảnh nhỏ hơn.' };
      }
      cleanLocation = String(location || '').trim();
      if (!isValidLocationCoord_(cleanLocation)) {
        return { ok: false, msg: 'Vị trí thiết bị (Location) không hợp lệ. Vui lòng bật GPS và thử lại.' };
      }
    }

    lock.waitLock(25000);
    locked = true;

    const sh = getTkmXmttSheet_();
    const H = TKM_XMTT.HEADER_ROW;
    const names = [
      'ID',
      'Tác Vụ',
      'Email',
      'MSNV',
      'Account Inside',
      'SHD',
      'Hình Ảnh 1',
      'Hình Ảnh 2',
      'Ngày Cập Nhật',
      'Kết Quả',
      'Ghi Chú',
      'Location',
      'Address of Location',
      'Địa chỉ KH',
      'Đánh Giá Xác Thực'
    ];
    const c = tkmColMap_(sh, H, names);

    const lastRow = sh.getLastRow();
    const lastCol = sh.getLastColumn();
    let maxId = 0;
    let lastDataRow = H;
    if (lastRow > H) {
      const n = lastRow - H;
      const first = H + 1;
      const ids = sh.getRange(first, c['ID'] + 1, n, 1).getValues();
      const shds = sh.getRange(first, c['SHD'] + 1, n, 1).getDisplayValues();
      for (let i = 0; i < n; i++) {
        const v = parseInt(ids[i][0], 10);
        if (!isNaN(v) && v > maxId) maxId = v;
        if (ids[i][0] !== '' || String(shds[i][0]).trim() !== '') lastDataRow = first + i;
      }

      const hits = sh.getRange(first, c['SHD'] + 1, n, 1).createTextFinder(shd).matchEntireCell(true).findAll();
      for (let k = 0; k < hits.length && k < 20; k++) {
        const rv = sh.getRange(hits[k].getRow(), 1, 1, lastCol).getDisplayValues()[0];
        const rowTask = String(rv[c['Tác Vụ']] || '').normalize('NFC').replace(/\s+/g, ' ').trim();
        if (rowTask === task && isPendingStatus_(rv[c['Kết Quả']])) {
          if (normEmail_(rv[c['Email']]) === email) {
            return { ok: true, resumed: true, id: String(rv[c['ID']]), shd: shd, task: task };
          }
          return { ok: false, msg: 'SHD ' + shd + ' (' + task + ') đã được gửi và đang chờ xử lý.' };
        }
      }
    }

    let img1Url = '';
    let img2Url = '';
    if (isXmtt) {
      try {
        img1Url = uploadTkmImageToDrive_(img1Data, shd, 'NhaKHG');
        img2Url = uploadTkmImageToDrive_(img2Data, shd, 'BienNha');
      } catch (driveErr) {
        console.error(driveErr);
        const errMsg = String(driveErr && driveErr.message ? driveErr.message : driveErr);
        if (errMsg.toLowerCase().indexOf('permission') >= 0 || errMsg.toLowerCase().indexOf('driveapp') >= 0 || errMsg.toLowerCase().indexOf('auth') >= 0) {
          return {
            ok: false,
            msg: 'Apps Script chưa được cấp quyền Google Drive để lưu hình ảnh web. Vui lòng chạy hàm authorizeTkmXmttDrive() một lần trong Apps Script Editor rồi Deploy bản mới.'
          };
        }
        return { ok: false, msg: 'Lỗi tải hình ảnh lên hệ thống web: ' + errMsg };
      }
    }

    const newId = maxId + 1;
    const newRow = lastDataRow + 1;
    if (newRow > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), newRow - sh.getMaxRows());

    const vals = {
      'ID': newId,
      'Tác Vụ': task,
      'Email': email,
      'MSNV': emp.profile.code,
      'Account Inside': emp.profile.inside,
      'SHD': shd,
      'Hình Ảnh 1': img1Url,
      'Hình Ảnh 2': img2Url,
      'Ngày Cập Nhật': new Date(),
      'Kết Quả': TKM_XMTT.RESULT_NEW,
      'Ghi Chú': TKM_XMTT.NOTE_NEW,
      'Location': cleanLocation,
      'Address of Location': TKM_XMTT.EVAL_NEW,
      'Địa chỉ KH': TKM_XMTT.EVAL_NEW,
      'Đánh Giá Xác Thực': TKM_XMTT.EVAL_NEW
    };

    const TEXT_COLS = ['MSNV', 'SHD', 'Account Inside', 'Location'];
    Object.keys(vals).forEach(function (colName) {
      const cell = sh.getRange(newRow, c[colName] + 1);
      if (TEXT_COLS.indexOf(colName) >= 0) cell.setNumberFormat('@');
      if (colName === 'Ngày Cập Nhật') cell.setNumberFormat(TKM_XMTT.DATE_FMT);
      cell.setValue(vals[colName]);
    });
    SpreadsheetApp.flush();

    return {
      ok: true,
      id: String(newId),
      shd: shd,
      task: task,
      image1Url: img1Url,
      image2Url: img2Url
    };
  } catch (e) {
    console.error(e);
    return { ok: false, msg: 'Lỗi hệ thống: ' + (e && e.message ? e.message : e) };
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}

function tkmXmttStatus_(token, id, emailHint) {
  try {
    const email = sessionEmailFast_(token, emailHint);
    if (!email) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    id = String(id || '').trim();
    if (!/^\d{1,12}$/.test(id)) return { ok: false, notFound: true, msg: 'Mã yêu cầu không hợp lệ.' };

    const sh = getTkmXmttSheet_();
    const H = TKM_XMTT.HEADER_ROW;
    const c = tkmColMap_(sh, H, ['ID', 'Email', 'Kết Quả', 'Ghi Chú', 'Đánh Giá Xác Thực']);
    const lastRow = sh.getLastRow();
    const lastCol = sh.getLastColumn();
    if (lastRow <= H) return { ok: false, notFound: true, msg: 'Không tìm thấy yêu cầu #' + id + '.' };

    const hits = sh.getRange(H + 1, c['ID'] + 1, lastRow - H, 1).createTextFinder(id).matchEntireCell(true).findAll();
    for (let i = 0; i < hits.length && i < 5; i++) {
      const rv = sh.getRange(hits[i].getRow(), 1, 1, lastCol).getDisplayValues()[0];
      if (normEmail_(rv[c['Email']]) === email) {
        const result = String(rv[c['Kết Quả']] || '').normalize('NFC').trim();
        const ghiChu = String(rv[c['Ghi Chú']] || '').normalize('NFC').trim();
        const danhGia = String(rv[c['Đánh Giá Xác Thực']] || '').normalize('NFC').trim();
        const notes = [];
        if (ghiChu) notes.push(ghiChu);
        if (danhGia && normHeader_(danhGia) !== normHeader_(TKM_XMTT.EVAL_NEW)) {
          notes.push('Đánh giá xác thực: ' + danhGia);
        }
        return {
          ok: true,
          status: result,
          note: notes.join(' • '),
          pending: isPendingStatus_(result)
        };
      }
    }
    return { ok: false, notFound: true, msg: 'Không tìm thấy yêu cầu #' + id + '.' };
  } catch (e) {
    return serverError_(e);
  }
}


/* ===================== Kho Firmware Modem (Đọc Sheet & Giải Mã Link Tải Thẳng) ===================== */

const FIRMWARE_MODEM = {
  SHEET_ID: '1LG1dlcpIS72cJYYIHvq9CYzqVu9pUCdwV-7nNaYZ9p8',
  GID: 0,
  CACHE_KEY: 'NEXTSU_FIRMWARE_MODEM_LIST_V1',
  CACHE_TTL_SEC: 1800,
};

function fwFoldHeader_(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function fwGetHeaderCaseInsensitive_(headers, targetName) {
  if (!headers) return '';
  const want = String(targetName || '').toLowerCase();
  const keys = Object.keys(headers);
  for (let i = 0; i < keys.length; i++) {
    if (String(keys[i]).toLowerCase() === want) {
      return String(headers[keys[i]] || '').trim();
    }
  }
  return '';
}

function fwExtractFilenameFromCd_(cd) {
  const s = String(cd || '');
  if (!s) return '';
  const utf8Match = s.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utf8Match && utf8Match[1]) {
    try { return decodeURIComponent(utf8Match[1].trim()); } catch (e) {}
  }
  const quoted = s.match(/filename\s*=\s*"([^"]+)"/i);
  if (quoted && quoted[1]) return quoted[1].trim();
  const plain = s.match(/filename\s*=\s*([^;\s]+)/i);
  return plain && plain[1] ? plain[1].trim() : '';
}

function fwExtractRichLink_(richVal, formulaVal, displayVal) {
  try {
    if (richVal && typeof richVal.getLinkUrl === 'function') {
      const top = richVal.getLinkUrl();
      if (top) return String(top).trim();
      if (typeof richVal.getRuns === 'function') {
        const runs = richVal.getRuns() || [];
        for (let i = 0; i < runs.length; i++) {
          const u = runs[i] && runs[i].getLinkUrl ? runs[i].getLinkUrl() : '';
          if (u) return String(u).trim();
        }
      }
    }
  } catch (e) {}
  const f = String(formulaVal || '').trim();
  const hm = f.match(/HYPERLINK\s*\(\s*"([^"]+)"/i);
  if (hm && hm[1]) return hm[1].trim();
  const dm = String(displayVal || '').match(/https?:\/\/[^\s"'<>]+/i);
  return dm ? dm[0].trim() : '';
}

function fwUnshortenOnce_(url) {
  let current = String(url || '').trim();
  if (!/^https?:\/\//i.test(current)) return current;
  const shortHostRe = /^https?:\/\/(bit\.ly|tinyurl\.com|t\.co|rebrand\.ly|shorturl\.at|goo\.gl|s\.net\.vn)\//i;
  for (let hop = 0; hop < 3 && shortHostRe.test(current); hop++) {
    try {
      const resp = UrlFetchApp.fetch(current, {
        followRedirects: false,
        muteHttpExceptions: true,
      });
      const code = resp.getResponseCode();
      if (code >= 300 && code < 400) {
        const loc = fwGetHeaderCaseInsensitive_(resp.getAllHeaders(), 'location');
        if (loc && /^https?:\/\//i.test(loc)) {
          current = loc;
          continue;
        }
      }
    } catch (e) {}
    break;
  }
  return current;
}

function fwResolveDownloadMeta_(rawUrl, warningText) {
  const originalUrl = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(originalUrl)) {
    return { linkUrl: '', downloadUrl: '', directDownload: false, isFolder: false, fileName: '' };
  }

  const expanded = fwUnshortenOnce_(originalUrl);
  const warnFolder = /thư mục|thu muc|\bfolder\b/i.test(String(warningText || ''));

  if (
    /drive\.google\.com\/drive(?:\/u\/\d+)?\/folders\//i.test(expanded) ||
    /drive\.google\.com\/folderview/i.test(expanded) ||
    /mediafire\.com\/folder\//i.test(expanded)
  ) {
    return {
      linkUrl: originalUrl,
      downloadUrl: expanded,
      directDownload: false,
      isFolder: true,
      fileName: '',
    };
  }

  const gdriveMatch =
    expanded.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
    expanded.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i) ||
    expanded.match(/drive\.usercontent\.google\.com\/download\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);

  if (gdriveMatch && gdriveMatch[1]) {
    const fileId = gdriveMatch[1];
    const directUrl = 'https://drive.usercontent.google.com/download?id=' + encodeURIComponent(fileId) + '&export=download&confirm=t';
    let directOk = false;
    let fileName = '';
    try {
      const probe = UrlFetchApp.fetch(directUrl, {
        followRedirects: false,
        muteHttpExceptions: true,
        headers: { Range: 'bytes=0-0' },
      });
      const code = probe.getResponseCode();
      const cd = fwGetHeaderCaseInsensitive_(probe.getAllHeaders(), 'content-disposition');
      if ((code === 200 || code === 206) && /attachment/i.test(cd)) {
        directOk = true;
        fileName = fwExtractFilenameFromCd_(cd);
      }
    } catch (e) {}

    return {
      linkUrl: originalUrl,
      downloadUrl: directOk ? directUrl : originalUrl,
      directDownload: directOk && !warnFolder,
      isFolder: warnFolder,
      fileName: fileName,
    };
  }

  if (/^https?:\/\/(www\.)?dropbox\.com\//i.test(expanded)) {
    const dlUrl = expanded.indexOf('?') >= 0
      ? expanded.replace(/([?&])dl=\d/i, '$1dl=1') + (/[?&]dl=/i.test(expanded) ? '' : '&dl=1')
      : expanded + '?dl=1';
    return {
      linkUrl: originalUrl,
      downloadUrl: dlUrl,
      directDownload: !warnFolder,
      isFolder: warnFolder,
      fileName: '',
    };
  }

  const isBinary = /\.(bin|img|tar|gz|tgz|zip|rar|7z|fw|rom|chk|trx|pkg|hex|elf)(\?|$)/i.test(expanded);
  return {
    linkUrl: originalUrl,
    downloadUrl: expanded,
    directDownload: isBinary && !warnFolder,
    isFolder: warnFolder,
    fileName: '',
  };
}

function apiFirmwareModemList(token, forceRefresh, emailHint) {
  try {
    const sess = requireSession_(token, emailHint);
    if (!sess) {
      return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    }

    const skipCache = forceRefresh === true || String(forceRefresh || '') === '1' || String(forceRefresh || '').toLowerCase() === 'true';
    const cache = CacheService.getScriptCache();
    if (!skipCache) {
      try {
        const cached = cache.get(FIRMWARE_MODEM.CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && Array.isArray(parsed.rows) && parsed.rows.length > 0) {
            return { ok: true, rows: parsed.rows, cached: true };
          }
        }
      } catch (e) {}
    }

    const ss = SpreadsheetApp.openById(FIRMWARE_MODEM.SHEET_ID);
    const sheets = ss.getSheets();
    let sheet = sheets[0];
    for (let i = 0; i < sheets.length; i++) {
      if (sheets[i].getSheetId() === FIRMWARE_MODEM.GID) {
        sheet = sheets[i];
        break;
      }
    }
    if (!sheet) {
      return { ok: false, msg: 'Không tìm thấy sheet Firmware Modem.' };
    }

    const lastRow = sheet.getLastRow();
    const lastCol = Math.max(sheet.getLastColumn(), 6);
    if (lastRow < 2) {
      return { ok: true, rows: [] };
    }

    const range = sheet.getRange(1, 1, lastRow, lastCol);
    const displayValues = range.getDisplayValues();
    const richValues = range.getRichTextValues();
    const formulas = range.getFormulas();

    const header = displayValues[0].map(fwFoldHeader_);
    const findCol = function (keys, defIdx) {
      for (let i = 0; i < header.length; i++) {
        for (let k = 0; k < keys.length; k++) {
          if (header[i] === keys[k] || header[i].indexOf(keys[k]) >= 0) return i;
        }
      }
      return defIdx;
    };

    const colVendor = findCol(['vendor', 'hang'], 0);
    const colModel = findCol(['model', 'thiet bi', 'modem'], 1);
    const colType = findCol(['type', 'loai'], 2);
    const colFw = findCol(['firmware', 'fw'], 3);
    const colLink = findCol(['link', 'url', 'tai'], 4);
    const colWarn = findCol(['canh bao', 'warning', 'luu y'], 5);

    const rows = [];
    for (let r = 1; r < displayValues.length; r++) {
      const rowDisp = displayValues[r];
      const vendor = String(rowDisp[colVendor] || '').trim();
      const model = String(rowDisp[colModel] || '').trim();
      const type = String(rowDisp[colType] || '').trim();
      const firmware = String(rowDisp[colFw] || '').trim();
      const linkLabel = String(rowDisp[colLink] || '').trim();
      const warning = String(rowDisp[colWarn] || '').trim();

      if (!vendor && !model && !firmware && !linkLabel) continue;

      const rawUrl = fwExtractRichLink_(
        richValues[r] ? richValues[r][colLink] : null,
        formulas[r] ? formulas[r][colLink] : '',
        linkLabel
      );
      const meta = fwResolveDownloadMeta_(rawUrl, warning);

      rows.push({
        rowNumber: rows.length + 1,
        vendor: vendor,
        model: model,
        type: type,
        firmware: firmware,
        linkLabel: linkLabel,
        linkUrl: meta.linkUrl,
        downloadUrl: meta.downloadUrl,
        directDownload: meta.directDownload,
        isFolder: meta.isFolder,
        fileName: meta.fileName,
        warning: warning,
      });
    }

    try {
      cache.put(FIRMWARE_MODEM.CACHE_KEY, JSON.stringify({ rows: rows }), FIRMWARE_MODEM.CACHE_TTL_SEC);
    } catch (e) {}

    return { ok: true, rows: rows, cached: false };
  } catch (e) {
    return serverError_(e);
  }
}


/* ===================== HT Trước - BT Sau (Hoàn tất trước Bảo Trì sau) ===================== */

const HT_TRUOC_BT_SAU = {
  SHEET_ID: '1dXsWnon9myjDlcWM6BRLqDt_pxWBmTYFgb17k7R24vc',
  GID: 1991119284,
  HEADER_ROW: 1,
  TASK: 'Hoàn tất trước Bảo Trì sau',
  CAUSE_OPTIONS: ['KHG hẹn lại', 'KH liên hệ không được'],
  MAX_IMG_CHARS: 6000000,
  DRIVE_FOLDER_NAME: 'NextSu_HTTruoc_BTSau_Images',
  LAST_ID_PROP_KEY: 'HT_TRUOC_BT_SAU_LAST_ID',
  DATE_FMT: 'dd/MM/yyyy HH:mm:ss',
  ALLOWED_TITLES: [
    'CB Kỹ thuật TKBT',
    'CB Hỗ trợ kỹ thuật tại nhà KH',
    'Đội trưởng Triển khai bảo trì',
    'QL Quản lý đối tác'
  ]
};

/**
 * Chạy hàm này 1 lần trong Google Apps Script Editor để cấp quyền truy cập
 * Sheet HT Trước - BT Sau (GID 1991119284) & Google Drive lưu Hinh_anh_1 / Hinh_anh_2.
 */
function authorizeHtTruocBtSauDrive() {
  const sh = getHtTruocBtSauSheet_();
  const folder = getHtTruocBtSauImageFolder_();
  return {
    ok: true,
    sheetName: sh.getName(),
    folderId: folder.getId(),
    folderName: folder.getName()
  };
}

function canUseHtTruocBtSau_(emp, role) {
  return hasAllowedJobTitle_(emp, role, HT_TRUOC_BT_SAU.ALLOWED_TITLES);
}

function getHtTruocBtSauSheet_() {
  const ss = SpreadsheetApp.openById(HT_TRUOC_BT_SAU.SHEET_ID);
  const sh = ss.getSheets().filter(function (s) { return s.getSheetId() === HT_TRUOC_BT_SAU.GID; })[0];
  if (!sh) throw new Error('Không tìm thấy tab HT Trước - BT Sau (gid=' + HT_TRUOC_BT_SAU.GID + ')');
  return sh;
}

function getHtTruocBtSauImageFolder_() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty('HT_TRUOC_BT_SAU_FOLDER_ID');
  if (savedId) {
    try {
      const existing = DriveApp.getFolderById(savedId);
      if (existing && !existing.isTrashed()) return existing;
    } catch (e) {}
  }
  const it = DriveApp.getFoldersByName(HT_TRUOC_BT_SAU.DRIVE_FOLDER_NAME);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(HT_TRUOC_BT_SAU.DRIVE_FOLDER_NAME);
  try {
    folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {}
  props.setProperty('HT_TRUOC_BT_SAU_FOLDER_ID', folder.getId());
  return folder;
}

function uploadHtTruocBtSauImageToDrive_(dataUri, shd, slotTag) {
  const m = String(dataUri || '').match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+\/=\r\n]+)$/i);
  if (!m) throw new Error('Định dạng hình ảnh không hợp lệ (' + slotTag + ').');
  const rawExt = m[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const mime = rawExt === 'jpg' ? 'image/jpeg' : ('image/' + rawExt);
  const b64 = m[2].replace(/\s+/g, '');
  const bytes = Utilities.base64Decode(b64);
  const safeShd = String(shd || 'SHD').replace(/[^A-Z0-9_-]/gi, '_');
  const ts = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyyMMdd_HHmmss');
  const fileName = 'HTBT_' + safeShd + '_' + slotTag + '_' + ts + '.' + ext;

  const folder = getHtTruocBtSauImageFolder_();
  const blob = Utilities.newBlob(bytes, mime, fileName);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://lh3.googleusercontent.com/d/' + file.getId();
}

function htBtNormalizeCause_(rawCause) {
  const folded = billHdr_(rawCause);
  if (folded === 'khg hen lai' || folded === 'kh hen lai') {
    return 'KHG hẹn lại';
  }
  if (folded === 'kh lien he khong duoc' || folded === 'khg lien he khong duoc') {
    return 'KH liên hệ không được';
  }
  return '';
}

function htBtSafeCellText_(val) {
  const s = String(val === null || val === undefined ? '' : val);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function htBtColMap_(sh, headerRow, requiredSpecs, optionalSpecs) {
  const rawHeaders = sh.getRange(headerRow, 1, 1, sh.getLastColumn()).getValues()[0];
  const nfcHeaders = rawHeaders.map(normHeader_);
  const asciiHeaders = rawHeaders.map(billHdr_);
  const compactHeaders = asciiHeaders.map(function (h) { return h.replace(/[_\s]+/g, ' ').trim(); });

  function findIdx(aliases) {
    for (let a = 0; a < aliases.length; a++) {
      const target = aliases[a];
      let idx = nfcHeaders.indexOf(normHeader_(target));
      if (idx >= 0) return idx;
      const asc = billHdr_(target);
      idx = asciiHeaders.indexOf(asc);
      if (idx >= 0) return idx;
      const cmp = asc.replace(/[_\s]+/g, ' ').trim();
      idx = compactHeaders.indexOf(cmp);
      if (idx >= 0) return idx;
    }
    return -1;
  }

  const colMap = {};
  requiredSpecs.forEach(function (spec) {
    const idx = findIdx(spec.aliases);
    if (idx < 0) {
      throw new Error('Sheet HT Trước - BT Sau thiếu cột "' + spec.label + '"');
    }
    colMap[spec.key] = idx;
  });

  (optionalSpecs || []).forEach(function (spec) {
    const idx = findIdx(spec.aliases);
    if (idx >= 0) colMap[spec.key] = idx;
  });

  return colMap;
}

function htBtComputeNextId_(sh, headerRow, idColIdx, shdColIdx) {
  const lastRow = sh.getLastRow();
  let maxId = 0;
  let lastDataRow = headerRow;
  const usedIds = {};

  if (lastRow > headerRow) {
    const n = lastRow - headerRow;
    const first = headerRow + 1;
    const ids = sh.getRange(first, idColIdx + 1, n, 1).getValues();
    const shds = sh.getRange(first, shdColIdx + 1, n, 1).getDisplayValues();
    for (let i = 0; i < n; i++) {
      const raw = String(ids[i][0] === null || ids[i][0] === undefined ? '' : ids[i][0]).trim();
      if (raw !== '') {
        usedIds[raw] = true;
        const parsed = parseInt(raw, 10);
        if (!isNaN(parsed) && parsed > maxId) maxId = parsed;
      }
      if (raw !== '' || String(shds[i][0] || '').trim() !== '') {
        lastDataRow = first + i;
      }
    }
  }

  const props = PropertiesService.getScriptProperties();
  const savedLast = parseInt(String(props.getProperty(HT_TRUOC_BT_SAU.LAST_ID_PROP_KEY) || '0'), 10);
  let candidate = Math.max(maxId, isNaN(savedLast) ? 0 : savedLast) + 1;
  while (usedIds[String(candidate)]) {
    candidate++;
  }
  props.setProperty(HT_TRUOC_BT_SAU.LAST_ID_PROP_KEY, String(candidate));

  return { newId: candidate, newRow: lastDataRow + 1 };
}

function htBtNormalizeRescheduleDate_(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  let y = 0;
  let m = 0;
  let d = 0;
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const vnMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (isoMatch) {
    y = parseInt(isoMatch[1], 10);
    m = parseInt(isoMatch[2], 10);
    d = parseInt(isoMatch[3], 10);
  } else if (vnMatch) {
    d = parseInt(vnMatch[1], 10);
    m = parseInt(vnMatch[2], 10);
    y = parseInt(vnMatch[3], 10);
  } else {
    return '';
  }
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) {
    return '';
  }
  const dd = d < 10 ? '0' + d : '' + d;
  const mm = m < 10 ? '0' + m : '' + m;
  return dd + '/' + mm + '/' + y;
}

function htBtNormalizeRescheduleTime_(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '';
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (isNaN(hh) || isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
  return (hh < 10 ? '0' + hh : '' + hh) + ':' + (mm < 10 ? '0' + mm : '' + mm);
}

function apiHtTruocBtSauSubmit(token, shd, cause, image1, image2, emailHint, rescheduleDate, rescheduleTime) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const s = requireSession_(token, emailHint);
    if (!s) return { ok: false, expired: true, msg: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    if (!canUseHtTruocBtSau_(s.emp, s.role)) {
      return { ok: false, forbidden: true, msg: 'Chức danh của bạn không có quyền thực hiện HT Trước - BT Sau.' };
    }

    const email = s.email;
    const emp = s.emp;
    if (!emp.profile.code) return { ok: false, msg: 'Tài khoản chưa có Mã NV trong danh sách.' };
    if (!emp.profile.inside) return { ok: false, msg: 'Tài khoản chưa có Account Inside trong danh sách.' };

    const cleanShd = String(shd || '').trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._\-\/]{3,29}$/.test(cleanShd)) {
      return { ok: false, msg: 'Số Hợp Đồng (SHD) không hợp lệ (tối thiểu 4 ký tự, viết liền không dấu).' };
    }

    const cleanCause = htBtNormalizeCause_(cause);
    if (!cleanCause) {
      return { ok: false, msg: 'Nguyên nhân không hợp lệ. Vui lòng chọn "KHG hẹn lại" hoặc "KH liên hệ không được".' };
    }

    const isRescheduled = cleanCause === 'KHG hẹn lại';
    let cleanRescheduleDate = '';
    let cleanRescheduleTime = '';
    if (isRescheduled) {
      cleanRescheduleDate = htBtNormalizeRescheduleDate_(rescheduleDate);
      if (!cleanRescheduleDate) {
        return { ok: false, msg: 'Vui lòng chọn Ngày hẹn lại hợp lệ (dd/MM/yyyy).' };
      }
      cleanRescheduleTime = htBtNormalizeRescheduleTime_(rescheduleTime);
      if (!cleanRescheduleTime) {
        return { ok: false, msg: 'Vui lòng chọn Giờ hẹn lại hợp lệ (HH:mm).' };
      }
    }

    const img1Data = String(image1 || '').trim();
    const img2Data = String(image2 || '').trim();
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+\/=\r\n]+$/i.test(img1Data)) {
      return { ok: false, msg: 'Vui lòng đính kèm Ảnh cuộc gọi KH (Hinh_anh_1) hợp lệ.' };
    }
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+\/=\r\n]+$/i.test(img2Data)) {
      return { ok: false, msg: 'Vui lòng đính kèm Ảnh tin nhắn cho KH (Hinh_anh_2) hợp lệ.' };
    }
    if (img1Data.length > HT_TRUOC_BT_SAU.MAX_IMG_CHARS || img2Data.length > HT_TRUOC_BT_SAU.MAX_IMG_CHARS) {
      return { ok: false, msg: 'Kích thước hình ảnh quá lớn, vui lòng chọn hoặc chụp lại ảnh nhỏ hơn.' };
    }

    lock.waitLock(25000);
    locked = true;

    const sh = getHtTruocBtSauSheet_();
    const H = HT_TRUOC_BT_SAU.HEADER_ROW;
    const c = htBtColMap_(
      sh,
      H,
      [
        { key: 'id', label: 'ID', aliases: ['ID'] },
        { key: 'task', label: 'Tác Vụ', aliases: ['Tác Vụ', 'Ta\u0301c Vu\u0323', 'Tac Vu'] },
        { key: 'email', label: 'Email', aliases: ['Email', 'Mail'] },
        { key: 'msnv', label: 'MSNV', aliases: ['MSNV', 'Ma NV', 'Mã NV'] },
        { key: 'inside', label: 'Account Inside', aliases: ['Account Inside', 'Inside Account'] },
        { key: 'shd', label: 'SHD', aliases: ['SHD', 'Số Hợp Đồng', 'So Hop Dong'] },
        { key: 'cause', label: 'Nguyên Nhân', aliases: ['Nguyên Nhân', 'Nguyen Nhan'] },
        { key: 'img1', label: 'Hinh_anh_1', aliases: ['Hinh_anh_1', 'Hình Ảnh 1', 'Hinh anh 1'] },
        { key: 'img2', label: 'Hinh_anh_2', aliases: ['Hinh_anh_2', 'Hình Ảnh 2', 'Hinh anh 2'] }
      ],
      [
        { key: 'rescheduleDate', label: 'Ngay_Hen_lai', aliases: ['Ngay_Hen_lai', 'Ngày Hẹn Lại', 'Ngay Hen Lai'] },
        { key: 'rescheduleTime', label: 'Gio_Hen_lai', aliases: ['Gio_Hen_lai', 'Giờ Hẹn Lại', 'Gio Hen Lai'] },
        { key: 'updatedAt', label: 'Ngày Cập Nhật', aliases: ['Ngày Cập Nhật', 'Ngay Cap Nhat'] },
        { key: 'result', label: 'Kết Quả', aliases: ['Kết Quả', 'Ket Qua'] }
      ]
    );

    if (isRescheduled && (typeof c.rescheduleDate !== 'number' || typeof c.rescheduleTime !== 'number')) {
      return { ok: false, msg: 'Sheet HT Trước - BT Sau thiếu cột "Ngay_Hen_lai" hoặc "Gio_Hen_lai".' };
    }

    let img1Url = '';
    let img2Url = '';
    try {
      img1Url = uploadHtTruocBtSauImageToDrive_(img1Data, cleanShd, 'CuocGoiKH');
      img2Url = uploadHtTruocBtSauImageToDrive_(img2Data, cleanShd, 'TinNhanKH');
    } catch (driveErr) {
      console.error(driveErr);
      const errMsg = String(driveErr && driveErr.message ? driveErr.message : driveErr);
      if (errMsg.toLowerCase().indexOf('permission') >= 0 || errMsg.toLowerCase().indexOf('driveapp') >= 0 || errMsg.toLowerCase().indexOf('auth') >= 0) {
        return {
          ok: false,
          msg: 'Apps Script chưa được cấp quyền Google Drive để lưu hình ảnh. Vui lòng chạy hàm authorizeHtTruocBtSauDrive() một lần trong Apps Script Editor rồi Deploy bản mới.'
        };
      }
      return { ok: false, msg: 'Lỗi tải hình ảnh lên Google Drive: ' + errMsg };
    }

    const nextInfo = htBtComputeNextId_(sh, H, c.id, c.shd);
    const newId = nextInfo.newId;
    const newRow = nextInfo.newRow;
    if (newRow > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), newRow - sh.getMaxRows());

    const rowData = [
      { col: c.id, val: newId, text: false, date: false },
      { col: c.task, val: HT_TRUOC_BT_SAU.TASK, text: true, date: false },
      { col: c.email, val: htBtSafeCellText_(email), text: true, date: false },
      { col: c.msnv, val: htBtSafeCellText_(emp.profile.code), text: true, date: false },
      { col: c.inside, val: htBtSafeCellText_(emp.profile.inside), text: true, date: false },
      { col: c.shd, val: htBtSafeCellText_(cleanShd), text: true, date: false },
      { col: c.cause, val: htBtSafeCellText_(cleanCause), text: true, date: false },
      { col: c.img1, val: img1Url, text: true, date: false },
      { col: c.img2, val: img2Url, text: true, date: false }
    ];

    if (typeof c.rescheduleDate === 'number') {
      rowData.push({ col: c.rescheduleDate, val: cleanRescheduleDate, text: true, date: false });
    }
    if (typeof c.rescheduleTime === 'number') {
      rowData.push({ col: c.rescheduleTime, val: cleanRescheduleTime, text: true, date: false });
    }
    if (typeof c.updatedAt === 'number') {
      rowData.push({ col: c.updatedAt, val: new Date(), text: false, date: true });
    }
    if (typeof c.result === 'number') {
      rowData.push({ col: c.result, val: 'Chưa xử lý', text: true, date: false });
    }

    rowData.forEach(function (item) {
      const cell = sh.getRange(newRow, item.col + 1);
      if (item.text) cell.setNumberFormat('@');
      if (item.date) cell.setNumberFormat(HT_TRUOC_BT_SAU.DATE_FMT);
      cell.setValue(item.val);
    });
    SpreadsheetApp.flush();

    return {
      ok: true,
      id: String(newId),
      task: HT_TRUOC_BT_SAU.TASK,
      email: email,
      msnv: emp.profile.code,
      inside: emp.profile.inside,
      shd: cleanShd,
      cause: cleanCause,
      image1Url: img1Url,
      image2Url: img2Url,
      rescheduleDate: cleanRescheduleDate,
      rescheduleTime: cleanRescheduleTime
    };
  } catch (e) {
    console.error(e);
    return { ok: false, msg: 'Lỗi hệ thống: ' + (e && e.message ? e.message : e) };
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (x) {} }
  }
}
