/**
 * homeCardGuides.ts — Dữ liệu hướng dẫn sử dụng chi tiết cho từng Card trên HomeScreen.
 * Tập trung tại một nguồn duy nhất để dễ bảo trì và mở rộng khi thêm thẻ tác vụ mới.
 */

import { HomeCardId } from './homeCardOrder';

export interface HomeCardGuide {
  cardId: HomeCardId;
  title: string;
  purpose?: string;
  sectionHeading?: string;
  items: readonly string[];
  note?: string;
}

export const HOME_CARD_GUIDES: Record<HomeCardId, HomeCardGuide> = {
  BYPASS: {
    cardId: 'BYPASS',
    title: 'Bypass Công Suất',
    purpose:
      'Mục đích của thẻ là hỗ trợ hoàn tất bỏ gong hệ thống trong một số trường hợp sau:',
    sectionHeading: 'Các trường hợp áp dụng',
    items: [
      'Hệ thống chưa tìm thấy thông tin Modem. Vui lòng kiểm tra kết nối Modem',
      'Hạ tầng đối tác không hiện suy hao',
      'Lệch -3dBM. Suy hao nhà KH OK nhưng lệch -3dBM so với KH tốt nhất cùng tập điểm',
      'Suy hao do rệp quang nhà âm tường',
    ],
  },
  SPAM: {
    cardId: 'SPAM',
    title: 'Tối Ưu Kênh Truyền',
    purpose:
      'Chọn đúng mục tối ưu kênh truyền theo tình trạng sử dụng thực tế của khách hàng:',
    sectionHeading: 'Hướng dẫn chọn tác vụ',
    items: [
      'KH sử dụng Facebook / YouTube / TikTok chập chờn → chọn Spampool (Pool Ưu Tiên)',
      'KH truy cập VPN / web GOV / máy chơi game PS5 / camera đầu ghi → chọn Bypass NAT (Bypass IPNAT)',
      'KH đang nhận IP 0.0.0.0 sử dụng mạng chập chờn → chọn Deactive IP 0.0.0.0',
    ],
  },
  TKM_XMTT: {
    cardId: 'TKM_XMTT',
    title: 'Hoàn Tất TKM/XMTT',
    purpose:
      'Hỗ trợ hoàn tất Triển Khai Mới (TKM) hoặc Xác Minh Thông Tin (XMTT) trong các trường hợp:',
    sectionHeading: 'Các trường hợp áp dụng',
    items: [
      'Check in sai vị trí nhà KH',
      'Đóng ca xác minh thông tin (XMTT) cần đội trưởng đóng',
    ],
    note: 'Khi chọn Xác Minh Thông Tin (XMTT), cần chụp đủ 2 ảnh (Nhà KHG, Biển Nhà / Trước Nhà Góc Rộng) và ghi nhận tọa độ GPS thiết bị.',
  },
  MANUAL: {
    cardId: 'MANUAL',
    title: 'Phân Công Tay',
    purpose:
      'Gửi yêu cầu phân công tay ca Triển Khai hoặc Bảo Trì cho nhân sự tiếp nhận.',
    sectionHeading: 'Các bước thực hiện',
    items: [
      'Nhập chính xác Số Hợp Đồng (SHD) cần phân công',
      'Chọn loại tác vụ: TRIỂN KHAI hoặc BẢO TRÌ',
      'Chọn Nhân viên đến (Active) — hệ thống tự điền Đối tác đến và Block đến rồi bấm Gửi',
    ],
  },
  RESETMAC: {
    cardId: 'RESETMAC',
    title: 'Reset MAC',
    purpose:
      'Gửi yêu cầu Reset địa chỉ MAC của thiết bị theo Số Hợp Đồng lên hệ thống.',
    sectionHeading: 'Các bước thực hiện',
    items: [
      'Nhập chính xác Số Hợp Đồng (SHD) cần Reset MAC',
      'Bấm gửi yêu cầu và theo dõi kết quả xử lý tại mục Yêu cầu',
    ],
  },
  RECALL_PORT: {
    cardId: 'RECALL_PORT',
    title: 'Thu/Cấp Port',
    purpose: 'Gửi yêu cầu Thu Hồi Port hoặc Cấp Port tập điểm lên hệ thống.',
    sectionHeading: 'Các bước thực hiện',
    items: [
      'Thu Hồi Port: Nhập SHD và chọn nguyên nhân (KH cũ dọn đi / HD cũ đã hủy / Khác)',
      'Cấp Port: Nhập SHD, chọn Tập Điểm, chọn Port (1–16) và nguyên nhân (Triển Khai Mới- CDD / KPDV / Khác)',
    ],
  },
  BILL_COLLECTION: {
    cardId: 'BILL_COLLECTION',
    title: 'Phối Hợp Thu Bill',
    purpose:
      'Hỗ trợ phối hợp thu cước với 2 nghiệp vụ Clear Tín Hiệu và Cấp Lại Tín Hiệu.',
    sectionHeading: 'Hướng dẫn thao tác',
    items: [
      'Clear Tín Hiệu: Chọn tag Clear Tín Hiệu và nhập Số Hợp Đồng (SHD) cần gửi',
      'Cấp Lại Tín Hiệu: Chọn tag Cấp Lại Tín Hiệu và nhập SHD đã thực hiện Clear Tín Hiệu trước đó',
    ],
  },
  SOS: {
    cardId: 'SOS',
    title: 'Phối Hợp SOS',
    purpose:
      'Chức năng Phối Hợp SOS đang được hoàn thiện và sẽ sớm ra mắt ở bản cập nhật tới.',
    sectionHeading: 'Thông tin trạng thái',
    items: ['Tính năng đang phát triển, hiện chưa mở gửi yêu cầu'],
  },
  OSP: {
    cardId: 'OSP',
    title: 'OSP',
    purpose: 'Tác vụ xử lý OSP dành riêng cho tài khoản Quản trị viên (Admin).',
    sectionHeading: 'Các bước thực hiện',
    items: [
      'Nhập Mã OSP hoặc Số Hợp Đồng (SHD)',
      'Chọn thao tác: Điều chuyển OSP, Khởi tạo OSP hoặc Hủy OSP và điền ghi chú bổ sung (nếu có)',
    ],
  },
  NET_TOOLS: {
    cardId: 'NET_TOOLS',
    title: 'Kiểm Tra Mạng',
    purpose:
      'Bộ công cụ chẩn đoán chất lượng kết nối mạng trực tiếp trên thiết bị.',
    sectionHeading: 'Các công cụ hỗ trợ',
    items: [
      'Chạy Ping, Traceroute và tra cứu DNS (Nslookup) theo tên miền hoặc địa chỉ IP',
      'Lưu lịch sử đo kiểm và xuất ảnh báo cáo dạng màn hình CMD',
    ],
  },
  DEPLOY_SUPPORT: {
    cardId: 'DEPLOY_SUPPORT',
    title: 'Hỗ trợ triển khai',
    purpose:
      'Ghi nhận nhân sự đi hỗ trợ triển khai và theo dõi tổng tiền tạm tính.',
    sectionHeading: 'Các bước thực hiện',
    items: [
      'Nhân sự Hỗ trợ tự nhận theo tài khoản đang đăng nhập; chọn Nhân sự Đóng, nhập SHD và Loại giao dịch',
      'Nhập số lượng thiết bị (AP / Box / NoBox / Camera nếu có) rồi lưu; lọc theo thời gian để xem tổng tạm tính',
    ],
  },
  FIRMWARE_MODEM: {
    cardId: 'FIRMWARE_MODEM',
    title: 'Firmware Modem',
    purpose:
      'Tra cứu và tải nhanh tệp Firmware đúng dòng thiết bị Modem / Access Point / Mesh.',
    sectionHeading: 'Các bước thực hiện',
    items: [
      'Tìm nhanh theo Model hoặc lọc theo Vendor / Type thiết bị',
      'Kiểm tra kỹ mục Cảnh báo (nếu có) trước khi bấm tải file Firmware về thiết bị',
    ],
  },
  HT_TRUOC_BT_SAU: {
    cardId: 'HT_TRUOC_BT_SAU',
    title: 'HT Trước - BT Sau',
    purpose:
      'Gửi yêu cầu Hoàn tất trước Bảo Trì sau kèm hình ảnh cuộc gọi và tin nhắn cho khách hàng.',
    sectionHeading: 'Các bước thực hiện',
    items: [
      'Nhập SHD và chọn nguyên nhân: KHG hẹn lại (chọn Ngày & Giờ hẹn lại) hoặc KH liên hệ không được (có nút gợi ý tin nhắn)',
      'Đính kèm đủ Ảnh cuộc gọi KH và Ảnh tin nhắn cho KH rồi bấm Gửi',
    ],
  },
};

export function getHomeCardGuide(
  cardId: HomeCardId | null | undefined
): HomeCardGuide | null {
  if (!cardId) return null;
  return HOME_CARD_GUIDES[cardId] || null;
}
