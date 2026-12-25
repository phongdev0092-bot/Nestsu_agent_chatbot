/**
 * homeGridLayout.ts — Tính toán bố cục lưới Card trên HomeScreen sao cho:
 * - Trên điện thoại (< 600px):
 *   + Tài khoản có <= 2 card (ví dụ CSKH chỉ có Phối Hợp Thu Bill): hiển thị thẻ thoáng 1-2 cột kèm mô tả.
 *   + Tài khoản có 3..12 card (Kỹ thuật 11 card, Đội trưởng/QL Đối tác 12 card): lưới 3 cột gọn (tối đa 4 hàng).
 *   + Tài khoản có > 12 card (Admin 13 card): tự động chuyển lưới 4 cột gọn (tối đa 4 hàng), chừa trống góc dưới phải.
 *   + Tự điều chỉnh chiều cao ô theo chiều cao màn hình để toàn bộ card nằm gọn trên 1 màn hình không cần kéo,
 *     đồng thời chừa khoảng trống an toàn cho nút Chatbot NESTSU ở góc dưới phải khi ô góc cuối có card.
 * - Trên Tablet / Desktop Web (>= 600px): giữ giao diện thẻ rộng 3 cột đầy đủ mô tả như hiện tại.
 */

export type HomeGridLayoutMode =
  | 'mobile-few'
  | 'mobile-3col'
  | 'mobile-4col'
  | 'tablet-3col'
  | 'desktop-3col';

export interface HomeGridLayoutInput {
  width: number;
  height: number;
  cardCount: number;
  hasAssignBanner?: boolean;
  isEditing?: boolean;
}

export interface HomeGridMetrics {
  mode: HomeGridLayoutMode;
  isMobileViewport: boolean;
  /** Bật giao diện ô ứng dụng 1 màn hình cho mobile (3 hoặc 4 cột căn giữa, ẩn mô tả phụ) */
  isMobileOneScreenTile: boolean;
  columns: number;
  rows: number;
  gap: number;
  /** Tỷ lệ chiều rộng dự phòng cho frame đầu tiên trước khi onLayout đo được chiều rộng thật */
  fallbackSlotWidthPercent: string;
  tileMinHeight: number;
  iconBoxSize: number;
  iconSize: number;
  titleFontSize: number;
  titleLineHeight: number;
  guideBtnSize: number;
  guideIconSize: number;
  showDesc: boolean;
  centerAligned: boolean;
  /** Ô cuối cùng góc dưới-phải có bị chiếm bởi card hay không (liên quan vị trí nút NESTSU) */
  bottomRightOccupied: boolean;
  /** Khoảng đệm đáy khuyến nghị cho ScrollView của màn hình Home */
  bodyBottomPadding: number;
  /** Tổng chiều cao ước tính của phần lưới card (px) */
  estimatedGridHeight: number;
}

const MOBILE_BREAKPOINT = 600;
const WIDE_WEB_BREAKPOINT = 768;

// Ước lượng chiều cao cố định trên Mobile Home khi đã thu gọn Header + thanh Giao/Nhận việc 1 dòng + tiêu đề + BottomNav
const MOBILE_SLIM_HEADER_H = 92;
const MOBILE_SLIM_ASSIGN_BAR_H = 44;
const MOBILE_SLIM_SECTION_H = 30;
const MOBILE_BOTTOM_NAV_H = 66;
const MOBILE_TOP_PADDING = 8;
const NESTSU_FAB_SAFE_CLEARANCE = 56;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function isBottomRightSlotOccupied(cardCount: number, columns: number): boolean {
  if (cardCount <= 0 || columns <= 1) return cardCount > 0;
  const remainder = cardCount % columns;
  // Khi hàng cuối đầy (remainder === 0) thì cột ngoài cùng bên phải chắc chắn có card
  if (remainder === 0) return true;
  // Với lưới 4 cột, nếu hàng cuối có 3 card thì cột 3 cũng nằm gần nút pill NESTSU ở góc phải
  if (columns >= 4 && remainder >= columns - 1) return true;
  return false;
}

