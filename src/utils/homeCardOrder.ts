/**
 * homeCardOrder.ts — Quản lý thứ tự sắp xếp tùy ý các Card trên HomeScreen theo từng tài khoản
 * (lưu cục bộ bằng AsyncStorage theo Email; tự động bảo toàn phân quyền và tự nối thêm Card mới).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export type HomeCardId =
  | 'BYPASS'
  | 'TKM_XMTT'
  | 'MANUAL'
  | 'SPAM'
  | 'RESETMAC'
  | 'RECALL_PORT'
  | 'BILL_COLLECTION'
  | 'SOS'
  | 'OSP'
  | 'NET_TOOLS'
  | 'DEPLOY_SUPPORT'
  | 'FIRMWARE_MODEM'
  | 'HT_TRUOC_BT_SAU';

export const DEFAULT_HOME_CARD_ORDER: readonly HomeCardId[] = [
  'BYPASS',
  'TKM_XMTT',
  'MANUAL',
  'SPAM',
  'RESETMAC',
  'RECALL_PORT',
  'BILL_COLLECTION',
  'SOS',
  'OSP',
  'NET_TOOLS',
  'DEPLOY_SUPPORT',
  'FIRMWARE_MODEM',
  'HT_TRUOC_BT_SAU',
];

const VALID_CARD_ID_SET = new Set<string>(DEFAULT_HOME_CARD_ORDER);
const STORAGE_KEY_PREFIX = '@nextsu_home_card_order_v1_';

export function getHomeCardOrderStorageKey(email?: string | null): string {
  const clean = String(email || 'guest')
    .trim()
    .toLowerCase();
  return `${STORAGE_KEY_PREFIX}${clean || 'guest'}`;
}

export function isHomeCardId(value: unknown): value is HomeCardId {
  return typeof value === 'string' && VALID_CARD_ID_SET.has(value);
}

/**
 * Kết hợp thứ tự đã lưu của người dùng với danh sách Card được phép hiển thị hiện tại:
 * - Giữ nguyên thứ tự tùy chỉnh cho các Card hợp lệ & được phép xem.
 * - Tự động loại bỏ Card không thuộc quyền hoặc trùng lặp.
 * - Tự động nối các Card mới phát hành vào cuối theo đúng thứ tự mặc định.
 */
export function mergeCardOrder(
  savedOrder: readonly string[] | null | undefined,
  visibleIds: readonly HomeCardId[]
): HomeCardId[] {
  const visibleSet = new Set<HomeCardId>(visibleIds);
  const result: HomeCardId[] = [];
  const seen = new Set<HomeCardId>();

  if (Array.isArray(savedOrder)) {
    for (const rawId of savedOrder) {
      if (isHomeCardId(rawId) && visibleSet.has(rawId) && !seen.has(rawId)) {
        result.push(rawId);
        seen.add(rawId);
      }
    }
  }

  for (const id of visibleIds) {
    if (!seen.has(id)) {
      result.push(id);
      seen.add(id);
    }
  }

  return result;
}

/**
 * Di chuyển 1 phần tử từ fromIndex sang toIndex (bất biến, an toàn biên).
 */
export function reorderCardList<T>(
  list: readonly T[],
  fromIndex: number,
  toIndex: number
): T[] {
  if (!Array.isArray(list) || list.length <= 1) return [...list];
  if (fromIndex < 0 || fromIndex >= list.length) return [...list];
  const clampedTo = Math.max(0, Math.min(list.length - 1, toIndex));
  if (fromIndex === clampedTo) return [...list];
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(clampedTo, 0, moved);
  return next;
}

/**
 * Đẩy 1 Card sang trái (-1) hoặc sang phải (+1) 1 ô.
 */
export function moveCardByOffset<T>(
  list: readonly T[],
  index: number,
  delta: -1 | 1
): T[] {
  return reorderCardList(list, index, index + delta);
}

/**
 * Cập nhật danh sách thứ tự tổng (gồm cả Card đang ẩn theo quyền) khi người dùng thay đổi thứ tự nhóm Card đang hiển thị.
 */
export function applyVisibleOrderToFullOrder(
  currentFullOrder: readonly string[] | null | undefined,
  newVisibleOrder: readonly HomeCardId[]
): HomeCardId[] {
  const baseFull = mergeCardOrder(currentFullOrder, DEFAULT_HOME_CARD_ORDER);
  const visibleSet = new Set<HomeCardId>(newVisibleOrder);
  const result: HomeCardId[] = [];
  let visibleCursor = 0;

  for (const id of baseFull) {
    if (visibleSet.has(id)) {
      if (visibleCursor < newVisibleOrder.length) {
        result.push(newVisibleOrder[visibleCursor++]);
      }
    } else {
      result.push(id);
    }
  }

  while (visibleCursor < newVisibleOrder.length) {
    const id = newVisibleOrder[visibleCursor++];
    if (!result.includes(id)) result.push(id);
  }

  return result;
}

export async function loadHomeCardOrder(
  email?: string | null
): Promise<HomeCardId[]> {
  try {
    const raw = await AsyncStorage.getItem(getHomeCardOrderStorageKey(email));
    if (!raw) return [...DEFAULT_HOME_CARD_ORDER];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_HOME_CARD_ORDER];
    return mergeCardOrder(parsed, DEFAULT_HOME_CARD_ORDER);
  } catch {
    return [...DEFAULT_HOME_CARD_ORDER];
  }
}

export async function saveHomeCardOrder(
  email: string | null | undefined,
  order: readonly HomeCardId[]
): Promise<void> {
  try {
    const normalized = mergeCardOrder(order, DEFAULT_HOME_CARD_ORDER);
    await AsyncStorage.setItem(
      getHomeCardOrderStorageKey(email),
      JSON.stringify(normalized)
    );
  } catch {
    // bỏ qua lỗi lưu bộ nhớ cục bộ
  }
}

export async function resetHomeCardOrder(email?: string | null): Promise<void> {
  try {
    await AsyncStorage.removeItem(getHomeCardOrderStorageKey(email));
  } catch {
    // bỏ qua lỗi xóa bộ nhớ cục bộ
  }
}
