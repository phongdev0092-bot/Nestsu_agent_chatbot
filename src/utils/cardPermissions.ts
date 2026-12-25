/**
 * cardPermissions.ts — Phân quyền hiển thị các Card & Tab tác vụ vận hành dựa chặt trên cột Chức danh (cột O, index 14):
 *
 * 1. "CB Chăm sóc & PT khách hàng":
 *    -> CHỈ thấy mục Phối Hợp Thu Bill (Clear Tín Hiệu / Cấp Lại Tín Hiệu) + tab Yêu cầu để theo dõi kết quả.
 * 2. "CB Kỹ thuật TKBT" (và "CB Hỗ trợ kỹ thuật tại nhà KH"):
 *    -> Thấy các mục Kỹ thuật (Bypass Công Suất, Hoàn Tất TKM/XMTT, Phân Công Tay, Tối Ưu Kênh Truyền,
 *       Reset MAC, Thu/Cấp Port, Kiểm Tra Mạng, Hỗ trợ triển khai, Giao/Nhận việc, Lịch trực);
 *       KHÔNG thấy Phối Hợp Thu Bill / Phối Hợp SOS.
 * 3. "QL Quản lý đối tác" hoặc "Đội trưởng Triển khai bảo trì":
 *    -> Thấy hết toàn bộ các mục (OSP dành riêng cho tài khoản đồng thời có quyền Admin).
 * 4. Cột Chức danh trống (hoặc ngoài các chức danh trên):
 *    -> Không thấy mục tác vụ nào trên màn hình Công việc.
 *    (Riêng ChatBot NESTSU luôn hiển thị ở góc màn hình cho mọi tài khoản, không giới hạn chức danh.)
 */

export function normalizeJobTitle(rawTitle?: string | null): string {
  const s = String(rawTitle || '');
  const nfc = typeof s.normalize === 'function' ? s.normalize('NFC') : s;
  return nfc
    .toLowerCase()
    .replace(/\s*&\s*/g, ' & ')
    .replace(/\s+/g, ' ')
    .trim();
}

const TECH_TITLES = new Set([
  'cb kỹ thuật tkbt',
  'cb hỗ trợ kỹ thuật tại nhà kh',
]);

const BILLING_CSKH_TITLES = new Set([
  'cb chăm sóc & pt khách hàng',
]);

const FULL_ACCESS_TITLES = new Set([
  'đội trưởng triển khai bảo trì',
  'ql quản lý đối tác',
]);

export interface CardVisibilityMatrix {
  canSeeTechCards: boolean;
  canSeeBillCollection: boolean;
  canSeeSos: boolean;
  canSeeOsp: boolean;
  canSeeAssignWork: boolean;
  canSeeSchedule: boolean;
  canSeeRequests: boolean;
  hasAnyCard: boolean;
  normalizedTitle: string;
}

export function getCardVisibility(profile: {
  role?: 'Admin' | 'User' | string;
  title?: string | null;
}): CardVisibilityMatrix {
  const isAdmin = String(profile.role || '').trim().toLowerCase() === 'admin';
  const normalizedTitle = normalizeJobTitle(profile.title);

  // Quy tắc 4: Cột Chức danh trống -> Không thấy gì (không bypass theo role)
  if (!normalizedTitle) {
    return {
      canSeeTechCards: false,
      canSeeBillCollection: false,
      canSeeSos: false,
      canSeeOsp: false,
      canSeeAssignWork: false,
      canSeeSchedule: false,
      canSeeRequests: false,
      hasAnyCard: false,
      normalizedTitle: '',
    };
  }

  // Quy tắc 3: QL Quản lý đối tác hoặc Đội trưởng Triển khai bảo trì -> Thấy hết
  const isFullAccess = FULL_ACCESS_TITLES.has(normalizedTitle);
  // Quy tắc 2: CB Kỹ thuật TKBT (và CB Hỗ trợ KT tại nhà KH) -> Không thấy Phối Hợp Thu Bill
  const isTech = TECH_TITLES.has(normalizedTitle);
  // Quy tắc 1: CB Chăm sóc & PT khách hàng -> Chỉ thấy Phối Hợp Thu Bill
  const isBillingCskh = BILLING_CSKH_TITLES.has(normalizedTitle);

  const canSeeTechCards = isFullAccess || isTech;
  const canSeeBillCollection = isFullAccess || isBillingCskh;
  const canSeeSos = isFullAccess;
  const canSeeOsp = isFullAccess && isAdmin;
  const canSeeAssignWork = isFullAccess || isTech;
  const canSeeSchedule = isFullAccess || isTech;
  const canSeeRequests = isFullAccess || isTech || isBillingCskh;

  const hasAnyCard =
    canSeeTechCards || canSeeBillCollection || canSeeSos || canSeeOsp;

  return {
    canSeeTechCards,
    canSeeBillCollection,
    canSeeSos,
    canSeeOsp,
    canSeeAssignWork,
    canSeeSchedule,
    canSeeRequests,
    hasAnyCard,
    normalizedTitle,
  };
}

export function canExecuteTaskTab(
  tab: string,
  profile: { role?: 'Admin' | 'User' | string; title?: string | null }
): boolean {
  const v = getCardVisibility(profile);
  switch (tab) {
    case 'BYPASS':
    case 'CLEAR':
    case 'MYBAE':
    case 'TKM_XMTT':
    case 'MANUAL':
    case 'SPAM':
    case 'RESETMAC':
    case 'RECALL_PORT':
    case 'SEARCH_360':
    case 'NET_TOOLS':
    case 'DEPLOY_SUPPORT':
    case 'FIRMWARE_MODEM':
    case 'HT_TRUOC_BT_SAU':
      return v.canSeeTechCards;
    case 'BILL_COLLECTION':
      return v.canSeeBillCollection;
    case 'OSP':
      return v.canSeeOsp;
    default:
      return true;
  }
}
