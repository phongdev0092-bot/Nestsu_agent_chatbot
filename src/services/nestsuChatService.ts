import { EmployeeProfile } from './sheetAuthService';
import { platformRequest } from './platformAuthService';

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

export interface NestsuMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  timestamp: string;
  tag?: string;
  card?: NestsuResultCard;
  isError?: boolean;
}

export interface NestsuReply {
  text: string;
  tag?: string;
  card?: NestsuResultCard;
  isError?: boolean;
}

export interface NestsuQuickPrompt {
  id: string;
  label: string;
  prompt: string;
}

export const NESTSU_QUICK_PROMPTS: NestsuQuickPrompt[] = [
  {
    id: 'guide-shd',
    label: '🔎 Tra cứu Số HĐ',
    prompt: 'Hướng dẫn tra cứu theo số hợp đồng',
  },
  {
    id: 'guide-mac',
    label: '📡 Tra cứu MAC',
    prompt: 'Hướng dẫn tra cứu theo MAC thiết bị',
  },
  {
    id: 'intro',
    label: '👋 NESTSU làm được gì?',
    prompt: 'Giới thiệu về trợ lý NESTSU',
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

/** Nhãn hiển thị khi NESTSU đang xử lý (tra cứu Inside mất vài chục giây). */
export function getNestsuPendingLabel(userText: string): string {
  const q = detectNestsuQuery(userText);
  if (!q) return 'NESTSU đang phản hồi...';
  return q.kind === 'shd'
    ? `Đang tra cứu hợp đồng ${q.value} trên Inside...`
    : `Đang tra cứu MAC ${q.value} trên Inside...`;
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
      tag: 'Trực tuyến',
      text: `Xin chào ${displayName}! Mình là NESTSU — trợ lý tra cứu Inside FPT ngay trên cổng vận hành.`,
      timestamp: formatChatTime(),
    },
    {
      id: 'nestsu-welcome-2',
      sender: 'bot',
      text:
        'Gửi cho mình:\n' +
        '• Số hợp đồng dạng SGxxxxxxx (VD: SGAEH4810)\n' +
        '• hoặc MAC modem dạng 5c:18:dd:27:d2:11\n' +
        'Mình sẽ đăng nhập Inside → Quản lý hợp đồng → Tình trạng và trả kết quả cho bạn.',
      timestamp: formatChatTime(),
    },
  ];
}

const SHD_GUIDE =
  'Gửi số hợp đồng theo định dạng SGxxxxxxx (VD: SGAEH4810).\n' +
  'Kết quả gồm: Số HĐ, Ngày HĐ, Loại thuê bao, Tên đầy đủ, Mã định danh (CCCD), Tình trạng, Địa chỉ, Địa chỉ lắp đặt.';
const MAC_GUIDE =
  'Gửi MAC modem theo định dạng 5c:18:dd:27:d2:11 (chấp nhận cả 5C-18-DD-27-D2-11 hoặc 5c18dd27d211).\n' +
  'Kết quả gồm: Số hợp đồng, Tên truy nhập, Tình trạng, Địa chỉ lắp đặt.';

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

function buildShdReply(data: any): NestsuReply {
  const fields: Record<string, string> = data?.fields || {};
  const rows: NestsuResultField[] = SHD_FIELD_ORDER.map((label) => ({
    label,
    value: String(fields[label] || '').trim() || '—',
    highlight: label === 'Số HĐ' || label === 'Tình trạng',
  }));
  const text = rows.map((r) => `${r.label}: ${r.value}`).join('\n');
  return {
    tag: 'Inside • Số HĐ',
    text: `Kết quả tra cứu hợp đồng ${data?.query || ''}:\n${text}`,
    card: {
      title: `Hợp đồng ${fields['Số HĐ'] || data?.query || ''}`,
      subtitle: formatElapsed(data?.elapsed_ms),
      sections: [rows],
    },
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
    tag: 'Inside • MAC',
    text: `MAC ${data?.query || ''} có ${list.length} hợp đồng:\n${text}`,
    card: {
      title: `MAC ${data?.query || ''}`,
      subtitle: `${list.length} hợp đồng${formatElapsed(data?.elapsed_ms) ? ' • ' + formatElapsed(data?.elapsed_ms) : ''}`,
      sections,
    },
  };
}

function formatElapsed(ms: any): string {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return '';
  return `${(n / 1000).toFixed(1)} giây`;
}

async function runInsideLookup(query: string): Promise<NestsuReply> {
  const res = await platformRequest<any>('/api/nestsu/lookup', {
    method: 'POST',
    body: { query },
  });
  if (res.status === 0) {
    return {
      tag: 'Lỗi kết nối',
      isError: true,
      text: 'Không kết nối được máy chủ ứng dụng. Kiểm tra lại run.bat đang chạy.',
    };
  }
  const data = res.data;
  if (!res.ok || !data?.ok) {
    return {
      tag: res.status === 503 ? 'Dịch vụ chưa chạy' : 'Không có kết quả',
      isError: true,
      text: data?.error || res.error || 'Tra cứu thất bại, vui lòng thử lại.',
    };
  }
  return data.type === 'mac' ? buildMacReply(data) : buildShdReply(data);
}

/**
 * Điểm kết nối trung tâm cho chức năng của Chatbot NESTSU:
 * - Số hợp đồng (SGxxxxxxx) / MAC modem -> tra cứu Inside FPT (Quản lý hợp đồng > Tình trạng)
 *   qua `/api/nestsu/lookup` (dịch vụ Python `chatbot_server/nestsu_api.py`).
 */
export async function requestNestsuReply(
  userText: string,
  context: {
    profile: EmployeeProfile;
    history: NestsuMessage[];
  }
): Promise<NestsuReply> {
  const query = detectNestsuQuery(userText);
  if (query) {
    return runInsideLookup(query.value);
  }

  await new Promise((resolve) => setTimeout(resolve, 350));
  const normalized = userText.trim().toLowerCase();
  const staffName = context.profile?.name?.trim() || 'bạn';

  if (normalized.includes('số hợp đồng') || normalized.includes('shd')) {
    return { tag: 'Hướng dẫn', text: SHD_GUIDE };
  }
  if (normalized.includes('mac')) {
    return { tag: 'Hướng dẫn', text: MAC_GUIDE };
  }
  if (normalized.includes('giới thiệu') || normalized.includes('làm được gì')) {
    return {
      tag: 'NESTSU',
      text: `Mình hỗ trợ ${staffName} tra cứu nhanh trên Inside FPT:\n• Theo Số hợp đồng → thông tin hợp đồng & khách hàng\n• Theo MAC modem → các hợp đồng đang gắn MAC đó`,
    };
  }

  const looksLikeShd = /^sg/i.test(userText.trim());
  return {
    tag: 'Chưa nhận dạng',
    isError: true,
    text: looksLikeShd
      ? `"${userText.trim()}" chưa đúng định dạng số hợp đồng.\n${SHD_GUIDE}`
      : `Mình chưa hiểu yêu cầu "${userText.trim()}".\n• ${SHD_GUIDE.split('\n')[0]}\n• ${MAC_GUIDE.split('\n')[0]}`,
  };
}
