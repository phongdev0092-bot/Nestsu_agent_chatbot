import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  AlertTriangle,
  Layers,
  List,
  Minus,
  Plus,
  RotateCcw,
  Table,
  Wallet,
  Wrench,
} from 'lucide-react-native';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  Inbox,
  RefreshCw,
  Search,
  Send,
  User,
  Users,
  X,
} from './AppIcon';
import { Alert } from '../utils/alert';
import {
  EmployeeProfile,
  fetchActiveInsideStaffList,
} from '../services/sheetAuthService';
import {
  buildDefaultFilters,
  buildDeploySupportCsv,
  buildIsoDate,
  calculateDeploySupportAmount,
  clampDeploySupportQty,
  computeDeploySupportStats,
  DEPLOY_SUPPORT_DEFAULT_TYPES,
  DEPLOY_SUPPORT_PRESETS,
  DEPLOY_SUPPORT_QTY_FIELDS,
  DeploySupportFilters,
  DeploySupportPreset,
  DeploySupportQtyField,
  DeploySupportRow,
  DeploySupportStaffOption,
  fetchDeploySupportData,
  filterDeploySupportRows,
  foldVietnamese,
  formatCount,
  formatIsoToDisplay,
  formatVnd,
  getPresetDateRange,
  getQtyUnitPriceHint,
  getTodayIsoVn,
  getTypeBasePriceHint,
  getVisibleDeploySupportQtyFields,
  getVnDateParts,
  groupRowsByMonth,
  isValidIsoDate,
  mergeActiveStaffOptions,
  normalizeAccountKey,
  normalizeInsideDisplay,
  normalizeTextKey,
  submitDeploySupportEntry,
} from '../services/deploySupportService';

interface DeploySupportViewProps {
  token: string;
  profile: EmployeeProfile;
  onBack: () => void;
}

type ViewTab = 'form' | 'history';

const PAGE_STEP = 100;
const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/* ===================== Modal chọn ngày gọn nhẹ (Web & Mobile) ===================== */

interface CalendarPickerModalProps {
  visible: boolean;
  title: string;
  valueIso: string;
  onSelect: (iso: string) => void;
  onClear: () => void;
  onClose: () => void;
}

