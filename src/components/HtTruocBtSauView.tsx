import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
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
import * as ImagePicker from 'expo-image-picker';
import { MessageSquareText, PhoneCall, Upload } from 'lucide-react-native';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Copy,
  Image as ImageIcon,
  Send,
  Sparkles,
  Trash2,
  User,
  X,
} from './AppIcon';
import { CONFIG } from '../config';
import { Alert } from '../utils/alert';
import { normalizePickedImageToDataUri } from '../utils/imageUploadHelper';
import { EmployeeProfile } from '../services/sheetAuthService';
import {
  addDaysToHtBtIso,
  appendHtBtRecentHistory,
  buildCustomerUnreachableSms,
  buildHtBtIsoDate,
  formatHtBtIsoToVn,
  getHtBtTodayIso,
  getHtBtVnDateParts,
  HT_BT_TASK_LABEL,
  HtTruocBtSauCause,
  HtTruocBtSauHistoryEntry,
  isRescheduleCause,
  isUnreachableCause,
  isValidHtBtIsoDate,
  loadHtBtRecentHistory,
  normalizeHtBtRescheduleTime,
  normalizeHtBtShd,
  submitHtTruocBtSau,
  validateHtTruocBtSauForm,
} from '../services/htTruocBtSauService';

interface HtTruocBtSauViewProps {
  token: string;
  profile: EmployeeProfile;
  onBack: () => void;
}

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const QUICK_TIME_SLOTS = [
  '08:00',
  '09:00',
  '10:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '19:00',
];
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) =>
  i < 10 ? `0${i}` : String(i)
);
const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, i) =>
  i < 10 ? `0${i}` : String(i)
);

/* ===================== Modal Chọn Ngày Hẹn Lại (Web & Mobile) ===================== */

interface RescheduleDateModalProps {
  visible: boolean;
  valueIso: string;
  onSelect: (iso: string) => void;
  onClear: () => void;
  onClose: () => void;
}