export function computeHomeGridMetrics(input: HomeGridLayoutInput): HomeGridMetrics {
  const width = Math.max(300, Number(input.width) || 390);
  const height = Math.max(480, Number(input.height) || 740);
  const cardCount = Math.max(0, Math.floor(Number(input.cardCount) || 0));
  const hasAssignBanner = input.hasAssignBanner !== false;
  const isEditing = Boolean(input.isEditing);

  const isMobileViewport = width < MOBILE_BREAKPOINT;

  // Desktop / Tablet (>= 600px): giữ nguyên kiểu thẻ rộng 3 cột thoáng
  if (!isMobileViewport) {
    const isDesktop = width >= WIDE_WEB_BREAKPOINT;
    const columns = 3;
    const rows = Math.max(1, Math.ceil(cardCount / columns));
    const gap = 10;
    const tileMinHeight = isDesktop ? 104 : 100;
    return {
      mode: isDesktop ? 'desktop-3col' : 'tablet-3col',
      isMobileViewport: false,
      isMobileOneScreenTile: false,
      columns,
      rows,
      gap,
      fallbackSlotWidthPercent: '32%',
      tileMinHeight,
      iconBoxSize: 44,
      iconSize: 24,
      titleFontSize: 15,
      titleLineHeight: 20,
      guideBtnSize: 28,
      guideIconSize: 16,
      showDesc: true,
      centerAligned: false,
      bottomRightOccupied: isBottomRightSlotOccupied(cardCount, columns),
      bodyBottomPadding: 108,
      estimatedGridHeight: rows * tileMinHeight + Math.max(0, rows - 1) * gap,
    };
  }

  // Mobile (< 600px) nhưng tài khoản chỉ có 1-2 card (ví dụ CSKH): hiển thị card đầy đủ rõ ràng
  if (cardCount <= 2) {
    const columns = cardCount <= 1 ? 1 : 2;
    const rows = 1;
    const gap = 8;
    const tileMinHeight = 96;
    return {
      mode: 'mobile-few',
      isMobileViewport: true,
      isMobileOneScreenTile: false,
      columns,
      rows,
      gap,
      fallbackSlotWidthPercent: columns === 1 ? '100%' : '48.4%',
      tileMinHeight,
      iconBoxSize: 42,
      iconSize: 22,
      titleFontSize: 14.5,
      titleLineHeight: 19,
      guideBtnSize: 26,
      guideIconSize: 15,
      showDesc: true,
      centerAligned: false,
      bottomRightOccupied: false,
      bodyBottomPadding: 90,
      estimatedGridHeight: tileMinHeight,
    };
  }

  // Mobile (< 600px) với >= 3 card:
  // <= 12 card -> 3 cột gọn (tối đa 4 hàng); > 12 card (Admin 13 card) -> tự chuyển 4 cột gọn (tối đa 4 hàng)
  const useFourCols = cardCount > 12;
  const columns = useFourCols ? 4 : 3;
  const rows = Math.max(1, Math.ceil(cardCount / columns));
  const gap = useFourCols ? 6 : 7;
  const bottomRightOccupied = isBottomRightSlotOccupied(cardCount, columns);

  const fixedChrome =
    MOBILE_SLIM_HEADER_H +
    (hasAssignBanner ? MOBILE_SLIM_ASSIGN_BAR_H : 0) +
    MOBILE_SLIM_SECTION_H +
    MOBILE_BOTTOM_NAV_H +
    MOBILE_TOP_PADDING;

  // Chừa chỗ cho nút NESTSU ở đáy khi ô góc dưới-phải có card (hoặc khi đang bật banner sắp xếp)
  const reservedBottom = isEditing
    ? 84
    : bottomRightOccupied
    ? NESTSU_FAB_SAFE_CLEARANCE
    : 14;

  const availableForGrid = height - fixedChrome - reservedBottom;
  const rawTileH = Math.floor((availableForGrid - Math.max(0, rows - 1) * gap) / rows);

  const minH = useFourCols ? 68 : 70;
  const maxH = useFourCols ? 84 : 88;
  const tileMinHeight = clamp(rawTileH, minH, maxH);

  const estimatedGridHeight = rows * tileMinHeight + Math.max(0, rows - 1) * gap;

  return {
    mode: useFourCols ? 'mobile-4col' : 'mobile-3col',
    isMobileViewport: true,
    isMobileOneScreenTile: true,
    columns,
    rows,
    gap,
    fallbackSlotWidthPercent: useFourCols ? '23.0%' : '31.2%',
    tileMinHeight,
    iconBoxSize: useFourCols ? 32 : 36,
    iconSize: useFourCols ? 18 : 20,
    titleFontSize: useFourCols ? 10.5 : 11.5,
    titleLineHeight: useFourCols ? 13 : 14,
    guideBtnSize: useFourCols ? 18 : 20,
    guideIconSize: useFourCols ? 11.5 : 12.5,
    showDesc: false,
    centerAligned: true,
    bottomRightOccupied,
    bodyBottomPadding: reservedBottom,
    estimatedGridHeight,
  };
}

/**
 * Tính chiều rộng chính xác (px) của mỗi ô trong lưới dựa trên chiều rộng container thực tế,
 * giúp tránh lỗi rớt hàng do làm tròn % kết hợp gap trên các máy màn hình 320px-430px.
 */
export function computeExactSlotWidth(
  containerWidth: number,
  columns: number,
  gap: number
): number | null {
  if (!Number.isFinite(containerWidth) || containerWidth <= 0 || columns <= 0) {
    return null;
  }
  const totalGap = gap * Math.max(0, columns - 1);
  // Trừ 0.5px dự phòng sai số sub-pixel trên trình duyệt Android/iOS WebView
  const slot = Math.floor(((containerWidth - totalGap - 0.5) / columns) * 2) / 2;
  return slot > 40 ? slot : null;
}
