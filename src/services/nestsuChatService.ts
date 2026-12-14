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
}

export interface NestsuResultCard {
  title: string;
  subtitle?: string;
  /** Mỗi phần tử là 1 khối (1 hợp đồng); trong khối là các cặp nhãn/giá trị */
  sections: NestsuResultField[][];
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
  isError?: boolean;
  actions?: NestsuMenuAction[];
  actionLayout?: 'grid' | 'list';
}

export interface NestsuReply {
  text: string;
  tag?: string;
  card?: NestsuResultCard;
  isError?: boolean;
  actions?: NestsuMenuAction[];
  actionLayout?: 'grid' | 'list';
  suggestedPlaceholder?: string;
  focusInput?: boolean;
}

/** 4 nhóm hỗ trợ chính hiển thị ngay khi mở NestSu */
export const NESTSU_MAIN_MENU: NestsuMenuAction[] = [
  {
    id: 'm-tracuu',
    icon: '🔎',
    label: 'Tra Cứu',
    desc: 'Thông Tin HĐ, MAC, Cước...',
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
    id: 'tc-cuoc',
    icon: '💳',
    label: 'Cước',
    desc: 'Hướng dẫn kiểm tra cước, kỳ thu & thanh toán',
    actionKey: 'tracuu:cuoc',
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

export type NestsuQueryKind = 'shd' | 'mac';

export function detectNestsuQuery(
  text: string
): { kind: NestsuQueryKind; value: string } | null {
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

/** Nhãn hiển thị thân thiện khi NestSu đang xử lý */
export function getNestsuPendingLabel(userText: string): string {
  const q = detectNestsuQuery(userText);
  if (!q) return 'NestSu đang xử lý...';
  return q.kind === 'shd'
    ? `NestSu đang xử lý hợp đồng ${q.value}...`
    : `NestSu đang xử lý MAC ${q.value}...`;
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
        'Mình có thể hỗ trợ bạn tra cứu hợp đồng, MAC modem, hướng dẫn thao tác, quy trình & bán hàng. Bạn chọn nhanh một mục bên dưới hoặc nhập trực tiếp Số HĐ / MAC nhé!',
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
  const text = rows.map((r) => `${r.label}: ${r.value}`).join('\n');
  return {
    tag: 'NestSu • Thông Tin HĐ',
    text: `Kết quả tra cứu hợp đồng ${data?.query || ''}:\n${text}`,
    card: {
      title: `Hợp đồng ${fields['Số HĐ'] || data?.query || ''}`,
      subtitle: formatElapsed(data?.elapsed_ms),
      sections: [rows],
    },
    actions: AFTER_LOOKUP_ACTIONS,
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

  switch (actionKey) {
    case 'menu:home':
      return {
        tag: 'Menu chính',
        text: `Mình có thể hỗ trợ gì tiếp cho ${displayName} nào? Chọn nhanh mục bên dưới hoặc nhập trực tiếp Số HĐ / MAC nhé:`,
        actions: NESTSU_MAIN_MENU,
        actionLayout: 'grid',
        suggestedPlaceholder: 'Nhập Số HĐ (SG...) hoặc MAC modem...',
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
      return {
        tag: 'Tra Cứu Cước',
        text:
          'Tính năng tra cứu **Cước & Lịch sử thanh toán** tự động đang được NestSu hoàn thiện để sớm phục vụ bạn!\n' +
          'Hiện tại bạn có thể:\n' +
          '• Tra cứu **Thông Tin HĐ** để xem Tình trạng hoạt động/tạm ngưng của hợp đồng.\n' +
          '• Kiểm tra nhanh cước trên Mobisale / Hi FPT bằng Số Hợp Đồng của khách hàng.',
        actions: TRA_CUU_SUBMENU,
        actionLayout: 'list',
      };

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
  onProgress?: (label: string) => void
): Promise<NestsuReply> {
  const email = String(profile?.email || '').trim().toLowerCase();
  onProgress?.('NestSu đang tiếp nhận yêu cầu...');

  let enqueueRes: any;
  try {
    enqueueRes = await callAppsScriptJsonApi<any>({
      action: 'nestsuEnqueue',
      token: '',
      email,
      query,
    });
  } catch {
    return {
      tag: 'NestSu tạm bận',
      isError: true,
      text: 'NestSu chưa thể kết nối lúc này. Bạn vui lòng kiểm tra mạng và thử lại sau ít giây nhé!',
      actions: AFTER_LOOKUP_ACTIONS,
      actionLayout: 'grid',
    };
  }

  if (!enqueueRes?.ok) {
    const rawMsg = String(enqueueRes?.msg || '').trim();
    if (/action không hợp lệ|unsupported action/i.test(rawMsg)) {
      return {
        tag: 'Đang bảo trì',
        isError: true,
        text: 'Hệ thống NestSu đang được cập nhật phiên bản mới. Bạn vui lòng thử lại sau ít phút nhé!',
        actions: AFTER_LOOKUP_ACTIONS,
        actionLayout: 'grid',
      };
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
    return {
      tag: 'Chưa thể tra cứu',
      isError: true,
      text: 'NestSu chưa tạo được phiên tra cứu. Bạn vui lòng thử lại nhé!',
      actions: AFTER_LOOKUP_ACTIONS,
      actionLayout: 'grid',
    };
  }

  onProgress?.(
    kind === 'shd'
      ? `NestSu đang xử lý hợp đồng ${query}...`
      : `NestSu đang xử lý MAC ${query}...`
  );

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
        return {
          tag: 'NestSu tạm bận',
          isError: true,
          text: 'NestSu hiện đang tạm gián đoạn kết nối. Bạn vui lòng thử lại sau ít phút nhé!',
          actions: AFTER_LOOKUP_ACTIONS,
          actionLayout: 'grid',
        };
      }
      onProgress?.('NestSu đang xử lý...');
      continue;
    }

    if (st === 'PROCESSING') {
      onProgress?.(
        kind === 'shd'
          ? `NestSu đang xử lý hợp đồng ${query}...`
          : `NestSu đang xử lý MAC ${query}...`
      );
      continue;
    }

    if (st === 'DONE') {
      const payload = stRes.result;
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
      return {
        tag: 'Không có kết quả',
        isError: true,
        text: stRes.errorMsg || 'NestSu chưa tìm thấy kết quả phù hợp. Bạn kiểm tra lại mã giúp mình nhé!',
        actions: AFTER_LOOKUP_ACTIONS,
        actionLayout: 'grid',
      };
    }

    if (st === 'EXPIRED') {
      return {
        tag: 'Hết thời gian chờ',
        isError: true,
        text: 'NestSu đang hơi quá tải nên chưa kịp xử lý yêu cầu này. Bạn thử gửi lại nhé!',
        actions: AFTER_LOOKUP_ACTIONS,
        actionLayout: 'grid',
      };
    }
  }

  return {
    tag: 'Quá thời gian chờ',
    isError: true,
    text: 'NestSu đang xử lý lâu hơn dự kiến. Bạn vui lòng thử gửi lại sau ít giây nhé!',
    actions: AFTER_LOOKUP_ACTIONS,
    actionLayout: 'grid',
  };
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

/**
 * Điểm kết nối trung tâm cho Chatbot NestSu:
 * - Nhận diện tự động Số HĐ (SGxxxxxxx) hoặc MAC modem để tra cứu ngay.
 * - Nhận diện câu hỏi tự nhiên về Tra Cứu, Công Việc, Quy Trình, Bán Hàng để mở đúng menu tương tác.
 */
export async function requestNestsuReply(
  userText: string,
  context: {
    profile: EmployeeProfile;
    history: NestsuMessage[];
    onProgress?: (label: string) => void;
  }
): Promise<NestsuReply> {
  const query = detectNestsuQuery(userText);
  if (query) {
    return runInsideLookup(query.value, query.kind, context.profile, context.onProgress);
  }

  await new Promise((resolve) => setTimeout(resolve, 260));
  const normalized = userText.trim().toLowerCase();

  if (normalized.includes('tra cứu') || normalized.includes('tra cuu')) {
    return resolveNestsuMenuAction('menu:tracuu', context.profile);
  }
  if (normalized.includes('số hợp đồng') || normalized.includes('shd') || normalized.includes('thông tin hđ')) {
    return resolveNestsuMenuAction('tracuu:shd', context.profile);
  }
  if (normalized.includes('mac')) {
    return resolveNestsuMenuAction('tracuu:mac', context.profile);
  }
  if (normalized.includes('cước') || normalized.includes('cuoc')) {
    return resolveNestsuMenuAction('tracuu:cuoc', context.profile);
  }
  if (normalized.includes('công việc') || normalized.includes('bypass') || normalized.includes('port') || normalized.includes('lịch trực')) {
    return resolveNestsuMenuAction('menu:congviec', context.profile);
  }
  if (normalized.includes('quy trình') || normalized.includes('quy trinh')) {
    return resolveNestsuMenuAction('menu:quytrinh', context.profile);
  }
  if (normalized.includes('bán hàng') || normalized.includes('ban hang') || normalized.includes('gói cước')) {
    return resolveNestsuMenuAction('menu:banhang', context.profile);
  }
  if (normalized.includes('menu') || normalized.includes('giới thiệu') || normalized.includes('chào') || normalized.includes('hello') || normalized.includes('hi')) {
    return resolveNestsuMenuAction('menu:home', context.profile);
  }

  const looksLikeShd = /^sg/i.test(userText.trim());
  return {
    tag: 'Gợi ý từ NestSu',
    isError: looksLikeShd,
    text: looksLikeShd
      ? `"${userText.trim()}" chưa đúng định dạng Số Hợp Đồng (VD: SGAEH4810). Bạn kiểm tra lại hoặc chọn nhanh mục hỗ trợ bên dưới nhé!`
      : `Mình có thể hỗ trợ bạn theo các nhóm bên dưới — hoặc bạn gửi thẳng Số HĐ (VD: SGAEH4810) / MAC modem để NestSu tra cứu ngay nhé!`,
    actions: NESTSU_MAIN_MENU,
    actionLayout: 'grid',
  };
}