const RescheduleDateModal: React.FC<RescheduleDateModalProps> = ({
  visible,
  valueIso,
  onSelect,
  onClear,
  onClose,
}) => {
  const todayIso = useMemo(() => getHtBtTodayIso(), [visible]);
  const tomorrowIso = useMemo(() => addDaysToHtBtIso(todayIso, 1), [todayIso]);
  const dayAfterIso = useMemo(() => addDaysToHtBtIso(todayIso, 2), [todayIso]);

  const [viewYear, setViewYear] = useState<number>(() => getHtBtVnDateParts().year);
  const [viewMonth, setViewMonth] = useState<number>(() => getHtBtVnDateParts().month);

  useEffect(() => {
    if (!visible) return;
    if (isValidHtBtIsoDate(valueIso)) {
      const [y, m] = valueIso.split('-').map(Number);
      setViewYear(y);
      setViewMonth(m);
    } else {
      const now = getHtBtVnDateParts();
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
      const iso = buildHtBtIsoDate(viewYear, viewMonth, d);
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
        style={styles.modalBackdrop}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.pickerCard}
          onPress={() => {}}
        >
          <View style={styles.pickerHeader}>
            <View style={styles.pickerHeaderLeft}>
              <Calendar size={17} color="#0066FF" />
              <Text style={styles.pickerTitle}>Chọn ngày hẹn lại</Text>
            </View>
            <TouchableOpacity
              style={styles.pickerCloseBtn}
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={18} color="#475569" />
            </TouchableOpacity>
          </View>

          <View style={styles.quickChipRow}>
            {[
              { label: 'Hôm nay', iso: todayIso },
              { label: 'Ngày mai', iso: tomorrowIso },
              { label: 'Ngày kia', iso: dayAfterIso },
            ].map((chip) => {
              const active = valueIso === chip.iso;
              return (
                <TouchableOpacity
                  key={chip.label}
                  style={[styles.quickChip, active && styles.quickChipActive]}
                  onPress={() => {
                    onSelect(chip.iso);
                    onClose();
                  }}
                >
                  <Text
                    style={[
                      styles.quickChipText,
                      active && styles.quickChipTextActive,
                    ]}
                  >
                    {chip.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.calendarNavRow}>
            <TouchableOpacity
              style={styles.calendarNavBtn}
              onPress={() => shiftMonth(-1)}
            >
              <ChevronLeft size={18} color="#0F172A" />
            </TouchableOpacity>
            <Text style={styles.calendarMonthLabel}>
              Tháng {viewMonth} / {viewYear}
            </Text>
            <TouchableOpacity
              style={styles.calendarNavBtn}
              onPress={() => shiftMonth(1)}
            >
              <ChevronRight size={18} color="#0F172A" />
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

          <View style={styles.pickerFooter}>
            <TouchableOpacity
              style={styles.pickerGhostBtn}
              onPress={() => {
                onClear();
                onClose();
              }}
            >
              <Text style={styles.pickerGhostBtnText}>Xóa ngày</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.pickerPrimaryBtn}
              onPress={() => {
                onSelect(todayIso);
                onClose();
              }}
            >
              <Text style={styles.pickerPrimaryBtnText}>Hôm nay</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

/* ===================== Modal Chọn Giờ Hẹn Lại (Web & Mobile) ===================== */

interface RescheduleTimeModalProps {
  visible: boolean;
  valueTime: string;
  onSelect: (time: string) => void;
  onClear: () => void;
  onClose: () => void;
}

const RescheduleTimeModal: React.FC<RescheduleTimeModalProps> = ({
  visible,
  valueTime,
  onSelect,
  onClear,
  onClose,
}) => {
  const [hour, setHour] = useState('09');
  const [minute, setMinute] = useState('00');

  useEffect(() => {
    if (!visible) return;
    const norm = normalizeHtBtRescheduleTime(valueTime);
    if (norm) {
      const [h, m] = norm.split(':');
      setHour(h);
      setMinute(m);
    } else {
      setHour('09');
      setMinute('00');
    }
  }, [visible, valueTime]);

  const currentSelection = `${hour}:${minute}`;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity
        style={styles.modalBackdrop}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.pickerCard}
          onPress={() => {}}
        >
          <View style={styles.pickerHeader}>
            <View style={styles.pickerHeaderLeft}>
              <Clock size={17} color="#0066FF" />
              <Text style={styles.pickerTitle}>Chọn giờ hẹn lại</Text>
            </View>
            <TouchableOpacity
              style={styles.pickerCloseBtn}
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={18} color="#475569" />
            </TouchableOpacity>
          </View>

          <Text style={styles.timeSectionLabel}>Khung giờ gợi ý nhanh</Text>
          <View style={styles.quickTimeGrid}>
            {QUICK_TIME_SLOTS.map((slot) => {
              const active = currentSelection === slot;
              return (
                <TouchableOpacity
                  key={slot}
                  style={[styles.quickChip, active && styles.quickChipActive]}
                  onPress={() => {
                    onSelect(slot);
                    onClose();
                  }}
                >
                  <Text
                    style={[
                      styles.quickChipText,
                      active && styles.quickChipTextActive,
                    ]}
                  >
                    {slot}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.timeSectionLabel}>Hoặc chọn giờ / phút chi tiết</Text>
          <View style={styles.timeColumnsWrap}>
            <View style={styles.timeColumn}>
              <Text style={styles.timeColumnTitle}>Giờ</Text>
              <ScrollView
                style={styles.timeList}
                showsVerticalScrollIndicator={false}
              >
                {HOUR_OPTIONS.map((h) => {
                  const active = h === hour;
                  return (
                    <TouchableOpacity
                      key={h}
                      style={[
                        styles.timeCell,
                        active && styles.timeCellActive,
                      ]}
                      onPress={() => setHour(h)}
                    >
                      <Text
                        style={[
                          styles.timeCellText,
                          active && styles.timeCellTextActive,
                        ]}
                      >
                        {h} giờ
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            <View style={styles.timeColumn}>
              <Text style={styles.timeColumnTitle}>Phút</Text>
              <ScrollView
                style={styles.timeList}
                showsVerticalScrollIndicator={false}
              >
                {MINUTE_OPTIONS.map((m) => {
                  const active = m === minute;
                  return (
                    <TouchableOpacity
                      key={m}
                      style={[
                        styles.timeCell,
                        active && styles.timeCellActive,
                      ]}
                      onPress={() => setMinute(m)}
                    >
                      <Text
                        style={[
                          styles.timeCellText,
                          active && styles.timeCellTextActive,
                        ]}
                      >
                        {m} phút
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          </View>

          <View style={styles.pickerFooter}>
            <TouchableOpacity
              style={styles.pickerGhostBtn}
              onPress={() => {
                onClear();
                onClose();
              }}
            >
              <Text style={styles.pickerGhostBtnText}>Xóa giờ</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.pickerPrimaryBtn}
              onPress={() => {
                onSelect(currentSelection);
                onClose();
              }}
            >
              <Text style={styles.pickerPrimaryBtnText}>
                Xác nhận ({currentSelection})
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

async function copySmsCrossPlatform(text: string): Promise<'copied' | 'shared' | 'failed'> {
  if (Platform.OS === 'web') {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return 'copied';
      }
    } catch {
      // fallback textarea
    }
    try {
      if (typeof document !== 'undefined') {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) return 'copied';
      }
    } catch {
      return 'failed';
    }
    return 'failed';
  }

  try {
    await Share.share({
      message: text,
      title: 'Tin nhắn gửi khách hàng FPT Telecom',
    });
    return 'shared';
  } catch {
    return 'failed';
  }
}

function formatTimeLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mi} • ${dd}/${mm}`;
}

export const HtTruocBtSauView: React.FC<HtTruocBtSauViewProps> = ({
  token,
  profile,
  onBack,
}) => {
  const { width } = useWindowDimensions();
  const isWide = width >= 760;

  const [shd, setShd] = useState('');
  const [cause, setCause] = useState<HtTruocBtSauCause | ''>('');
  const [rescheduleDateIso, setRescheduleDateIso] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [showDateModal, setShowDateModal] = useState(false);
  const [showTimeModal, setShowTimeModal] = useState(false);

  const [image1PreviewUri, setImage1PreviewUri] = useState('');
  const [image1DataUri, setImage1DataUri] = useState('');
  const [image2PreviewUri, setImage2PreviewUri] = useState('');
  const [image2DataUri, setImage2DataUri] = useState('');

  const [showSmsSuggestion, setShowSmsSuggestion] = useState(false);
  const [smsActionFeedback, setSmsActionFeedback] = useState('');
  const [pickingSlot, setPickingSlot] = useState<1 | 2 | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lastSuccess, setLastSuccess] = useState<{
    id: string;
    shd: string;
    cause: string;
    rescheduleDate?: string;
    rescheduleTime?: string;
  } | null>(null);
  const [recentHistory, setRecentHistory] = useState<HtTruocBtSauHistoryEntry[]>([]);

  useEffect(() => {
    let active = true;
    loadHtBtRecentHistory(profile.email).then((items) => {
      if (active) setRecentHistory(items);
    });
    return () => {
      active = false;
    };
  }, [profile.email]);

  const isRescheduled = useMemo(() => isRescheduleCause(cause), [cause]);
  const isUnreachable = useMemo(() => isUnreachableCause(cause), [cause]);

  const suggestedSmsText = useMemo(
    () => buildCustomerUnreachableSms(profile.name),
    [profile.name]
  );

  // Tự ẩn gợi ý tin nhắn khi không chọn "KH liên hệ không được"
  useEffect(() => {
    if (!isUnreachable) {
      setShowSmsSuggestion(false);
      setSmsActionFeedback('');
    }
  }, [isUnreachable]);

  // Tự xóa ngày/giờ hẹn lại khi không chọn "KHG hẹn lại"
  useEffect(() => {
    if (!isRescheduled) {
      setRescheduleDateIso('');
      setRescheduleTime('');
      setShowDateModal(false);
      setShowTimeModal(false);
    }
  }, [isRescheduled]);

  const handleShdChange = useCallback((raw: string) => {
    setShd(String(raw || '').toUpperCase());
  }, []);

  const handleLoadSmsSuggestion = useCallback(async () => {
    setShowSmsSuggestion(true);
    setSmsActionFeedback('');
    if (Platform.OS === 'web') {
      const status = await copySmsCrossPlatform(suggestedSmsText);
      if (status === 'copied') {
        setSmsActionFeedback('Đã tải và tự động sao chép tin nhắn mẫu.');
      } else {
        setSmsActionFeedback('Đã tải gợi ý tin nhắn mẫu bên dưới.');
      }
    } else {
      setSmsActionFeedback('Đã tải gợi ý tin nhắn mẫu. Chạm Sao chép / Gửi SMS để dùng ngay.');
    }
  }, [suggestedSmsText]);

  const handleCopySms = useCallback(async () => {
    const status = await copySmsCrossPlatform(suggestedSmsText);
    if (status === 'copied') {
      setSmsActionFeedback('Đã sao chép tin nhắn vào bộ nhớ tạm.');
    } else if (status === 'shared') {
      setSmsActionFeedback('Đã mở bảng chia sẻ tin nhắn.');
    } else {
      Alert.alert(
        'Tin nhắn gợi ý',
        'Vui lòng nhấn giữ vào khung nội dung bên dưới để sao chép thủ công.'
      );
    }
  }, [suggestedSmsText]);

  const handleOpenSmsApp = useCallback(async () => {
    try {
      const separator = Platform.OS === 'ios' ? '&' : '?';
      const url = `sms:${separator}body=${encodeURIComponent(suggestedSmsText)}`;
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        await handleCopySms();
      }
    } catch {
      await handleCopySms();
    }
  }, [suggestedSmsText, handleCopySms]);

  const handlePickImage = useCallback(
    async (slot: 1 | 2, fromCamera: boolean) => {
      const slotLabel =
        slot === 1 ? 'Ảnh cuộc gọi KH' : 'Ảnh tin nhắn cho KH';
      try {
        setPickingSlot(slot);

        if (Platform.OS !== 'web') {
          if (fromCamera) {
            const perm = await ImagePicker.requestCameraPermissionsAsync();
            if (!perm.granted) {
              Alert.alert(
                'Cần cấp quyền Camera',
                `Vui lòng cho phép ứng dụng sử dụng Camera để chụp ${slotLabel}.`
              );
              return;
            }
          } else {
            const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!perm.granted) {
              Alert.alert(
                'Cần cấp quyền Thư viện',
                `Vui lòng cho phép ứng dụng truy cập Thư viện ảnh để chọn ${slotLabel}.`
              );
              return;
            }
          }
        }

        const result = fromCamera
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              quality: 0.6,
              base64: true,
              exif: false,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              quality: 0.6,
              base64: true,
              exif: false,
            });

        if (!result.canceled && result.assets && result.assets[0]) {
          const asset = result.assets[0];
          const dataUri = await normalizePickedImageToDataUri(asset, 1280, 0.72);
          if (!dataUri) {
            Alert.alert(
              'Lỗi đọc hình ảnh',
              `Không thể chuẩn hóa ${slotLabel}. Vui lòng chọn hoặc chụp lại ảnh khác.`
            );
            return;
          }
          if (slot === 1) {
            setImage1PreviewUri(asset.uri || dataUri);
            setImage1DataUri(dataUri);
          } else {
            setImage2PreviewUri(asset.uri || dataUri);
            setImage2DataUri(dataUri);
          }
        }
      } catch {
        Alert.alert(
          'Lỗi',
          `Không thể mở Camera hoặc Thư viện ảnh để chọn ${slotLabel}.`
        );
      } finally {
        setPickingSlot(null);
      }
    },
    []
  );

  const missingChecklist = useMemo(() => {
    const items: string[] = [];
    if (!normalizeHtBtShd(shd)) items.push('SHD');
    if (!cause) items.push('Nguyên nhân');
    if (isRescheduled && !isValidHtBtIsoDate(rescheduleDateIso)) {
      items.push('Ngày hẹn lại');
    }
    if (isRescheduled && !normalizeHtBtRescheduleTime(rescheduleTime)) {
      items.push('Giờ hẹn lại');
    }
    if (!image1DataUri) items.push('Ảnh cuộc gọi KH');
    if (!image2DataUri) items.push('Ảnh tin nhắn cho KH');
    return items;
  }, [
    shd,
    cause,
    isRescheduled,
    rescheduleDateIso,
    rescheduleTime,
    image1DataUri,
    image2DataUri,
  ]);

  const handleSubmit = useCallback(async () => {
    if (submitting) return;

    const validation = validateHtTruocBtSauForm({
      shd,
      cause,
      image1DataUri,
      image2DataUri,
      rescheduleDateIso,
      rescheduleTime,
    });

    if (!validation.ok || !validation.normalizedCause) {
      Alert.alert(
        'Thiếu hoặc sai thông tin',
        validation.error || 'Vui lòng kiểm tra lại dữ liệu.'
      );
      return;
    }

    setSubmitting(true);
    setLastSuccess(null);

    try {
      const res = await submitHtTruocBtSau({
        token,
        email: profile.email,
        shd: validation.normalizedShd,
        cause: validation.normalizedCause,
        image1DataUri,
        image2DataUri,
        rescheduleDateIso,
        rescheduleTime,
      });

      if (!res.ok) {
        Alert.alert(
          res.needsCodeDeploy ? 'Cần cập nhật Code.gs' : 'Không thể gửi yêu cầu',
          res.msg || 'Đã có lỗi xảy ra khi gửi dữ liệu.'
        );
        return;
      }

      const submittedId = res.id || 'Mới';
      const submittedShd = res.shd || validation.normalizedShd;
      const submittedCause = res.cause || validation.normalizedCause;
      const submittedDate = res.rescheduleDate || '';
      const submittedTime = res.rescheduleTime || '';

      setLastSuccess({
        id: submittedId,
        shd: submittedShd,
        cause: submittedCause,
        rescheduleDate: submittedDate,
        rescheduleTime: submittedTime,
      });

      const updatedHistory = await appendHtBtRecentHistory(profile.email, {
        id: submittedId,
        shd: submittedShd,
        cause: submittedCause,
        task: HT_BT_TASK_LABEL,
        submittedAt: new Date().toISOString(),
        rescheduleDate: submittedDate,
        rescheduleTime: submittedTime,
      });
      setRecentHistory(updatedHistory);

      // Xóa trắng form để sẵn sàng nhập hợp đồng kế tiếp
      setShd('');
      setCause('');
      setRescheduleDateIso('');
      setRescheduleTime('');
      setImage1PreviewUri('');
      setImage1DataUri('');
      setImage2PreviewUri('');
      setImage2DataUri('');
      setShowSmsSuggestion(false);
      setSmsActionFeedback('');

      if (res.rescheduleNotPersisted) {
        Alert.alert(
          'Cần cập nhật Code.gs trên Apps Script',
          `Yêu cầu #${submittedId} (${submittedShd}) đã gửi nhưng ${res.msg}`
        );
      } else {
        const appointmentSuffix =
          submittedDate && submittedTime
            ? ` (Hẹn lại: ${submittedTime} ngày ${submittedDate})`
            : '';
        Alert.alert(
          'Gửi thành công',
          `Đã ghi nhận yêu cầu HT Trước - BT Sau (#${submittedId}) cho hợp đồng ${submittedShd}${appointmentSuffix}.`
        );
      }
    } catch {
      Alert.alert('Lỗi', 'Không thể gửi yêu cầu lúc này. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }, [
    submitting,
    shd,
    cause,
    rescheduleDateIso,
    rescheduleTime,
    image1DataUri,
    image2DataUri,
    token,
    profile.email,
  ]);

  const renderImagePickerControls = (
    slot: 1 | 2,
    previewUri: string,
    hasData: boolean,
    emptyHint: string
  ) => {
    const isBusy = pickingSlot === slot;
    if (hasData && previewUri) {
      return (
        <View style={styles.previewWrap}>
          <View style={styles.previewImageFrame}>
            <Image
              source={{ uri: previewUri }}
              style={styles.previewImage}
              resizeMode="contain"
            />
          </View>
          <View style={styles.previewFooter}>
            <View style={styles.readyBadge}>
              <CheckCircle2 size={15} color="#059669" />
              <Text style={styles.readyBadgeText}>Ảnh hợp lệ • Sẵn sàng gửi</Text>
            </View>
            <View style={styles.previewActions}>
              <TouchableOpacity
                style={styles.secondaryActionBtn}
                onPress={() => handlePickImage(slot, false)}
                disabled={isBusy || submitting}
              >
                <Upload size={14} color="#1D4ED8" />
                <Text style={styles.secondaryActionText}>Đổi ảnh</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.dangerActionBtn}
                onPress={() => {
                  if (slot === 1) {
                    setImage1PreviewUri('');
                    setImage1DataUri('');
                  } else {
                    setImage2PreviewUri('');
                    setImage2DataUri('');
                  }
                }}
                disabled={submitting}
              >
                <Trash2 size={14} color="#DC2626" />
                <Text style={styles.dangerActionText}>Xóa</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.uploadEmptyBox}>
        <Text style={styles.uploadEmptyHint}>{emptyHint}</Text>
        {isBusy ? (
          <View style={styles.pickingLoader}>
            <ActivityIndicator size="small" color="#0066FF" />
            <Text style={styles.pickingLoaderText}>Đang xử lý ảnh...</Text>
          </View>
        ) : Platform.OS === 'web' ? (
          <TouchableOpacity
            style={styles.uploadPrimaryBtn}
            onPress={() => handlePickImage(slot, false)}
            disabled={submitting}
            activeOpacity={0.85}
          >
            <Upload size={17} color="#FFFFFF" />
            <Text style={styles.uploadPrimaryBtnText}>Chọn / Chụp ảnh tải lên</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.uploadBtnRow}>
            <TouchableOpacity
              style={[styles.uploadPrimaryBtn, styles.flexOne]}
              onPress={() => handlePickImage(slot, true)}
              disabled={submitting}
              activeOpacity={0.85}
            >
              <Camera size={17} color="#FFFFFF" />
              <Text style={styles.uploadPrimaryBtnText}>Chụp ảnh</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.uploadOutlineBtn, styles.flexOne]}
              onPress={() => handlePickImage(slot, false)}
              disabled={submitting}
              activeOpacity={0.85}
            >
              <ImageIcon size={17} color="#0066FF" />
              <Text style={styles.uploadOutlineBtnText}>Thư viện</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      {/* Thanh tiêu đề Gradient đồng bộ nhận diện NextSu AI */}
      <LinearGradient
        colors={['#0A1931', '#0F3D8C', '#0072FF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View style={[styles.headerInner, isWide && styles.centeredMax]}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={onBack}
            activeOpacity={0.8}
          >
            <ArrowLeft size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.headerTextWrap}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              HT Trước - BT Sau
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {HT_BT_TASK_LABEL}
            </Text>
          </View>
          <View style={styles.headerPill}>
            <ClipboardCheck size={14} color="#BFDBFE" />
            <Text style={styles.headerPillText}>2 ảnh</Text>
          </View>
        </View>
      </LinearGradient>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isWide && styles.scrollContentWide,
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.bodyWrap, isWide && styles.centeredMax]}>
          {/* Thông báo kết quả gửi thành công gần nhất */}
          {lastSuccess && (
            <View style={styles.successBanner}>
              <CheckCircle2 size={20} color="#059669" />
              <View style={styles.flexOne}>
                <Text style={styles.successBannerTitle}>
                  Đã gửi thành công • Mã #{lastSuccess.id}
                </Text>
                <Text style={styles.successBannerDesc}>
                  SHD: {lastSuccess.shd} • {lastSuccess.cause}
                  {lastSuccess.rescheduleDate && lastSuccess.rescheduleTime
                    ? ` (${lastSuccess.rescheduleTime} ${lastSuccess.rescheduleDate})`
                    : ''}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setLastSuccess(null)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <X size={16} color="#047857" />
              </TouchableOpacity>
            </View>
          )}

          {/* Khối 1: Tác vụ & Thông tin nhân sự đang đăng nhập */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.sectionIconBox}>
                <User size={16} color="#0066FF" />
              </View>
              <Text style={styles.cardTitle}>Thông tin tác vụ & nhân sự</Text>
            </View>

            <View style={styles.lockedTaskBox}>
              <Text style={styles.fieldLabelMuted}>Tác vụ</Text>
              <Text style={styles.lockedTaskValue}>{HT_BT_TASK_LABEL}</Text>
            </View>

            <View style={styles.staffMetaGrid}>
              <View style={styles.staffMetaItem}>
                <Text style={styles.staffMetaLabel}>Account Inside</Text>
                <Text style={styles.staffMetaValue} numberOfLines={1}>
                  {profile.inside || 'Chưa có'}
                </Text>
              </View>
              <View style={styles.staffMetaItem}>
                <Text style={styles.staffMetaLabel}>MSNV</Text>
                <Text style={styles.staffMetaValue} numberOfLines={1}>
                  {profile.code || 'Chưa có'}
                </Text>
              </View>
              <View style={[styles.staffMetaItem, styles.staffMetaFull]}>
                <Text style={styles.staffMetaLabel}>Email</Text>
                <Text style={styles.staffMetaValue} numberOfLines={1}>
                  {profile.email || 'Chưa có'}
                </Text>
              </View>
            </View>
          </View>

          {/* Khối 2: Số hợp đồng, Nguyên nhân & Ngày/Giờ hẹn lại */}
          <View style={styles.card}>
            <View style={styles.fieldHeaderRow}>
              <Text style={styles.fieldLabel}>
                Số Hợp Đồng (SHD) <Text style={styles.reqStar}>*</Text>
              </Text>
              <Text style={styles.fieldHintInline}>Tự ghi hoa tất cả</Text>
            </View>
            <View style={styles.inputRow}>
              <TextInput
                style={styles.textInput}
                value={shd}
                onChangeText={handleShdChange}
                placeholder="VD: SGFDL123456 hoặc HND123456"
                placeholderTextColor="#94A3B8"
                autoCapitalize="characters"
                autoCorrect={false}
                editable={!submitting}
              />
              {shd.length > 0 && !submitting && (
                <TouchableOpacity
                  style={styles.clearInputBtn}
                  onPress={() => setShd('')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <X size={16} color="#64748B" />
                </TouchableOpacity>
              )}
            </View>

            <View style={[styles.fieldHeaderRow, { marginTop: 18 }]}>
              <Text style={styles.fieldLabel}>
                Nguyên nhân <Text style={styles.reqStar}>*</Text>
              </Text>
            </View>

            <View style={styles.causeList}>
              {CONFIG.HT_TRUOC_BT_SAU_CAUSE_OPTIONS.map((option) => {
                const selected = cause === option;
                return (
                  <TouchableOpacity
                    key={option}
                    style={[
                      styles.causeOptionCard,
                      selected && styles.causeOptionCardActive,
                    ]}
                    onPress={() => setCause(option)}
                    disabled={submitting}
                    activeOpacity={0.82}
                  >
                    <View
                      style={[
                        styles.radioCircle,
                        selected && styles.radioCircleActive,
                      ]}
                    >
                      {selected && <Check size={13} color="#FFFFFF" />}
                    </View>
                    <View style={styles.flexOne}>
                      <Text
                        style={[
                          styles.causeOptionText,
                          selected && styles.causeOptionTextActive,
                        ]}
                      >
                        {option}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* DatePicker Ngày & Giờ hẹn lại (chỉ hiện khi chọn KHG hẹn lại) */}
            {isRescheduled && (
              <View style={styles.rescheduleBox}>
                <View style={styles.rescheduleHeader}>
                  <Calendar size={15} color="#0F3D8C" />
                  <Text style={styles.rescheduleTitle}>
                    Thời gian khách hàng hẹn lại <Text style={styles.reqStar}>*</Text>
                  </Text>
                </View>

                <View style={styles.rescheduleRow}>
                  <TouchableOpacity
                    style={[
                      styles.dateTimeFieldBtn,
                      Boolean(rescheduleDateIso) && styles.dateTimeFieldBtnFilled,
                    ]}
                    onPress={() => setShowDateModal(true)}
                    disabled={submitting}
                    activeOpacity={0.82}
                  >
                    <Text style={styles.dateTimeFieldLabel}>Ngày hẹn lại</Text>
                    <View style={styles.dateTimeValueRow}>
                      <Calendar
                        size={16}
                        color={rescheduleDateIso ? '#0066FF' : '#94A3B8'}
                      />
                      <Text
                        style={[
                          styles.dateTimeFieldValue,
                          !rescheduleDateIso && styles.dateTimePlaceholder,
                        ]}
                      >
                        {rescheduleDateIso
                          ? formatHtBtIsoToVn(rescheduleDateIso)
                          : 'Chọn ngày'}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.dateTimeFieldBtn,
                      Boolean(rescheduleTime) && styles.dateTimeFieldBtnFilled,
                    ]}
                    onPress={() => setShowTimeModal(true)}
                    disabled={submitting}
                    activeOpacity={0.82}
                  >
                    <Text style={styles.dateTimeFieldLabel}>Giờ hẹn lại</Text>
                    <View style={styles.dateTimeValueRow}>
                      <Clock
                        size={16}
                        color={rescheduleTime ? '#0066FF' : '#94A3B8'}
                      />
                      <Text
                        style={[
                          styles.dateTimeFieldValue,
                          !rescheduleTime && styles.dateTimePlaceholder,
                        ]}
                      >
                        {rescheduleTime || 'Chọn giờ'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {/* Khối 3: Hinh_anh_1 — Ảnh cuộc gọi KH (bắt buộc) */}
          <View style={styles.card}>
            <View style={styles.imageSectionHeader}>
              <View style={[styles.sectionIconBox, { backgroundColor: '#EFF6FF' }]}>
                <PhoneCall size={16} color="#0066FF" />
              </View>
              <View style={styles.flexOne}>
                <Text style={styles.cardTitle}>
                  Ảnh cuộc gọi KH <Text style={styles.reqStar}>*</Text>
                </Text>
              </View>
              <View style={styles.requiredBadge}>
                <Text style={styles.requiredBadgeText}>Bắt buộc</Text>
              </View>
            </View>

            {renderImagePickerControls(
              1,
              image1PreviewUri,
              Boolean(image1DataUri),
              'Đính kèm ảnh chụp lịch sử cuộc gọi đã liên hệ khách hàng'
            )}
          </View>

          {/* Khối 4: Hinh_anh_2 — Ảnh tin nhắn cho KH (bắt buộc) + Nút gợi ý chủ động */}
          <View style={styles.card}>
            <View style={styles.imageSectionHeader}>
              <View style={[styles.sectionIconBox, { backgroundColor: '#EEF2FF' }]}>
                <MessageSquareText size={16} color="#4F46E5" />
              </View>
              <View style={styles.flexOne}>
                <Text style={styles.cardTitle}>
                  Ảnh tin nhắn cho KH <Text style={styles.reqStar}>*</Text>
                </Text>
              </View>
              <View style={styles.requiredBadge}>
                <Text style={styles.requiredBadgeText}>Bắt buộc</Text>
              </View>
            </View>

            {/* Nút tải gợi ý chủ động CHỈ hiển thị khi Nguyên nhân là "KH liên hệ không được" */}
            {isUnreachable && (
              <View style={styles.smsSuggestionBox}>
                <View style={styles.smsSuggestionTop}>
                  <View style={styles.smsHeaderLeft}>
                    <Sparkles size={16} color="#4F46E5" />
                    <Text style={styles.smsSuggestionTitle}>
                      Gợi ý tin nhắn chủ động gửi KH
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.loadSmsBtn}
                    onPress={handleLoadSmsSuggestion}
                    activeOpacity={0.85}
                  >
                    <Sparkles size={14} color="#FFFFFF" />
                    <Text style={styles.loadSmsBtnText}>
                      {showSmsSuggestion ? 'Tải lại gợi ý' : 'Tải gợi ý tin nhắn'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {!showSmsSuggestion ? (
                  <Text style={styles.smsSuggestionHint}>
                    Bấm "Tải gợi ý tin nhắn" để tạo nhanh mẫu SMS mang tên{' '}
                    <Text style={{ fontWeight: '700', color: '#312E81' }}>
                      {profile.name || 'bạn'}
                    </Text>{' '}
                    gửi khách hàng rồi chụp màn hình đính kèm bên dưới.
                  </Text>
                ) : (
                  <View style={styles.smsPreviewContainer}>
                    <Text selectable style={styles.smsPreviewText}>
                      {suggestedSmsText}
                    </Text>

                    {Boolean(smsActionFeedback) && (
                      <View style={styles.smsFeedbackRow}>
                        <CheckCircle2 size={14} color="#059669" />
                        <Text style={styles.smsFeedbackText}>
                          {smsActionFeedback}
                        </Text>
                      </View>
                    )}

                    <View style={styles.smsActionRow}>
                      <TouchableOpacity
                        style={styles.smsCopyBtn}
                        onPress={handleCopySms}
                        activeOpacity={0.85}
                      >
                        <Copy size={14} color="#FFFFFF" />
                        <Text style={styles.smsCopyBtnText}>
                          {Platform.OS === 'web'
                            ? 'Sao chép tin nhắn'
                            : 'Chia sẻ / Sao chép'}
                        </Text>
                      </TouchableOpacity>
                      {Platform.OS !== 'web' && (
                        <TouchableOpacity
                          style={styles.smsOpenAppBtn}
                          onPress={handleOpenSmsApp}
                          activeOpacity={0.85}
                        >
                          <MessageSquareText size={14} color="#4F46E5" />
                          <Text style={styles.smsOpenAppBtnText}>Mở SMS</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                )}
              </View>
            )}

            {renderImagePickerControls(
              2,
              image2PreviewUri,
              Boolean(image2DataUri),
              'Đính kèm ảnh chụp tin nhắn (SMS / Zalo) đã gửi cho khách hàng'
            )}
          </View>

          {/* Gợi ý nhanh các mục còn thiếu trước khi gửi */}
          {missingChecklist.length > 0 && (
            <View style={styles.missingBox}>
              <AlertCircle size={15} color="#B45309" />
              <Text style={styles.missingText}>
                Còn thiếu: <Text style={{ fontWeight: '700' }}>{missingChecklist.join(', ')}</Text>
              </Text>
            </View>
          )}

          {/* Nút Gửi */}
          <TouchableOpacity
            style={[
              styles.submitBtn,
              (submitting || missingChecklist.length > 0) && styles.submitBtnDim,
            ]}
            onPress={handleSubmit}
            disabled={submitting}
            activeOpacity={0.88}
          >
            <LinearGradient
              colors={
                submitting
                  ? ['#64748B', '#475569']
                  : ['#0066FF', '#0072FF', '#4F46E5']
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.submitBtnGradient}
            >
              {submitting ? (
                <>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={styles.submitBtnText}>
                    Đang tải ảnh & gửi dữ liệu...
                  </Text>
                </>
              ) : (
                <>
                  <Send size={18} color="#FFFFFF" />
                  <Text style={styles.submitBtnText}>Gửi yêu cầu</Text>
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>

          {/* Lịch sử vừa gửi gần đây trên thiết bị */}
          {recentHistory.length > 0 && (
            <View style={[styles.card, { marginTop: 18 }]}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.sectionIconBox, { backgroundColor: '#ECFDF5' }]}>
                  <Clock size={15} color="#059669" />
                </View>
                <Text style={styles.cardTitle}>
                  Vừa gửi gần đây ({recentHistory.length})
                </Text>
              </View>
              {recentHistory.map((item) => (
                <View key={`${item.id}_${item.submittedAt}`} style={styles.historyRow}>
                  <View style={styles.historyIdPill}>
                    <Text style={styles.historyIdText}>#{item.id}</Text>
                  </View>
                  <View style={styles.flexOne}>
                    <Text style={styles.historyShd}>{item.shd}</Text>
                    <Text style={styles.historyCause} numberOfLines={1}>
                      {item.cause}
                      {item.rescheduleDate && item.rescheduleTime
                        ? ` • Hẹn: ${item.rescheduleTime} ${item.rescheduleDate}`
                        : ''}
                    </Text>
                  </View>
                  <Text style={styles.historyTime}>
                    {formatTimeLabel(item.submittedAt)}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      <RescheduleDateModal
        visible={showDateModal}
        valueIso={rescheduleDateIso}
        onSelect={setRescheduleDateIso}
        onClear={() => setRescheduleDateIso('')}
        onClose={() => setShowDateModal(false)}
      />

      <RescheduleTimeModal
        visible={showTimeModal}
        valueTime={rescheduleTime}
        onSelect={setRescheduleTime}
        onClear={() => setRescheduleTime('')}
        onClose={() => setShowTimeModal(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F4F7FE',
  },
  flexOne: {
    flex: 1,
  },
  centeredMax: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  header: {
    paddingTop: Platform.OS === 'ios' ? 52 : Platform.OS === 'android' ? 38 : 16,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  headerSubtitle: {
    fontSize: 12.5,
    color: '#DBEAFE',
    marginTop: 2,
  },
  headerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  headerPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#EFF6FF',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 112,
  },
  scrollContentWide: {
    paddingHorizontal: 24,
    paddingTop: 20,
  },
  bodyWrap: {
    gap: 14,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 14,
    padding: 13,
  },
  successBannerTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#065F46',
  },
  successBannerDesc: {
    fontSize: 12.5,
    color: '#047857',
    marginTop: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 12,
  },
  imageSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  sectionIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  requiredBadge: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  requiredBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  lockedTaskBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    gap: 4,
  },
  fieldLabelMuted: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  lockedTaskValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F3D8C',
  },
  staffMetaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  staffMetaItem: {
    flexGrow: 1,
    flexBasis: '46%',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  staffMetaFull: {
    flexBasis: '100%',
  },
  staffMetaLabel: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 2,
  },
  staffMetaValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  fieldHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  reqStar: {
    color: '#DC2626',
    fontWeight: '800',
  },
  fieldHintInline: {
    fontSize: 11.5,
    color: '#0066FF',
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    paddingVertical: 10,
    letterSpacing: 0.4,
  },
  clearInputBtn: {
    padding: 4,
  },
  causeList: {
    gap: 10,
  },
  causeOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  causeOptionCardActive: {
    borderColor: '#0066FF',
    backgroundColor: '#EFF6FF',
  },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  radioCircleActive: {
    borderColor: '#0066FF',
    backgroundColor: '#0066FF',
  },
  causeOptionText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  causeOptionTextActive: {
    color: '#0F3D8C',
  },
  rescheduleBox: {
    marginTop: 14,
    backgroundColor: '#F0F7FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  rescheduleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  rescheduleTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F3D8C',
  },
  rescheduleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dateTimeFieldBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  dateTimeFieldBtnFilled: {
    borderColor: '#0066FF',
    backgroundColor: '#FFFFFF',
  },
  dateTimeFieldLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  dateTimeValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dateTimeFieldValue: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  dateTimePlaceholder: {
    fontWeight: '600',
    color: '#94A3B8',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  pickerCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 10,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  pickerHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pickerTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  pickerCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickChipRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  quickTimeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  quickChip: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
  },
  quickChipActive: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
  },
  quickChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  quickChipTextActive: {
    color: '#FFFFFF',
  },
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
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarMonthLabel: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  calendarWeekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  calendarWeekText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarCellWrap: {
    width: '14.2857%',
    paddingVertical: 3,
    alignItems: 'center',
  },
  calendarDayBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarDayToday: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
  },
  calendarDaySelected: {
    backgroundColor: '#0066FF',
  },
  calendarDayText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#1E293B',
  },
  calendarDayTodayText: {
    color: '#0066FF',
    fontWeight: '800',
  },
  calendarDaySelectedText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  timeSectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 8,
  },
  timeColumnsWrap: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  timeColumn: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    overflow: 'hidden',
  },
  timeColumnTitle: {
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
    backgroundColor: '#F1F5F9',
    paddingVertical: 7,
  },
  timeList: {
    maxHeight: 190,
  },
  timeCell: {
    paddingVertical: 9,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  timeCellActive: {
    backgroundColor: '#0066FF',
  },
  timeCellText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  timeCellTextActive: {
    color: '#FFFFFF',
  },
  pickerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 10,
  },
  pickerGhostBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  pickerGhostBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  pickerPrimaryBtn: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#0066FF',
    alignItems: 'center',
  },
  pickerPrimaryBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  smsSuggestionBox: {
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    gap: 10,
  },
  smsSuggestionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  smsHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  smsSuggestionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#312E81',
  },
  loadSmsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#4F46E5',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
  },
  loadSmsBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  smsSuggestionHint: {
    fontSize: 12.5,
    color: '#4338CA',
    lineHeight: 18,
  },
  smsPreviewContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#DDD6FE',
    gap: 10,
  },
  smsPreviewText: {
    fontSize: 13.5,
    lineHeight: 20,
    color: '#0F172A',
    fontWeight: '500',
  },
  smsFeedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  smsFeedbackText: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '600',
  },
  smsActionRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  smsCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0066FF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  smsCopyBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  smsOpenAppBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#A5B4FC',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  smsOpenAppBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#4F46E5',
  },
  uploadEmptyBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    padding: 14,
    gap: 12,
  },
  uploadEmptyHint: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  uploadBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  uploadPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0066FF',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  uploadPrimaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  uploadOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#0066FF',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  uploadOutlineBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0066FF',
  },
  pickingLoader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  pickingLoaderText: {
    fontSize: 13,
    color: '#0066FF',
    fontWeight: '600',
  },
  previewWrap: {
    gap: 10,
  },
  previewImageFrame: {
    width: '100%',
    height: 196,
    borderRadius: 12,
    backgroundColor: '#0F172A',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  readyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  readyBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  previewActions: {
    flexDirection: 'row',
    gap: 8,
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  secondaryActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  dangerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  dangerActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },
  missingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  missingText: {
    flex: 1,
    fontSize: 12.5,
    color: '#92400E',
  },
  submitBtn: {
    borderRadius: 14,
    overflow: 'hidden',
    shadowColor: '#0066FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 4,
  },
  submitBtnDim: {
    opacity: 0.78,
  },
  submitBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingVertical: 15,
    paddingHorizontal: 20,
  },
  submitBtnText: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  historyIdPill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  historyIdText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  historyShd: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  historyCause: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  historyTime: {
    fontSize: 11.5,
    color: '#94A3B8',
    fontWeight: '600',
  },
});
