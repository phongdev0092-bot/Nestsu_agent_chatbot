import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUpDown, RotateCcw, Wrench } from 'lucide-react-native';
import {
  Ionicons,
  Zap,
  Camera,
  Users,
  Rocket,
  RefreshCw,
  Network,
  Cpu,
  Search,
  Activity,
  ShieldCheck,
  Briefcase,
  FileCheck,
  Calendar,
  User,
  Bell,
  CheckCheck,
  ClipboardCheck,
  CreditCard,
  AlertCircle,
  MapPin,
  Lock,
} from './AppIcon';
import * as ImagePicker from 'expo-image-picker';
import { CONFIG } from '../config';
import { Alert } from '../utils/alert';
import {
  canExecuteTaskTab,
  getCardVisibility,
} from '../utils/cardPermissions';
import {
  getCurrentDeviceLocation,
  isValidLocationString,
} from '../services/deviceLocation';
import { normalizePickedImageToDataUri } from '../utils/imageUploadHelper';
import {
  callAppsScriptJsonApi,
  EmployeeProfile,
  fetchActiveStaffList,
  StaffOption,
} from '../services/sheetAuthService';
import { ChangePasswordModal } from './ChangePasswordModal';
import { ScheduleView } from './ScheduleView';
import { UserProfileView } from './UserProfileView';
import { TaskAssignmentView } from './TaskAssignmentView';
import { BottomNavigation } from 'react-native-paper';
import { PortalWebView } from './PortalWebView';
import { NetToolsView } from './NetToolsView';
import { DeploySupportView } from './DeploySupportView';
import { FirmwareModemView } from './FirmwareModemView';
import { HtTruocBtSauView } from './HtTruocBtSauView';
import {
  HomeTaskCardItem,
  ReorderableCardGrid,
} from './ReorderableCardGrid';
import { CardGuideModal } from './CardGuideModal';
import { getHomeCardGuide } from '../utils/homeCardGuides';
import {
  applyVisibleOrderToFullOrder,
  DEFAULT_HOME_CARD_ORDER,
  HomeCardId,
  loadHomeCardOrder,
  mergeCardOrder,
  resetHomeCardOrder,
  saveHomeCardOrder,
} from '../utils/homeCardOrder';
import { computeHomeGridMetrics } from '../utils/homeGridLayout';
import { FestiveHeaderOverlay } from './FestiveHeaderOverlay';
import {
  fetchHeaderTheme,
  getAutoFestivalTheme,
  HeaderThemeConfig,
} from '../services/headerThemeService';
import {
  AppNotification,
  fetchAssignedTasks,
  fetchMyNotifications,
  isActiveAssignedTaskStatus,
  markNotificationRead,
} from '../services/taskAssignmentService';

const hasVietnameseDiacritics = (str: string): boolean => {
  return /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/.test(
    str
  );
};

interface HomeScreenProps {
  token: string;
  profile: EmployeeProfile;
  onLogout: () => void;
}

type ActiveTab =
  | 'HOME'
  | 'SCHEDULE'
  | 'BYPASS'
  | 'CLEAR'
  | 'MYBAE'
  | 'TKM_XMTT'
  | 'MANUAL'
  | 'SPAM'
  | 'RESETMAC'
  | 'RECALL_PORT'
  | 'BILL_COLLECTION'
  | 'OSP'
  | 'SEARCH_360'
  | 'WEBVIEW'
  | 'NET_TOOLS'
  | 'DEPLOY_SUPPORT'
  | 'FIRMWARE_MODEM'
  | 'HT_TRUOC_BT_SAU';

export interface TrackedRequest {
  id: string;
  taskType:
    | 'BYPASS'
    | 'CLEAR'
    | 'MYBAE'
    | 'TKM_XMTT'
    | 'MANUAL'
    | 'SPAM'
    | 'RESETMAC'
    | 'RECALL_PORT'
    | 'BILL_CLEAR'
    | 'BILL_REISSUE'
    | 'OSP'
    | 'SEARCH_360';
  taskName: string;
  shd: string;
  status: string;
  note?: string;
  pending: boolean;
  createdAt: string;
  updatedAt?: string;
  timestamp?: number;
  dateStr?: string;
}

/**
 * Màn hình Chính Native của ứng dụng Nextsu AI - FPT Telecom.
 * Cung cấp đầy đủ các tác vụ:
 * 1. Bypass (Bo Gong)
 * 2. Clear Cls có SR
 * 3. Bypass MyBAE (kèm chụp ảnh Camera / chọn ảnh từ thư viện)
 * 4. Phân Công Tay (tự động điền Đối tác & Block khi chọn Nhân viên)
 * 5. SpamPool Ưu Tiên
 * 6. Reset MAC
 * 7. Chế độ Cổng Web (mở trực tiếp Web App kèm phiên đã đăng nhập)
 */