const CalendarPickerModal: React.FC<CalendarPickerModalProps> = ({
  visible,
  title,
  valueIso,
  onSelect,
  onClear,
  onClose,
}) => {
  const todayIso = useMemo(() => getTodayIsoVn(), [visible]);
  const [viewYear, setViewYear] = useState<number>(() => getVnDateParts().year);
  const [viewMonth, setViewMonth] = useState<number>(() => getVnDateParts().month);

  useEffect(() => {
    if (!visible) return;
    if (isValidIsoDate(valueIso)) {
      const [y, m] = valueIso.split('-').map(Number);
      setViewYear(y);
      setViewMonth(m);
    } else {
      const now = getVnDateParts();
      setViewYear(now.year);
      setViewMonth(now.month);
    }
  }, [visible, valueIso]);

  const calendarCells = useMemo(() => {
    const firstDow = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
    const leadingBlanks = (firstDow + 6) % 7;
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    const cells: Array<{ key: string; day: number | null; iso: string }> = [];

    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({ key: `b-${i}`, day: null, iso: '' });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = buildIsoDate(viewYear, viewMonth, d);
      cells.push({ key: iso, day: d, iso });
    }
    const rem = cells.length % 7;
    if (rem !== 0) {
      for (let i = 0; i < 7 - rem; i++) {
        cells.push({ key: `e-${i}`, day: null, iso: '' });
      }
    }
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const next = new Date(Date.UTC(viewYear, viewMonth - 1 + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth() + 1);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity
        style={styles.modalBackdropCenter}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.calendarCard}
          onPress={() => {}}
        >
          <View style={styles.calendarHeader}>
            <Text style={styles.calendarTitle}>{title}</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.modalCloseBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={18} color="#475569" strokeWidth={2.2} />
            </TouchableOpacity>
          </View>

          <View style={styles.calendarNavRow}>
            <TouchableOpacity
              style={styles.calendarNavBtn}
              onPress={() => shiftMonth(-1)}
              activeOpacity={0.75}
            >
              <ChevronLeft size={18} color="#0F172A" strokeWidth={2.2} />
            </TouchableOpacity>
            <Text style={styles.calendarMonthLabel}>
              Tháng {viewMonth} / {viewYear}
            </Text>
            <TouchableOpacity
              style={styles.calendarNavBtn}
              onPress={() => shiftMonth(1)}
              activeOpacity={0.75}
            >
              <ChevronRight size={18} color="#0F172A" strokeWidth={2.2} />
            </TouchableOpacity>
          </View>

          <View style={styles.calendarWeekRow}>
            {WEEKDAY_LABELS.map((w) => (
              <Text key={w} style={styles.calendarWeekText}>
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.calendarGrid}>
            {calendarCells.map((cell) => {
              if (!cell.day) {
                return <View key={cell.key} style={styles.calendarCellWrap} />;
              }
              const isSelected = cell.iso === valueIso;
              const isToday = cell.iso === todayIso;
              return (
                <View key={cell.key} style={styles.calendarCellWrap}>
                  <TouchableOpacity
                    style={[
                      styles.calendarDayBtn,
                      isToday && !isSelected && styles.calendarDayToday,
                      isSelected && styles.calendarDaySelected,
                    ]}
                    onPress={() => {
                      onSelect(cell.iso);
                      onClose();
                    }}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.calendarDayText,
                        isToday && !isSelected && styles.calendarDayTodayText,
                        isSelected && styles.calendarDaySelectedText,
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>

          <View style={styles.calendarFooter}>
            <TouchableOpacity
              style={styles.calendarFooterGhost}
              onPress={() => {
                onClear();
                onClose();
              }}
            >
              <Text style={styles.calendarFooterGhostText}>Xóa ngày</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.calendarFooterPrimary}
              onPress={() => {
                onSelect(todayIso);
                onClose();
              }}
            >
              <Text style={styles.calendarFooterPrimaryText}>Chọn hôm nay</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

/* ===================== Modal chọn Nhân sự (Inside Account) ===================== */

interface StaffPickerModalProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  options: DeploySupportStaffOption[];
  selectedInside: string;
  ownInside: string;
  allowAll?: boolean;
  allLabel?: string;
  loadingStaff?: boolean;
  isWide: boolean;
  onSelect: (inside: string) => void;
  onClose: () => void;
}

const StaffPickerModal: React.FC<StaffPickerModalProps> = ({
  visible,
  title,
  subtitle,
  options,
  selectedInside,
  ownInside,
  allowAll = false,
  allLabel = 'Tất cả nhân sự',
  loadingStaff = false,
  isWide,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState<string>('');

  useEffect(() => {
    if (visible) setQuery('');
  }, [visible]);

  const ownKey = normalizeAccountKey(ownInside);
  const selectedKey = normalizeAccountKey(selectedInside);

  const { ownItem, filtered } = useMemo(() => {
    const q = foldVietnamese(query);
    let pinned: DeploySupportStaffOption | null = null;
    const list: DeploySupportStaffOption[] = [];

    for (const opt of options) {
      const isOwn = Boolean(ownKey) && normalizeAccountKey(opt.inside) === ownKey;
      const hay = foldVietnamese(
        `${opt.inside} ${opt.name} ${opt.block} ${opt.partner}${isOwn ? ' cua toi ban' : ''}`
      );
      if (q && !hay.includes(q)) continue;
      if (isOwn) pinned = opt;
      else list.push(opt);
    }

    if (!pinned && ownInside) {
      const hay = foldVietnamese(`${ownInside} cua toi ban`);
      if (!q || hay.includes(q)) {
        pinned = { inside: ownInside, name: '', block: '', partner: '' };
      }
    }

    return { ownItem: pinned, filtered: list.slice(0, 120) };
  }, [options, query, ownKey, ownInside]);

  const renderStaffItem = (item: DeploySupportStaffOption, isPinned = false) => {
    const active = normalizeAccountKey(item.inside) === selectedKey;
    const meta = [item.name, item.block].filter(Boolean).join(' · ');
    return (
      <TouchableOpacity
        key={item.inside}
        style={[
          styles.sheetOption,
          isPinned && styles.sheetOptionPinned,
          active && styles.sheetOptionActive,
        ]}
        onPress={() => {
          onSelect(item.inside);
          onClose();
        }}
        activeOpacity={0.75}
      >
        <View style={styles.sheetOptionCol}>
          <View style={styles.sheetOptionTopRow}>
            <Text
              style={[
                styles.sheetOptionText,
                active && styles.sheetOptionTextActive,
              ]}
              numberOfLines={1}
            >
              {item.inside}
            </Text>
            {isPinned && (
              <View style={styles.ownBadge}>
                <Text style={styles.ownBadgeText}>Của bạn</Text>
              </View>
            )}
          </View>
          {Boolean(meta) && (
            <Text style={styles.sheetOptionMeta} numberOfLines={1}>
              {meta}
            </Text>
          )}
        </View>
        {active && <Check size={18} color="#0066FF" strokeWidth={2.6} />}
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isWide ? 'fade' : 'slide'}
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={isWide ? styles.modalBackdropCenter : styles.modalBackdropSheet}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={[styles.sheetCard, isWide && styles.sheetCardWide]}
          onPress={() => {}}
        >
          {!isWide && <View style={styles.sheetHandle} />}
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.sheetTitle}>{title}</Text>
              {Boolean(subtitle) && (
                <Text style={styles.sheetSub}>{subtitle}</Text>
              )}
            </View>
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={18} color="#475569" strokeWidth={2.2} />
            </TouchableOpacity>
          </View>

          <View style={styles.sheetSearchBox}>
            <Search size={16} color="#64748B" strokeWidth={2.1} />
            <TextInput
              style={styles.sheetSearchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Tìm Inside Account, họ tên hoặc Block..."
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {query.length > 0 && (
              <TouchableOpacity
                onPress={() => setQuery('')}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <X size={15} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>

          <ScrollView style={styles.sheetList} keyboardShouldPersistTaps="handled">
            {allowAll && !query.trim() && (
              <TouchableOpacity
                style={[
                  styles.sheetOption,
                  selectedKey === '' && styles.sheetOptionActive,
                ]}
                onPress={() => {
                  onSelect('');
                  onClose();
                }}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.sheetOptionText,
                    selectedKey === '' && styles.sheetOptionTextActive,
                  ]}
                >
                  {allLabel}
                </Text>
                {selectedKey === '' && (
                  <Check size={18} color="#0066FF" strokeWidth={2.6} />
                )}
              </TouchableOpacity>
            )}

            {ownItem && renderStaffItem(ownItem, true)}
            {filtered.map((opt) => renderStaffItem(opt, false))}

            {loadingStaff && !ownItem && filtered.length === 0 && (
              <View style={styles.sheetEmpty}>
                <ActivityIndicator size="small" color="#0066FF" />
                <Text style={styles.sheetEmptyText}>Đang tải danh sách nhân sự...</Text>
              </View>
            )}

            {!loadingStaff && !ownItem && filtered.length === 0 && (
              <View style={styles.sheetEmpty}>
                <Text style={styles.sheetEmptyText}>
                  Không tìm thấy nhân sự phù hợp.
                </Text>
              </View>
            )}
          </ScrollView>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

/* ===================== Modal chọn Loại giao dịch (bộ lọc) ===================== */

interface SimpleSelectModalProps {
  visible: boolean;
  title: string;
  allLabel: string;
  options: string[];
  selectedValue: string;
  isWide: boolean;
  onSelect: (val: string) => void;
  onClose: () => void;
}

const SimpleSelectModal: React.FC<SimpleSelectModalProps> = ({
  visible,
  title,
  allLabel,
  options,
  selectedValue,
  isWide,
  onSelect,
  onClose,
}) => {
  const selectedKey = normalizeTextKey(selectedValue);
  return (
    <Modal
      visible={visible}
      transparent
      animationType={isWide ? 'fade' : 'slide'}
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={isWide ? styles.modalBackdropCenter : styles.modalBackdropSheet}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={[styles.sheetCard, isWide && styles.sheetCardWide]}
          onPress={() => {}}
        >
          {!isWide && <View style={styles.sheetHandle} />}
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={18} color="#475569" strokeWidth={2.2} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.sheetList} keyboardShouldPersistTaps="handled">
            <TouchableOpacity
              style={[
                styles.sheetOption,
                selectedKey === '' && styles.sheetOptionActive,
              ]}
              onPress={() => {
                onSelect('');
                onClose();
              }}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.sheetOptionText,
                  selectedKey === '' && styles.sheetOptionTextActive,
                ]}
              >
                {allLabel}
              </Text>
              {selectedKey === '' && (
                <Check size={18} color="#0066FF" strokeWidth={2.6} />
              )}
            </TouchableOpacity>
            {options.map((opt) => {
              const active = normalizeTextKey(opt) === selectedKey;
              return (
                <TouchableOpacity
                  key={opt}
                  style={[styles.sheetOption, active && styles.sheetOptionActive]}
                  onPress={() => {
                    onSelect(opt);
                    onClose();
                  }}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.sheetOptionText,
                      active && styles.sheetOptionTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {opt}
                  </Text>
                  {active && <Check size={18} color="#0066FF" strokeWidth={2.6} />}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

/* ===================== Màn hình chính Hỗ trợ triển khai ===================== */

export const DeploySupportView: React.FC<DeploySupportViewProps> = ({
  token,
  profile,
  onBack,
}) => {
  const { width: winWidth } = useWindowDimensions();
  const isCompact = winWidth < 400;
  const isMedium = winWidth >= 640;
  const isDesktop = winWidth >= 960;

  const scrollRef = useRef<ScrollView | null>(null);
  const ownInside = normalizeInsideDisplay(profile.inside || '');

  // Mặc định mở thẳng Form nhập liệu cho người đi hỗ trợ
  const [activeTab, setActiveTab] = useState<ViewTab>('form');

  // Dữ liệu nền từ Sheet & danh sách nhân sự active
  const [allRows, setAllRows] = useState<DeploySupportRow[]>([]);
  const [serverActiveStaff, setServerActiveStaff] = useState<DeploySupportStaffOption[]>([]);
  const [csvActiveStaff, setCsvActiveStaff] = useState<DeploySupportStaffOption[]>([]);
  const [sheetStaffList, setSheetStaffList] = useState<string[]>([]);
  const [sheetHelperList, setSheetHelperList] = useState<string[]>([]);
  const [typeList, setTypeList] = useState<string[]>([...DEPLOY_SUPPORT_DEFAULT_TYPES]);
  const [updatedAt, setUpdatedAt] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingStaff, setLoadingStaff] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // State Form Ghi nhận hỗ trợ
  const [soHopDong, setSoHopDong] = useState<string>('');
  const [loaiGiaoDich, setLoaiGiaoDich] = useState<string>('');
  const [nhanSuDong, setNhanSuDong] = useState<string>('');
  const [nhanSuHoTro, setNhanSuHoTro] = useState<string>(ownInside);
  const [qty, setQty] = useState<Record<DeploySupportQtyField, number>>({
    ap: 0,
    box: 0,
    nobox: 0,
    cam: 0,
  });
  const [fieldErrors, setFieldErrors] = useState<{
    soHopDong?: string;
    loaiGiaoDich?: string;
    nhanSuDong?: string;
    nhanSuHoTro?: string;
  }>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [successInfo, setSuccessInfo] = useState<{
    row: DeploySupportRow;
    thanhTien: number;
    notice: string;
  } | null>(null);

  // State Tab Lịch sử & Tổng tiền
  const [filters, setFilters] = useState<DeploySupportFilters>(() =>
    buildDefaultFilters(ownInside)
  );
  const [groupByMonth, setGroupByMonth] = useState<boolean>(false);
  const [desktopViewMode, setDesktopViewMode] = useState<'table' | 'cards'>('table');
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_STEP);

  // Modals
  const [staffModalTarget, setStaffModalTarget] = useState<
    'formDong' | 'formHoTro' | 'filterHelper' | 'filterDong' | null
  >(null);
  const [showTypeFilterModal, setShowTypeFilterModal] = useState<boolean>(false);
  const [datePickerTarget, setDatePickerTarget] = useState<'from' | 'to' | null>(null);

  useEffect(() => {
    let alive = true;
    setLoadingStaff(true);
    fetchActiveInsideStaffList()
      .then((list) => {
        if (alive) setCsvActiveStaff(list);
      })
      .finally(() => {
        if (alive) setLoadingStaff(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const loadData = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg('');

      try {
        const res = await fetchDeploySupportData({
          email: profile.email,
          token,
          forceRefresh,
        });

        if (!res.ok) {
          setErrorMsg(
            res.msg || 'Không thể tải dữ liệu Hỗ trợ triển khai. Vui lòng thử lại.'
          );
          return;
        }

        setAllRows(res.rows);
        setSheetStaffList(res.staffList);
        setSheetHelperList(res.helperList);
        setServerActiveStaff(res.activeStaff);
        if (res.typeList.length > 0) setTypeList(res.typeList);
        setUpdatedAt(res.updatedAt || '');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [profile.email, token]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    setVisibleLimit(PAGE_STEP);
  }, [filters, groupByMonth]);

  // Danh sách nhân sự active (dùng cho ô chọn Nhân sự Đóng / Hỗ trợ trên form)
  const activeStaffOptions = useMemo(() => {
    const ownFallback = ownInside
      ? [
          {
            inside: ownInside,
            name: String(profile.name || '').trim(),
            block: String(profile.block || '').trim(),
            partner: String(profile.partner || '').trim(),
          },
        ]
      : [];
    return mergeActiveStaffOptions(
      serverActiveStaff,
      [...csvActiveStaff, ...ownFallback],
      []
    );
  }, [serverActiveStaff, csvActiveStaff, ownInside, profile.name, profile.block, profile.partner]);

  // Danh sách nhân sự cho bộ lọc lịch sử (gộp thêm tài khoản đã từng xuất hiện trên Sheet)
  const historyStaffOptions = useMemo(
    () =>
      mergeActiveStaffOptions(activeStaffOptions, [], [
        ...sheetStaffList,
        ...sheetHelperList,
      ]),
    [activeStaffOptions, sheetStaffList, sheetHelperList]
  );

  const staffLookup = useMemo(() => {
    const map = new Map<string, DeploySupportStaffOption>();
    for (const s of historyStaffOptions) {
      map.set(normalizeAccountKey(s.inside), s);
    }
    return map;
  }, [historyStaffOptions]);

  const formatStaffMeta = useCallback(
    (inside: string): string => {
      const item = staffLookup.get(normalizeAccountKey(inside));
      if (!item) return '';
      return [item.name, item.block].filter(Boolean).join(' · ');
    },
    [staffLookup]
  );

  // Tính Thành Tiền & danh sách trường thiết bị hiển thị cho Form
  const visibleQtyFields = useMemo(
    () => getVisibleDeploySupportQtyFields(loaiGiaoDich),
    [loaiGiaoDich]
  );

  const calc = useMemo(
    () =>
      calculateDeploySupportAmount(
        loaiGiaoDich,
        qty.ap,
        qty.box,
        qty.nobox,
        qty.cam
      ),
    [loaiGiaoDich, qty]
  );

  const handleSelectType = (nextType: string) => {
    setLoaiGiaoDich(nextType);
    setFieldErrors((prev) => ({ ...prev, loaiGiaoDich: undefined }));
    const vis = new Set(getVisibleDeploySupportQtyFields(nextType));
    setQty((prev) => ({
      ap: vis.has('ap') ? prev.ap : 0,
      box: vis.has('box') ? prev.box : 0,
      nobox: vis.has('nobox') ? prev.nobox : 0,
      cam: vis.has('cam') ? prev.cam : 0,
    }));
  };

  const handleSetQty = (field: DeploySupportQtyField, nextVal: number | string) => {
    const clean = clampDeploySupportQty(
      typeof nextVal === 'string' ? nextVal.replace(/[^\d]/g, '') : nextVal
    );
    setQty((prev) => ({ ...prev, [field]: clean }));
  };

  const resetForm = () => {
    setSoHopDong('');
    setLoaiGiaoDich('');
    setNhanSuDong('');
    setNhanSuHoTro(ownInside);
    setQty({ ap: 0, box: 0, nobox: 0, cam: 0 });
    setFieldErrors({});
    setSuccessInfo(null);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const handleSubmit = async () => {
    if (submitting) return;
    const cleanShd = soHopDong.replace(/\s+/g, '').trim().toUpperCase();
    const errs: typeof fieldErrors = {};
    if (!cleanShd || cleanShd.length < 3) {
      errs.soHopDong = 'Vui lòng nhập Số Hợp Đồng.';
    } else if (/^[=+\-@\t\r]/.test(cleanShd)) {
      errs.soHopDong = 'Số Hợp Đồng không được bắt đầu bằng ký tự đặc biệt.';
    }
    if (!loaiGiaoDich) {
      errs.loaiGiaoDich = 'Vui lòng chọn Loại Giao Dịch.';
    }
    if (!nhanSuDong) {
      errs.nhanSuDong = 'Vui lòng chọn Nhân Sự Đóng (Inside Account).';
    }
    if (!nhanSuHoTro) {
      errs.nhanSuHoTro = 'Vui lòng chọn Nhân Sự Hỗ Trợ (Inside Account).';
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitDeploySupportEntry({
        email: profile.email,
        token,
        soHopDong: cleanShd,
        loaiGiaoDich,
        nhanSuDong,
        nhanSuHoTro,
        soLuongAp: qty.ap,
        soLuongBox: qty.box,
        soLuongNoBox: qty.nobox,
        soLuongCamera: qty.cam,
      });

      if (!res.ok) {
        Alert.alert('Không thể lưu giao dịch', res.msg);
        return;
      }

      const todayIso = getTodayIsoVn();
      const savedRow: DeploySupportRow = res.row || {
        soHopDong: cleanShd,
        loaiGiaoDich: calc.loai,
        nhanSuDong,
        nhanSuHoTro,
        soLuongAp: calc.ap,
        soLuongBox: calc.box,
        soLuongNoBox: calc.nobox,
        soLuongCamera: calc.cam,
        thanhTien: res.thanhTien,
        ngayCapNhat: formatIsoToDisplay(todayIso),
        ngayCapNhatIso: todayIso,
        ngayCapNhatTs: Date.now(),
      };

      setAllRows((prev) => [savedRow, ...prev]);
      setSuccessInfo({
        row: savedRow,
        thanhTien: res.thanhTien,
        notice: res.notice,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Thống kê nhanh hôm nay của người đang đăng nhập (dùng cho badge & banner trên tab Form)
  const myTodayStats = useMemo(() => {
    const todayIso = getTodayIsoVn();
    const mine = filterDeploySupportRows(allRows, {
      preset: 'today',
      fromIso: todayIso,
      toIso: todayIso,
      helper: ownInside,
      staff: '',
      type: '',
      search: '',
    });
    return computeDeploySupportStats(mine);
  }, [allRows, ownInside]);

  // Dữ liệu lọc cho Tab Lịch sử & Tổng tiền
  const filteredRows = useMemo(
    () => filterDeploySupportRows(allRows, filters),
    [allRows, filters]
  );
  const stats = useMemo(
    () => computeDeploySupportStats(filteredRows),
    [filteredRows]
  );
  const visibleRows = useMemo(
    () => filteredRows.slice(0, visibleLimit),
    [filteredRows, visibleLimit]
  );
  const monthGroups = useMemo(
    () => (groupByMonth ? groupRowsByMonth(filteredRows) : []),
    [groupByMonth, filteredRows]
  );
  const visibleMonthGroups = useMemo(() => {
    if (!groupByMonth) return [];
    let remaining = visibleLimit;
    const out: typeof monthGroups = [];
    for (const grp of monthGroups) {
      if (remaining <= 0) break;
      const slice = grp.rows.slice(0, remaining);
      remaining -= slice.length;
      out.push({ ...grp, rows: slice });
    }
    return out;
  }, [groupByMonth, monthGroups, visibleLimit]);

  const remainingCount = Math.max(0, filteredRows.length - visibleLimit);
  const useTableLayout = isDesktop && desktopViewMode === 'table';

  const applyPreset = (preset: Exclude<DeploySupportPreset, 'custom'>) => {
    const { fromIso, toIso } = getPresetDateRange(preset);
    setFilters((prev) => ({ ...prev, preset, fromIso, toIso }));
  };

  const handleSelectDate = (target: 'from' | 'to', iso: string) => {
    setFilters((prev) => {
      let nextFrom = target === 'from' ? iso : prev.fromIso;
      let nextTo = target === 'to' ? iso : prev.toIso;
      if (nextFrom && nextTo && nextFrom > nextTo) {
        if (target === 'from') nextTo = nextFrom;
        else nextFrom = nextTo;
      }
      return {
        ...prev,
        preset: nextFrom || nextTo ? 'custom' : 'all',
        fromIso: nextFrom,
        toIso: nextTo,
      };
    });
  };

  const handleClearDate = (target: 'from' | 'to') => {
    setFilters((prev) => {
      const nextFrom = target === 'from' ? '' : prev.fromIso;
      const nextTo = target === 'to' ? '' : prev.toIso;
      return {
        ...prev,
        preset: nextFrom || nextTo ? 'custom' : 'all',
        fromIso: nextFrom,
        toIso: nextTo,
      };
    });
  };

  const handleExportCsv = async () => {
    if (filteredRows.length === 0) {
      Alert.alert('Chưa có dữ liệu', 'Không có bản ghi nào phù hợp với bộ lọc để xuất.');
      return;
    }
    const csv = buildDeploySupportCsv(filteredRows);
    const filename = `ho_tro_trien_khai_${getTodayIsoVn()}.csv`;

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      try {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      } catch {
        Alert.alert('Lỗi xuất file', 'Không thể tạo tệp CSV trên trình duyệt này.');
        return;
      }
    }

    try {
      await Share.share({ title: filename, message: csv });
    } catch {
      Alert.alert('Lỗi xuất file', 'Không thể chia sẻ dữ liệu CSV.');
    }
  };

  const activeTimeLabel = useMemo(() => {
    const found = DEPLOY_SUPPORT_PRESETS.find((p) => p.key === filters.preset);
    if (found && filters.preset !== 'today') return found.label;
    if (filters.preset === 'today') {
      return `Hôm nay (${formatIsoToDisplay(filters.fromIso)})`;
    }
    if (filters.fromIso || filters.toIso) {
      return `${formatIsoToDisplay(filters.fromIso) || '...'} → ${
        formatIsoToDisplay(filters.toIso) || '...'
      }`;
    }
    return 'Toàn bộ';
  }, [filters.preset, filters.fromIso, filters.toIso]);

  const isOwnHelperInForm =
    Boolean(ownInside) &&
    normalizeAccountKey(nhanSuHoTro) === normalizeAccountKey(ownInside);
  const isOwnHelperInFilter =
    Boolean(ownInside) &&
    normalizeAccountKey(filters.helper) === normalizeAccountKey(ownInside);

  const summaryParts = useMemo(() => {
    const parts = [
      `Hiển thị ${formatCount(filteredRows.length)} / ${formatCount(allRows.length)} GD`,
      activeTimeLabel,
      filters.helper ? `Hỗ trợ: ${filters.helper}` : 'Hỗ trợ: Tất cả',
    ];
    if (filters.staff) parts.push(`Đóng: ${filters.staff}`);
    if (filters.type) parts.push(`Loại: ${filters.type}`);
    if (filters.search.trim()) parts.push(`Tìm: "${filters.search.trim()}"`);
    return parts.join(' · ');
  }, [
    filteredRows.length,
    allRows.length,
    activeTimeLabel,
    filters.helper,
    filters.staff,
    filters.type,
    filters.search,
  ]);

  const staffModalConfig = useMemo(() => {
    switch (staffModalTarget) {
      case 'formDong':
        return {
          title: 'Chọn Nhân Sự Đóng',
          subtitle: 'Danh sách Inside Account nhân sự đang hoạt động',
          options: activeStaffOptions,
          selected: nhanSuDong,
          allowAll: false,
          allLabel: '',
          onSelect: (val: string) => {
            setNhanSuDong(val);
            setFieldErrors((prev) => ({ ...prev, nhanSuDong: undefined }));
          },
        };
      case 'formHoTro':
        return {
          title: 'Chọn Nhân Sự Hỗ Trợ',
          subtitle: 'Mặc định là Inside Account của tài khoản đang đăng nhập',
          options: activeStaffOptions,
          selected: nhanSuHoTro,
          allowAll: false,
          allLabel: '',
          onSelect: (val: string) => {
            setNhanSuHoTro(val);
            setFieldErrors((prev) => ({ ...prev, nhanSuHoTro: undefined }));
          },
        };
      case 'filterHelper':
        return {
          title: 'Lọc theo Nhân Sự Hỗ Trợ',
          subtitle: 'Chọn người đi hỗ trợ để xem tổng tiền tạm tính',
          options: historyStaffOptions,
          selected: filters.helper,
          allowAll: true,
          allLabel: 'Tất cả Nhân sự Hỗ trợ',
          onSelect: (val: string) =>
            setFilters((prev) => ({ ...prev, helper: val })),
        };
      case 'filterDong':
        return {
          title: 'Lọc theo Account Đóng',
          subtitle: 'Chọn nhân sự đóng hợp đồng',
          options: historyStaffOptions,
          selected: filters.staff,
          allowAll: true,
          allLabel: 'Tất cả Account Đóng',
          onSelect: (val: string) =>
            setFilters((prev) => ({ ...prev, staff: val })),
        };
      default:
        return null;
    }
  }, [
    staffModalTarget,
    activeStaffOptions,
    historyStaffOptions,
    nhanSuDong,
    nhanSuHoTro,
    filters.helper,
    filters.staff,
  ]);

  const renderTransactionCard = (row: DeploySupportRow, key: string) => (
    <View key={key} style={styles.txCard}>
      <View style={styles.txTopRow}>
        <View style={styles.txContractWrap}>
          <FileText size={15} color="#0066FF" strokeWidth={2.2} />
          <Text style={styles.txContractText} numberOfLines={1} selectable>
            {row.soHopDong}
          </Text>
        </View>
        <Text style={styles.txMoneyText} numberOfLines={1}>
          {formatVnd(row.thanhTien)}
        </Text>
      </View>

      <View style={styles.txBadgeRow}>
        <View style={styles.txTypePill}>
          <Text style={styles.txTypeText} numberOfLines={1}>
            {row.loaiGiaoDich || 'Chưa phân loại'}
          </Text>
        </View>
        <View style={styles.txDateWrap}>
          <Calendar size={12} color="#64748B" strokeWidth={2.1} />
          <Text style={styles.txDateText}>{row.ngayCapNhat || 'Chưa rõ ngày'}</Text>
        </View>
      </View>

      <View style={styles.txPeopleRow}>
        <View style={[styles.txPersonBox, styles.txPersonBoxPrimary]}>
          <Text style={styles.txPersonLabel}>Nhân sự Đóng</Text>
          <Text style={styles.txPersonValuePrimary} numberOfLines={1}>
            {row.nhanSuDong || '—'}
          </Text>
        </View>
        <View style={[styles.txPersonBox, styles.txPersonBoxSupport]}>
          <Text style={styles.txPersonLabel}>Nhân sự Hỗ trợ</Text>
          <Text style={styles.txPersonValueSupport} numberOfLines={1}>
            {row.nhanSuHoTro || '—'}
          </Text>
        </View>
      </View>

      <View style={styles.txEquipRow}>
        {[
          { label: 'AP', val: row.soLuongAp, bg: '#EFF6FF', fg: '#1D4ED8' },
          { label: 'Box', val: row.soLuongBox, bg: '#F5F3FF', fg: '#6D28D9' },
          { label: 'NoBox', val: row.soLuongNoBox, bg: '#ECFEFF', fg: '#0E7490' },
          { label: 'Cam', val: row.soLuongCamera, bg: '#FFFBEB', fg: '#B45309' },
        ].map((eq) => {
          const active = eq.val > 0;
          return (
            <View
              key={eq.label}
              style={[
                styles.txEquipPill,
                active && { backgroundColor: eq.bg, borderColor: 'transparent' },
              ]}
            >
              <Text style={[styles.txEquipLabel, active && { color: eq.fg }]}>
                {eq.label}
              </Text>
              <Text style={[styles.txEquipVal, active && { color: eq.fg }]}>
                {eq.val}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );

  const renderTableRow = (row: DeploySupportRow, key: string, idx: number) => (
    <View key={key} style={[styles.tblRow, idx % 2 === 1 && styles.tblRowAlt]}>
      <Text style={[styles.tblCell, styles.colShd, styles.tblBold]} numberOfLines={1} selectable>
        {row.soHopDong}
      </Text>
      <Text style={[styles.tblCell, styles.colType]} numberOfLines={1}>
        {row.loaiGiaoDich || '—'}
      </Text>
      <Text style={[styles.tblCell, styles.colStaff, styles.tblPrimary]} numberOfLines={1}>
        {row.nhanSuDong || '—'}
      </Text>
      <Text style={[styles.tblCell, styles.colStaff]} numberOfLines={1}>
        {row.nhanSuHoTro || '—'}
      </Text>
      <Text style={[styles.tblCell, styles.colQty, styles.tblNum]}>{row.soLuongAp}</Text>
      <Text style={[styles.tblCell, styles.colQty, styles.tblNum]}>{row.soLuongBox}</Text>
      <Text style={[styles.tblCell, styles.colQty, styles.tblNum]}>{row.soLuongNoBox}</Text>
      <Text style={[styles.tblCell, styles.colQty, styles.tblNum]}>{row.soLuongCamera}</Text>
      <Text style={[styles.tblCell, styles.colMoney, styles.tblMoney]} numberOfLines={1}>
        {formatVnd(row.thanhTien)}
      </Text>
      <Text style={[styles.tblCell, styles.colDate]} numberOfLines={1}>
        {row.ngayCapNhat || '—'}
      </Text>
    </View>
  );

  const renderTableHeader = () => (
    <View style={styles.tblHeaderRow}>
      <Text style={[styles.tblHeadCell, styles.colShd]}>Số Hợp Đồng</Text>
      <Text style={[styles.tblHeadCell, styles.colType]}>Loại Giao Dịch</Text>
      <Text style={[styles.tblHeadCell, styles.colStaff]}>Nhân Sự Đóng</Text>
      <Text style={[styles.tblHeadCell, styles.colStaff]}>Nhân Sự Hỗ Trợ</Text>
      <Text style={[styles.tblHeadCell, styles.colQty, styles.tblNum]}>SL Ap</Text>
      <Text style={[styles.tblHeadCell, styles.colQty, styles.tblNum]}>SL Box</Text>
      <Text style={[styles.tblHeadCell, styles.colQty, styles.tblNum]}>SL NoBox</Text>
      <Text style={[styles.tblHeadCell, styles.colQty, styles.tblNum]}>SL Cam</Text>
      <Text style={[styles.tblHeadCell, styles.colMoney, styles.tblNum]}>Thành Tiền</Text>
      <Text style={[styles.tblHeadCell, styles.colDate]}>Ngày Cập Nhật</Text>
    </View>
  );

  return (
    <View style={styles.root}>
      {/* Header Gradient đồng bộ NextSu AI */}
      <LinearGradient
        colors={['#0B1736', '#0A3D91', '#0066FF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.header, isCompact && styles.headerCompact]}
      >
        <View style={styles.headerInner}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.8}>
            <ArrowLeft size={19} color="#FFFFFF" strokeWidth={2.4} />
          </TouchableOpacity>

          <View style={styles.headerTitleCol}>
            <View style={styles.headerTitleRow}>
              <Wrench size={16} color="#34D399" strokeWidth={2.4} />
              <Text style={styles.headerTitle} numberOfLines={1}>
                Hỗ trợ triển khai
              </Text>
            </View>
            <Text style={styles.headerSub} numberOfLines={1}>
              {activeTab === 'form'
                ? 'Ghi nhận giao dịch hỗ trợ trực tiếp'
                : updatedAt
                  ? `Lịch sử & tổng tiền · Cập nhật ${updatedAt}`
                  : 'Lịch sử & tổng tiền tạm tính'}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.headerRefreshBtn}
            onPress={() => void loadData(true)}
            disabled={refreshing || loading}
            activeOpacity={0.8}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <RefreshCw size={18} color="#FFFFFF" strokeWidth={2.3} />
            )}
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {/* Thanh chuyển 2 tab: Ghi nhận hỗ trợ (mặc định) & Lịch sử / Tổng tiền */}
      <View style={[styles.tabBarWrap, isCompact && styles.tabBarWrapCompact]}>
        <View style={styles.tabBarInner}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'form' && styles.tabBtnActive]}
            onPress={() => setActiveTab('form')}
            activeOpacity={0.82}
          >
            <ClipboardCheck
              size={15}
              color={activeTab === 'form' ? '#FFFFFF' : '#475569'}
              strokeWidth={2.3}
            />
            <Text
              style={[
                styles.tabBtnText,
                activeTab === 'form' && styles.tabBtnTextActive,
              ]}
              numberOfLines={1}
            >
              Ghi nhận hỗ trợ
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'history' && styles.tabBtnActive]}
            onPress={() => setActiveTab('history')}
            activeOpacity={0.82}
          >
            <Clock
              size={15}
              color={activeTab === 'history' ? '#FFFFFF' : '#475569'}
              strokeWidth={2.3}
            />
            <Text
              style={[
                styles.tabBtnText,
                activeTab === 'history' && styles.tabBtnTextActive,
              ]}
              numberOfLines={1}
            >
              Lịch sử & Tiền
            </Text>
            {myTodayStats.totalCount > 0 && (
              <View
                style={[
                  styles.tabBadge,
                  activeTab === 'history' && styles.tabBadgeActive,
                ]}
              >
                <Text
                  style={[
                    styles.tabBadgeText,
                    activeTab === 'history' && styles.tabBadgeTextActive,
                  ]}
                >
                  {myTodayStats.totalCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Nội dung cuộn */}
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isCompact && styles.scrollContentCompact,
          isDesktop && styles.scrollContentWide,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadData(true)}
            tintColor="#0066FF"
            colors={['#0066FF']}
          />
        }
        keyboardShouldPersistTaps="handled"
      >
        {activeTab === 'form' ? (
          <View style={[styles.formInner, isDesktop && styles.formInnerWide]}>
            {/* Dải tóm tắt nhanh hôm nay (bấm để sang lịch sử) */}
            <TouchableOpacity
              style={styles.todayStrip}
              onPress={() => setActiveTab('history')}
              activeOpacity={0.82}
            >
              <View style={styles.todayStripLeft}>
                <View style={styles.todayStripIcon}>
                  <Wallet size={15} color="#059669" strokeWidth={2.3} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.todayStripTitle} numberOfLines={1}>
                    {ownInside ? `Hôm nay · ${ownInside}` : 'Tổng hợp hôm nay'}
                  </Text>
                  <Text style={styles.todayStripSub} numberOfLines={1}>
                    {formatCount(myTodayStats.totalCount)} giao dịch đã ghi nhận
                  </Text>
                </View>
              </View>
              <View style={styles.todayStripRight}>
                <Text style={styles.todayStripMoney} numberOfLines={1}>
                  {formatVnd(myTodayStats.totalMoney)}
                </Text>
                <ChevronRight size={15} color="#059669" strokeWidth={2.4} />
              </View>
            </TouchableOpacity>

            {/* Card 1: Thông tin chính */}
            <View style={styles.card}>
              <Text style={styles.cardHeading}>THÔNG TIN GIAO DỊCH</Text>

              {/* Số Hợp Đồng */}
              <View style={styles.formField}>
                <Text style={styles.inputLabel}>
                  Số Hợp Đồng <Text style={styles.reqStar}>*</Text>
                </Text>
                <View
                  style={[
                    styles.textInputWrap,
                    Boolean(fieldErrors.soHopDong) && styles.inputErrorBorder,
                  ]}
                >
                  <FileText size={16} color="#0066FF" strokeWidth={2.2} />
                  <TextInput
                    style={styles.textInput}
                    value={soHopDong}
                    onChangeText={(txt) => {
                      setSoHopDong(txt.toUpperCase());
                      if (fieldErrors.soHopDong) {
                        setFieldErrors((prev) => ({ ...prev, soHopDong: undefined }));
                      }
                    }}
                    placeholder="Nhập số hợp đồng (VD: SGAGA6903)"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="characters"
                    autoCorrect={false}
                  />
                  {soHopDong.length > 0 && (
                    <TouchableOpacity
                      onPress={() => setSoHopDong('')}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <X size={16} color="#94A3B8" />
                    </TouchableOpacity>
                  )}
                </View>
                {Boolean(fieldErrors.soHopDong) && (
                  <Text style={styles.errText}>{fieldErrors.soHopDong}</Text>
                )}
              </View>

              {/* Loại Giao Dịch */}
              <View style={styles.formField}>
                <Text style={styles.inputLabel}>
                  Loại Giao Dịch <Text style={styles.reqStar}>*</Text>
                </Text>
                <View style={styles.typePillGrid}>
                  {typeList.map((loai) => {
                    const active =
                      normalizeTextKey(loaiGiaoDich) === normalizeTextKey(loai);
                    const isLong = loai.length > 20;
                    const priceHint = getTypeBasePriceHint(loai);
                    return (
                      <TouchableOpacity
                        key={loai}
                        style={[
                          styles.typePill,
                          isLong && styles.typePillFull,
                          active && styles.typePillActive,
                        ]}
                        onPress={() => handleSelectType(loai)}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.typePillText,
                            active && styles.typePillTextActive,
                          ]}
                          numberOfLines={2}
                        >
                          {loai}
                        </Text>
                        {Boolean(priceHint) && (
                          <Text
                            style={[
                              styles.typePillSub,
                              active && styles.typePillSubActive,
                            ]}
                            numberOfLines={1}
                          >
                            {priceHint}
                          </Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {Boolean(fieldErrors.loaiGiaoDich) && (
                  <Text style={styles.errText}>{fieldErrors.loaiGiaoDich}</Text>
                )}
              </View>

              {/* Nhân Sự Đóng (Account Đóng) */}
              <View style={styles.formField}>
                <Text style={styles.inputLabel}>
                  Nhân Sự Đóng (Inside Account) <Text style={styles.reqStar}>*</Text>
                </Text>
                <TouchableOpacity
                  style={[
                    styles.pickerBox,
                    Boolean(nhanSuDong) && styles.pickerBoxFilled,
                    Boolean(fieldErrors.nhanSuDong) && styles.inputErrorBorder,
                  ]}
                  onPress={() => setStaffModalTarget('formDong')}
                  activeOpacity={0.8}
                >
                  <User
                    size={17}
                    color={nhanSuDong ? '#0066FF' : '#94A3B8'}
                    strokeWidth={2.2}
                  />
                  <View style={styles.pickerTextCol}>
                    <Text
                      style={[
                        styles.pickerMainText,
                        !nhanSuDong && styles.pickerPlaceholder,
                        Boolean(nhanSuDong) && styles.pickerMainStrong,
                      ]}
                      numberOfLines={1}
                    >
                      {nhanSuDong || 'Chạm để chọn Account Đóng...'}
                    </Text>
                    {Boolean(nhanSuDong) && Boolean(formatStaffMeta(nhanSuDong)) && (
                      <Text style={styles.pickerSubText} numberOfLines={1}>
                        {formatStaffMeta(nhanSuDong)}
                      </Text>
                    )}
                  </View>
                  <ChevronDown size={17} color="#64748B" />
                </TouchableOpacity>
                {Boolean(fieldErrors.nhanSuDong) && (
                  <Text style={styles.errText}>{fieldErrors.nhanSuDong}</Text>
                )}
              </View>

              {/* Nhân Sự Hỗ Trợ (mặc định Inside Account đang đăng nhập) */}
              <View style={[styles.formField, { marginBottom: 0 }]}>
                <View style={styles.inputLabelRow}>
                  <Text style={[styles.inputLabel, { marginBottom: 0 }]}>
                    Nhân Sự Hỗ Trợ <Text style={styles.reqStar}>*</Text>
                  </Text>
                  {isOwnHelperInForm && (
                    <View style={styles.ownBadge}>
                      <Text style={styles.ownBadgeText}>Tài khoản của bạn</Text>
                    </View>
                  )}
                </View>
                <TouchableOpacity
                  style={[
                    styles.pickerBox,
                    styles.pickerBoxSupport,
                    Boolean(fieldErrors.nhanSuHoTro) && styles.inputErrorBorder,
                  ]}
                  onPress={() => setStaffModalTarget('formHoTro')}
                  activeOpacity={0.8}
                >
                  <Users
                    size={17}
                    color={nhanSuHoTro ? '#059669' : '#94A3B8'}
                    strokeWidth={2.2}
                  />
                  <View style={styles.pickerTextCol}>
                    <Text
                      style={[
                        styles.pickerMainText,
                        !nhanSuHoTro && styles.pickerPlaceholder,
                        Boolean(nhanSuHoTro) && styles.pickerMainSupport,
                      ]}
                      numberOfLines={1}
                    >
                      {nhanSuHoTro || 'Chưa có Inside Account — chạm để chọn'}
                    </Text>
                    {Boolean(nhanSuHoTro) &&
                      Boolean(formatStaffMeta(nhanSuHoTro)) && (
                        <Text style={styles.pickerSubText} numberOfLines={1}>
                          {formatStaffMeta(nhanSuHoTro)}
                        </Text>
                      )}
                  </View>
                  <Text style={styles.changeActionText}>Đổi</Text>
                </TouchableOpacity>
                {Boolean(fieldErrors.nhanSuHoTro) && (
                  <Text style={styles.errText}>{fieldErrors.nhanSuHoTro}</Text>
                )}
              </View>
            </View>

            {/* Card 2: Số lượng thiết bị (AP / Box / NoBox / Camera) */}
            <View style={styles.card}>
              <Text style={styles.cardHeading}>THIẾT BỊ HỖ TRỢ (AP / BOX / CAMERA)</Text>
              {visibleQtyFields.length === 0 ? (
                <View style={styles.fixedPriceHintBox}>
                  <Text style={styles.fixedPriceHintText}>
                    Loại giao dịch này áp dụng đơn giá cố định, không cần nhập số lượng thiết bị.
                  </Text>
                </View>
              ) : (
                <View style={styles.qtyGrid}>
                  {DEPLOY_SUPPORT_QTY_FIELDS.filter((f) =>
                    visibleQtyFields.includes(f.key)
                  ).map((field) => {
                    const val = qty[field.key];
                    const unitHint = loaiGiaoDich
                      ? getQtyUnitPriceHint(loaiGiaoDich, field.key)
                      : '';
                    const isActive = val > 0;
                    const isNoticeUnit = unitHint === 'Báo CBQL';
                    return (
                      <View
                        key={field.key}
                        style={[
                          styles.qtyItem,
                          isMedium && visibleQtyFields.length === 4 && styles.qtyItemQuarter,
                        ]}
                      >
                        <View style={styles.qtyLabelRow}>
                          <Text style={styles.qtyLabel} numberOfLines={1}>
                            {field.label}
                          </Text>
                          {Boolean(unitHint) && (
                            <Text
                              style={[
                                styles.qtyUnitHint,
                                isNoticeUnit && styles.qtyUnitHintWarn,
                              ]}
                              numberOfLines={1}
                            >
                              {unitHint}
                            </Text>
                          )}
                        </View>
                        <View
                          style={[
                            styles.stepper,
                            isActive && styles.stepperActive,
                          ]}
                        >
                          <TouchableOpacity
                            style={[
                              styles.stepperBtn,
                              val <= 0 && styles.stepperBtnDisabled,
                            ]}
                            onPress={() => handleSetQty(field.key, val - 1)}
                            disabled={val <= 0}
                            activeOpacity={0.7}
                          >
                            <Minus
                              size={18}
                              color={val <= 0 ? '#CBD5E1' : '#0066FF'}
                              strokeWidth={2.6}
                            />
                          </TouchableOpacity>
                          <TextInput
                            style={[
                              styles.stepperInput,
                              isActive && styles.stepperInputActive,
                            ]}
                            value={String(val)}
                            onChangeText={(txt) => handleSetQty(field.key, txt)}
                            keyboardType="number-pad"
                            selectTextOnFocus
                            maxLength={3}
                          />
                          <TouchableOpacity
                            style={styles.stepperBtn}
                            onPress={() => handleSetQty(field.key, val + 1)}
                            activeOpacity={0.7}
                          >
                            <Plus size={18} color="#0066FF" strokeWidth={2.6} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Card 3: Thành tiền tạm tính */}
            <LinearGradient
              colors={['#047857', '#059669', '#0D9488']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.kpiMoneyCard}
            >
              <View style={styles.kpiMoneyTop}>
                <View style={styles.kpiMoneyIconBox}>
                  <Wallet size={18} color="#FFFFFF" strokeWidth={2.3} />
                </View>
                <Text style={styles.kpiMoneyLabel}>Thành tiền (tạm tính)</Text>
              </View>
              <Text
                style={[
                  styles.kpiMoneyValue,
                  isCompact && styles.kpiMoneyValueCompact,
                ]}
                numberOfLines={1}
              >
                {formatVnd(calc.total)}
              </Text>
              <Text style={styles.kpiMoneySub}>
                {calc.loai
                  ? `${calc.loai}${calc.breakdown ? ` · ${calc.breakdown}` : ''}`
                  : 'Chọn Loại Giao Dịch để tính tự động'}
              </Text>
            </LinearGradient>

            {Boolean(calc.notice) && (
              <View style={styles.noticeBox}>
                <AlertTriangle size={18} color="#B45309" strokeWidth={2.3} />
                <Text style={styles.noticeText}>{calc.notice}</Text>
              </View>
            )}

            {/* Nút gửi chính */}
            <View style={styles.submitRow}>
              <TouchableOpacity
                style={styles.clearFormBtn}
                onPress={resetForm}
                disabled={submitting}
                activeOpacity={0.8}
              >
                <RotateCcw size={16} color="#475569" strokeWidth={2.2} />
                <Text style={styles.clearFormBtnText}>Nhập lại</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
                onPress={() => void handleSubmit()}
                disabled={submitting}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Send size={17} color="#FFFFFF" strokeWidth={2.3} />
                )}
                <Text style={styles.submitBtnText}>
                  {submitting ? 'Đang lưu...' : 'Lưu Giao Dịch'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          /* ===================== TAB 2: LỊCH SỬ & TỔNG TIỀN ===================== */
          <View style={styles.pageInner}>
            <View style={[styles.kpiGrid, isMedium && styles.kpiGridWide]}>
              <LinearGradient
                colors={['#047857', '#059669', '#0D9488']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.kpiMoneyCard, isMedium && styles.kpiMoneyCardWide]}
              >
                <View style={styles.kpiMoneyTop}>
                  <View style={styles.kpiMoneyIconBox}>
                    <Wallet size={18} color="#FFFFFF" strokeWidth={2.3} />
                  </View>
                  <Text style={styles.kpiMoneyLabel}>Tổng tiền tạm tính</Text>
                </View>
                <Text
                  style={[
                    styles.kpiMoneyValue,
                    isCompact && styles.kpiMoneyValueCompact,
                  ]}
                  numberOfLines={1}
                >
                  {formatVnd(stats.totalMoney)}
                </Text>
                <Text style={styles.kpiMoneySub} numberOfLines={2}>
                  {activeTimeLabel}
                  {filters.helper ? ` · Hỗ trợ: ${filters.helper}` : ' · Tất cả nhân sự'}
                </Text>
              </LinearGradient>

              <View
                style={[styles.kpiSupportCard, isMedium && styles.kpiSupportCardWide]}
              >
                <View style={styles.kpiSupportTop}>
                  <View style={styles.kpiSupportIconBox}>
                    <Users size={18} color="#0066FF" strokeWidth={2.3} />
                  </View>
                  <Text style={styles.kpiSupportLabel}>Số giao dịch</Text>
                </View>
                <Text style={styles.kpiSupportValue}>
                  {formatCount(stats.totalCount)}
                </Text>
                <Text style={styles.kpiSupportSub} numberOfLines={1}>
                  Theo bộ lọc thời gian & nhân sự
                </Text>
              </View>
            </View>

            <View style={styles.equipSummaryRow}>
              {[
                { label: 'Tổng AP', val: stats.totalAp, color: '#1D4ED8', bg: '#EFF6FF' },
                { label: 'Tổng Box', val: stats.totalBox, color: '#6D28D9', bg: '#F5F3FF' },
                { label: 'NoBox', val: stats.totalNoBox, color: '#0E7490', bg: '#ECFEFF' },
                { label: 'Camera', val: stats.totalCamera, color: '#B45309', bg: '#FFFBEB' },
              ].map((item) => (
                <View
                  key={item.label}
                  style={[styles.equipSummaryCard, { backgroundColor: item.bg }]}
                >
                  <Text style={[styles.equipSummaryVal, { color: item.color }]}>
                    {formatCount(item.val)}
                  </Text>
                  <Text style={styles.equipSummaryLabel} numberOfLines={1}>
                    {item.label}
                  </Text>
                </View>
              ))}
            </View>

            {/* Bộ lọc lịch sử */}
            <View style={styles.card}>
              <View style={styles.filterHeaderRow}>
                <Text style={[styles.cardHeading, { marginBottom: 0 }]}>
                  BỘ LỌC THỜI GIAN & NHÂN SỰ
                </Text>
                {filters.preset === 'custom' && (
                  <View style={styles.customBadge}>
                    <Text style={styles.customBadgeText}>Tùy chỉnh</Text>
                  </View>
                )}
              </View>

              <ScrollView
                horizontal
                style={styles.presetScroll}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.presetRow}
              >
                {DEPLOY_SUPPORT_PRESETS.map((p) => {
                  const active = filters.preset === p.key;
                  return (
                    <TouchableOpacity
                      key={p.key}
                      style={[styles.presetChip, active && styles.presetChipActive]}
                      onPress={() => applyPreset(p.key)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          active && styles.presetChipTextActive,
                        ]}
                      >
                        {p.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Từ ngày / Đến ngày */}
              <View style={styles.datePairRow}>
                <TouchableOpacity
                  style={[styles.fieldBtn, styles.fieldBtnFlex]}
                  onPress={() => setDatePickerTarget('from')}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.fieldLabel, styles.fieldLabelStandalone]}>
                    Từ ngày
                  </Text>
                  <View style={styles.fieldValueRow}>
                    <Calendar size={14} color="#0066FF" strokeWidth={2.2} />
                    <Text
                      style={[
                        styles.fieldValue,
                        !filters.fromIso && styles.fieldPlaceholder,
                      ]}
                      numberOfLines={1}
                    >
                      {filters.fromIso ? formatIsoToDisplay(filters.fromIso) : 'Tất cả'}
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.fieldBtn, styles.fieldBtnFlex]}
                  onPress={() => setDatePickerTarget('to')}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.fieldLabel, styles.fieldLabelStandalone]}>
                    Đến ngày
                  </Text>
                  <View style={styles.fieldValueRow}>
                    <Calendar size={14} color="#0066FF" strokeWidth={2.2} />
                    <Text
                      style={[
                        styles.fieldValue,
                        !filters.toIso && styles.fieldPlaceholder,
                      ]}
                      numberOfLines={1}
                    >
                      {filters.toIso ? formatIsoToDisplay(filters.toIso) : 'Tất cả'}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>

              {/* Nhân sự Hỗ trợ / Account Đóng / Loại giao dịch */}
              <View style={[styles.selectGroup, isMedium && styles.selectGroupWide]}>
                <TouchableOpacity
                  style={[
                    styles.fieldBtn,
                    isMedium ? styles.fieldBtnFlex : styles.fieldBtnFull,
                    Boolean(filters.helper) && styles.fieldBtnHighlight,
                  ]}
                  onPress={() => setStaffModalTarget('filterHelper')}
                  activeOpacity={0.8}
                >
                  <View style={styles.fieldLabelRow}>
                    <Text style={styles.fieldLabel} numberOfLines={1}>
                      Nhân sự Hỗ trợ
                    </Text>
                    {isOwnHelperInFilter && (
                      <Text style={styles.fieldOwnTag}>Của bạn</Text>
                    )}
                  </View>
                  <View style={styles.fieldValueRow}>
                    <Users size={15} color="#059669" strokeWidth={2.2} />
                    <Text
                      style={[
                        styles.fieldValue,
                        Boolean(filters.helper) && styles.fieldValueStrong,
                      ]}
                      numberOfLines={1}
                    >
                      {filters.helper || 'Tất cả'}
                    </Text>
                    <ChevronDown size={16} color="#64748B" />
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.fieldBtn,
                    isMedium ? styles.fieldBtnFlex : styles.fieldBtnFull,
                    Boolean(filters.staff) && styles.fieldBtnHighlight,
                  ]}
                  onPress={() => setStaffModalTarget('filterDong')}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.fieldLabel, styles.fieldLabelStandalone]}>
                    Account Đóng
                  </Text>
                  <View style={styles.fieldValueRow}>
                    <User size={15} color="#0066FF" strokeWidth={2.2} />
                    <Text
                      style={[
                        styles.fieldValue,
                        Boolean(filters.staff) && styles.fieldValueStrong,
                      ]}
                      numberOfLines={1}
                    >
                      {filters.staff || 'Tất cả Account Đóng'}
                    </Text>
                    <ChevronDown size={16} color="#64748B" />
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.fieldBtn,
                    isMedium ? styles.fieldBtnFlex : styles.fieldBtnFull,
                    Boolean(filters.type) && styles.fieldBtnHighlight,
                  ]}
                  onPress={() => setShowTypeFilterModal(true)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.fieldLabel, styles.fieldLabelStandalone]}>
                    Loại giao dịch
                  </Text>
                  <View style={styles.fieldValueRow}>
                    <Layers
                      size={15}
                      color={filters.type ? '#0066FF' : '#64748B'}
                      strokeWidth={2.2}
                    />
                    <Text
                      style={[
                        styles.fieldValue,
                        Boolean(filters.type) && styles.fieldValueStrong,
                      ]}
                      numberOfLines={1}
                    >
                      {filters.type || 'Tất cả loại'}
                    </Text>
                    <ChevronDown size={16} color="#64748B" />
                  </View>
                </TouchableOpacity>
              </View>

              {/* Tìm nhanh & nút hành động */}
              <View style={[styles.toolsRow, isMedium && styles.toolsRowWide]}>
                <View
                  style={[
                    styles.searchBox,
                    isMedium ? styles.searchBoxWide : styles.fieldBtnFull,
                  ]}
                >
                  <Search size={15} color="#64748B" strokeWidth={2.2} />
                  <TextInput
                    style={styles.searchInput}
                    value={filters.search}
                    onChangeText={(txt) =>
                      setFilters((prev) => ({ ...prev, search: txt }))
                    }
                    placeholder="Tìm Số hợp đồng, nhân sự..."
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  {filters.search.length > 0 && (
                    <TouchableOpacity
                      onPress={() => setFilters((prev) => ({ ...prev, search: '' }))}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                      <X size={15} color="#94A3B8" />
                    </TouchableOpacity>
                  )}
                </View>

                <View
                  style={[styles.actionBtnRow, !isMedium && styles.fieldBtnFull]}
                >
                  <TouchableOpacity
                    style={[
                      styles.actionBtn,
                      styles.actionBtnGroup,
                      groupByMonth && styles.actionBtnGroupActive,
                    ]}
                    onPress={() => setGroupByMonth((v) => !v)}
                    activeOpacity={0.8}
                  >
                    <Calendar
                      size={14}
                      color={groupByMonth ? '#FFFFFF' : '#0066FF'}
                      strokeWidth={2.2}
                    />
                    <Text
                      style={[
                        styles.actionBtnText,
                        styles.actionBtnGroupText,
                        groupByMonth && styles.actionBtnGroupTextActive,
                      ]}
                    >
                      Nhóm tháng
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, styles.actionBtnOutline]}
                    onPress={() => setFilters(buildDefaultFilters(ownInside))}
                    activeOpacity={0.8}
                  >
                    <RotateCcw size={14} color="#334155" strokeWidth={2.2} />
                    <Text style={styles.actionBtnOutlineText}>Mặc định</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.actionBtn,
                      styles.actionBtnExport,
                      filteredRows.length === 0 && styles.actionBtnDisabled,
                    ]}
                    onPress={() => void handleExportCsv()}
                    activeOpacity={0.82}
                  >
                    <Download size={14} color="#FFFFFF" strokeWidth={2.3} />
                    <Text style={styles.actionBtnExportText}>Xuất CSV</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.summaryStrip}>
                <Text style={styles.summaryText}>{summaryParts}</Text>
                {isDesktop && (
                  <View style={styles.viewToggle}>
                    <TouchableOpacity
                      style={[
                        styles.viewToggleBtn,
                        desktopViewMode === 'table' && styles.viewToggleBtnActive,
                      ]}
                      onPress={() => setDesktopViewMode('table')}
                    >
                      <Table
                        size={14}
                        color={desktopViewMode === 'table' ? '#FFFFFF' : '#475569'}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.viewToggleBtn,
                        desktopViewMode === 'cards' && styles.viewToggleBtnActive,
                      ]}
                      onPress={() => setDesktopViewMode('cards')}
                    >
                      <List
                        size={14}
                        color={desktopViewMode === 'cards' ? '#FFFFFF' : '#475569'}
                      />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>

            {/* Danh sách giao dịch */}
            {loading ? (
              <View style={styles.stateBox}>
                <ActivityIndicator size="large" color="#0066FF" />
                <Text style={styles.stateTitle}>Đang tải dữ liệu...</Text>
              </View>
            ) : errorMsg ? (
              <View style={styles.stateBox}>
                <View style={styles.errorIconCircle}>
                  <AlertCircle size={26} color="#DC2626" strokeWidth={2.2} />
                </View>
                <Text style={styles.stateTitle}>Chưa tải được dữ liệu</Text>
                <Text style={styles.stateDesc}>{errorMsg}</Text>
                <TouchableOpacity
                  style={styles.retryBtn}
                  onPress={() => void loadData(true)}
                  activeOpacity={0.85}
                >
                  <RefreshCw size={15} color="#FFFFFF" strokeWidth={2.3} />
                  <Text style={styles.retryBtnText}>Thử lại</Text>
                </TouchableOpacity>
              </View>
            ) : filteredRows.length === 0 ? (
              <View style={styles.stateBox}>
                <View style={styles.emptyIconCircle}>
                  <Inbox size={26} color="#64748B" strokeWidth={2.1} />
                </View>
                <Text style={styles.stateTitle}>Không có giao dịch phù hợp</Text>
                <Text style={styles.stateDesc}>
                  {allRows.length === 0
                    ? 'Chưa có bản ghi nào trên bảng Hỗ trợ triển khai.'
                    : `Không tìm thấy giao dịch cho ${activeTimeLabel}${
                        filters.helper ? ` · Hỗ trợ ${filters.helper}` : ''
                      }${filters.staff ? ` · Đóng ${filters.staff}` : ''}${
                        filters.type ? ` · ${filters.type}` : ''
                      }.`}
                </Text>
                <View style={styles.emptyQuickRow}>
                  <TouchableOpacity
                    style={styles.emptyQuickPrimary}
                    onPress={() => setActiveTab('form')}
                  >
                    <Plus size={14} color="#FFFFFF" strokeWidth={2.5} />
                    <Text style={styles.emptyQuickPrimaryText}>
                      Ghi nhận mới
                    </Text>
                  </TouchableOpacity>
                  {filters.preset !== 'month' && allRows.length > 0 && (
                    <TouchableOpacity
                      style={styles.emptyQuickBtn}
                      onPress={() => applyPreset('month')}
                    >
                      <Text style={styles.emptyQuickBtnText}>Tháng này</Text>
                    </TouchableOpacity>
                  )}
                  {filters.preset !== 'all' && allRows.length > 0 && (
                    <TouchableOpacity
                      style={styles.emptyQuickBtn}
                      onPress={() => applyPreset('all')}
                    >
                      <Text style={styles.emptyQuickBtnText}>Toàn bộ</Text>
                    </TouchableOpacity>
                  )}
                  {Boolean(filters.helper) && allRows.length > 0 && (
                    <TouchableOpacity
                      style={styles.emptyQuickBtn}
                      onPress={() =>
                        setFilters((prev) => ({ ...prev, helper: '' }))
                      }
                    >
                      <Text style={styles.emptyQuickBtnText}>
                        Tất cả nhân sự
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ) : useTableLayout ? (
              <View style={styles.tableCard}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator
                  contentContainerStyle={styles.tableScrollContent}
                >
                  <View style={styles.tableMinWrap}>
                    {renderTableHeader()}
                    {groupByMonth
                      ? visibleMonthGroups.map((grp) => (
                          <View key={grp.key}>
                            <View style={styles.monthBannerTable}>
                              <Text style={styles.monthBannerTitle}>{grp.label}</Text>
                              <Text style={styles.monthBannerMeta}>
                                {formatCount(grp.totalCount)} GD ·{' '}
                                {formatVnd(grp.totalMoney)}
                              </Text>
                            </View>
                            {grp.rows.map((r, idx) =>
                              renderTableRow(r, `${grp.key}-${r.soHopDong}-${idx}`, idx)
                            )}
                          </View>
                        ))
                      : visibleRows.map((r, idx) =>
                          renderTableRow(r, `${r.soHopDong}-${r.ngayCapNhatIso}-${idx}`, idx)
                        )}
                  </View>
                </ScrollView>
              </View>
            ) : (
              <View style={styles.cardListWrap}>
                {groupByMonth
                  ? visibleMonthGroups.map((grp) => (
                      <View key={grp.key} style={styles.monthGroupBlock}>
                        <View style={styles.monthBannerCard}>
                          <Text style={styles.monthBannerTitle}>{grp.label}</Text>
                          <Text style={styles.monthBannerMoney}>
                            {formatVnd(grp.totalMoney)}
                          </Text>
                          <Text style={styles.monthBannerSubMobile}>
                            {formatCount(grp.totalCount)} giao dịch
                          </Text>
                        </View>
                        <View style={styles.cardListInner}>
                          {grp.rows.map((r, idx) =>
                            renderTransactionCard(r, `${grp.key}-${r.soHopDong}-${idx}`)
                          )}
                        </View>
                      </View>
                    ))
                  : visibleRows.map((r, idx) =>
                      renderTransactionCard(
                        r,
                        `${r.soHopDong}-${r.ngayCapNhatIso}-${idx}`
                      )
                    )}
              </View>
            )}

            {remainingCount > 0 && !loading && !errorMsg && (
              <TouchableOpacity
                style={styles.loadMoreBtn}
                onPress={() => setVisibleLimit((prev) => prev + PAGE_STEP)}
                activeOpacity={0.8}
              >
                <Text style={styles.loadMoreText}>
                  Xem thêm {Math.min(PAGE_STEP, remainingCount)} bản ghi (còn{' '}
                  {formatCount(remainingCount)})
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>

      {/* Modal xác nhận lưu thành công (không hiển thị cột ID nội bộ) */}
      <Modal
        visible={successInfo !== null}
        transparent
        animationType="fade"
        onRequestClose={resetForm}
      >
        <View style={styles.modalBackdropCenter}>
          <View style={styles.successCard}>
            <View style={styles.successIconWrap}>
              <CheckCircle2 size={38} color="#059669" strokeWidth={2.4} />
            </View>
            <Text style={styles.successTitle}>Đã lưu giao dịch!</Text>
            {successInfo && (
              <>
                <Text style={styles.successMoney}>
                  {formatVnd(successInfo.thanhTien)}
                </Text>
                <View style={styles.successMetaBox}>
                  <View style={styles.successMetaRow}>
                    <Text style={styles.successMetaKey}>Số Hợp Đồng</Text>
                    <Text style={styles.successMetaVal}>
                      {successInfo.row.soHopDong}
                    </Text>
                  </View>
                  <View style={styles.successMetaRow}>
                    <Text style={styles.successMetaKey}>Loại Giao Dịch</Text>
                    <Text style={styles.successMetaVal} numberOfLines={2}>
                      {successInfo.row.loaiGiaoDich}
                    </Text>
                  </View>
                  <View style={styles.successMetaRow}>
                    <Text style={styles.successMetaKey}>Nhân Sự Đóng</Text>
                    <Text style={styles.successMetaVal}>
                      {successInfo.row.nhanSuDong}
                    </Text>
                  </View>
                  <View style={styles.successMetaRow}>
                    <Text style={styles.successMetaKey}>Nhân Sự Hỗ Trợ</Text>
                    <Text style={styles.successMetaVal}>
                      {successInfo.row.nhanSuHoTro}
                    </Text>
                  </View>
                </View>
                {Boolean(successInfo.notice) && (
                  <View style={[styles.noticeBox, { width: '100%', marginTop: 10 }]}>
                    <AlertTriangle size={16} color="#B45309" strokeWidth={2.3} />
                    <Text style={styles.noticeText}>{successInfo.notice}</Text>
                  </View>
                )}
              </>
            )}
            <View style={styles.successBtnCol}>
              <TouchableOpacity
                style={styles.successPrimaryBtn}
                onPress={resetForm}
                activeOpacity={0.85}
              >
                <Plus size={16} color="#FFFFFF" strokeWidth={2.6} />
                <Text style={styles.successPrimaryBtnText}>
                  Nhập giao dịch mới
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.successGhostBtn}
                onPress={() => {
                  resetForm();
                  setActiveTab('history');
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.successGhostBtnText}>
                  Xem lịch sử & tổng tiền
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modals chọn nhân sự / loại giao dịch / ngày */}
      {staffModalConfig && (
        <StaffPickerModal
          visible={staffModalTarget !== null}
          title={staffModalConfig.title}
          subtitle={staffModalConfig.subtitle}
          options={staffModalConfig.options}
          selectedInside={staffModalConfig.selected}
          ownInside={ownInside}
          allowAll={staffModalConfig.allowAll}
          allLabel={staffModalConfig.allLabel}
          loadingStaff={loadingStaff && activeStaffOptions.length === 0}
          isWide={isMedium}
          onSelect={staffModalConfig.onSelect}
          onClose={() => setStaffModalTarget(null)}
        />
      )}

      <SimpleSelectModal
        visible={showTypeFilterModal}
        title="Chọn Loại giao dịch"
        allLabel="Tất cả loại giao dịch"
        options={typeList}
        selectedValue={filters.type}
        isWide={isMedium}
        onSelect={(val) => setFilters((prev) => ({ ...prev, type: val }))}
        onClose={() => setShowTypeFilterModal(false)}
      />

      <CalendarPickerModal
        visible={datePickerTarget !== null}
        title={datePickerTarget === 'from' ? 'Chọn Từ ngày' : 'Chọn Đến ngày'}
        valueIso={datePickerTarget === 'from' ? filters.fromIso : filters.toIso}
        onSelect={(iso) => {
          if (datePickerTarget) handleSelectDate(datePickerTarget, iso);
        }}
        onClear={() => {
          if (datePickerTarget) handleClearDate(datePickerTarget);
        }}
        onClose={() => setDatePickerTarget(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#F4F7FE',
  },
  header: {
    width: '100%',
    minWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  headerCompact: {
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  headerInner: {
    width: '100%',
    minWidth: 0,
    maxWidth: 1180,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    flexShrink: 1,
  },
  headerSub: {
    color: '#DBEAFE',
    fontSize: 11.5,
    marginTop: 2,
  },
  headerRefreshBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  /* Tab bar */
  tabBarWrap: {
    width: '100%',
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tabBarWrapCompact: {
    paddingHorizontal: 10,
  },
  tabBarInner: {
    width: '100%',
    minWidth: 0,
    maxWidth: 680,
    alignSelf: 'center',
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 3,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 9,
    paddingHorizontal: 10,
  },
  tabBtnActive: {
    backgroundColor: '#0066FF',
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
    flexShrink: 1,
  },
  tabBtnTextActive: {
    color: '#FFFFFF',
  },
  tabBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  tabBadgeActive: {
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  tabBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0066FF',
  },
  tabBadgeTextActive: {
    color: '#FFFFFF',
  },

  /* Scroll */
  scroll: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    width: '100%',
  },
  scrollContent: {
    width: '100%',
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 116,
  },
  scrollContentCompact: {
    paddingHorizontal: 10,
    paddingTop: 10,
  },
  scrollContentWide: {
    paddingHorizontal: 24,
    paddingTop: 18,
  },
  formInner: {
    width: '100%',
    minWidth: 0,
    maxWidth: 640,
    alignSelf: 'center',
    gap: 12,
  },
  formInnerWide: {
    maxWidth: 680,
  },
  pageInner: {
    width: '100%',
    minWidth: 0,
    maxWidth: 1180,
    alignSelf: 'center',
    gap: 12,
  },

  /* Today mini strip */
  todayStrip: {
    width: '100%',
    minWidth: 0,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  todayStripLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  todayStripIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  todayStripTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#065F46',
  },
  todayStripSub: {
    fontSize: 11,
    color: '#047857',
    marginTop: 1,
  },
  todayStripRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 0,
  },
  todayStripMoney: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#047857',
    fontVariant: ['tabular-nums'],
  },

  /* Shared card */
  card: {
    width: '100%',
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 11,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  cardHeading: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: '#64748B',
    marginBottom: 2,
  },

  /* Form controls */
  formField: {
    width: '100%',
    minWidth: 0,
    marginBottom: 4,
  },
  inputLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  inputLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  reqStar: {
    color: '#DC2626',
  },
  textInputWrap: {
    width: '100%',
    minWidth: 0,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  textInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    paddingVertical: 10,
  },
  inputErrorBorder: {
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2',
  },
  errText: {
    fontSize: 12,
    color: '#DC2626',
    marginTop: 5,
    fontWeight: '600',
  },

  /* Type pills */
  typePillGrid: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  typePill: {
    width: '48.6%',
    minHeight: 54,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typePillFull: {
    width: '100%',
  },
  typePillActive: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
  },
  typePillText: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '700',
    color: '#1E293B',
    textAlign: 'center',
  },
  typePillTextActive: {
    color: '#FFFFFF',
  },
  typePillSub: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  typePillSubActive: {
    color: '#DBEAFE',
  },

  /* Picker boxes */
  pickerBox: {
    width: '100%',
    minWidth: 0,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  pickerBoxFilled: {
    backgroundColor: '#F0F7FF',
    borderColor: '#93C5FD',
  },
  pickerBoxSupport: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  pickerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  pickerMainText: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '600',
    color: '#0F172A',
  },
  pickerMainStrong: {
    color: '#0A3D91',
    fontWeight: '800',
  },
  pickerMainSupport: {
    color: '#065F46',
    fontWeight: '800',
  },
  pickerPlaceholder: {
    color: '#94A3B8',
    fontWeight: '500',
  },
  pickerSubText: {
    fontSize: 11.5,
    lineHeight: 16,
    color: '#475569',
    marginTop: 1,
  },
  changeActionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#059669',
    flexShrink: 0,
  },

  /* Quantity steppers */
  fixedPriceHintBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  fixedPriceHintText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#64748B',
    textAlign: 'center',
  },
  qtyGrid: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  qtyItem: {
    width: '48.6%',
    minWidth: 0,
  },
  qtyItemQuarter: {
    width: '23.6%',
  },
  qtyLabelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 4,
    marginBottom: 6,
  },
  qtyLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#334155',
    flexShrink: 1,
  },
  qtyUnitHint: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
    color: '#059669',
    flexShrink: 0,
  },
  qtyUnitHintWarn: {
    color: '#B45309',
  },
  stepper: {
    width: '100%',
    minWidth: 0,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  stepperActive: {
    borderColor: '#0066FF',
    backgroundColor: '#F8FBFF',
  },
  stepperBtn: {
    width: 42,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    flexShrink: 0,
  },
  stepperBtnDisabled: {
    backgroundColor: '#F8FAFC',
  },
  stepperInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    paddingVertical: 0,
    paddingHorizontal: 2,
  },
  stepperInputActive: {
    color: '#0066FF',
    fontWeight: '800',
  },

  /* Notice & Submit */
  noticeBox: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noticeText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '700',
    color: '#92400E',
  },
  submitRow: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  clearFormBtn: {
    height: 50,
    paddingHorizontal: 15,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexShrink: 0,
  },
  clearFormBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#475569',
  },
  submitBtn: {
    flex: 1,
    minWidth: 0,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#0066FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 4,
  },
  submitBtnDisabled: {
    backgroundColor: '#94A3B8',
    shadowOpacity: 0,
  },
  submitBtnText: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  /* Success modal */
  successCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    alignItems: 'center',
  },
  successIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  successMoney: {
    fontSize: 26,
    fontWeight: '900',
    color: '#059669',
    marginTop: 6,
    marginBottom: 14,
    fontVariant: ['tabular-nums'],
  },
  successMetaBox: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
  },
  successMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  successMetaKey: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  successMetaVal: {
    flex: 1,
    fontSize: 12.5,
    color: '#0F172A',
    fontWeight: '700',
    textAlign: 'right',
  },
  successBtnCol: {
    width: '100%',
    gap: 8,
    marginTop: 16,
  },
  successPrimaryBtn: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    backgroundColor: '#0066FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  successPrimaryBtnText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  successGhostBtn: {
    width: '100%',
    height: 42,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successGhostBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#334155',
  },

  /* KPI Grid */
  kpiGrid: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'column',
    gap: 10,
  },
  kpiGridWide: {
    flexDirection: 'row',
  },
  kpiMoneyCard: {
    width: '100%',
    minWidth: 0,
    borderRadius: 18,
    padding: 16,
    shadowColor: '#047857',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 4,
  },
  kpiMoneyCardWide: {
    flex: 1.4,
  },
  kpiMoneyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  kpiMoneyIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiMoneyLabel: {
    color: '#ECFDF5',
    fontSize: 13,
    fontWeight: '700',
  },
  kpiMoneyValue: {
    color: '#FFFFFF',
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '900',
    marginTop: 8,
    fontVariant: ['tabular-nums'],
  },
  kpiMoneyValueCompact: {
    fontSize: 24,
    lineHeight: 30,
  },
  kpiMoneySub: {
    color: '#D1FAE5',
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 4,
    fontWeight: '500',
  },
  kpiSupportCard: {
    width: '100%',
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  kpiSupportCardWide: {
    flex: 1,
    justifyContent: 'center',
  },
  kpiSupportTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  kpiSupportIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiSupportLabel: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '700',
  },
  kpiSupportValue: {
    color: '#0066FF',
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '900',
    marginTop: 8,
    fontVariant: ['tabular-nums'],
  },
  kpiSupportSub: {
    color: '#64748B',
    fontSize: 11.5,
    marginTop: 2,
  },

  /* Equipment totals strip */
  equipSummaryRow: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'row',
    gap: 8,
  },
  equipSummaryCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  equipSummaryVal: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  equipSummaryLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
    marginTop: 1,
  },

  /* Filter controls */
  filterHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  customBadge: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  customBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#B45309',
  },
  presetScroll: {
    width: '100%',
    minWidth: 0,
    flexGrow: 0,
    flexShrink: 0,
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingRight: 6,
  },
  presetChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    flexShrink: 0,
  },
  presetChipActive: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
  },
  presetChipText: {
    fontSize: 12.5,
    lineHeight: 16,
    fontWeight: '600',
    color: '#334155',
  },
  presetChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  datePairRow: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'row',
    gap: 8,
  },
  selectGroup: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'column',
    gap: 8,
  },
  selectGroupWide: {
    flexDirection: 'row',
  },
  fieldBtn: {
    minWidth: 0,
    minHeight: 58,
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  fieldBtnFlex: {
    flex: 1,
  },
  fieldBtnFull: {
    width: '100%',
    flexGrow: 0,
    flexShrink: 0,
  },
  fieldBtnHighlight: {
    backgroundColor: '#F0F7FF',
    borderColor: '#BFDBFE',
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 4,
    minWidth: 0,
  },
  fieldLabel: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
    color: '#64748B',
    flexShrink: 1,
  },
  fieldLabelStandalone: {
    marginBottom: 4,
  },
  fieldOwnTag: {
    fontSize: 9.5,
    lineHeight: 13,
    fontWeight: '800',
    color: '#0066FF',
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
    flexShrink: 0,
  },
  fieldValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 20,
    minWidth: 0,
  },
  fieldValue: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    color: '#0F172A',
  },
  fieldValueStrong: {
    color: '#0A3D91',
    fontWeight: '700',
  },
  fieldPlaceholder: {
    color: '#94A3B8',
    fontWeight: '500',
  },
  toolsRow: {
    width: '100%',
    minWidth: 0,
    gap: 9,
  },
  toolsRowWide: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchBox: {
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 11,
    height: 42,
  },
  searchBoxWide: {
    flex: 1,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    color: '#0F172A',
    paddingVertical: 0,
  },
  actionBtnRow: {
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 11,
    height: 38,
    borderRadius: 10,
    flexGrow: 1,
  },
  actionBtnGroup: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  actionBtnGroupActive: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
  },
  actionBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  actionBtnGroupText: { color: '#0066FF' },
  actionBtnGroupTextActive: { color: '#FFFFFF' },
  actionBtnOutline: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  actionBtnOutlineText: { fontSize: 12.5, fontWeight: '700', color: '#334155' },
  actionBtnExport: { backgroundColor: '#059669' },
  actionBtnDisabled: { opacity: 0.48 },
  actionBtnExportText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  summaryText: {
    flex: 1,
    fontSize: 11.5,
    color: '#475569',
    lineHeight: 16,
  },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 2,
    gap: 2,
  },
  viewToggleBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
  },
  viewToggleBtnActive: { backgroundColor: '#0066FF' },

  /* States */
  stateBox: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 32,
    paddingHorizontal: 18,
    alignItems: 'center',
    gap: 8,
  },
  errorIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateTitle: { fontSize: 15.5, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
  stateDesc: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 420,
  },
  retryBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0066FF',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 11,
  },
  retryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  emptyQuickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  emptyQuickPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0066FF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  emptyQuickPrimaryText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  emptyQuickBtn: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  emptyQuickBtnText: { color: '#0066FF', fontSize: 12.5, fontWeight: '700' },

  /* Month groups & cards */
  monthGroupBlock: { gap: 8 },
  monthBannerCard: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 13,
    paddingHorizontal: 13,
    paddingVertical: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  monthBannerTable: {
    backgroundColor: '#ECFDF5',
    borderBottomWidth: 1,
    borderBottomColor: '#A7F3D0',
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  monthBannerTitle: { fontSize: 13.5, fontWeight: '800', color: '#065F46' },
  monthBannerMoney: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#047857',
    fontVariant: ['tabular-nums'],
  },
  monthBannerSubMobile: { width: '100%', fontSize: 11.5, color: '#047857', fontWeight: '500' },
  monthBannerMeta: { fontSize: 12.5, fontWeight: '600', color: '#047857' },
  cardListWrap: { width: '100%', minWidth: 0, gap: 10 },
  cardListInner: { gap: 9 },
  txCard: {
    width: '100%',
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 13,
    gap: 9,
  },
  txTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  txContractWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  txContractText: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  txMoneyText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#059669',
    fontVariant: ['tabular-nums'],
  },
  txBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  txTypePill: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: '64%',
  },
  txTypeText: { fontSize: 11.5, fontWeight: '700', color: '#334155' },
  txDateWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  txDateText: { fontSize: 11.5, color: '#64748B', fontWeight: '500' },
  txPeopleRow: { flexDirection: 'row', gap: 8 },
  txPersonBox: {
    flex: 1,
    minWidth: 0,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderWidth: 1,
  },
  txPersonBoxPrimary: { backgroundColor: '#F0F7FF', borderColor: '#DBEAFE' },
  txPersonBoxSupport: { backgroundColor: '#ECFDF5', borderColor: '#D1FAE5' },
  txPersonLabel: { fontSize: 10, fontWeight: '700', color: '#64748B' },
  txPersonValuePrimary: { fontSize: 12.5, fontWeight: '700', color: '#0A3D91', marginTop: 1 },
  txPersonValueSupport: { fontSize: 12.5, fontWeight: '700', color: '#047857', marginTop: 1 },
  txEquipRow: { flexDirection: 'row', gap: 6 },
  txEquipPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  txEquipLabel: { fontSize: 11, fontWeight: '600', color: '#94A3B8' },
  txEquipVal: {
    fontSize: 12,
    fontWeight: '800',
    color: '#94A3B8',
    fontVariant: ['tabular-nums'],
  },

  /* Desktop table */
  tableCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  tableScrollContent: { minWidth: '100%' },
  tableMinWrap: { minWidth: 1080, flexGrow: 1 },
  tblHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingVertical: 11,
    paddingHorizontal: 10,
  },
  tblHeadCell: { fontSize: 11.5, fontWeight: '800', color: '#475569', paddingHorizontal: 6 },
  tblRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  tblRowAlt: { backgroundColor: '#FAFCFF' },
  tblCell: { fontSize: 12.5, color: '#0F172A', paddingHorizontal: 6 },
  tblBold: { fontWeight: '700' },
  tblPrimary: { color: '#0A3D91', fontWeight: '600' },
  tblNum: { textAlign: 'right', fontVariant: ['tabular-nums'] },
  tblMoney: {
    textAlign: 'right',
    fontWeight: '700',
    color: '#059669',
    fontVariant: ['tabular-nums'],
  },
  colShd: { flex: 1.15, minWidth: 140 },
  colType: { flex: 1.25, minWidth: 155 },
  colStaff: { flex: 1.15, minWidth: 140 },
  colQty: { width: 62 },
  colMoney: { width: 120 },
  colDate: { width: 104 },

  loadMoreBtn: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  loadMoreText: { fontSize: 13, fontWeight: '700', color: '#0066FF' },

  /* Modals */
  modalBackdropCenter: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalBackdropSheet: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.48)',
    justifyContent: 'flex-end',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  calendarCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calendarTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  calendarNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  calendarNavBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarMonthLabel: { fontSize: 14.5, fontWeight: '800', color: '#0F172A' },
  calendarWeekRow: { flexDirection: 'row', marginBottom: 4 },
  calendarWeekText: {
    width: '14.2857%',
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
    paddingVertical: 4,
  },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarCellWrap: { width: '14.2857%', padding: 2, alignItems: 'center' },
  calendarDayBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarDayToday: { backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#93C5FD' },
  calendarDaySelected: { backgroundColor: '#0066FF' },
  calendarDayText: { fontSize: 13.5, fontWeight: '600', color: '#0F172A' },
  calendarDayTodayText: { color: '#0066FF', fontWeight: '800' },
  calendarDaySelectedText: { color: '#FFFFFF', fontWeight: '800' },
  calendarFooter: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  calendarFooterGhost: {
    flex: 1,
    height: 40,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarFooterGhostText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  calendarFooterPrimary: {
    flex: 1,
    height: 40,
    borderRadius: 11,
    backgroundColor: '#0066FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarFooterPrimaryText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

  sheetCard: {
    width: '100%',
    maxWidth: '100%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
    maxHeight: '80%',
  },
  sheetCardWide: {
    maxWidth: 440,
    borderRadius: 20,
    paddingTop: 16,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  sheetSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  sheetSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 11,
    paddingHorizontal: 11,
    height: 42,
    marginBottom: 10,
  },
  sheetSearchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 0,
  },
  sheetList: { maxHeight: 360, flexGrow: 0 },
  sheetOption: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 11,
    marginBottom: 4,
  },
  sheetOptionPinned: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sheetOptionActive: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  sheetOptionCol: { flex: 1, minWidth: 0 },
  sheetOptionTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheetOptionText: { fontSize: 14, fontWeight: '700', color: '#1E293B', flexShrink: 1 },
  sheetOptionTextActive: { color: '#0066FF', fontWeight: '800' },
  sheetOptionMeta: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  ownBadge: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    flexShrink: 0,
  },
  ownBadgeText: { fontSize: 10, fontWeight: '800', color: '#0066FF' },
  sheetEmpty: { paddingVertical: 26, alignItems: 'center', gap: 8 },
  sheetEmptyText: { fontSize: 13, color: '#64748B' },
});