export const HomeScreen: React.FC<HomeScreenProps> = ({
  token,
  profile,
  onLogout,
}) => {
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const isCompactMobile = winWidth < 400;
  const isMobileViewport = winWidth < 600;
  const isWideWeb = winWidth >= 768;

  const [activeTab, setActiveTab] = useState<ActiveTab>('HOME');
  const [mainTab, setMainTab] = useState<number>(0); // 0=Công việc, 1=Nhận việc, 2=Yêu cầu, 3=Lịch trực, 4=User
  const isMobileHomeGrid = isMobileViewport && mainTab === 0 && activeTab === 'HOME';
  const cardAccess = useMemo(
    () => getCardVisibility(profile),
    [profile.role, profile.title]
  );
  const [cardOrder, setCardOrder] = useState<HomeCardId[]>([
    ...DEFAULT_HOME_CARD_ORDER,
  ]);
  const [isEditingCards, setIsEditingCards] = useState<boolean>(false);
  const [isDraggingCards, setIsDraggingCards] = useState<boolean>(false);
  const [guideCardId, setGuideCardId] = useState<HomeCardId | null>(null);

  const visibleHomeCardCount = useMemo(() => {
    let count = 0;
    if (cardAccess.canSeeTechCards) count += 10;
    if (cardAccess.canSeeBillCollection) count += 1;
    if (cardAccess.canSeeSos) count += 1;
    if (cardAccess.canSeeOsp) count += 1;
    return count;
  }, [cardAccess]);

  const homeGridMetrics = useMemo(
    () =>
      computeHomeGridMetrics({
        width: winWidth,
        height: winHeight,
        cardCount: visibleHomeCardCount,
        hasAssignBanner: cardAccess.canSeeAssignWork,
        isEditing: isEditingCards,
      }),
    [
      winWidth,
      winHeight,
      visibleHomeCardCount,
      cardAccess.canSeeAssignWork,
      isEditingCards,
    ]
  );

  useEffect(() => {
    let active = true;
    loadHomeCardOrder(profile.email).then((saved) => {
      if (active) setCardOrder(saved);
    });
    return () => {
      active = false;
    };
  }, [profile.email]);

  useEffect(() => {
    if (activeTab !== 'HOME' || mainTab !== 0) {
      setIsEditingCards(false);
      setIsDraggingCards(false);
      setGuideCardId(null);
    }
  }, [activeTab, mainTab]);

  const handleReorderHomeCards = useCallback(
    (nextVisibleOrder: HomeCardId[]) => {
      setCardOrder((prevFull) => {
        const nextFull = applyVisibleOrderToFullOrder(prevFull, nextVisibleOrder);
        void saveHomeCardOrder(profile.email, nextFull);
        return nextFull;
      });
    },
    [profile.email]
  );

  const handleResetHomeCardOrder = useCallback(() => {
    const def = [...DEFAULT_HOME_CARD_ORDER];
    setCardOrder(def);
    void resetHomeCardOrder(profile.email);
  }, [profile.email]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [history, setHistory] = useState<TrackedRequest[]>([]);
  const [isRefreshingStatus, setIsRefreshingStatus] = useState<boolean>(false);
  const historyRef = useRef<TrackedRequest[]>([]);
  historyRef.current = history;

  // Giao / Nhận việc & Thông báo
  const [assignedActiveCount, setAssignedActiveCount] = useState<number>(0);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState<number>(0);
  const [showNotifModal, setShowNotifModal] = useState<boolean>(false);
  const [loadingNotifs, setLoadingNotifs] = useState<boolean>(false);

  const refreshAssignmentsAndNotifs = useCallback(
    async (withLoader = false) => {
      if (!cardAccess.canSeeAssignWork) {
        setAssignedActiveCount(0);
        setNotifications([]);
        setUnreadNotifCount(0);
        return;
      }
      if (withLoader) setLoadingNotifs(true);
      try {
        const [tasksRes, notifRes] = await Promise.all([
          fetchAssignedTasks({
            email: profile.email,
            inside: profile.inside,
            role: profile.role,
            scope: 'mine',
            token,
          }),
          fetchMyNotifications({ email: profile.email, token }),
        ]);
        if (tasksRes.ok) {
          const activeCnt = tasksRes.items.filter((item) =>
            isActiveAssignedTaskStatus(item.tinhTrang)
          ).length;
          setAssignedActiveCount(activeCnt);
        }
        if (notifRes.ok) {
          setNotifications(notifRes.items);
          setUnreadNotifCount(notifRes.unreadCount);
        }
      } finally {
        if (withLoader) setLoadingNotifs(false);
      }
    },
    [cardAccess.canSeeAssignWork, profile.email, profile.inside, profile.role, token]
  );

  useEffect(() => {
    if (!cardAccess.canSeeAssignWork) return;
    void refreshAssignmentsAndNotifs(false);
    const timer = setInterval(() => {
      void refreshAssignmentsAndNotifs(false);
    }, 25000);
    return () => clearInterval(timer);
  }, [cardAccess.canSeeAssignWork, refreshAssignmentsAndNotifs]);

  // Bảo đảm tab hiện tại luôn nằm trong phạm vi quyền Chức danh
  useEffect(() => {
    if (
      (mainTab === 1 && !cardAccess.canSeeAssignWork) ||
      (mainTab === 2 && !cardAccess.canSeeRequests) ||
      (mainTab === 3 && !cardAccess.canSeeSchedule)
    ) {
      setMainTab(0);
    }
    if (activeTab !== 'HOME' && !canExecuteTaskTab(activeTab, profile)) {
      setActiveTab('HOME');
    }
  }, [
    activeTab,
    cardAccess.canSeeAssignWork,
    cardAccess.canSeeRequests,
    cardAccess.canSeeSchedule,
    mainTab,
    profile,
  ]);

  const handleOpenNotifModal = () => {
    setShowNotifModal(true);
    void refreshAssignmentsAndNotifs(true);
  };

  const handleTapNotification = async (item: AppNotification) => {
    if (!item.daDoc && item.id) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, daDoc: true } : n))
      );
      setUnreadNotifCount((prev) => Math.max(0, prev - 1));
      await markNotificationRead({ email: profile.email, token, notifId: item.id });
    }
    setShowNotifModal(false);
    setActiveTab('HOME');
    setMainTab(1);
  };

  const handleMarkAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, daDoc: true })));
    setUnreadNotifCount(0);
    await markNotificationRead({ email: profile.email, token, markAll: true });
  };

  // Banner thông báo kết quả gửi yêu cầu thành công ở tab "Yêu cầu"
  const [successBanner, setSuccessBanner] = useState<{
    id: string;
    shd: string;
    task: string;
  } | null>(null);

  // Modals xác nhận xóa lịch sử yêu cầu (không phụ thuộc window.confirm của trình duyệt)
  const [showClearModal, setShowClearModal] = useState<boolean>(false);
  const [itemToDelete, setItemToDelete] = useState<{ id: string; shd: string } | null>(null);

  // Bộ lọc ngày, Tìm kiếm & Phân trang cho tab "Yêu cầu"
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'yesterday' | 'week'>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 6;

  // Ngày giờ thực tế và Thời tiết khu vực
  const [currentDateTimeStr, setCurrentDateTimeStr] = useState<string>('');
  const [weatherInfo, setWeatherInfo] = useState<string>('');

  // Tự động cập nhật Ngày / Giờ thực tế mỗi 30 giây
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
      const dayName = days[now.getDay()];
      const day = String(now.getDate()).padStart(2, '0');
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = now.getFullYear();
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      setCurrentDateTimeStr(`${dayName}, ${day}/${month}/${year} • ${hours}:${minutes}`);
    };
    updateTime();
    const timer = setInterval(updateTime, 30000);
    return () => clearInterval(timer);
  }, []);

  // Tải dữ liệu thời tiết trực tiếp từ Open-Meteo API
  useEffect(() => {
    let active = true;
    const loadWeather = async () => {
      try {
        const isHanoi =
          profile.email.toLowerCase().includes('hn') ||
          profile.email.toLowerCase().includes('hanoi') ||
          (profile.block && profile.block.toLowerCase().includes('hn'));
        const lat = isHanoi ? 21.0285 : 10.8231;
        const lon = isHanoi ? 105.8542 : 106.6297;
        const cityName = isHanoi ? 'Hà Nội' : 'TP.HCM';

        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&timezone=Asia%2FHo_Chi_Minh`
        );
        if (!res.ok) return;
        const data = await res.json();
        const cw = data.current_weather;
        if (!cw || !active) return;

        const temp = Math.round(cw.temperature);
        const code = cw.weathercode;
        let desc = 'Trời quang';
        let icon = '☀️';

        if (code === 0) {
          desc = cw.is_day ? 'Nắng đẹp' : 'Trời quang';
          icon = cw.is_day ? '☀️' : '🌙';
        } else if (code <= 3) {
          desc = 'Có mây';
          icon = '⛅';
        } else if (code <= 48) {
          desc = 'Sương mù';
          icon = '🌫️';
        } else if (code <= 67) {
          desc = 'Mưa nhẹ';
          icon = '🌦️';
        } else if (code <= 82) {
          desc = 'Mưa rào';
          icon = '🌧️';
        } else if (code >= 95) {
          desc = 'Có dông';
          icon = '⛈️';
        }

        setWeatherInfo(`${icon} ${temp}°C • ${desc} (${cityName})`);
      } catch (err) {
        console.warn('Lỗi lấy thời tiết:', err);
      }
    };

    loadWeather();
    const weatherTimer = setInterval(loadWeather, 30 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(weatherTimer);
    };
  }, [profile.email, profile.block]);

  // Tự động ẩn banner thành công sau 5 giây
  useEffect(() => {
    if (!successBanner) return;
    const t = setTimeout(() => setSuccessBanner(null), 5000);
    return () => clearTimeout(t);
  }, [successBanner]);

  const storageKey = `@nextsu_ai_history_${profile.email.trim().toLowerCase()}`;

  // Hàm chuyển loại tác vụ thành action kiểm tra trạng thái tương ứng trên Google Apps Script
  const getStatusActionForTask = (taskType: string): string => {
    switch (taskType) {
      case 'BYPASS':
        return 'bypassStatus';
      case 'CLEAR':
        return 'clearStatus';
      case 'MYBAE':
        return 'myBaeStatus';
      case 'TKM_XMTT':
        return 'tkmXmttStatus';
      case 'MANUAL':
        return 'manualStatus';
      case 'SPAM':
        return 'spamStatus';
      case 'RESETMAC':
        return 'resetMacStatus';
      case 'RECALL_PORT':
        return 'recallPortStatus';
      case 'BILL_CLEAR':
        return 'billClearStatus';
      case 'BILL_REISSUE':
        return 'billReissueStatus';
      case 'OSP':
        return 'ospStatus';
      case 'SEARCH_360':
        return 'search360Status';
      default:
        return 'bypassStatus';
    }
  };

  // Cấu hình giao diện badge trạng thái (màu sắc, icon, văn bản ngắn gọn + chi tiết)
  const getStatusBadgeConfig = (item: TrackedRequest) => {
    const raw = String(item.status || '').trim();
    const s = raw.toLowerCase();

    // 1. Nhóm LỖI / THẤT BẠI / TỪ CHỐI / CHƯA GỬI THÀNH CÔNG -> Luôn hiển thị MÀU ĐỎ
    const isFail =
      s.includes('không thành công') ||
      s.includes('chưa gửi') ||
      s.includes('chưa vào sheet') ||
      s.includes('từ chối') ||
      s.includes('không hợp lệ') ||
      s.includes('thất bại') ||
      s.includes('hủy') ||
      s.includes('lỗi');

    if (isFail) {
      let label = 'Không thành công';
      if (s.includes('chưa gửi') || s.includes('chưa vào sheet')) {
        label = 'Chưa vào Sheet';
      } else if (s.includes('từ chối')) {
        label = 'Từ chối';
      } else if (s.includes('không hợp lệ')) {
        label = 'Không hợp lệ';
      }

      // Trích xuất chi tiết giải thích lỗi (bỏ bớt tiền tố "Không thành công : ")
      let detail = raw;
      if (/^không thành công\s*[:\-]\s*/i.test(detail)) {
        detail = detail.replace(/^không thành công\s*[:\-]\s*/i, '');
      }
      if (label === 'Chưa vào Sheet' && !item.note) {
        detail = 'Hệ thống Google Sheet chưa ghi nhận yêu cầu này. Vui lòng gửi lại hoặc xóa thẻ.';
      }

      return {
        bg: '#FEE2E2',
        border: '#FCA5A5',
        text: '#DC2626',
        icon: 'close-circle' as const,
        label,
        detail: detail !== label ? detail : '',
        isFail: true,
      };
    }

    // 2. Nhóm ĐÃ HOÀN TẤT / THÀNH CÔNG -> Luôn hiển thị MÀU XANH LÁ
    const isDone =
      s.includes('đã xử lý') ||
      s.includes('đã xử lí') ||
      s.includes('hoàn tất') ||
      s.includes('thành công') ||
      s.includes('xong') ||
      s.includes('chấp nhận') ||
      s.includes('đã gửi') ||
      s.includes('đã duyệt') ||
      (!item.pending && s !== 'chưa cập nhật' && s !== 'chưa xử lý' && s !== '');

    if (isDone) {
      let label = 'Đã xử lý';
      if (s.includes('cập nhật thành công')) {
        label = 'Cập nhật thành công';
      } else if (s.includes('đã duyệt')) {
        label = 'Đã duyệt';
      } else if (s.includes('đã gửi')) {
        label = 'Đã ghi nhận';
      }

      const detail = raw.length > 25 ? raw : '';
      return {
        bg: '#DCFCE7',
        border: '#86EFAC',
        text: '#15803D',
        icon: 'checkmark-circle' as const,
        label,
        detail,
        isFail: false,
      };
    }

    // 3. Nhóm ĐANG XỬ LÝ / CHỜ CẬP NHẬT -> Luôn hiển thị MÀU VÀNG CAM
    return {
      bg: '#FEF3C7',
      border: '#FCD34D',
      text: '#B45309',
      icon: 'hourglass-outline' as const,
      label: raw.length > 20 ? 'Đang xử lý' : raw || 'Chưa cập nhật',
      detail: raw.length > 20 ? raw : '',
      isFail: false,
    };
  };

  // Kiểm tra trạng thái của một yêu cầu cụ thể trực tiếp từ Sheet
  const checkSingleStatus = async (item: TrackedRequest): Promise<TrackedRequest> => {
    try {
      const action = getStatusActionForTask(item.taskType);
      const res = await callAppsScriptJsonApi<any>({
        action,
        token,
        id: item.id,
        shd: item.shd,
        email: profile.email,
      });

      if (res && res.ok) {
        const newStatus = String(res.status || '').trim();
        const newNote = String(res.note || '').trim();
        const newPending = typeof res.pending === 'boolean' ? res.pending : false;

        return {
          ...item,
          status: newStatus || item.status,
          note: newNote,
          pending: newPending,
          updatedAt: new Date().toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        };
      }

      // Mã yêu cầu không tồn tại trên Sheet -> yêu cầu chưa từng gửi lên hệ thống thành công
      if (
        res &&
        (res.notFound ||
          (res.ok === false &&
            (String(res.msg || '').toLowerCase().includes('không tìm thấy') ||
              String(res.msg || '').toLowerCase().includes('không hợp lệ'))))
      ) {
        return {
          ...item,
          status: 'Chưa gửi lên hệ thống',
          note: `Không tìm thấy mã #${item.id} trên Sheet (chưa gửi thành công). Vui lòng gửi lại hoặc xóa thẻ.`,
          pending: false,
          updatedAt: new Date().toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        };
      }
    } catch (e) {
      console.warn('Lỗi kiểm tra trạng thái yêu cầu #' + item.id, e);
    }
    return item;
  };

  // Làm mới trạng thái của danh sách yêu cầu
  const reloadAllStatuses = useCallback(
    async (forceAll: boolean = false) => {
      const currentList = historyRef.current;
      if (currentList.length === 0) return;

      setIsRefreshingStatus(true);
      try {
        let hasChanges = false;
        const updatedList = await Promise.all(
          currentList.map(async (item) => {
            if (!forceAll && !item.pending) return item;
            const updated = await checkSingleStatus(item);
            if (
              updated.status !== item.status ||
              updated.pending !== item.pending ||
              updated.note !== item.note
            ) {
              hasChanges = true;
            }
            return updated;
          })
        );

        if (hasChanges || forceAll) {
          setHistory(updatedList);
          await AsyncStorage.setItem(storageKey, JSON.stringify(updatedList));
        }
      } catch (err) {
        console.warn('Lỗi cập nhật danh sách yêu cầu:', err);
      } finally {
        setIsRefreshingStatus(false);
      }
    },
    [token, profile.email, storageKey]
  );

  // Helper lấy ngày DD/MM/YYYY và timestamp của một yêu cầu để lọc và sắp xếp
  const getItemDate = (item: TrackedRequest): { dateStr: string; timestamp: number } => {
    if (item.timestamp && item.dateStr) {
      return { dateStr: item.dateStr, timestamp: item.timestamp };
    }
    const match = String(item.createdAt || '').match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
    if (match) {
      const parts = match[1].split('/');
      const d = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const y = parseInt(parts[2], 10);
      const dt = new Date(y, m, d);
      return { dateStr: match[1], timestamp: dt.getTime() };
    }
    // Nếu chỉ có giờ lưu, tính là ngày hiện tại
    const today = new Date();
    const todayStr = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
    return { dateStr: todayStr, timestamp: today.getTime() };
  };

  // Lọc và sắp xếp danh sách yêu cầu (Mới nhất ở trang 1)
  const filteredAndSortedHistory = React.useMemo(() => {
    const now = new Date();
    const todayStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;

    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const yesterdayStr = `${String(yest.getDate()).padStart(2, '0')}/${String(yest.getMonth() + 1).padStart(2, '0')}/${yest.getFullYear()}`;

    const sevenDaysAgoTime = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const cleanSearch = searchQuery.trim().toLowerCase();

    return [...history]
      .filter((item) => {
        // 1. Lọc theo tìm kiếm (SHD, Mã #ID, Tên tác vụ, Trạng thái, Ghi chú)
        if (cleanSearch) {
          const matchSearch =
            item.shd.toLowerCase().includes(cleanSearch) ||
            item.id.toLowerCase().includes(cleanSearch) ||
            item.taskName.toLowerCase().includes(cleanSearch) ||
            item.status.toLowerCase().includes(cleanSearch) ||
            (item.note && item.note.toLowerCase().includes(cleanSearch));
          if (!matchSearch) return false;
        }

        // 2. Lọc theo ngày
        if (dateFilter !== 'all') {
          const { dateStr, timestamp } = getItemDate(item);
          if (dateFilter === 'today') {
            return dateStr === todayStr;
          }
          if (dateFilter === 'yesterday') {
            return dateStr === yesterdayStr;
          }
          if (dateFilter === 'week') {
            return timestamp >= sevenDaysAgoTime;
          }
        }

        return true;
      })
      .sort((a, b) => {
        // Sắp xếp ngày mới nhất lên đầu (trang 1)
        const timeA = a.timestamp || getItemDate(a).timestamp || (parseInt(a.id, 10) || 0);
        const timeB = b.timestamp || getItemDate(b).timestamp || (parseInt(b.id, 10) || 0);
        return timeB - timeA;
      });
  }, [history, searchQuery, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedHistory.length / PAGE_SIZE));
  const validCurrentPage = Math.min(currentPage, totalPages);
  const paginatedHistory = filteredAndSortedHistory.slice(
    (validCurrentPage - 1) * PAGE_SIZE,
    validCurrentPage * PAGE_SIZE
  );

  // Tải danh sách yêu cầu đã lưu từ AsyncStorage khi mở màn hình và tự làm mới ngay
  useEffect(() => {
    let active = true;
    const loadHistory = async () => {
      try {
        const raw = await AsyncStorage.getItem(storageKey);
        if (raw && active) {
          const list: TrackedRequest[] = JSON.parse(raw);
          setHistory(list);
          historyRef.current = list;
          // Ngay khi mở app, tự động kiểm tra lại trạng thái các yêu cầu
          setTimeout(() => {
            reloadAllStatuses(true);
          }, 600);
        }
      } catch {}
    };
    loadHistory();
    return () => {
      active = false;
    };
  }, [storageKey, reloadAllStatuses]);

  // Tự động kiểm tra định kỳ mỗi 5 giây khi có yêu cầu đang xử lý (pending = true)
  useEffect(() => {
    const hasPending = history.some((item) => item.pending);
    if (!hasPending) return;

    const interval = setInterval(() => {
      reloadAllStatuses(false);
    }, 5000);

    return () => clearInterval(interval);
  }, [history, reloadAllStatuses]);

  // Form states dùng chung
  const [shd, setShd] = useState<string>('');
  const [selectedCause, setSelectedCause] = useState<string>('');
  const [otherCauseText, setOtherCauseText] = useState<string>('');
  const [optimizeChannelType, setOptimizeChannelType] = useState<
    'POOL' | 'BYPASS_IPNAT' | 'DEACTIVE_IP'
  >('POOL');
  const [attachedImageBase64, setAttachedImageBase64] = useState<string | null>(
    null
  );
  const [attachedImageUri, setAttachedImageUri] = useState<string | null>(null);

  // States cho Hoàn Tất TKM/XMTT
  const [tkmTask, setTkmTask] = useState<'Triển Khai Mới' | 'Xác Minh Thông Tin'>(
    'Triển Khai Mới'
  );
  const [xmttImage1Uri, setXmttImage1Uri] = useState<string | null>(null);
  const [xmttImage1Base64, setXmttImage1Base64] = useState<string | null>(null);
  const [xmttImage2Uri, setXmttImage2Uri] = useState<string | null>(null);
  const [xmttImage2Base64, setXmttImage2Base64] = useState<string | null>(null);
  const [xmttLocation, setXmttLocation] = useState<string>('');
  const [xmttLocationLoading, setXmttLocationLoading] = useState<boolean>(false);
  const [xmttLocationError, setXmttLocationError] = useState<string>('');

  // States cho Phân Công Tay
  const [manualType, setManualType] = useState<string>('TRIỂN KHAI');
  const [staffList, setStaffList] = useState<StaffOption[]>([]);
  const [staffSearch, setStaffSearch] = useState<string>('');
  const [selectedStaff, setSelectedStaff] = useState<StaffOption | null>(null);
  const [showStaffModal, setShowStaffModal] = useState<boolean>(false);

  // Modal đổi mật khẩu đồng bộ nền tảng NextSu Ai HCM-DNI
  const [showChangePassModal, setShowChangePassModal] = useState<boolean>(false);
  const [avatarLoadError, setAvatarLoadError] = useState<boolean>(false);

  // States cho Thu Hồi Port
  const [recallSearchBy, setRecallSearchBy] = useState<'SHD' | 'TAP_DIEM'>('SHD');
  const [selectedTapDiem, setSelectedTapDiem] = useState<string>('');
  const [selectedPort, setSelectedPort] = useState<number>(1);
  const [tapDiemList, setTapDiemList] = useState<string[]>([]);
  const [tapDiemSearch, setTapDiemSearch] = useState<string>('');
  const [showTapDiemModal, setShowTapDiemModal] = useState<boolean>(false);
  const [loadingTapDiem, setLoadingTapDiem] = useState<boolean>(false);

  // States cho Phối Hợp Thu Bill (2 tag: Clear Tín Hiệu & Cấp Lại Tín Hiệu)
  const [billSubTab, setBillSubTab] = useState<'CLEAR_SIGNAL' | 'REISSUE_SIGNAL'>('CLEAR_SIGNAL');

  // States cho OSP và Tra Cứu 360 (UI-only)
  const [ospActionType, setOspActionType] = useState<string>('Điều chuyển OSP');
  const [search360Type, setSearch360Type] = useState<'Hợp đồng' | 'TSTC'>('Hợp đồng');
  const [search360Result, setSearch360Result] = useState<any>(null);
  const [searching360, setSearching360] = useState<boolean>(false);

  // Tải danh sách Tập Điểm từ Sheet (chỉ lấy cột A, loại bỏ cột phụ như ",HO" và làm sạch cache cũ)
  const extractTapDiemCode = useCallback((rawLine: string): string => {
    const trimmed = String(rawLine || '').trim();
    if (!trimmed) return '';

    let firstCol = '';
    if (trimmed.startsWith('"')) {
      let i = 1;
      while (i < trimmed.length) {
        if (trimmed[i] === '"') {
          if (trimmed[i + 1] === '"') {
            firstCol += '"';
            i += 2;
            continue;
          }
          break;
        }
        firstCol += trimmed[i];
        i++;
      }
    } else {
      const commaIdx = trimmed.indexOf(',');
      firstCol = commaIdx >= 0 ? trimmed.slice(0, commaIdx) : trimmed;
    }

    const cleaned = firstCol
      .split(',')[0]
      .replace(/^["']+|["']+$/g, '')
      .trim();
    if (!cleaned) return '';

    const lower = cleaned.toLowerCase();
    if (
      lower === 'tập điểm' ||
      lower === 'tap diem' ||
      lower === 'mã tập điểm' ||
      lower === 'ten tap diem' ||
      cleaned.startsWith('T?p')
    ) {
      return '';
    }
    return cleaned;
  }, []);

  const loadTapDiemList = useCallback(async () => {
    try {
      const cached = await AsyncStorage.getItem('@nextsu_tap_diem_list');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleanedCached = Array.from(
            new Set(parsed.map((item) => extractTapDiemCode(String(item))).filter(Boolean))
          );
          if (cleanedCached.length > 0) {
            setTapDiemList(cleanedCached);
          }
        }
      }
      setLoadingTapDiem(true);
      const resp = await fetch(CONFIG.TAP_DIEM_CSV_URL);
      const text = await resp.text();
      const codes = text
        .split(/\r?\n/)
        .map((line) => extractTapDiemCode(line))
        .filter(Boolean);
      if (codes.length > 0) {
        const unique = Array.from(new Set(codes));
        setTapDiemList(unique);
        await AsyncStorage.setItem('@nextsu_tap_diem_list', JSON.stringify(unique));
      }
    } catch (err) {
      console.warn('Lỗi tải danh sách Tập Điểm:', err);
    } finally {
      setLoadingTapDiem(false);
    }
  }, [extractTapDiemCode]);

  // Chủ đề Lễ hội Header (API + Lịch tự động trong năm)
  const [headerTheme, setHeaderTheme] = useState<HeaderThemeConfig>(getAutoFestivalTheme());

  // Tải danh sách nhân viên Active, Tập Điểm và Chủ đề Header khi vào màn hình
  useEffect(() => {
    fetchActiveStaffList().then((list) => setStaffList(list));
    loadTapDiemList();
    fetchHeaderTheme(token).then((t) => setHeaderTheme(t));
  }, [loadTapDiemList, token]);

  // Xử lý nút Back vật lý trên Android
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (guideCardId) {
        setGuideCardId(null);
        return true;
      }
      if (isEditingCards) {
        setIsEditingCards(false);
        return true;
      }
      if (activeTab !== 'HOME') {
        setActiveTab('HOME');
        return true;
      }
      if (mainTab !== 0) {
        setMainTab(0);
        return true;
      }
      Alert.alert(
        'Thoát ứng dụng?',
        'Bạn có chắc chắn muốn đóng ứng dụng Nextsu AI - FPT Telecom không?',
        [
          { text: 'Ở lại', style: 'cancel' },
          {
            text: 'Thoát',
            style: 'destructive',
            onPress: () => BackHandler.exitApp(),
          },
        ]
      );
      return true;
    });
    return () => sub.remove();
  }, [activeTab, mainTab, isEditingCards, guideCardId]);

  // Chọn tab tác vụ và khởi tạo giá trị mặc định
  const openTaskTab = (tab: ActiveTab) => {
    // Tác vụ OSP yêu cầu quyền Admin
    if (tab === 'OSP' && String(profile.role || '').trim().toLowerCase() !== 'admin') {
      Alert.alert(
        'Quyền truy cập Admin',
        'Tác vụ "OSP" chỉ dành riêng cho tài khoản có quyền Quản trị viên (Admin).'
      );
      return;
    }
    if (!canExecuteTaskTab(tab, profile)) {
      Alert.alert(
        'Chưa được phân quyền',
        `Chức danh "${profile.title || 'Chưa cập nhật'}" không có quyền truy cập mục này.`
      );
      return;
    }
    setShd('');
    setOtherCauseText('');
    setAttachedImageBase64(null);
    setAttachedImageUri(null);
    setSearch360Result(null);
    if (tab === 'BYPASS') setSelectedCause(CONFIG.BYPASS_CAUSE2_OPTIONS[0]);
    if (tab === 'CLEAR') setSelectedCause(CONFIG.CLEAR_CAUSE1_OPTIONS[0]);
    if (tab === 'MYBAE') setSelectedCause(CONFIG.MYBAE_CAUSE1_OPTIONS[0]);
    if (tab === 'TKM_XMTT') {
      setTkmTask('Triển Khai Mới');
      setXmttImage1Uri(null);
      setXmttImage1Base64(null);
      setXmttImage2Uri(null);
      setXmttImage2Base64(null);
      setXmttLocation('');
      setXmttLocationError('');
      setXmttLocationLoading(false);
    }
    if (tab === 'SPAM') {
      setSelectedCause(CONFIG.OPTIMIZE_CAUSE_OPTIONS[0]);
      setOptimizeChannelType('POOL');
    }
    if (tab === 'RECALL_PORT') {
      setSelectedCause(CONFIG.RECALL_PORT_CAUSE_OPTIONS[0]);
      setRecallSearchBy('SHD');
      setSelectedTapDiem('');
      setSelectedPort(1);
      if (tapDiemList.length === 0) loadTapDiemList();
    }
    if (tab === 'BILL_COLLECTION') {
      setBillSubTab('CLEAR_SIGNAL');
    }
    if (tab === 'OSP') setOspActionType('Điều chuyển OSP');
    setActiveTab(tab);
  };

  // Chụp ảnh từ Camera hoặc chọn từ Thư viện cho Bypass MyBAE
  const handlePickImage = async (fromCamera: boolean) => {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Cần cấp quyền Camera',
            'Vui lòng cho phép ứng dụng sử dụng Camera để chụp ảnh minh chứng.'
          );
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Cần cấp quyền Thư viện',
            'Vui lòng cho phép ứng dụng truy cập Thư viện ảnh.'
          );
          return;
        }
      }

      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.6,
            base64: true,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.6,
            base64: true,
          });

      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        setAttachedImageUri(asset.uri);
        if (asset.base64) {
          setAttachedImageBase64(`data:image/jpeg;base64,${asset.base64}`);
        }
      }
    } catch {
      Alert.alert('Lỗi', 'Không thể mở trình chọn ảnh trên thiết bị.');
    }
  };

  // Tự động lấy tọa độ GPS thiết bị cho Xác Minh Thông Tin (không cho phép chỉnh sửa)
  const fetchXmttDeviceLocation = useCallback(async (): Promise<string> => {
    setXmttLocationLoading(true);
    setXmttLocationError('');
    try {
      const res = await getCurrentDeviceLocation();
      if (res.ok && res.coords) {
        setXmttLocation(res.coords);
        setXmttLocationError('');
        return res.coords;
      }
      setXmttLocation('');
      setXmttLocationError(
        res.error || 'Không thể tự động lấy vị trí GPS của thiết bị.'
      );
      return '';
    } finally {
      setXmttLocationLoading(false);
    }
  }, []);

  // Tự động kích hoạt lấy Location ngay khi chọn tác vụ "Xác Minh Thông Tin"
  useEffect(() => {
    if (activeTab === 'TKM_XMTT' && tkmTask === 'Xác Minh Thông Tin') {
      fetchXmttDeviceLocation();
    } else if (activeTab === 'TKM_XMTT' && tkmTask === 'Triển Khai Mới') {
      setXmttLocationError('');
      setXmttLocationLoading(false);
    }
  }, [activeTab, tkmTask, fetchXmttDeviceLocation]);

  // Chụp ảnh / chọn ảnh cho 2 ô XMTT (Ảnh 1: Nhà KHG, Ảnh 2: Biển Nhà / Trước Nhà Góc Rộng)
  const handlePickXmttImage = async (slot: 1 | 2, fromCamera: boolean) => {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Cần cấp quyền Camera',
            'Vui lòng cho phép ứng dụng sử dụng Camera để chụp ảnh xác minh thông tin.'
          );
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Cần cấp quyền Thư viện',
            'Vui lòng cho phép ứng dụng truy cập Thư viện ảnh.'
          );
          return;
        }
      }

      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.55,
            base64: true,
            exif: false,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.55,
            base64: true,
            exif: false,
          });

      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        const dataUri = await normalizePickedImageToDataUri(asset, 1280, 0.72);
        if (!dataUri) {
          Alert.alert(
            'Lỗi đọc hình ảnh',
            'Không thể chuyển đổi hình ảnh đã chọn. Vui lòng chụp hoặc chọn lại ảnh khác.'
          );
          return;
        }
        if (slot === 1) {
          setXmttImage1Uri(asset.uri || dataUri);
          setXmttImage1Base64(dataUri);
        } else {
          setXmttImage2Uri(asset.uri || dataUri);
          setXmttImage2Base64(dataUri);
        }
      }
    } catch {
      Alert.alert('Lỗi', 'Không thể mở Camera hoặc Thư viện ảnh trên thiết bị.');
    }
  };

  // Tra cứu 360 (TSTC / Hợp đồng) - UI only
  const handleSearch360 = async () => {
    const cleanKw = shd.trim().toUpperCase();
    if (cleanKw.length < 3) {
      Alert.alert(
        'Từ khóa không hợp lệ',
        `Vui lòng nhập mã ${search360Type} hợp lệ (tối thiểu 3 ký tự).`
      );
      return;
    }
    setSearching360(true);
    setTimeout(() => {
      setSearch360Result({
        type: search360Type,
        code: cleanKw,
        status: 'Đang hoạt động (Online)',
        port: 'PON-01/02/08 - OSP Tủ T04.C12',
        customer: `Khách hàng FPT Telecom - Khu vực Block ${profile.block || 'Chính'}`,
        time:
          new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) +
          ' ' +
          new Date().toLocaleDateString('vi-VN'),
      });
      setSearching360(false);
    }, 400);
  };

  // Xóa toàn bộ lịch sử yêu cầu trên máy
  const handleClearAllHistory = async () => {
    setHistory([]);
    historyRef.current = [];
    setShowClearModal(false);
    try {
      await AsyncStorage.removeItem(storageKey);
    } catch {}
  };

  // Xóa 1 thẻ yêu cầu cụ thể
  const handleDeleteSingleItem = async (id: string) => {
    const next = historyRef.current.filter((h) => h.id !== id);
    setHistory(next);
    historyRef.current = next;
    setItemToDelete(null);
    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  };

  // Gửi yêu cầu nghiệp vụ
  const handleSubmitTask = async () => {
    if (!canExecuteTaskTab(activeTab, profile)) {
      Alert.alert(
        'Chưa được phân quyền',
        `Chức danh "${profile.title || 'Chưa cập nhật'}" không có quyền thực hiện mục này.`
      );
      return;
    }
    const cleanShd = shd.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._\-\/]{3,29}$/.test(cleanShd)) {
      Alert.alert(
        'SHD không hợp lệ',
        'Vui lòng nhập Số Hợp Đồng (SHD) hợp lệ (từ 4 đến 30 ký tự chữ/số).'
      );
      return;
    }
    if (activeTab === 'RECALL_PORT' && recallSearchBy === 'TAP_DIEM') {
      // Cấp Port: bắt buộc thêm Tập Điểm & Port ngoài SHD
      if (!selectedTapDiem) {
        Alert.alert(
          'Chưa chọn Tập Điểm',
          'Vui lòng chạm để tìm và chọn Tập Điểm cần cấp Port.'
        );
        return;
      }
      if (!selectedPort || selectedPort < 1 || selectedPort > 16) {
        Alert.alert(
          'Chưa chọn Port',
          'Vui lòng chọn số Port từ 1 đến 16.'
        );
        return;
      }
    }

    if (activeTab === 'MYBAE' && !attachedImageBase64) {
      Alert.alert(
        'Thiếu hình ảnh',
        'Vui lòng chụp ảnh hoặc chọn ảnh minh chứng trước khi gửi Bypass NT Mỹ Bảo.'
      );
      return;
    }

    let resolvedXmttLocation = xmttLocation;
    if (activeTab === 'TKM_XMTT' && tkmTask === 'Xác Minh Thông Tin') {
      if (!xmttImage1Base64) {
        Alert.alert(
          'Thiếu Hình Ảnh 1',
          'Vui lòng chụp hoặc chọn ảnh "Nhà KHG" trước khi gửi Xác Minh Thông Tin.'
        );
        return;
      }
      if (!xmttImage2Base64) {
        Alert.alert(
          'Thiếu Hình Ảnh 2',
          'Vui lòng chụp hoặc chọn ảnh "Biển Nhà / Trước Nhà Góc Rộng" trước khi gửi Xác Minh Thông Tin.'
        );
        return;
      }
      if (!isValidLocationString(resolvedXmttLocation)) {
        const freshLoc = await fetchXmttDeviceLocation();
        if (!isValidLocationString(freshLoc)) {
          Alert.alert(
            'Chưa lấy được vị trí (Location)',
            'Tác vụ Xác Minh Thông Tin yêu cầu tự động ghi nhận vị trí GPS của thiết bị. Vui lòng bật GPS, cấp quyền vị trí và thử lại.'
          );
          return;
        }
        resolvedXmttLocation = freshLoc;
      }
    }

    if (activeTab === 'MANUAL' && !selectedStaff) {
      Alert.alert(
        'Chưa chọn nhân sự',
        'Vui lòng chọn Nhân viên đến để hệ thống điền Đối tác và Block.'
      );
      return;
    }

    if (activeTab === 'SPAM' && selectedCause === 'Khác') {
      const trimmedOther = otherCauseText.trim();
      if (trimmedOther.length < 1) {
        Alert.alert(
          'Thiếu nội dung',
          'Vui lòng nhập mô tả nguyên nhân khác.'
        );
        return;
      }
      if (hasVietnameseDiacritics(trimmedOther)) {
        Alert.alert(
          'Lỗi định dạng nguyên nhân',
          'Quy định hệ thống yêu cầu nhập nguyên nhân KHÔNG DẤU.\nVui lòng xóa dấu tiếng Việt và thử lại!'
        );
        return;
      }
    }

    if (activeTab === 'RECALL_PORT' && selectedCause === 'Khác') {
      const trimmedOther = otherCauseText.trim();
      if (!trimmedOther) {
        Alert.alert(
          'Thiếu nội dung',
          `Vui lòng điền rõ lý do nguyên nhân khác cho yêu cầu ${
            recallSearchBy === 'TAP_DIEM' ? 'Cấp Port' : 'Thu Hồi Port'
          }.`
        );
        return;
      }
      if (trimmedOther.length > 200) {
        Alert.alert(
          'Nội dung quá dài',
          'Nội dung nguyên nhân khác tối đa 200 ký tự.'
        );
        return;
      }
    }

    // Tác vụ OSP (UI-only dành riêng cho Admin)
    if (activeTab === 'OSP') {
      const assignedId = String(Date.now()).slice(-4);
      const now = new Date();
      const dateStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
      const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

      const newReq: TrackedRequest = {
        id: assignedId,
        taskType: 'OSP',
        taskName: `OSP (${ospActionType})`,
        shd: cleanShd,
        status: 'Đã duyệt (Admin)',
        note: otherCauseText.trim() || undefined,
        pending: false,
        createdAt: `${timeStr} • ${dateStr}`,
        dateStr,
        timestamp: now.getTime(),
      };
      const updated = [newReq, ...historyRef.current];
      setHistory(updated);
      historyRef.current = updated;
      try {
        await AsyncStorage.setItem(storageKey, JSON.stringify(updated));
      } catch {}

      setShd('');
      setOtherCauseText('');
      // Tự động chuyển ngay lập tức sang tab "Yêu cầu"
      setActiveTab('HOME');
      setMainTab(2);
      setCurrentPage(1);
      setSuccessBanner({
        id: assignedId,
        shd: cleanShd,
        task: `OSP (${ospActionType})`,
      });
      return;
    }

    setSubmitting(true);

    let payload: Record<string, any> = { token, email: profile.email };
    let taskLabel = '';

    switch (activeTab) {
      case 'BYPASS':
        taskLabel = 'Bypass Công Suất';
        payload = {
          ...payload,
          action: 'bypassSubmit',
          shd: cleanShd,
          cause2: selectedCause,
        };
        break;
      case 'CLEAR':
        taskLabel = 'Clear Cls có SR';
        payload = {
          ...payload,
          action: 'clearSubmit',
          shd: cleanShd,
          cause1: selectedCause,
        };
        break;
      case 'MYBAE':
        taskLabel = 'Bypass NT Mỹ Bảo';
        payload = {
          ...payload,
          action: 'myBaeSubmit',
          shd: cleanShd,
          cause1: selectedCause,
          image: attachedImageBase64,
        };
        break;
      case 'TKM_XMTT': {
        const isXmtt = tkmTask === 'Xác Minh Thông Tin';
        taskLabel = `Hoàn Tất TKM/XMTT (${tkmTask})`;
        payload = {
          ...payload,
          action: 'tkmXmttSubmit',
          task: tkmTask,
          shd: cleanShd,
          image1: isXmtt ? xmttImage1Base64 : '',
          image2: isXmtt ? xmttImage2Base64 : '',
          location: isXmtt ? resolvedXmttLocation : '',
        };
        break;
      }
      case 'MANUAL':
        taskLabel = `Phân Công Tay (${manualType})`;
        payload = {
          ...payload,
          action: 'manualSubmit',
          items: [
            {
              shd: cleanShd,
              type: manualType,
              partner: selectedStaff?.partner,
              block: selectedStaff?.block,
              staff: selectedStaff?.name,
            },
          ],
        };
        break;
      case 'SPAM': {
        const targetOpt =
          CONFIG.OPTIMIZE_TARGET_OPTIONS.find((o) => o.id === optimizeChannelType) ||
          CONFIG.OPTIMIZE_TARGET_OPTIONS[0];
        taskLabel = `Tối Ưu Kênh Truyền (${targetOpt.label})`;
        const finalCause =
          selectedCause === 'Khác'
            ? `Khác: ${otherCauseText.trim()}`
            : selectedCause;
        payload = {
          ...payload,
          action: 'spamSubmit',
          shd: cleanShd,
          cause: finalCause,
          other: otherCauseText.trim(),
          taskName: targetOpt.sheetTask,
          targetType: optimizeChannelType,
          gid: targetOpt.gid,
        };
        break;
      }
      case 'RESETMAC':
        taskLabel = 'Reset MAC';
        payload = {
          ...payload,
          action: 'resetMacSubmit',
          shd: cleanShd,
        };
        break;
      case 'RECALL_PORT': {
        taskLabel = recallSearchBy === 'TAP_DIEM' ? 'Cấp Port' : 'Thu Hồi Port';
        const finalCause =
          selectedCause === 'Khác'
            ? `Khác: ${otherCauseText.trim()}`
            : selectedCause;
        payload = {
          ...payload,
          action: 'recallPortSubmit',
          searchBy: recallSearchBy,
          task: taskLabel,
          shd: cleanShd,
          tapDiem: recallSearchBy === 'TAP_DIEM' ? selectedTapDiem : '',
          port: recallSearchBy === 'TAP_DIEM' ? selectedPort : '',
          cause: finalCause,
          other: otherCauseText.trim(),
        };
        break;
      }
      case 'BILL_COLLECTION': {
        if (billSubTab === 'CLEAR_SIGNAL') {
          taskLabel = 'Thu Bill • Clear Tín Hiệu';
          payload = {
            ...payload,
            action: 'billClearSubmit',
            shd: cleanShd,
          };
        } else {
          taskLabel = 'Thu Bill • Cấp Lại Tín Hiệu';
          payload = {
            ...payload,
            action: 'billReissueSubmit',
            shd: cleanShd,
          };
        }
        break;
      }
    }

    const res = await callAppsScriptJsonApi<any>(payload);
    setSubmitting(false);

    if (!res || res.ok === false) {
      const rawMsg = String(res?.msg || '');
      if (rawMsg.includes('Action không hợp lệ: bill')) {
        Alert.alert(
          'Cần cập nhật Code.gs',
          'Apps Script chưa có phiên bản mới hỗ trợ Phối Hợp Thu Bill. Vui lòng dán nội dung backend/Code.gs lên Google Apps Script và chọn Deploy -> New version.'
        );
        return;
      }
      if (rawMsg.includes('Action không hợp lệ: tkmXmtt')) {
        Alert.alert(
          'Cần cập nhật Code.gs',
          'Apps Script chưa có phiên bản mới hỗ trợ Hoàn Tất TKM/XMTT. Vui lòng dán nội dung backend/Code.gs lên Google Apps Script, chạy authorizeTkmXmttDrive() một lần để cấp quyền Drive và chọn Deploy -> New version.'
        );
        return;
      }
      Alert.alert(
        'Lỗi gửi yêu cầu lên Sheet',
        rawMsg ||
          'Không nhận được phản hồi xác nhận từ Google Sheet. Vui lòng kiểm tra kết nối mạng hoặc thử lại.'
      );
      return;
    }

    // Phân Công Tay: máy chủ trả ok nhưng từng hợp đồng có thể bị từ chối (đã PTC, trùng...)
    if (Array.isArray(res.results) && res.results.length > 0) {
      const first = res.results[0];
      if (!first?.ok) {
        Alert.alert(
          'Chưa gửi được lên hệ thống',
          first?.msg || 'Yêu cầu bị hệ thống từ chối, vui lòng kiểm tra lại thông tin.'
        );
        return;
      }
    }

    const serverId = String(
      res?.id || (Array.isArray(res?.results) && res.results[0]?.id) || ''
    ).trim();
    if (!serverId) {
      Alert.alert(
        'Chưa gửi lên hệ thống',
        'Hệ thống Google Sheet chưa tạo được mã yêu cầu (chưa ghi nhận thành công). Vui lòng thử lại.'
      );
      return;
    }
    const assignedId = serverId;

    const now = new Date();
    const dateStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
    const timeStr = now.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    const displayIdentifier =
      activeTab === 'RECALL_PORT' && recallSearchBy === 'TAP_DIEM'
        ? `${cleanShd} • ${selectedTapDiem} (P.${selectedPort})`
        : cleanShd;

    const recordedTaskType: TrackedRequest['taskType'] =
      activeTab === 'BILL_COLLECTION'
        ? billSubTab === 'CLEAR_SIGNAL'
          ? 'BILL_CLEAR'
          : 'BILL_REISSUE'
        : (activeTab as any);

    const initialPendingStatus =
      activeTab === 'BILL_COLLECTION' || activeTab === 'RECALL_PORT'
        ? 'Chưa xử lý'
        : 'Chưa cập nhật';

    const newReq: TrackedRequest = {
      id: assignedId,
      taskType: recordedTaskType,
      taskName: taskLabel,
      shd: displayIdentifier,
      status: res?.resumed ? 'Đang theo dõi tiếp' : initialPendingStatus,
      pending: true,
      createdAt: `${timeStr} • ${dateStr}`,
      dateStr,
      timestamp: now.getTime(),
    };

    const nextHistory = [newReq, ...historyRef.current];
    setHistory(nextHistory);
    historyRef.current = nextHistory;

    setShd('');
    setOtherCauseText('');
    setSelectedTapDiem('');
    setSelectedPort(1);
    setAttachedImageBase64(null);
    setAttachedImageUri(null);
    setXmttImage1Uri(null);
    setXmttImage1Base64(null);
    setXmttImage2Uri(null);
    setXmttImage2Base64(null);
    setXmttLocation('');
    setXmttLocationError('');

    // Gửi thành công -> Tự chuyển ngay lập tức sang tab "Yêu cầu đã gửi"
    setActiveTab('HOME');
    setMainTab(2);
    setCurrentPage(1);

    // Hiển thị banner thành công ở đầu tab "Yêu cầu"
    setSuccessBanner({
      id: assignedId,
      shd: displayIdentifier,
      task: taskLabel,
    });

    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(nextHistory));
    } catch {}

    // Kích hoạt kiểm tra trạng thái sau 1.5 giây
    setTimeout(() => {
      reloadAllStatuses(false);
    }, 1500);
  };

  const orderedHomeCards = useMemo<HomeTaskCardItem[]>(() => {
    const map: Partial<Record<HomeCardId, HomeTaskCardItem>> = {};
    const visibleIds: HomeCardId[] = [];
    const cardIconSize = homeGridMetrics.iconSize;

    const register = (item: HomeTaskCardItem) => {
      map[item.id] = item;
      visibleIds.push(item.id);
    };

    if (cardAccess.canSeeTechCards) {
      register({
        id: 'BYPASS',
        title: 'Bypass Công Suất',
        iconBg: '#E0F2FE',
        icon: <Zap size={cardIconSize} color="#0284C7" strokeWidth={2.2} />,
        onPress: () => openTaskTab('BYPASS'),
      });
      register({
        id: 'TKM_XMTT',
        title: 'Hoàn Tất TKM/XMTT',
        desc: 'Triển Khai Mới / Xác Minh Thông Tin',
        iconBg: '#F3E8FF',
        icon: <Camera size={cardIconSize} color="#7C3AED" strokeWidth={2.2} />,
        onPress: () => openTaskTab('TKM_XMTT'),
      });
      register({
        id: 'MANUAL',
        title: 'Phân Công Tay',
        iconBg: '#DCFCE7',
        icon: <Users size={cardIconSize} color="#16A34A" strokeWidth={2.2} />,
        onPress: () => openTaskTab('MANUAL'),
      });
      register({
        id: 'SPAM',
        title: 'Tối Ưu Kênh Truyền',
        desc: 'Pool / Bypass IPNAT / Deactive IP',
        iconBg: '#FFE4E6',
        icon: <Rocket size={cardIconSize} color="#E11D48" strokeWidth={2.2} />,
        onPress: () => openTaskTab('SPAM'),
      });
      register({
        id: 'RESETMAC',
        title: 'Reset MAC',
        iconBg: '#E0E7FF',
        icon: <RefreshCw size={cardIconSize} color="#4F46E5" strokeWidth={2.2} />,
        onPress: () => openTaskTab('RESETMAC'),
      });
      register({
        id: 'RECALL_PORT',
        title: 'Thu/Cấp Port',
        iconBg: '#FEF3C7',
        icon: <Network size={cardIconSize} color="#D97706" strokeWidth={2.2} />,
        onPress: () => openTaskTab('RECALL_PORT'),
      });
    }

    if (cardAccess.canSeeBillCollection) {
      register({
        id: 'BILL_COLLECTION',
        title: 'Phối Hợp Thu Bill',
        desc: 'Clear Tín Hiệu / Cấp Lại Tín Hiệu',
        iconBg: '#D1FAE5',
        icon: <CreditCard size={cardIconSize} color="#059669" strokeWidth={2.2} />,
        onPress: () => openTaskTab('BILL_COLLECTION'),
      });
    }

    if (cardAccess.canSeeSos) {
      register({
        id: 'SOS',
        title: 'Phối Hợp SOS',
        desc: 'Đang phát triển',
        descColor: '#D97706',
        descBold: true,
        iconBg: '#FFEDD5',
        icon: <AlertCircle size={cardIconSize} color="#EA580C" strokeWidth={2.2} />,
        badge: (
          <View style={styles.devBadge}>
            <Text style={styles.devBadgeText}>Đang phát triển</Text>
          </View>
        ),
        compactBadge: (
          <View style={styles.compactDevBadge}>
            <Text style={styles.compactDevBadgeText}>Dev</Text>
          </View>
        ),
        onPress: () => {
          Alert.alert(
            'Tính năng đang phát triển',
            'Chức năng Phối Hợp SOS đang được hoàn thiện và sẽ sớm ra mắt trong bản cập nhật tới!'
          );
        },
      });
    }

    if (cardAccess.canSeeOsp) {
      register({
        id: 'OSP',
        title: 'OSP',
        desc: 'Dành riêng Admin',
        iconBg: '#FEE2E2',
        icon: <Cpu size={cardIconSize} color="#DC2626" strokeWidth={2.2} />,
        badge: (
          <View style={styles.adminCardBadge}>
            <ShieldCheck size={11} color="#FFFFFF" strokeWidth={2.5} />
            <Text style={styles.adminCardBadgeText}>Admin</Text>
          </View>
        ),
        compactBadge: (
          <View style={styles.compactAdminBadge}>
            <Text style={styles.compactAdminBadgeText}>Admin</Text>
          </View>
        ),
        onPress: () => openTaskTab('OSP'),
      });
    }

    if (cardAccess.canSeeTechCards) {
      register({
        id: 'NET_TOOLS',
        title: 'Kiểm Tra Mạng',
        desc: 'Ping / Trace / DNS',
        iconBg: '#EFF6FF',
        icon: <Activity size={cardIconSize} color="#0072FF" strokeWidth={2.2} />,
        onPress: () => openTaskTab('NET_TOOLS'),
      });
      register({
        id: 'DEPLOY_SUPPORT',
        title: 'Hỗ trợ triển khai',
        desc: 'Nhập hỗ trợ & tính tạm tính',
        iconBg: '#ECFDF5',
        icon: <Wrench size={cardIconSize} color="#059669" strokeWidth={2.2} />,
        onPress: () => openTaskTab('DEPLOY_SUPPORT'),
      });
      register({
        id: 'FIRMWARE_MODEM',
        title: 'Firmware Modem',
        desc: 'Tra cứu & tải FW thiết bị',
        iconBg: '#ECFEFF',
        icon: <Cpu size={cardIconSize} color="#0891B2" strokeWidth={2.2} />,
        onPress: () => openTaskTab('FIRMWARE_MODEM'),
      });
      register({
        id: 'HT_TRUOC_BT_SAU',
        title: 'HT Trước - BT Sau',
        desc: 'Hoàn tất trước Bảo Trì sau',
        iconBg: '#EEF2FF',
        icon: <ClipboardCheck size={cardIconSize} color="#4F46E5" strokeWidth={2.2} />,
        onPress: () => openTaskTab('HT_TRUOC_BT_SAU'),
      });
    }

    const mergedIds = mergeCardOrder(cardOrder, visibleIds);
    return mergedIds
      .map((id) => map[id])
      .filter((item): item is HomeTaskCardItem => Boolean(item));
  }, [cardAccess, cardOrder, homeGridMetrics.iconSize]);

  const activeGuideCard = useMemo(
    () =>
      guideCardId
        ? orderedHomeCards.find((card) => card.id === guideCardId) || null
        : null,
    [guideCardId, orderedHomeCards]
  );

  const activeCardGuide = useMemo(
    () => getHomeCardGuide(guideCardId),
    [guideCardId]
  );

  // Nếu người dùng chọn mở giao diện WebView đồng bộ
  if (activeTab === 'WEBVIEW') {
    return (
      <View style={styles.flexOne}>
        <View style={styles.webviewHeader}>
          <TouchableOpacity
            style={styles.backHeaderBtn}
            onPress={() => setActiveTab('HOME')}
          >
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            <Text style={styles.backHeaderText}>Quay lại App Native</Text>
          </TouchableOpacity>
          <Text style={styles.webviewHeaderTitle} numberOfLines={1}>
            Cổng Web Đồng Bộ
          </Text>
        </View>
        <PortalWebView autoLoginEmail={profile.email} />
      </View>
    );
  }

  // Nếu người dùng chọn mở Bộ Công Cụ Mạng (NetTools: Ping, Traceroute, Nslookup)
  if (activeTab === 'NET_TOOLS') {
    return (
      <View style={styles.flexOne}>
        <NetToolsView onBack={() => setActiveTab('HOME')} />
      </View>
    );
  }

  // Nếu người dùng chọn mở Báo cáo Giao Dịch - Hỗ trợ triển khai
  if (activeTab === 'DEPLOY_SUPPORT') {
    return (
      <View style={styles.flexOne}>
        <DeploySupportView
          token={token}
          profile={profile}
          onBack={() => setActiveTab('HOME')}
        />
      </View>
    );
  }

  // Nếu người dùng chọn mở Kho Firmware Modem
  if (activeTab === 'FIRMWARE_MODEM') {
    return (
      <View style={styles.flexOne}>
        <FirmwareModemView
          token={token}
          email={profile.email}
          onBack={() => setActiveTab('HOME')}
        />
      </View>
    );
  }

  // Nếu người dùng chọn mở HT Trước - BT Sau (Hoàn tất trước Bảo Trì sau)
  if (activeTab === 'HT_TRUOC_BT_SAU') {
    return (
      <View style={styles.flexOne}>
        <HtTruocBtSauView
          token={token}
          profile={profile}
          onBack={() => setActiveTab('HOME')}
        />
      </View>
    );
  }

  const filteredStaff = staffList
    .filter(
      (s) =>
        s.name.toLowerCase().includes(staffSearch.toLowerCase()) ||
        s.block.toLowerCase().includes(staffSearch.toLowerCase()) ||
        s.partner.toLowerCase().includes(staffSearch.toLowerCase())
    )
    .slice(0, 40);

  return (
    <View style={styles.container}>
      {/* Thanh Header Gradient mang thương hiệu Nextsu AI & Lễ hội */}
      <LinearGradient
        colors={headerTheme.gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.headerGradient,
          isCompactMobile && styles.headerGradientCompact,
          isMobileHomeGrid && styles.headerGradientMobileHome,
        ]}
      >
        {/* Ảnh nền lễ hội (nếu có cấu hình từ API) */}
        {Boolean(headerTheme.backgroundImage) && (
          <Image
            source={{ uri: headerTheme.backgroundImage! }}
            style={[StyleSheet.absoluteFillObject, { opacity: 0.3 }]}
            resizeMode="cover"
          />
        )}

        {/* Hiệu ứng hoa rơi / tuyết rơi / pháo hoa theo lễ hội trong năm */}
        <FestiveHeaderOverlay particleType={headerTheme.particleType} count={isMobileHomeGrid ? 10 : 16} />

        <View style={styles.headerInner}>
          <View
            style={[
              styles.headerTopRow,
              isCompactMobile && styles.headerTopRowCompact,
              isMobileHomeGrid && styles.headerTopRowMobileHome,
            ]}
          >
            <View style={[styles.headerBrandRow, isMobileHomeGrid && { gap: 7 }]}>
              <View
                style={[
                  styles.miniLogoBadge,
                  isCompactMobile && styles.miniLogoBadgeCompact,
                  isMobileHomeGrid && styles.miniLogoBadgeMobileHome,
                ]}
              >
                <Image
                  source={require('../../assets/logo.png')}
                  style={styles.miniLogoImg}
                  resizeMode="contain"
                />
              </View>
              {isMobileHomeGrid ? (
                <View style={styles.headerBrandInlineMobile}>
                  <Text style={styles.headerAppTitleMobileHome}>NextSu AI</Text>
                  <Text style={styles.headerAppSubMobileHome}>· FPT TELECOM</Text>
                </View>
              ) : (
                <View>
                  <Text style={[styles.headerAppTitle, isCompactMobile && { fontSize: 16 }]}>
                    NextSu AI
                  </Text>
                  <Text style={styles.headerAppSub}>FPT TELECOM PORTAL</Text>
                </View>
              )}
            </View>

            <View style={styles.headerRightActions}>
              {/* Huy hiệu lễ hội nếu có */}
              {Boolean(headerTheme.greetingBadge) && !isCompactMobile && !isMobileHomeGrid && (
                <View style={styles.festiveBadge}>
                  <Text style={styles.festiveBadgeText}>{headerTheme.greetingBadge}</Text>
                </View>
              )}

              {/* Chuông thông báo Giao / Nhận Việc */}
              {cardAccess.canSeeAssignWork && (
                <TouchableOpacity
                  style={[
                    styles.notifBellBtn,
                    isMobileHomeGrid && styles.notifBellBtnMobileHome,
                  ]}
                  onPress={handleOpenNotifModal}
                  activeOpacity={0.8}
                  accessibilityLabel="Thông báo"
                >
                  <Bell
                    size={isMobileHomeGrid ? 16 : 19}
                    color="#FFFFFF"
                    strokeWidth={2.2}
                  />
                  {unreadNotifCount > 0 && (
                    <View
                      style={[
                        styles.notifBellBadge,
                        isMobileHomeGrid && styles.notifBellBadgeMobileHome,
                      ]}
                    >
                      <Text
                        style={[
                          styles.notifBellBadgeText,
                          isMobileHomeGrid && { fontSize: 8.5 },
                        ]}
                      >
                        {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Thẻ chào mừng hiển thị Ảnh nhân viên (cột V) và "Xin chào, Họ và tên Nhân viên" (cột E) */}
          <View
            style={[
              styles.profileCard,
              isCompactMobile && styles.profileCardCompact,
              isMobileHomeGrid && styles.profileCardMobileHome,
            ]}
          >
            {profile.avatar && !avatarLoadError ? (
              <Image
                source={{ uri: profile.avatar }}
                style={[
                  styles.profileAvatarImg,
                  isCompactMobile && styles.profileAvatarCompact,
                  isMobileHomeGrid && styles.profileAvatarMobileHome,
                ]}
                onError={() => setAvatarLoadError(true)}
              />
            ) : (
              <View
                style={[
                  styles.profileAvatar,
                  isCompactMobile && styles.profileAvatarCompact,
                  isMobileHomeGrid && styles.profileAvatarMobileHome,
                ]}
              >
                <Text
                  style={[
                    styles.profileAvatarText,
                    isMobileHomeGrid && { fontSize: 15 },
                  ]}
                >
                  {profile.name
                    ? profile.name.charAt(0).toUpperCase()
                    : profile.email.charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            <View style={styles.profileInfo}>
              <View
                style={[
                  styles.nameRoleRow,
                  isMobileHomeGrid && styles.nameRoleRowMobileHome,
                ]}
              >
                <Text
                  style={[
                    styles.profileName,
                    isCompactMobile && { fontSize: 13.5 },
                    isMobileHomeGrid && styles.profileNameMobileHome,
                  ]}
                  numberOfLines={1}
                >
                  Xin chào, <Text style={styles.profileNameBold}>{profile.name || profile.email}</Text>
                </Text>
                <View
                  style={[
                    styles.roleBadge,
                    profile.role === 'Admin' && styles.roleBadgeAdmin,
                    isMobileHomeGrid && styles.roleBadgeMobileHome,
                  ]}
                >
                  <Text
                    style={[
                      styles.roleBadgeText,
                      profile.role === 'Admin' && styles.roleBadgeTextAdmin,
                      isMobileHomeGrid && styles.roleBadgeTextMobileHome,
                    ]}
                  >
                    {profile.role}
                  </Text>
                </View>
              </View>

              {/* Dòng Ngày/Giờ thực tế & Thời tiết */}
              {isMobileHomeGrid ? (
                <View style={styles.headerMetaRowMobileHome}>
                  <Ionicons name="calendar-outline" size={10.5} color="#38BDF8" />
                  <Text style={styles.headerMetaTextMobileHome} numberOfLines={1}>
                    {currentDateTimeStr || 'Đang cập nhật...'}
                    {weatherInfo ? `  ·  ${weatherInfo}` : ''}
                  </Text>
                </View>
              ) : (
                <View style={styles.headerMetaBox}>
                  <View style={styles.headerTimeRow}>
                    <Ionicons name="calendar-outline" size={12} color="#38BDF8" />
                    <Text style={styles.headerTimeText} numberOfLines={1}>
                      {currentDateTimeStr || 'Đang cập nhật...'}
                    </Text>
                  </View>
                  {Boolean(weatherInfo) && (
                    <View style={styles.headerWeatherRow}>
                      <Text style={styles.headerWeatherText} numberOfLines={1}>
                        {weatherInfo}
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>
          </View>
        </View>
      </LinearGradient>

      {/* ===== Nội dung theo Tab dưới ===== */}
      {mainTab === 0 && (
        <>
          {/* Nội dung chính */}
          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={[
              styles.bodyContent,
              isCompactMobile && styles.bodyContentCompact,
              isMobileHomeGrid && styles.bodyContentMobileHome,
              isMobileHomeGrid && { paddingBottom: homeGridMetrics.bodyBottomPadding },
            ]}
            scrollEnabled={!isDraggingCards}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.pageInner}>
            {activeTab === 'HOME' ? (
              <>
                {/* Banner truy cập nhanh Giao / Nhận Việc (chỉ hiển thị cho nhóm Kỹ thuật & Quản lý) */}
                {cardAccess.canSeeAssignWork &&
                  (isMobileHomeGrid ? (
                    <TouchableOpacity
                      style={styles.assignQuickStripMobile}
                      activeOpacity={0.86}
                      onPress={() => setMainTab(1)}
                    >
                      <View style={styles.assignQuickIconBoxMobile}>
                        <ClipboardCheck size={14} color="#FFFFFF" strokeWidth={2.4} />
                      </View>
                      <Text style={styles.assignQuickInlineTextMobile} numberOfLines={1}>
                        <Text style={styles.assignQuickTitleMobile}>Giao / Nhận Việc</Text>
                        <Text style={styles.assignQuickSubMobile}>
                          {assignedActiveCount > 0
                            ? `  ·  ${assignedActiveCount} việc cần nhận / xử lý`
                            : '  ·  Xem & cập nhật công việc'}
                        </Text>
                      </Text>
                      {assignedActiveCount > 0 ? (
                        <View style={styles.assignQuickBadgeMobile}>
                          <Text style={styles.assignQuickBadgeTextMobile}>
                            {assignedActiveCount}
                          </Text>
                        </View>
                      ) : (
                        <Ionicons name="chevron-forward" size={15} color="#0066FF" />
                      )}
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={styles.assignQuickBanner}
                      activeOpacity={0.86}
                      onPress={() => setMainTab(1)}
                    >
                      <View style={styles.assignQuickIconBox}>
                        <ClipboardCheck size={20} color="#FFFFFF" strokeWidth={2.3} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.assignQuickTitle}>Giao / Nhận Việc</Text>
                        <Text style={styles.assignQuickSub} numberOfLines={1}>
                          {assignedActiveCount > 0
                            ? `Bạn có ${assignedActiveCount} việc cần nhận hoặc đang xử lý`
                            : 'Xem đầu việc được giao & cập nhật kết quả xử lý'}
                        </Text>
                      </View>
                      {assignedActiveCount > 0 ? (
                        <View style={styles.assignQuickBadge}>
                          <Text style={styles.assignQuickBadgeText}>{assignedActiveCount}</Text>
                        </View>
                      ) : (
                        <Ionicons name="chevron-forward" size={18} color="#0066FF" />
                      )}
                    </TouchableOpacity>
                  ))}

                {cardAccess.hasAnyCard && (
                  <View
                    style={[
                      styles.sectionHeaderRow,
                      isMobileHomeGrid && styles.sectionHeaderRowMobileHome,
                    ]}
                  >
                    <Text
                      style={[
                        styles.sectionTitle,
                        { marginBottom: 0 },
                        isMobileHomeGrid && styles.sectionTitleMobileHome,
                      ]}
                      numberOfLines={1}
                    >
                      {isMobileHomeGrid ? 'TÁC VỤ VẬN HÀNH' : 'DANH MỤC TÁC VỤ VẬN HÀNH'}
                    </Text>
                    <View
                      style={[
                        styles.sectionHeaderRight,
                        isMobileHomeGrid && { flexWrap: 'nowrap', gap: 5 },
                      ]}
                    >
                      {Boolean(profile.title) && (!isMobileHomeGrid || winWidth >= 360) && (
                        <View
                          style={[
                            styles.titleRolePill,
                            isMobileHomeGrid && styles.titleRolePillMobileHome,
                          ]}
                        >
                          <Text
                            style={[
                              styles.titleRolePillText,
                              isMobileHomeGrid && styles.titleRolePillTextMobileHome,
                            ]}
                            numberOfLines={1}
                          >
                            {profile.title}
                          </Text>
                        </View>
                      )}
                      {orderedHomeCards.length > 1 && !isEditingCards && (
                        <TouchableOpacity
                          style={[
                            styles.sortCardsBtn,
                            isMobileHomeGrid && styles.sortCardsBtnMobileHome,
                          ]}
                          onPress={() => {
                            setGuideCardId(null);
                            setIsEditingCards(true);
                          }}
                          activeOpacity={0.82}
                        >
                          <ArrowUpDown
                            size={isMobileHomeGrid ? 11.5 : 13}
                            color="#0066FF"
                            strokeWidth={2.3}
                          />
                          <Text
                            style={[
                              styles.sortCardsBtnText,
                              isMobileHomeGrid && { fontSize: 10.5 },
                            ]}
                          >
                            Sắp xếp
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                )}

                {cardAccess.hasAnyCard && isEditingCards && (
                  <View
                    style={[
                      styles.editOrderBanner,
                      isMobileHomeGrid && styles.editOrderBannerMobileHome,
                    ]}
                  >
                    <Text
                      style={[
                        styles.editOrderBannerText,
                        isMobileHomeGrid && { fontSize: 11.5 },
                      ]}
                      numberOfLines={1}
                    >
                      {isMobileHomeGrid
                        ? 'Kéo thả card hoặc bấm ◀ ▶'
                        : 'Kéo thả card để sắp xếp tùy ý (hoặc bấm ◀ ▶)'}
                    </Text>
                    <View style={styles.editOrderActions}>
                      <TouchableOpacity
                        style={[
                          styles.resetOrderBtn,
                          isMobileHomeGrid && { paddingHorizontal: 8, paddingVertical: 4 },
                        ]}
                        onPress={handleResetHomeCardOrder}
                        activeOpacity={0.8}
                      >
                        <RotateCcw size={12} color="#475569" strokeWidth={2.3} />
                        <Text
                          style={[
                            styles.resetOrderBtnText,
                            isMobileHomeGrid && { fontSize: 11 },
                          ]}
                        >
                          Mặc định
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.doneOrderBtn,
                          isMobileHomeGrid && { paddingHorizontal: 10, paddingVertical: 4 },
                        ]}
                        onPress={() => setIsEditingCards(false)}
                        activeOpacity={0.85}
                      >
                        <Text
                          style={[
                            styles.doneOrderBtnText,
                            isMobileHomeGrid && { fontSize: 11 },
                          ]}
                        >
                          Xong
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {!cardAccess.hasAnyCard ? (
                  <View style={styles.emptyPermissionCard}>
                    <View style={styles.emptyPermissionIconBox}>
                      <ShieldCheck size={28} color="#64748B" strokeWidth={2.2} />
                    </View>
                    <Text style={styles.emptyPermissionTitle}>
                      {profile.title
                        ? 'Chưa có danh mục tác vụ cho chức danh này'
                        : 'Tài khoản chưa có Chức danh'}
                    </Text>
                    <Text style={styles.emptyPermissionDesc}>
                      Chức danh hiện tại:{' '}
                      <Text style={{ fontWeight: '800', color: '#0F172A' }}>
                        {profile.title || 'Trống'}
                      </Text>
                      .{'\n'}Liên hệ Quản trị viên để cập nhật cột Chức danh. Bạn vẫn có thể sử dụng Trợ lý NESTSU ở góc màn hình.
                    </Text>
                  </View>
                ) : (
                  <ReorderableCardGrid
                    items={orderedHomeCards}
                    isEditMode={isEditingCards}
                    isCompactMobile={isCompactMobile}
                    isWideWeb={isWideWeb}
                    gridMetrics={homeGridMetrics}
                    onEnterEditMode={() => {
                      setGuideCardId(null);
                      setIsEditingCards(true);
                    }}
                    onReorder={handleReorderHomeCards}
                    onDraggingChange={setIsDraggingCards}
                    onPressGuide={(item) => setGuideCardId(item.id)}
                  />
                )}


              </>
            ) : (
              /* FORM CHI TIẾT TỪNG TÁC VỤ */
              <View style={styles.taskFormCard}>
                <TouchableOpacity
                  style={styles.backToGridBtn}
                  onPress={() => setActiveTab('HOME')}
                >
                  <Ionicons name="arrow-back" size={18} color="#0072FF" />
                  <Text style={styles.backToGridText}>Quay lại danh mục tác vụ</Text>
                </TouchableOpacity>

                <Text style={styles.formHeaderTitle}>
                  {activeTab === 'BYPASS' && 'Yêu cầu Bypass Công Suất'}
                  {activeTab === 'CLEAR' && 'Yêu cầu Clear Cls có SR'}
                  {activeTab === 'MYBAE' && 'Yêu cầu Bypass NT Mỹ Bảo'}
                  {activeTab === 'TKM_XMTT' && 'Hoàn Tất TKM/XMTT'}
                  {activeTab === 'MANUAL' && 'Yêu cầu Phân Công Tay'}
                  {activeTab === 'SPAM' && 'Yêu cầu Tối Ưu Kênh Truyền'}
                  {activeTab === 'RESETMAC' && 'Yêu cầu Reset MAC'}
                  {activeTab === 'RECALL_PORT' && 'Yêu cầu Thu/Cấp Port'}
                  {activeTab === 'BILL_COLLECTION' && 'Phối Hợp Thu Bill'}
                  {activeTab === 'OSP' && 'Tác vụ OSP (Quyền Admin)'}
                  {activeTab === 'SEARCH_360' && 'Tra Cứu 360 (TSTC / Hợp Đồng)'}
                </Text>

                {/* 1. Chọn Tác Vụ cho Hoàn Tất TKM/XMTT: Triển Khai Mới / Xác Minh Thông Tin */}
                {activeTab === 'TKM_XMTT' && (
                  <View style={{ marginBottom: 6 }}>
                    <Text style={styles.fieldLabel}>1. TÁC VỤ *</Text>
                    <View style={styles.tkmTaskRow}>
                      {CONFIG.TKM_XMTT_TASK_OPTIONS.map((opt) => {
                        const isSelected = tkmTask === opt;
                        const isXmttOpt = opt === 'Xác Minh Thông Tin';
                        return (
                          <TouchableOpacity
                            key={opt}
                            activeOpacity={0.85}
                            onPress={() => setTkmTask(opt)}
                            style={[
                              styles.tkmTaskBtn,
                              isSelected &&
                                (isXmttOpt
                                  ? styles.tkmTaskBtnXmttActive
                                  : styles.tkmTaskBtnTkmActive),
                            ]}
                          >
                            <Ionicons
                              name={
                                isSelected ? 'radio-button-on' : 'radio-button-off'
                              }
                              size={16}
                              color={isSelected ? '#FFFFFF' : '#64748B'}
                            />
                            <Text
                              style={[
                                styles.tkmTaskBtnText,
                                isSelected && styles.tkmTaskBtnTextActive,
                              ]}
                              numberOfLines={2}
                            >
                              {opt}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}

                {/* 2 Tag chuyển đổi cho Phối Hợp Thu Bill: Clear Tín Hiệu & Cấp Lại Tín Hiệu */}
                {activeTab === 'BILL_COLLECTION' && (
                  <View style={{ marginBottom: 14 }}>
                    <Text style={styles.fieldLabel}>CHỌN NGHIỆP VỤ PHỐI HỢP *</Text>
                    <View style={styles.billTagRow}>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => setBillSubTab('CLEAR_SIGNAL')}
                        style={[
                          styles.billTagBtn,
                          billSubTab === 'CLEAR_SIGNAL' && styles.billTagBtnClearActive,
                        ]}
                      >
                        <Zap
                          size={16}
                          color={billSubTab === 'CLEAR_SIGNAL' ? '#FFFFFF' : '#059669'}
                          strokeWidth={2.2}
                        />
                        <Text
                          style={[
                            styles.billTagText,
                            billSubTab === 'CLEAR_SIGNAL' && styles.billTagTextActive,
                          ]}
                        >
                          Clear Tín Hiệu
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => setBillSubTab('REISSUE_SIGNAL')}
                        style={[
                          styles.billTagBtn,
                          billSubTab === 'REISSUE_SIGNAL' && styles.billTagBtnReissueActive,
                        ]}
                      >
                        <RefreshCw
                          size={16}
                          color={billSubTab === 'REISSUE_SIGNAL' ? '#FFFFFF' : '#0284C7'}
                          strokeWidth={2.2}
                        />
                        <Text
                          style={[
                            styles.billTagText,
                            billSubTab === 'REISSUE_SIGNAL' && styles.billTagTextActive,
                          ]}
                        >
                          Cấp Lại Tín Hiệu
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <View
                      style={[
                        styles.billInfoBanner,
                        billSubTab === 'REISSUE_SIGNAL' && styles.billInfoBannerBlue,
                      ]}
                    >
                      <Ionicons
                        name="information-circle"
                        size={17}
                        color={billSubTab === 'CLEAR_SIGNAL' ? '#047857' : '#0369A1'}
                        style={{ marginTop: 1 }}
                      />
                      <Text
                        style={[
                          styles.billInfoBannerText,
                          billSubTab === 'REISSUE_SIGNAL' && { color: '#0C4A6E' },
                        ]}
                      >
                        {billSubTab === 'CLEAR_SIGNAL'
                          ? 'Ghi nhận yêu cầu Clear Tín Hiệu kèm tự động sinh địa chỉ MAC ngẫu nhiên lên hệ thống.'
                          : 'Cấp lại tín hiệu cho Số Hợp Đồng (SHD) đã thực hiện bên Clear Tín Hiệu trước đó.'}
                      </Text>
                    </View>
                  </View>
                )}

                {/* Chọn loại yêu cầu cho Thu/Cấp Port: Thu Hồi Port (SHD) hoặc Cấp Port (SHD + Tập Điểm & Port) */}
                {activeTab === 'RECALL_PORT' && (
                  <View style={{ marginBottom: 12 }}>
                    <Text style={styles.fieldLabel}>CHỌN LOẠI YÊU CẦU *</Text>
                    <View style={styles.recallModeRow}>
                      <TouchableOpacity
                        style={[
                          styles.recallModeBtn,
                          recallSearchBy === 'SHD' && styles.recallModeBtnActive,
                        ]}
                        onPress={() => {
                          if (recallSearchBy !== 'SHD') {
                            setRecallSearchBy('SHD');
                            setSelectedCause(CONFIG.RECALL_PORT_CAUSE_OPTIONS[0]);
                            setOtherCauseText('');
                          }
                        }}
                      >
                        <Ionicons
                          name={
                            recallSearchBy === 'SHD'
                              ? 'radio-button-on'
                              : 'radio-button-off'
                          }
                          size={18}
                          color={recallSearchBy === 'SHD' ? '#0072FF' : '#64748B'}
                        />
                        <Text
                          style={[
                            styles.recallModeBtnText,
                            recallSearchBy === 'SHD' && styles.recallModeBtnTextActive,
                          ]}
                        >
                          Thu Hồi Port
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.recallModeBtn,
                          recallSearchBy === 'TAP_DIEM' && styles.recallModeBtnActive,
                        ]}
                        onPress={() => {
                          if (recallSearchBy !== 'TAP_DIEM') {
                            setRecallSearchBy('TAP_DIEM');
                            setSelectedCause(CONFIG.CAP_PORT_CAUSE_OPTIONS[0]);
                            setOtherCauseText('');
                            if (tapDiemList.length === 0) loadTapDiemList();
                          }
                        }}
                      >
                        <Ionicons
                          name={
                            recallSearchBy === 'TAP_DIEM'
                              ? 'radio-button-on'
                              : 'radio-button-off'
                          }
                          size={18}
                          color={recallSearchBy === 'TAP_DIEM' ? '#0072FF' : '#64748B'}
                        />
                        <Text
                          style={[
                            styles.recallModeBtnText,
                            recallSearchBy === 'TAP_DIEM' && styles.recallModeBtnTextActive,
                          ]}
                        >
                          Cấp Port
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {/* Ô nhập Số Hợp Đồng (SHD) / Port / TSTC - Hiển thị cho cả Thu Hồi Port và Cấp Port (tự ghi hoa) */}
                <>
                  <Text style={styles.fieldLabel}>
                    {activeTab === 'SEARCH_360'
                      ? search360Type === 'TSTC'
                        ? 'MÃ TSTC *'
                        : 'SỐ HỢP ĐỒNG (SHD) *'
                      : activeTab === 'OSP'
                      ? 'MÃ OSP / SỐ HỢP ĐỒNG *'
                      : activeTab === 'TKM_XMTT'
                      ? '2. SỐ HỢP ĐỒNG (SHD) *'
                      : 'SỐ HỢP ĐỒNG (SHD) *'}
                  </Text>
                  <TextInput
                    style={styles.textInputField}
                    placeholder={
                      activeTab === 'SEARCH_360'
                        ? search360Type === 'TSTC'
                          ? 'Nhập mã TSTC...'
                          : 'Nhập mã hợp đồng (VD: SGH123456)...'
                        : activeTab === 'OSP'
                        ? 'Nhập mã OSP hoặc số HĐ...'
                        : 'Nhập mã hợp đồng (VD: SGH123456)...'
                    }
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    value={shd}
                    onChangeText={(text) => setShd(text.toUpperCase())}
                  />
                </>

                {/* Khi CẤP PORT: chọn thêm Tập Điểm & Port */}
                {activeTab === 'RECALL_PORT' && recallSearchBy === 'TAP_DIEM' && (
                  <>
                    <Text style={styles.fieldLabel}>TẬP ĐIỂM *</Text>
                    <TouchableOpacity
                      style={styles.tapDiemTrigger}
                      onPress={() => setShowTapDiemModal(true)}
                    >
                      <Network size={20} color="#0072FF" />
                      <Text
                        style={[
                          styles.tapDiemTriggerText,
                          !selectedTapDiem && { color: '#94A3B8' },
                        ]}
                      >
                        {selectedTapDiem || 'Chạm để tìm & chọn Tập Điểm...'}
                      </Text>
                      <Ionicons name="chevron-down" size={18} color="#64748B" />
                    </TouchableOpacity>

                    <Text style={styles.fieldLabel}>PORT (CHỌN TỪ 1 ĐẾN 16) *</Text>
                    <View style={styles.portGrid}>
                      {CONFIG.PORT_OPTIONS.map((p) => (
                        <TouchableOpacity
                          key={p}
                          style={[
                            styles.portBtn,
                            selectedPort === p && styles.portBtnActive,
                          ]}
                          onPress={() => setSelectedPort(p)}
                        >
                          <Text
                            style={[
                              styles.portBtnText,
                              selectedPort === p && styles.portBtnTextActive,
                            ]}
                          >
                            {p}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}

                {/* Lựa chọn cho BYPASS */}
                {activeTab === 'BYPASS' && (
                  <>
                    <Text style={styles.fieldLabel}>NGUYÊN NHÂN 1 (MẶC ĐỊNH)</Text>
                    <View style={styles.readonlyBox}>
                      <Text style={styles.readonlyText}>Bo Gong</Text>
                    </View>

                    <Text style={styles.fieldLabel}>CHỌN NGUYÊN NHÂN 2 *</Text>
                    {CONFIG.BYPASS_CAUSE2_OPTIONS.map((opt) => (
                      <TouchableOpacity
                        key={opt}
                        style={[
                          styles.radioOption,
                          selectedCause === opt && styles.radioOptionSelected,
                        ]}
                        onPress={() => setSelectedCause(opt)}
                      >
                        <Ionicons
                          name={
                            selectedCause === opt
                              ? 'radio-button-on'
                              : 'radio-button-off'
                          }
                          size={20}
                          color={selectedCause === opt ? '#0072FF' : '#94A3B8'}
                        />
                        <Text style={styles.radioOptionText}>{opt}</Text>
                      </TouchableOpacity>
                    ))}
                  </>
                )}

                {/* Lựa chọn cho CLEAR CLS */}
                {activeTab === 'CLEAR' && (
                  <>
                    <Text style={styles.fieldLabel}>CHỌN NGUYÊN NHÂN 1 *</Text>
                    {CONFIG.CLEAR_CAUSE1_OPTIONS.map((opt) => (
                      <TouchableOpacity
                        key={opt}
                        style={[
                          styles.radioOption,
                          selectedCause === opt && styles.radioOptionSelected,
                        ]}
                        onPress={() => setSelectedCause(opt)}
                      >
                        <Ionicons
                          name={
                            selectedCause === opt
                              ? 'radio-button-on'
                              : 'radio-button-off'
                          }
                          size={20}
                          color={selectedCause === opt ? '#0072FF' : '#94A3B8'}
                        />
                        <Text style={styles.radioOptionText}>{opt}</Text>
                      </TouchableOpacity>
                    ))}
                  </>
                )}

                {/* Giao diện Hoàn Tất TKM/XMTT: chỉ hiện 2 ô chụp ảnh & Location tự động khi chọn "Xác Minh Thông Tin" */}
                {activeTab === 'TKM_XMTT' && tkmTask === 'Xác Minh Thông Tin' && (
                  <>
                    {/* Ô chụp ảnh 1: Nhà KHG */}
                    <View style={styles.xmttPhotoCard}>
                      <View style={styles.xmttPhotoHeader}>
                        <View style={styles.xmttPhotoIndexBadge}>
                          <Text style={styles.xmttPhotoIndexText}>1</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.xmttPhotoLabel}>Nhà KHG *</Text>
                          <Text style={styles.xmttPhotoSub}>
                            Hình Ảnh 1 • Chụp ảnh nhà khách hàng
                          </Text>
                        </View>
                        {Boolean(xmttImage1Base64) && (
                          <View style={styles.xmttPhotoDoneBadge}>
                            <Ionicons name="checkmark-circle" size={14} color="#15803D" />
                            <Text style={styles.xmttPhotoDoneText}>Đã chọn</Text>
                          </View>
                        )}
                      </View>

                      <View style={styles.imageActionRow}>
                        <TouchableOpacity
                          style={styles.imagePickBtn}
                          activeOpacity={0.8}
                          onPress={() => handlePickXmttImage(1, true)}
                        >
                          <Ionicons name="camera" size={19} color="#0072FF" />
                          <Text style={styles.imagePickBtnText}>Chụp ảnh</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.imagePickBtn}
                          activeOpacity={0.8}
                          onPress={() => handlePickXmttImage(1, false)}
                        >
                          <Ionicons name="images" size={19} color="#6C3CE9" />
                          <Text style={[styles.imagePickBtnText, { color: '#6C3CE9' }]}>
                            Thư viện
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {xmttImage1Uri && (
                        <View style={styles.previewImageContainer}>
                          <Image
                            source={{ uri: xmttImage1Uri }}
                            style={styles.previewImage}
                            resizeMode="cover"
                          />
                          <TouchableOpacity
                            style={styles.removeImgBtn}
                            onPress={() => {
                              setXmttImage1Uri(null);
                              setXmttImage1Base64(null);
                            }}
                          >
                            <Ionicons name="close-circle" size={24} color="#EF4444" />
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>

                    {/* Ô chụp ảnh 2: Biển Nhà / Trước Nhà Góc Rộng */}
                    <View style={styles.xmttPhotoCard}>
                      <View style={styles.xmttPhotoHeader}>
                        <View style={[styles.xmttPhotoIndexBadge, { backgroundColor: '#7C3AED' }]}>
                          <Text style={styles.xmttPhotoIndexText}>2</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.xmttPhotoLabel}>
                            Biển Nhà / Trước Nhà Góc Rộng *
                          </Text>
                          <Text style={styles.xmttPhotoSub}>
                            Hình Ảnh 2 • Chụp biển số nhà hoặc trước nhà góc rộng
                          </Text>
                        </View>
                        {Boolean(xmttImage2Base64) && (
                          <View style={styles.xmttPhotoDoneBadge}>
                            <Ionicons name="checkmark-circle" size={14} color="#15803D" />
                            <Text style={styles.xmttPhotoDoneText}>Đã chọn</Text>
                          </View>
                        )}
                      </View>

                      <View style={styles.imageActionRow}>
                        <TouchableOpacity
                          style={styles.imagePickBtn}
                          activeOpacity={0.8}
                          onPress={() => handlePickXmttImage(2, true)}
                        >
                          <Ionicons name="camera" size={19} color="#0072FF" />
                          <Text style={styles.imagePickBtnText}>Chụp ảnh</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.imagePickBtn}
                          activeOpacity={0.8}
                          onPress={() => handlePickXmttImage(2, false)}
                        >
                          <Ionicons name="images" size={19} color="#6C3CE9" />
                          <Text style={[styles.imagePickBtnText, { color: '#6C3CE9' }]}>
                            Thư viện
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {xmttImage2Uri && (
                        <View style={styles.previewImageContainer}>
                          <Image
                            source={{ uri: xmttImage2Uri }}
                            style={styles.previewImage}
                            resizeMode="cover"
                          />
                          <TouchableOpacity
                            style={styles.removeImgBtn}
                            onPress={() => {
                              setXmttImage2Uri(null);
                              setXmttImage2Base64(null);
                            }}
                          >
                            <Ionicons name="close-circle" size={24} color="#EF4444" />
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>

                    {/* Ô Location: Khóa không cho chỉnh sửa, tự động lấy tọa độ GPS thiết bị */}
                    <View style={styles.xmttLocationSection}>
                      <View style={styles.xmttLocationHeaderRow}>
                        <Text style={[styles.fieldLabel, { marginTop: 0, marginBottom: 0, flexShrink: 1 }]}>
                          LOCATION (TỰ ĐỘNG THEO THIẾT BỊ) *
                        </Text>
                        <View style={styles.xmttLockPill}>
                          <Lock size={11} color="#64748B" strokeWidth={2.4} />
                          <Text style={styles.xmttLockPillText}>Không chỉnh sửa</Text>
                        </View>
                      </View>

                      <View
                        style={[
                          styles.xmttLocationBox,
                          Boolean(xmttLocationError) && styles.xmttLocationBoxError,
                        ]}
                      >
                        {xmttLocationLoading ? (
                          <View style={styles.xmttLocationValueRow}>
                            <ActivityIndicator size="small" color="#7C3AED" />
                            <Text style={styles.xmttLocationMutedText}>
                              Đang tự động lấy tọa độ GPS hiện tại...
                            </Text>
                          </View>
                        ) : xmttLocation ? (
                          <View style={styles.xmttLocationValueRow}>
                            <MapPin size={17} color="#7C3AED" strokeWidth={2.2} />
                            <Text style={styles.xmttLocationCoordsText} numberOfLines={1}>
                              {xmttLocation}
                            </Text>
                            <TouchableOpacity
                              style={styles.xmttRetryGpsIconBtn}
                              onPress={fetchXmttDeviceLocation}
                              activeOpacity={0.7}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            >
                              <RefreshCw size={14} color="#475569" strokeWidth={2.2} />
                            </TouchableOpacity>
                          </View>
                        ) : (
                          <View style={styles.xmttLocationErrorCol}>
                            <View style={styles.xmttLocationValueRow}>
                              <AlertCircle size={17} color="#DC2626" strokeWidth={2.2} />
                              <Text style={styles.xmttLocationErrorText}>
                                {xmttLocationError ||
                                  'Chưa lấy được vị trí GPS của thiết bị.'}
                              </Text>
                            </View>
                            <TouchableOpacity
                              style={styles.xmttRetryGpsBtn}
                              onPress={fetchXmttDeviceLocation}
                              activeOpacity={0.8}
                            >
                              <RefreshCw size={14} color="#7C3AED" strokeWidth={2.3} />
                              <Text style={styles.xmttRetryGpsBtnText}>
                                Thử lấy lại GPS tự động
                              </Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    </View>
                  </>
                )}

                {/* Lựa chọn cho BYPASS MYBAE (Có chụp ảnh / chọn ảnh) */}
                {activeTab === 'MYBAE' && (
                  <>
                    <Text style={styles.fieldLabel}>CHỌN NGUYÊN NHÂN 1 *</Text>
                    {CONFIG.MYBAE_CAUSE1_OPTIONS.map((opt) => (
                      <TouchableOpacity
                        key={opt}
                        style={[
                          styles.radioOption,
                          selectedCause === opt && styles.radioOptionSelected,
                        ]}
                        onPress={() => setSelectedCause(opt)}
                      >
                        <Ionicons
                          name={
                            selectedCause === opt
                              ? 'radio-button-on'
                              : 'radio-button-off'
                          }
                          size={20}
                          color={selectedCause === opt ? '#0072FF' : '#94A3B8'}
                        />
                        <Text style={styles.radioOptionText}>{opt}</Text>
                      </TouchableOpacity>
                    ))}

                    <Text style={styles.fieldLabel}>HÌNH ẢNH MINH CHỨNG *</Text>
                    <View style={styles.imageActionRow}>
                      <TouchableOpacity
                        style={styles.imagePickBtn}
                        onPress={() => handlePickImage(true)}
                      >
                        <Ionicons name="camera" size={20} color="#0072FF" />
                        <Text style={styles.imagePickBtnText}>Chụp ảnh</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.imagePickBtn}
                        onPress={() => handlePickImage(false)}
                      >
                        <Ionicons name="images" size={20} color="#6C3CE9" />
                        <Text style={[styles.imagePickBtnText, { color: '#6C3CE9' }]}>
                          Thư viện
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {attachedImageUri && (
                      <View style={styles.previewImageContainer}>
                        <Image
                          source={{ uri: attachedImageUri }}
                          style={styles.previewImage}
                          resizeMode="cover"
                        />
                        <TouchableOpacity
                          style={styles.removeImgBtn}
                          onPress={() => {
                            setAttachedImageUri(null);
                            setAttachedImageBase64(null);
                          }}
                        >
                          <Ionicons name="close-circle" size={24} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    )}
                  </>
                )}

                {/* Lựa chọn cho PHÂN CÔNG TAY */}
                {activeTab === 'MANUAL' && (
                  <>
                    <Text style={styles.fieldLabel}>LOẠI TÁC VỤ *</Text>
                    <View style={styles.segmentRow}>
                      {CONFIG.MANUAL_TYPE_OPTIONS.map((t) => (
                        <TouchableOpacity
                          key={t}
                          style={[
                            styles.segmentBtn,
                            manualType === t && styles.segmentBtnActive,
                          ]}
                          onPress={() => setManualType(t)}
                        >
                          <Text
                            style={[
                              styles.segmentBtnText,
                              manualType === t && styles.segmentBtnTextActive,
                            ]}
                          >
                            {t}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={styles.fieldLabel}>NHÂN VIÊN ĐẾN (ACTIVE) *</Text>
                    <TouchableOpacity
                      style={styles.staffPickerTrigger}
                      onPress={() => setShowStaffModal(true)}
                    >
                      <Ionicons name="person-outline" size={20} color="#0072FF" />
                      <Text style={styles.staffPickerTriggerText}>
                        {selectedStaff
                          ? `${selectedStaff.name} (${selectedStaff.block})`
                          : 'Chạm để tìm và chọn nhân sự đến...'}
                      </Text>
                      <Ionicons name="chevron-down" size={18} color="#64748B" />
                    </TouchableOpacity>

                    {selectedStaff && (
                      <View style={styles.autoFilledBox}>
                        <Text style={styles.autoFilledText}>
                          • Đối tác đến: {selectedStaff.partner}
                        </Text>
                        <Text style={styles.autoFilledText}>
                          • Block đến: {selectedStaff.block}
                        </Text>
                      </View>
                    )}
                  </>
                )}

                {/* Lựa chọn cho TỐI ƯU KÊNH TRUYỀN */}
                {activeTab === 'SPAM' && (
                  <>
                    <Text style={styles.fieldLabel}>MỤC YÊU CẦU TỐI ƯU *</Text>
                    <View style={styles.optimizeSegmentRow}>
                      {CONFIG.OPTIMIZE_TARGET_OPTIONS.map((opt) => (
                        <TouchableOpacity
                          key={opt.id}
                          style={[
                            styles.optimizeSegmentBtn,
                            optimizeChannelType === opt.id && styles.optimizeSegmentBtnActive,
                          ]}
                          onPress={() =>
                            setOptimizeChannelType(
                              opt.id as 'POOL' | 'BYPASS_IPNAT' | 'DEACTIVE_IP'
                            )
                          }
                          activeOpacity={0.8}
                        >
                          <Text
                            style={[
                              styles.optimizeSegmentBtnText,
                              optimizeChannelType === opt.id &&
                                styles.optimizeSegmentBtnTextActive,
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={styles.fieldLabel}>CHỌN NGUYÊN NHÂN *</Text>
                    {CONFIG.OPTIMIZE_CAUSE_OPTIONS.map((opt) => (
                      <TouchableOpacity
                        key={opt}
                        style={[
                          styles.radioOption,
                          selectedCause === opt && styles.radioOptionSelected,
                        ]}
                        onPress={() => setSelectedCause(opt)}
                      >
                        <Ionicons
                          name={
                            selectedCause === opt
                              ? 'radio-button-on'
                              : 'radio-button-off'
                          }
                          size={20}
                          color={selectedCause === opt ? '#0072FF' : '#94A3B8'}
                        />
                        <Text style={styles.radioOptionText}>{opt}</Text>
                      </TouchableOpacity>
                    ))}

                    {selectedCause === 'Khác' && (
                      <>
                        <Text style={styles.fieldLabel}>
                          NỘI DUNG NGUYÊN NHÂN KHÁC (BẮT BUỘC KHÔNG DẤU) *
                        </Text>
                        <TextInput
                          style={[
                            styles.textInputField,
                            hasVietnameseDiacritics(otherCauseText) && {
                              borderColor: '#EF4444',
                              backgroundColor: '#FEF2F2',
                            },
                          ]}
                          placeholder="Nhap nguyen nhan khong dau..."
                          placeholderTextColor="#94A3B8"
                          value={otherCauseText}
                          onChangeText={setOtherCauseText}
                        />
                        {hasVietnameseDiacritics(otherCauseText) && (
                          <View style={styles.diacriticWarningBox}>
                            <Ionicons
                              name="alert-circle"
                              size={16}
                              color="#DC2626"
                              style={{ marginRight: 6 }}
                            />
                            <Text style={styles.diacriticWarningText}>
                              Phát hiện ký tự có dấu! Vui lòng xóa dấu tiếng Việt (ví dụ: "mat ket noi", "load cham").
                            </Text>
                          </View>
                        )}
                      </>
                    )}
                  </>
                )}

                {/* Lựa chọn Nguyên nhân cho THU HỒI PORT & CẤP PORT */}
                {activeTab === 'RECALL_PORT' && (
                  <>
                    <Text style={styles.fieldLabel}>CHỌN NGUYÊN NHÂN 1 *</Text>
                    {(recallSearchBy === 'TAP_DIEM'
                      ? CONFIG.CAP_PORT_CAUSE_OPTIONS
                      : CONFIG.RECALL_PORT_CAUSE_OPTIONS
                    ).map((opt) => (
                      <TouchableOpacity
                        key={opt}
                        style={[
                          styles.radioOption,
                          selectedCause === opt && styles.radioOptionSelected,
                        ]}
                        onPress={() => setSelectedCause(opt)}
                      >
                        <Ionicons
                          name={
                            selectedCause === opt
                              ? 'radio-button-on'
                              : 'radio-button-off'
                          }
                          size={20}
                          color={selectedCause === opt ? '#0072FF' : '#94A3B8'}
                        />
                        <Text style={styles.radioOptionText}>{opt}</Text>
                      </TouchableOpacity>
                    ))}

                    {selectedCause === 'Khác' && (
                      <>
                        <Text style={styles.fieldLabel}>
                          NỘI DUNG NGUYÊN NHÂN KHÁC (ĐIỀN RÕ) *
                        </Text>
                        <TextInput
                          style={styles.textInputField}
                          placeholder={
                            recallSearchBy === 'TAP_DIEM'
                              ? 'Điền rõ lý do cấp port...'
                              : 'Điền rõ lý do thu hồi port...'
                          }
                          placeholderTextColor="#94A3B8"
                          maxLength={200}
                          value={otherCauseText}
                          onChangeText={setOtherCauseText}
                        />
                      </>
                    )}
                  </>
                )}

                {/* Lựa chọn cho OSP (Dành riêng cho Admin) */}
                {activeTab === 'OSP' && (
                  <>
                    <Text style={styles.fieldLabel}>THAO TÁC OSP (ADMIN) *</Text>
                    <View style={styles.segmentRow}>
                      {(['Điều chuyển OSP', 'Khởi tạo OSP', 'Hủy OSP'] as const).map((t) => (
                        <TouchableOpacity
                          key={t}
                          style={[
                            styles.segmentBtn,
                            ospActionType === t && styles.segmentBtnActive,
                          ]}
                          onPress={() => setOspActionType(t)}
                        >
                          <Text
                            style={[
                              styles.segmentBtnText,
                              ospActionType === t && styles.segmentBtnTextActive,
                            ]}
                          >
                            {t}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={styles.fieldLabel}>GHI CHÚ / THÔNG TIN BỔ SUNG</Text>
                    <TextInput
                      style={styles.textInputField}
                      placeholder="Nhập thông tin tủ, splitter hoặc lưu ý OSP..."
                      placeholderTextColor="#94A3B8"
                      value={otherCauseText}
                      onChangeText={setOtherCauseText}
                    />
                  </>
                )}

                {/* Giao diện TRA CỨU 360 */}
                {activeTab === 'SEARCH_360' && (
                  <>
                    <Text style={styles.fieldLabel}>LOẠI TRA CỨU *</Text>
                    <View style={styles.segmentRow}>
                      {(['Hợp đồng', 'TSTC'] as const).map((t) => (
                        <TouchableOpacity
                          key={t}
                          style={[
                            styles.segmentBtn,
                            search360Type === t && styles.segmentBtnActive,
                          ]}
                          onPress={() => {
                            setSearch360Type(t);
                            setSearch360Result(null);
                          }}
                        >
                          <Text
                            style={[
                              styles.segmentBtnText,
                              search360Type === t && styles.segmentBtnTextActive,
                            ]}
                          >
                            {t}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.88}
                      disabled={searching360}
                      onPress={handleSearch360}
                      style={[styles.submitTaskBtn, { marginTop: 14 }]}
                    >
                      <LinearGradient
                        colors={['#0D9488', '#0F766E', '#115E59']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.submitTaskGradient}
                      >
                        {searching360 ? (
                          <ActivityIndicator color="#FFFFFF" />
                        ) : (
                          <>
                            <Ionicons name="search" size={19} color="#FFF" />
                            <Text style={styles.submitTaskBtnText}>Tra cứu thông tin 360</Text>
                          </>
                        )}
                      </LinearGradient>
                    </TouchableOpacity>

                    {search360Result && (
                      <View style={styles.searchResultBox}>
                        <View style={styles.searchResultHeader}>
                          <Ionicons name="information-circle" size={20} color="#0F766E" />
                          <Text style={styles.searchResultTitle}>
                            Kết quả tra cứu {search360Result.type}: {search360Result.code}
                          </Text>
                        </View>
                        <View style={styles.searchResultRow}>
                          <Text style={styles.searchResultLabel}>Trạng thái: </Text>
                          <Text style={styles.searchResultValueSuccess}>{search360Result.status}</Text>
                        </View>
                        <View style={styles.searchResultRow}>
                          <Text style={styles.searchResultLabel}>Hạ tầng / Port: </Text>
                          <Text style={styles.searchResultValue}>{search360Result.port}</Text>
                        </View>
                        <View style={styles.searchResultRow}>
                          <Text style={styles.searchResultLabel}>Khách hàng / Vị trí: </Text>
                          <Text style={styles.searchResultValue}>{search360Result.customer}</Text>
                        </View>
                        <View style={styles.searchResultRow}>
                          <Text style={styles.searchResultLabel}>Thời gian tra cứu: </Text>
                          <Text style={styles.searchResultValue}>{search360Result.time}</Text>
                        </View>
                      </View>
                    )}
                  </>
                )}

                {/* Nút Gửi Yêu Cầu (Ẩn đối với màn hình tra cứu 360) */}
                {activeTab !== 'SEARCH_360' && (
                  <TouchableOpacity
                    activeOpacity={0.88}
                    disabled={submitting}
                    onPress={handleSubmitTask}
                    style={styles.submitTaskBtn}
                  >
                    <LinearGradient
                      colors={['#00C6FF', '#0072FF', '#6C3CE9']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.submitTaskGradient}
                    >
                      {submitting ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <>
                          <Ionicons name="paper-plane-outline" size={19} color="#FFF" />
                          <Text style={styles.submitTaskBtnText}>Gửi yêu cầu xử lý</Text>
                        </>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                )}
              </View>
            )}
            </View>
          </ScrollView>
        </>
      )}

      {mainTab === 1 && (
        <ScrollView
          style={styles.bodyScroll}
          contentContainerStyle={[
            styles.bodyContent,
            isCompactMobile && styles.bodyContentCompact,
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.pageInner}>
            <TaskAssignmentView
              token={token}
              profile={profile}
              onTasksChanged={(cnt) => setAssignedActiveCount(cnt)}
            />
          </View>
        </ScrollView>
      )}

      {mainTab === 2 && (
        <ScrollView
          style={styles.bodyScroll}
          contentContainerStyle={[
            styles.bodyContent,
            isCompactMobile && styles.bodyContentCompact,
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.pageInner}>
          {/* Banner thông báo kết quả gửi yêu cầu thành công */}
          {successBanner && (
            <View style={styles.successBannerCard}>
              <View style={styles.successBannerIconWrap}>
                <Ionicons name="checkmark-circle" size={24} color="#16A34A" />
              </View>
              <View style={styles.successBannerContent}>
                <Text style={styles.successBannerTitle}>Đã gửi yêu cầu thành công!</Text>
                <Text style={styles.successBannerText}>
                  {successBanner.task} • SHD: {successBanner.shd} (#{successBanner.id})
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setSuccessBanner(null)}
                style={styles.successBannerClose}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={18} color="#15803D" />
              </TouchableOpacity>
            </View>
          )}

          {/* Lịch sử yêu cầu đã gửi (tự động cập nhật trực tiếp từ Sheet) */}
          <View style={styles.historyHeaderRow}>
            <Text style={styles.sectionTitle}>
              YÊU CẦU ĐÃ GỬI ({filteredAndSortedHistory.length})
            </Text>
            <View style={styles.historyHeaderActions}>
              <TouchableOpacity
                style={styles.refreshHistoryBtn}
                onPress={() => reloadAllStatuses(true)}
                disabled={isRefreshingStatus}
                activeOpacity={0.7}
              >
                {isRefreshingStatus ? (
                  <ActivityIndicator size="small" color="#0072FF" />
                ) : (
                  <Ionicons name="refresh" size={14} color="#0072FF" />
                )}
                <Text style={styles.refreshHistoryBtnText}>
                  {isRefreshingStatus ? 'Đang kiểm tra...' : 'Làm mới'}
                </Text>
              </TouchableOpacity>

              {history.length > 0 && (
                <TouchableOpacity
                  style={styles.clearHistoryBtn}
                  onPress={() => setShowClearModal(true)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="trash-outline" size={14} color="#EF4444" />
                  <Text style={styles.clearHistoryBtnText}>Xóa tất cả</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Thanh tìm kiếm yêu cầu */}
          <View style={styles.searchBarBox}>
            <Ionicons name="search" size={17} color="#64748B" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Tìm theo SHD, Mã #ID, Tác vụ, Trạng thái..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={(text) => {
                setSearchQuery(text);
                setCurrentPage(1);
              }}
              autoCapitalize="characters"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                style={styles.clearSearchBtn}
              >
                <Ionicons name="close-circle" size={18} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>

          {/* Thanh bộ lọc ngày */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterScrollView}
            contentContainerStyle={styles.filterScrollContent}
          >
            <TouchableOpacity
              style={[
                styles.filterChip,
                dateFilter === 'all' && styles.filterChipActive,
              ]}
              onPress={() => {
                setDateFilter('all');
                setCurrentPage(1);
              }}
            >
              <Text
                style={[
                  styles.filterChipText,
                  dateFilter === 'all' && styles.filterChipTextActive,
                ]}
              >
                Tất cả ({history.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterChip,
                dateFilter === 'today' && styles.filterChipActive,
              ]}
              onPress={() => {
                setDateFilter('today');
                setCurrentPage(1);
              }}
            >
              <Ionicons
                name="today-outline"
                size={13}
                color={dateFilter === 'today' ? '#FFFFFF' : '#475569'}
              />
              <Text
                style={[
                  styles.filterChipText,
                  dateFilter === 'today' && styles.filterChipTextActive,
                ]}
              >
                Hôm nay
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterChip,
                dateFilter === 'yesterday' && styles.filterChipActive,
              ]}
              onPress={() => {
                setDateFilter('yesterday');
                setCurrentPage(1);
              }}
            >
              <Ionicons
                name="calendar-outline"
                size={13}
                color={dateFilter === 'yesterday' ? '#FFFFFF' : '#475569'}
              />
              <Text
                style={[
                  styles.filterChipText,
                  dateFilter === 'yesterday' && styles.filterChipTextActive,
                ]}
              >
                Hôm qua
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterChip,
                dateFilter === 'week' && styles.filterChipActive,
              ]}
              onPress={() => {
                setDateFilter('week');
                setCurrentPage(1);
              }}
            >
              <Ionicons
                name="time-outline"
                size={13}
                color={dateFilter === 'week' ? '#FFFFFF' : '#475569'}
              />
              <Text
                style={[
                  styles.filterChipText,
                  dateFilter === 'week' && styles.filterChipTextActive,
                ]}
              >
                7 ngày qua
              </Text>
            </TouchableOpacity>
          </ScrollView>

          {paginatedHistory.length === 0 ? (
            <View style={styles.emptyHistoryBox}>
              <Ionicons name="search-outline" size={32} color="#94A3B8" />
              <Text style={styles.emptyHistoryTitle}>
                {searchQuery || dateFilter !== 'all'
                  ? 'Không tìm thấy yêu cầu phù hợp'
                  : 'Chưa có yêu cầu nào'}
              </Text>
              <Text style={styles.emptyHistoryText}>
                {searchQuery || dateFilter !== 'all'
                  ? 'Hãy thử thay đổi từ khóa tìm kiếm hoặc chọn bộ lọc ngày khác.'
                  : 'Các yêu cầu nghiệp vụ bạn gửi sẽ được lưu và cập nhật tiến độ tự động tại đây.'}
              </Text>
              {(searchQuery || dateFilter !== 'all') && (
                <TouchableOpacity
                  style={styles.resetFilterBtn}
                  onPress={() => {
                    setSearchQuery('');
                    setDateFilter('all');
                    setCurrentPage(1);
                  }}
                >
                  <Text style={styles.resetFilterBtnText}>Đặt lại bộ lọc</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <>
              {paginatedHistory.map((item, idx) => {
                const badge = getStatusBadgeConfig(item);
                return (
                  <View key={`${item.id}_${idx}`} style={styles.historyCard}>
                    {/* Hàng 1: Tên tác vụ + SHD trên cột trái, Badge trạng thái gọn gàng trên cột phải */}
                    <View style={styles.historyCardHeader}>
                      <View style={styles.historyCardTitleCol}>
                        <Text style={styles.historyTaskTitle} numberOfLines={2}>
                          {item.taskName} • #{item.id}
                        </Text>
                        <Text style={styles.historyShdBadge}>SHD: {item.shd}</Text>
                      </View>
                      <TouchableOpacity
                        style={[
                          styles.historyStatusBadge,
                          {
                            backgroundColor: badge.bg,
                            borderColor: badge.border,
                          },
                        ]}
                        onPress={() => reloadAllStatuses(true)}
                        activeOpacity={0.7}
                      >
                        <Ionicons name={badge.icon} size={13} color={badge.text} />
                        <Text
                          style={[
                            styles.historyStatusText,
                            { color: badge.text },
                          ]}
                          numberOfLines={1}
                        >
                          {badge.label}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {/* Hàng 2: Thời gian gửi và nút xóa nhanh thẻ */}
                    <View style={styles.historyMetaRow}>
                      <Text style={styles.historyTimeText}>
                        🕒 Gửi lúc: {item.createdAt}
                        {item.updatedAt ? ` • Cập nhật: ${item.updatedAt}` : ''}
                      </Text>
                      <TouchableOpacity
                        style={styles.cardTrashBtn}
                        onPress={() => setItemToDelete({ id: item.id, shd: item.shd })}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="trash-outline" size={15} color="#94A3B8" />
                      </TouchableOpacity>
                    </View>

                    {/* Hàng 3: Hộp thông báo chi tiết (nếu có thông báo lỗi / giải thích) - Chiếm 100% bề ngang, không bao giờ bị bóp chữ */}
                    {Boolean(badge.detail) && (
                      <View
                        style={[
                          styles.historyAlertBox,
                          {
                            backgroundColor: badge.bg,
                            borderColor: badge.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name={badge.icon}
                          size={16}
                          color={badge.text}
                          style={{ marginTop: 2 }}
                        />
                        <Text style={[styles.historyAlertText, { color: badge.text }]}>
                          {badge.detail}
                        </Text>
                      </View>
                    )}

                    {/* Hàng 4: Ghi chú phản hồi từ Sheet */}
                    {Boolean(item.note) && item.note !== badge.detail && (
                      <View style={styles.historyNoteBox}>
                        <Ionicons
                          name="information-circle-outline"
                          size={15}
                          color="#0284C7"
                          style={{ marginTop: 1 }}
                        />
                        <Text style={styles.historyNoteText}>
                          {item.note}
                        </Text>
                      </View>
                    )}

                    {/* Hàng 5: Nút Xóa thẻ riêng đối với các thẻ bị lỗi hoặc chưa vào Sheet */}
                    {badge.isFail && (
                      <View style={styles.failActionRow}>
                        <TouchableOpacity
                          style={styles.deleteCardActionBtn}
                          onPress={() => handleDeleteSingleItem(item.id)}
                          activeOpacity={0.8}
                        >
                          <Ionicons name="trash-outline" size={14} color="#DC2626" />
                          <Text style={styles.deleteCardActionText}>Xóa thẻ này</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              })}

              {/* Thanh điều khiển phân trang */}
              {totalPages > 1 && (
                <View style={styles.paginationRow}>
                  <TouchableOpacity
                    style={[
                      styles.pageNavBtn,
                      validCurrentPage === 1 && styles.pageNavBtnDisabled,
                    ]}
                    onPress={() => {
                      if (validCurrentPage > 1) {
                        setCurrentPage(validCurrentPage - 1);
                      }
                    }}
                    disabled={validCurrentPage === 1}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name="chevron-back"
                      size={16}
                      color={validCurrentPage === 1 ? '#94A3B8' : '#0072FF'}
                    />
                    <Text
                      style={[
                        styles.pageNavBtnText,
                        validCurrentPage === 1 && styles.pageNavBtnTextDisabled,
                      ]}
                    >
                      Trước
                    </Text>
                  </TouchableOpacity>

                  <View style={styles.pageCenterBox}>
                    <Text style={styles.pageIndicatorText}>
                      Trang <Text style={styles.pageIndicatorBold}>{validCurrentPage}</Text> / {totalPages}
                    </Text>
                    <Text style={styles.pageTotalItemsText}>
                      ({filteredAndSortedHistory.length} kết quả • Mới nhất trang 1)
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={[
                      styles.pageNavBtn,
                      validCurrentPage === totalPages && styles.pageNavBtnDisabled,
                    ]}
                    onPress={() => {
                      if (validCurrentPage < totalPages) {
                        setCurrentPage(validCurrentPage + 1);
                      }
                    }}
                    disabled={validCurrentPage === totalPages}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.pageNavBtnText,
                        validCurrentPage === totalPages && styles.pageNavBtnTextDisabled,
                      ]}
                    >
                      Sau
                    </Text>
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={validCurrentPage === totalPages ? '#94A3B8' : '#0072FF'}
                    />
                  </TouchableOpacity>
                </View>
              )}
            </>
          )}
          </View>
        </ScrollView>
      )}

      {mainTab === 3 && (
        <ScrollView
          style={styles.bodyScroll}
          contentContainerStyle={[
            styles.bodyContent,
            isCompactMobile && styles.bodyContentCompact,
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.pageInner}>
            <ScheduleView profile={profile} />
          </View>
        </ScrollView>
      )}

      {mainTab === 4 && (
        <UserProfileView
          token={token}
          profile={profile}
          onLogout={onLogout}
          onChangePassword={() => {
            setShowChangePassModal(true);
          }}
        />
      )}

      {/* ===== Thanh Tab dưới (Material Design — lọc theo phân quyền Chức danh) ===== */}
      {(() => {
        const navKeyToTab: Record<string, number> = {
          work: 0,
          assigned: 1,
          requests: 2,
          schedule: 3,
          user: 4,
        };
        const visibleRoutes: Array<{
          key: string;
          title: string;
          focusedIcon: string;
          unfocusedIcon: string;
          badge?: number;
        }> = [
          { key: 'work', title: 'Công việc', focusedIcon: 'briefcase', unfocusedIcon: 'briefcase-outline' },
        ];
        if (cardAccess.canSeeAssignWork) {
          visibleRoutes.push({
            key: 'assigned',
            title: 'Nhận việc',
            focusedIcon: 'clipboard-check',
            unfocusedIcon: 'clipboard-check-outline',
            badge: assignedActiveCount || undefined,
          });
        }
        if (cardAccess.canSeeRequests) {
          visibleRoutes.push({
            key: 'requests',
            title: 'Yêu cầu',
            focusedIcon: 'clipboard-text-clock',
            unfocusedIcon: 'clipboard-text-clock-outline',
            badge: history.filter((h) => h.pending).length || undefined,
          });
        }
        if (cardAccess.canSeeSchedule) {
          visibleRoutes.push({
            key: 'schedule',
            title: 'Lịch trực',
            focusedIcon: 'calendar-month',
            unfocusedIcon: 'calendar-month-outline',
          });
        }
        visibleRoutes.push({
          key: 'user',
          title: 'User',
          focusedIcon: 'account-circle',
          unfocusedIcon: 'account-circle-outline',
        });

        const activeNavIdx = Math.max(
          0,
          visibleRoutes.findIndex((r) => navKeyToTab[r.key] === mainTab)
        );

        return (
          <BottomNavigation.Bar
            compact={winWidth < 480}
            navigationState={{
              index: activeNavIdx,
              routes: visibleRoutes,
            }}
            renderIcon={({ route, focused, color }) => {
              const iconSize = isCompactMobile ? 20 : 22;
              if (route.key === 'work') {
                return <Briefcase size={iconSize} color={color} strokeWidth={focused ? 2.5 : 2} />;
              } else if (route.key === 'assigned') {
                return <ClipboardCheck size={iconSize} color={color} strokeWidth={focused ? 2.5 : 2} />;
              } else if (route.key === 'requests') {
                return <FileCheck size={iconSize} color={color} strokeWidth={focused ? 2.5 : 2} />;
              } else if (route.key === 'schedule') {
                return <Calendar size={iconSize} color={color} strokeWidth={focused ? 2.5 : 2} />;
              } else if (route.key === 'user') {
                return <User size={iconSize} color={color} strokeWidth={focused ? 2.5 : 2} />;
              }
              return <Briefcase size={iconSize} color={color} strokeWidth={2} />;
            }}
            onTabPress={({ route }) => {
              const idx = navKeyToTab[route.key] ?? 0;
              if (idx === 0 && mainTab === 0) setActiveTab('HOME');
              setMainTab(idx);
              if (idx === 1 && cardAccess.canSeeAssignWork) void refreshAssignmentsAndNotifs(false);
              if (idx === 2 && cardAccess.canSeeRequests) reloadAllStatuses(true);
            }}
            activeColor="#0072FF"
            inactiveColor="#64748B"
            style={{
              backgroundColor: '#FFFFFF',
              borderTopWidth: 1,
              borderTopColor: '#E2E8F0',
              flexShrink: 0,
            }}
          />
        );
      })()}

      {/* Modal Trung tâm Thông báo (Giao / Nhận Việc) */}
      <Modal
        visible={showNotifModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowNotifModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Bell size={20} color="#0072FF" />
                <Text style={styles.modalTitle}>
                  Thông báo ({unreadNotifCount} mới)
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {unreadNotifCount > 0 && (
                  <TouchableOpacity
                    style={styles.notifReadAllBtn}
                    onPress={() => void handleMarkAllNotificationsRead()}
                  >
                    <CheckCheck size={14} color="#0066FF" />
                    <Text style={styles.notifReadAllText}>Đọc hết</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={() => setShowNotifModal(false)}>
                  <Ionicons name="close" size={24} color="#0F172A" />
                </TouchableOpacity>
              </View>
            </View>

            {loadingNotifs && notifications.length === 0 ? (
              <View style={{ padding: 28, alignItems: 'center' }}>
                <ActivityIndicator size="small" color="#0072FF" />
                <Text style={{ marginTop: 8, fontSize: 13, color: '#64748B' }}>
                  Đang tải thông báo...
                </Text>
              </View>
            ) : notifications.length === 0 ? (
              <View style={{ padding: 28, alignItems: 'center', gap: 6 }}>
                <Bell size={32} color="#CBD5E1" />
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#475569' }}>
                  Chưa có thông báo nào
                </Text>
                <Text style={{ fontSize: 12, color: '#94A3B8', textAlign: 'center' }}>
                  Thông báo khi có việc mới hoặc cập nhật xử lý sẽ hiển thị tại đây.
                </Text>
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 400 }} showsVerticalScrollIndicator={false}>
                {notifications.map((n, i) => (
                  <TouchableOpacity
                    key={n.id || `${n.maViec}_${i}`}
                    style={[
                      styles.notifItemRow,
                      !n.daDoc && styles.notifItemUnread,
                    ]}
                    activeOpacity={0.78}
                    onPress={() => void handleTapNotification(n)}
                  >
                    <View style={styles.notifItemTop}>
                      <Text
                        style={[
                          styles.notifItemTag,
                          n.loai === 'DA_XU_LY'
                            ? styles.notifTagDone
                            : n.loai === 'CHUA_XU_LY_XONG'
                            ? styles.notifTagIncomplete
                            : n.loai === 'DA_NHAN'
                            ? styles.notifTagAccepted
                            : styles.notifTagNew,
                        ]}
                      >
                        {n.loai === 'DA_XU_LY'
                          ? 'Đã xử lý'
                          : n.loai === 'CHUA_XU_LY_XONG'
                          ? 'Chưa xong'
                          : n.loai === 'DA_NHAN'
                          ? 'Đã nhận'
                          : 'Việc mới'}
                      </Text>
                      <Text style={styles.notifItemTime}>{n.thoiGian}</Text>
                    </View>
                    <Text style={styles.notifItemTitle}>{n.tieuDe}</Text>
                    <Text style={styles.notifItemBody}>{n.noiDung}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Modal tìm chọn Nhân viên cho Phân Công Tay */}
      <Modal visible={showStaffModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Chọn Nhân viên đến</Text>
              <TouchableOpacity onPress={() => setShowStaffModal(false)}>
                <Ionicons name="close" size={24} color="#0F172A" />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.modalSearchInput}
              placeholder="Tìm theo mã Inside, Block hoặc Đối tác..."
              placeholderTextColor="#94A3B8"
              value={staffSearch}
              onChangeText={setStaffSearch}
            />
            <ScrollView style={{ maxHeight: 360 }}>
              {filteredStaff.map((st, idx) => (
                <TouchableOpacity
                  key={`${st.name}_${idx}`}
                  style={styles.staffItemRow}
                  onPress={() => {
                    setSelectedStaff(st);
                    setShowStaffModal(false);
                  }}
                >
                  <Text style={styles.staffItemName}>{st.name}</Text>
                  <Text style={styles.staffItemSub}>
                    {st.partner} • {st.block}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal tìm kiếm & chọn nhanh Tập Điểm cho Thu Hồi Port */}
      <Modal visible={showTapDiemModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Network size={20} color="#0072FF" />
                <Text style={styles.modalTitle}>Chọn Tập Điểm</Text>
              </View>
              <TouchableOpacity onPress={() => setShowTapDiemModal(false)}>
                <Ionicons name="close" size={24} color="#0F172A" />
              </TouchableOpacity>
            </View>
            <View style={styles.tapDiemSearchRow}>
              <Ionicons name="search" size={17} color="#64748B" style={{ marginRight: 6 }} />
              <TextInput
                style={styles.tapDiemSearchInput}
                placeholder="Tìm nhanh mã Tập Điểm (VD: BDGP017)..."
                placeholderTextColor="#94A3B8"
                autoCapitalize="characters"
                autoCorrect={false}
                value={tapDiemSearch}
                onChangeText={setTapDiemSearch}
              />
              {Boolean(tapDiemSearch) && (
                <TouchableOpacity onPress={() => setTapDiemSearch('')}>
                  <Ionicons name="close-circle" size={18} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>
            {loadingTapDiem && tapDiemList.length === 0 ? (
              <View style={{ padding: 25, alignItems: 'center' }}>
                <ActivityIndicator size="small" color="#0072FF" />
                <Text style={{ marginTop: 8, fontSize: 13, color: '#64748B' }}>
                  Đang tải danh sách Tập Điểm từ Sheet...
                </Text>
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
                {(() => {
                  const q = tapDiemSearch.trim().toUpperCase();
                  const filtered = tapDiemList
                    .filter((td) => (q ? td.toUpperCase().includes(q) : true))
                    .slice(0, 50);
                  const hasExact = q ? tapDiemList.some((td) => td.toUpperCase() === q) : true;
                  return (
                    <>
                      {Boolean(q) && !hasExact && (
                        <TouchableOpacity
                          style={[styles.tapDiemItemRow, { backgroundColor: '#EFF6FF' }]}
                          onPress={() => {
                            setSelectedTapDiem(q);
                            setShowTapDiemModal(false);
                          }}
                        >
                          <Text style={[styles.tapDiemItemText, { color: '#0066FF', fontWeight: '700' }]}>
                            Dùng mã Tập Điểm: {q}
                          </Text>
                          <Ionicons name="add-circle" size={18} color="#0066FF" />
                        </TouchableOpacity>
                      )}
                      {filtered.map((td) => (
                        <TouchableOpacity
                          key={td}
                          style={[
                            styles.tapDiemItemRow,
                            selectedTapDiem === td && styles.tapDiemItemRowActive,
                          ]}
                          onPress={() => {
                            setSelectedTapDiem(td);
                            setShowTapDiemModal(false);
                          }}
                        >
                          <Text
                            style={[
                              styles.tapDiemItemText,
                              selectedTapDiem === td && styles.tapDiemItemTextActive,
                            ]}
                          >
                            {td}
                          </Text>
                          {selectedTapDiem === td && (
                            <Ionicons name="checkmark-circle" size={18} color="#0072FF" />
                          )}
                        </TouchableOpacity>
                      ))}
                    </>
                  );
                })()}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Pop-up Hướng dẫn sử dụng cho từng Card trên HomeScreen */}
      <CardGuideModal
        visible={Boolean(guideCardId && activeCardGuide)}
        guide={activeCardGuide}
        iconBg={activeGuideCard?.iconBg}
        icon={activeGuideCard?.icon}
        onClose={() => setGuideCardId(null)}
        onOpenCard={
          activeGuideCard && activeGuideCard.id !== 'SOS'
            ? () => {
                const target = activeGuideCard;
                setGuideCardId(null);
                target.onPress();
              }
            : undefined
        }
      />

      {/* Hộp thoại Đổi mật khẩu đơn giản (nhập mật khẩu cũ, mã hóa SHA-256) */}
      <ChangePasswordModal
        visible={showChangePassModal}
        email={profile.email}
        onClose={() => setShowChangePassModal(false)}
        onSuccess={(msg) => {
          Alert.alert('Thành công', msg);
        }}
      />

      {/* Modal xác nhận Xóa toàn bộ lịch sử */}
      <Modal
        visible={showClearModal}
        animationType="fade"
        transparent
        onRequestClose={() => setShowClearModal(false)}
      >
        <View style={styles.modalOverlayCenter}>
          <View style={styles.confirmDialogCard}>
            <View style={styles.confirmIconCircle}>
              <Ionicons name="trash" size={28} color="#EF4444" />
            </View>
            <Text style={styles.confirmDialogTitle}>Xóa toàn bộ lịch sử?</Text>
            <Text style={styles.confirmDialogMessage}>
              Tất cả {history.length} yêu cầu hiển thị trên máy này sẽ được xóa khỏi bộ nhớ thiết bị.{'\n\n'}
              Dữ liệu đã gửi thành công lên Google Sheet vẫn được bảo toàn đầy đủ.
            </Text>
            <View style={styles.confirmActionRow}>
              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={() => setShowClearModal(false)}
                activeOpacity={0.7}
              >
                <Text style={styles.confirmCancelBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmDeleteBtn}
                onPress={handleClearAllHistory}
                activeOpacity={0.8}
              >
                <Text style={styles.confirmDeleteBtnText}>Xóa tất cả</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal xác nhận Xóa 1 thẻ yêu cầu */}
      <Modal
        visible={Boolean(itemToDelete)}
        animationType="fade"
        transparent
        onRequestClose={() => setItemToDelete(null)}
      >
        <View style={styles.modalOverlayCenter}>
          <View style={styles.confirmDialogCard}>
            <View style={[styles.confirmIconCircle, { backgroundColor: '#FEE2E2' }]}>
              <Ionicons name="trash-outline" size={26} color="#DC2626" />
            </View>
            <Text style={styles.confirmDialogTitle}>Xóa thẻ yêu cầu này?</Text>
            <Text style={styles.confirmDialogMessage}>
              Bạn có chắc chắn muốn xóa yêu cầu #{itemToDelete?.id} (SHD: {itemToDelete?.shd}) khỏi danh sách hiển thị trên máy không?
            </Text>
            <View style={styles.confirmActionRow}>
              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={() => setItemToDelete(null)}
                activeOpacity={0.7}
              >
                <Text style={styles.confirmCancelBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmDeleteBtn}
                onPress={() => {
                  if (itemToDelete) {
                    handleDeleteSingleItem(itemToDelete.id);
                  }
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.confirmDeleteBtnText}>Xóa thẻ</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    width: '100%',
  },
  container: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#F4F7FE',
  },
  headerGradient: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    flexShrink: 0,
  },
  headerGradientCompact: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  headerGradientMobileHome: {
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 7,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  headerInner: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  headerTopRowCompact: {
    marginBottom: 8,
  },
  headerTopRowMobileHome: {
    marginBottom: 5,
  },
  headerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerBrandInlineMobile: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  miniLogoBadge: {
    width: 40,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniLogoBadgeCompact: {
    width: 34,
    height: 28,
    borderRadius: 8,
  },
  miniLogoBadgeMobileHome: {
    width: 24,
    height: 20,
    borderRadius: 6,
    padding: 2,
  },
  miniLogoImg: {
    width: '100%',
    height: '100%',
  },
  headerAppTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  headerAppTitleMobileHome: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  headerAppSub: {
    color: '#38BDF8',
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  headerAppSubMobileHome: {
    color: '#7DD3FC',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  notifBellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBellBtnMobileHome: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  notifBellBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  notifBellBadgeMobileHome: {
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    top: -2,
    right: -2,
    borderWidth: 1,
  },
  notifBellBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
  },
  changePassBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(56, 189, 248, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.45)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    gap: 4,
  },
  changePassBtnText: {
    color: '#E0F2FE',
    fontSize: 12,
    fontWeight: '700',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(244, 63, 94, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.45)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    gap: 4,
  },
  logoutBtnText: {
    color: '#FFE4E6',
    fontSize: 12.5,
    fontWeight: '700',
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 14,
    padding: 10,
  },
  profileCardCompact: {
    padding: 8,
    borderRadius: 12,
  },
  profileCardMobileHome: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 11,
  },
  profileAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#00C6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  profileAvatarImg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#00C6FF',
    backgroundColor: '#1E293B',
    marginRight: 10,
  },
  profileAvatarCompact: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginRight: 8,
  },
  profileAvatarMobileHome: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 8,
  },
  profileAvatarText: {
    color: '#070F26',
    fontSize: 20,
    fontWeight: '900',
  },
  profileInfo: {
    flex: 1,
    minWidth: 0,
  },
  nameRoleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  nameRoleRowMobileHome: {
    flexWrap: 'nowrap',
    gap: 5,
  },
  profileName: {
    color: '#E0F2FE',
    fontSize: 15,
    fontWeight: '600',
  },
  profileNameMobileHome: {
    fontSize: 12.5,
    flexShrink: 1,
  },
  profileNameBold: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  roleBadge: {
    backgroundColor: '#00C6FF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  roleBadgeMobileHome: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    flexShrink: 0,
  },
  roleBadgeAdmin: {
    backgroundColor: '#F59E0B',
  },
  roleBadgeText: {
    color: '#070F26',
    fontSize: 10.5,
    fontWeight: '800',
  },
  roleBadgeTextMobileHome: {
    fontSize: 9.5,
  },
  roleBadgeTextAdmin: {
    color: '#FFFFFF',
  },
  headerMetaBox: {
    marginTop: 5,
    gap: 3,
  },
  headerMetaRowMobileHome: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  headerMetaTextMobileHome: {
    color: '#BAE6FD',
    fontSize: 10.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  headerTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  headerTimeText: {
    color: '#E0F2FE',
    fontSize: 12,
    fontWeight: '600',
  },
  headerWeatherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginTop: 2,
    borderWidth: 0.5,
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  headerWeatherText: {
    color: '#BAE6FD',
    fontSize: 11.5,
    fontWeight: '700',
  },
  profileMeta: {
    color: '#E0F2FE',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  profileMetaSub: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 1,
  },
  bodyScroll: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    width: '100%',
  },
  bodyContent: {
    padding: 16,
    paddingBottom: 108,
  },
  bodyContentCompact: {
    padding: 12,
    paddingBottom: 102,
  },
  bodyContentMobileHome: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 16,
  },
  pageInner: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    minWidth: 0,
  },
  assignQuickStripMobile: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 11,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    marginBottom: 7,
    gap: 8,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  assignQuickIconBoxMobile: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: '#0066FF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  assignQuickInlineTextMobile: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
  },
  assignQuickTitleMobile: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  assignQuickSubMobile: {
    fontSize: 11,
    fontWeight: '500',
    color: '#475569',
  },
  assignQuickBadgeMobile: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  assignQuickBadgeTextMobile: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '900',
  },
  assignQuickBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    marginBottom: 14,
    gap: 10,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  assignQuickIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#0066FF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  assignQuickTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  assignQuickSub: {
    fontSize: 11.5,
    color: '#475569',
    marginTop: 1,
  },
  assignQuickBadge: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  assignQuickBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  notifReadAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 4,
  },
  notifReadAllText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0066FF',
  },
  notifItemRow: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
  },
  notifItemUnread: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  notifItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
    gap: 8,
  },
  notifItemTag: {
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  notifTagNew: {
    backgroundColor: '#FEF3C7',
    color: '#B45309',
  },
  notifTagAccepted: {
    backgroundColor: '#DBEAFE',
    color: '#1D4ED8',
  },
  notifTagIncomplete: {
    backgroundColor: '#FFE4E6',
    color: '#BE123C',
  },
  notifTagDone: {
    backgroundColor: '#D1FAE5',
    color: '#047857',
  },
  notifItemTime: {
    fontSize: 11,
    color: '#64748B',
  },
  notifItemTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  notifItemBody: {
    fontSize: 12.5,
    color: '#475569',
    marginTop: 2,
    lineHeight: 17,
  },
  sectionTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.7,
    marginBottom: 10,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  taskCard: {
    width: '48.2%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    minHeight: 104,
    justifyContent: 'flex-start',
    position: 'relative',
  },
  taskCardCompact: {
    width: '48.4%',
    padding: 12,
    borderRadius: 14,
    minHeight: 96,
  },
  taskCardWide: {
    width: '32%',
  },
  adminCardBadge: {
    position: 'absolute',
    top: 40,
    right: 8,
    backgroundColor: '#F59E0B',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  adminCardBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  compactAdminBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: '#F59E0B',
    borderRadius: 5,
    paddingHorizontal: 4,
    paddingVertical: 1,
    zIndex: 2,
  },
  compactAdminBadgeText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
  },
  compactDevBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: '#FEF3C7',
    borderWidth: 0.8,
    borderColor: '#FCD34D',
    borderRadius: 5,
    paddingHorizontal: 4,
    paddingVertical: 1,
    zIndex: 2,
  },
  compactDevBadgeText: {
    color: '#B45309',
    fontSize: 8,
    fontWeight: '800',
  },
  taskIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  taskCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  taskCardDesc: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
  },
  searchResultBox: {
    marginTop: 18,
    padding: 14,
    backgroundColor: '#F0FDFA',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  searchResultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#CCFBF1',
  },
  searchResultTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F766E',
  },
  searchResultRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  searchResultLabel: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '600',
    minWidth: 120,
  },
  searchResultValue: {
    fontSize: 13,
    color: '#0F172A',
    flex: 1,
  },
  searchResultValueSuccess: {
    fontSize: 13,
    color: '#16A34A',
    fontWeight: '700',
    flex: 1,
  },
  webPortalBanner: {
    marginTop: 16,
    borderRadius: 18,
    overflow: 'hidden',
    elevation: 4,
  },
  webPortalGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  webPortalLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  webPortalTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  webPortalSub: {
    color: '#E0F2FE',
    fontSize: 11.5,
    marginTop: 2,
  },
  historyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  historyHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refreshHistoryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 5,
  },
  refreshHistoryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0072FF',
  },
  clearHistoryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 4,
  },
  clearHistoryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#EF4444',
  },
  emptyHistoryBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
    marginTop: 10,
  },
  emptyHistoryTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#334155',
    marginTop: 4,
  },
  emptyHistoryText: {
    color: '#64748B',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  // Banner thông báo kết quả gửi thành công
  successBannerCard: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  successBannerIconWrap: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successBannerContent: {
    flex: 1,
  },
  successBannerTitle: {
    color: '#065F46',
    fontSize: 13.5,
    fontWeight: '700',
  },
  successBannerText: {
    color: '#047857',
    fontSize: 12,
    marginTop: 2,
  },
  successBannerClose: {
    padding: 4,
  },
  // Card yêu cầu đã gửi (được bố trí theo khối cột dọc, không bị co ép chữ ngang)
  historyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  historyCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  historyCardTitleCol: {
    flex: 1,
    marginRight: 6,
  },
  historyTaskTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 19,
  },
  historyShdBadge: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0072FF',
    marginTop: 3,
  },
  historyStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    maxWidth: 150,
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 9,
  },
  historyStatusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  historyMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  historyTimeText: {
    fontSize: 11.5,
    color: '#94A3B8',
    flex: 1,
  },
  cardTrashBtn: {
    padding: 4,
    marginLeft: 8,
  },
  historyAlertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 8,
    gap: 7,
  },
  historyAlertText: {
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
    flex: 1,
  },
  historyNoteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F0F9FF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 6,
    gap: 6,
  },
  historyNoteText: {
    fontSize: 12,
    color: '#0369A1',
    lineHeight: 17,
    flex: 1,
  },
  failActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
    paddingTop: 6,
  },
  deleteCardActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 5,
  },
  deleteCardActionText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '700',
  },
  // Thanh tìm kiếm
  searchBarBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 10,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#0F172A',
    fontWeight: '600',
    height: '100%',
  },
  clearSearchBtn: {
    padding: 4,
  },
  // Bộ lọc ngày
  filterScrollView: {
    marginBottom: 14,
    maxHeight: 38,
  },
  filterScrollContent: {
    gap: 8,
    alignItems: 'center',
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 5,
  },
  filterChipActive: {
    backgroundColor: '#0072FF',
    borderColor: '#0072FF',
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  resetFilterBtn: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    marginTop: 10,
  },
  resetFilterBtnText: {
    color: '#0072FF',
    fontSize: 13,
    fontWeight: '700',
  },
  // Phân trang
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
    marginBottom: 20,
  },
  pageNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    gap: 4,
  },
  pageNavBtnDisabled: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
    opacity: 0.6,
  },
  pageNavBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0072FF',
  },
  pageNavBtnTextDisabled: {
    color: '#94A3B8',
  },
  pageCenterBox: {
    alignItems: 'center',
  },
  pageIndicatorText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '600',
  },
  pageIndicatorBold: {
    color: '#0072FF',
    fontWeight: '800',
  },
  pageTotalItemsText: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  taskFormCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  backToGridBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
  },
  backToGridText: {
    color: '#0072FF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  formHeaderTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 18,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
    marginTop: 12,
    marginBottom: 8,
  },
  textInputField: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 15,
    color: '#0F172A',
    fontWeight: '600',
  },
  readonlyBox: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    justifyContent: 'center',
  },
  readonlyText: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '600',
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    gap: 10,
  },
  radioOptionSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: '#0072FF',
  },
  radioOptionText: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '500',
    flex: 1,
  },
  imageActionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  imagePickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    paddingVertical: 12,
    gap: 8,
  },
  imagePickBtnText: {
    color: '#0072FF',
    fontSize: 14,
    fontWeight: '700',
  },
  previewImageContainer: {
    marginTop: 12,
    borderRadius: 14,
    overflow: 'hidden',
    height: 180,
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  removeImgBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 10,
  },
  segmentBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  segmentBtnActive: {
    backgroundColor: '#0072FF',
    borderColor: '#0072FF',
  },
  segmentBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#475569',
  },
  segmentBtnTextActive: {
    color: '#FFFFFF',
  },
  staffPickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    gap: 10,
  },
  staffPickerTriggerText: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
  },
  autoFilledBox: {
    backgroundColor: '#F0F9FF',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    gap: 4,
  },
  autoFilledText: {
    fontSize: 13,
    color: '#0369A1',
    fontWeight: '600',
  },
  targetSheetHintBox: {
    backgroundColor: '#F0F9FF',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 8,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#BAE6FD',
  },
  targetSheetHintText: {
    fontSize: 13,
    color: '#0369A1',
  },
  targetSheetHintBold: {
    fontWeight: '700',
    color: '#0284C7',
  },
  diacriticWarningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  diacriticWarningText: {
    fontSize: 12,
    color: '#DC2626',
    flex: 1,
    fontWeight: '500',
  },
  // Nút 3 mục yêu cầu Tối Ưu Kênh Truyền (đồng đều chiều cao, không lệch dòng)
  optimizeSegmentRow: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 8,
  },
  optimizeSegmentBtn: {
    flex: 1,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  optimizeSegmentBtnActive: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  optimizeSegmentBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    textAlign: 'center',
  },
  optimizeSegmentBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },

  // Phương thức Tra Cứu Thu Hồi Port
  recallModeRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  recallModeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
    gap: 8,
  },
  recallModeBtnActive: {
    borderColor: '#0072FF',
    backgroundColor: '#EFF6FF',
  },
  recallModeBtnText: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '600',
  },
  recallModeBtnTextActive: {
    color: '#0072FF',
    fontWeight: '700',
  },

  // Chọn Tập Điểm & Port
  tapDiemTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    gap: 10,
    marginBottom: 8,
  },
  tapDiemTriggerText: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
  },
  portGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
    marginBottom: 8,
  },
  portBtn: {
    width: '10.5%',
    minWidth: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  portBtnActive: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  portBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  portBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },

  // Modal Tập Điểm
  tapDiemSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tapDiemSearchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
  },
  tapDiemItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  tapDiemItemRowActive: {
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
  },
  tapDiemItemText: {
    fontSize: 14,
    color: '#1E293B',
    fontWeight: '600',
  },
  tapDiemItemTextActive: {
    color: '#0072FF',
    fontWeight: '800',
  },
  devBadge: {
    position: 'absolute',
    top: 38,
    right: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    zIndex: 2,
  },
  devBadgeText: {
    color: '#B45309',
    fontSize: 9.5,
    fontWeight: '800',
  },
  festiveBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  festiveBadgeText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  submitTaskBtn: {
    marginTop: 22,
    borderRadius: 14,
    overflow: 'hidden',
  },
  submitTaskGradient: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitTaskBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
  },
  webviewHeader: {
    height: 52,
    backgroundColor: '#070F26',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  backHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  backHeaderText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  webviewHeaderTitle: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSearchInput: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 12,
  },
  staffItemRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  staffItemName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  staffItemSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  modalOverlayCenter: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  confirmDialogCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
  confirmIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  confirmDialogTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 8,
    textAlign: 'center',
  },
  confirmDialogMessage: {
    fontSize: 13.5,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  confirmActionRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  confirmCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  confirmCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  confirmDeleteBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDeleteBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
    flexWrap: 'wrap',
  },
  sectionHeaderRowMobileHome: {
    flexWrap: 'nowrap',
    marginBottom: 6,
    gap: 6,
  },
  sectionTitleMobileHome: {
    fontSize: 10.5,
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  sectionHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  sortCardsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  sortCardsBtnMobileHome: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 3,
  },
  sortCardsBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0066FF',
  },
  editOrderBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10,
  },
  editOrderBannerMobileHome: {
    flexWrap: 'nowrap',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
    marginBottom: 6,
    gap: 6,
  },
  editOrderBannerText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#1E3A8A',
    flexShrink: 1,
  },
  editOrderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resetOrderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  resetOrderBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  doneOrderBtn: {
    backgroundColor: '#0066FF',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  doneOrderBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  titleRolePill: {
    backgroundColor: '#E0F2FE',
    borderColor: '#BAE6FD',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: 190,
  },
  titleRolePillMobileHome: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    maxWidth: 118,
  },
  titleRolePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0369A1',
  },
  titleRolePillTextMobileHome: {
    fontSize: 9.5,
  },
  emptyPermissionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    alignItems: 'center',
    marginTop: 6,
  },
  emptyPermissionIconBox: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyPermissionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  emptyPermissionDesc: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
    textAlign: 'center',
  },
  billTagRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
  },
  billTagBtn: {
    flex: 1,
    minWidth: 130,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 10,
  },
  billTagBtnClearActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  billTagBtnReissueActive: {
    backgroundColor: '#0284C7',
    borderColor: '#0284C7',
  },
  billTagText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
  },
  billTagTextActive: {
    color: '#FFFFFF',
  },
  billInfoBanner: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  billInfoBannerBlue: {
    backgroundColor: '#F0F9FF',
    borderColor: '#BAE6FD',
  },
  billInfoBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: '#065F46',
  },
  // Giao diện Hoàn Tất TKM/XMTT
  tkmTaskRow: {
    flexDirection: 'row',
    gap: 10,
  },
  tkmTaskBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  tkmTaskBtnTkmActive: {
    backgroundColor: '#0072FF',
    borderColor: '#0072FF',
  },
  tkmTaskBtnXmttActive: {
    backgroundColor: '#7C3AED',
    borderColor: '#7C3AED',
  },
  tkmTaskBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
    flexShrink: 1,
  },
  tkmTaskBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  xmttPhotoCard: {
    marginTop: 14,
    padding: 13,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  xmttPhotoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  xmttPhotoIndexBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#0072FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  xmttPhotoIndexText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  xmttPhotoLabel: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  xmttPhotoSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  xmttPhotoDoneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  xmttPhotoDoneText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  xmttLocationSection: {
    marginTop: 14,
  },
  xmttLocationHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  xmttLockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  xmttLockPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
  },
  xmttLocationBox: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 12,
    opacity: 0.9,
  },
  xmttLocationBoxError: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    opacity: 1,
  },
  xmttLocationValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  xmttLocationMutedText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
    flex: 1,
  },
  xmttLocationCoordsText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#334155',
  },
  xmttRetryGpsIconBtn: {
    padding: 4,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
  },
  xmttLocationErrorCol: {
    gap: 8,
  },
  xmttLocationErrorText: {
    flex: 1,
    fontSize: 12.5,
    color: '#B91C1C',
    fontWeight: '600',
    lineHeight: 17,
  },
  xmttRetryGpsBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  xmttRetryGpsBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#7C3AED',
  },
});
