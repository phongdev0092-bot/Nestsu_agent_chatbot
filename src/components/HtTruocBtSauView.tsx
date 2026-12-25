import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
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
  Camera,
  Check,
  CheckCircle2,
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
  appendHtBtRecentHistory,
  buildCustomerUnreachableSms,
  HT_BT_TASK_LABEL,
  HtTruocBtSauCause,
  HtTruocBtSauHistoryEntry,
  isUnreachableCause,
  loadHtBtRecentHistory,
  normalizeHtBtShd,
  submitHtTruocBtSau,
  validateHtTruocBtSauForm,
} from '../services/htTruocBtSauService';

interface HtTruocBtSauViewProps {
  token: string;
  profile: EmployeeProfile;
  onBack: () => void;
}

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

  const isUnreachable = useMemo(() => isUnreachableCause(cause), [cause]);

  const suggestedSmsText = useMemo(
    () => buildCustomerUnreachableSms(profile.name),
    [profile.name]
  );

  // Tự ẩn gợi ý tin nhắn khi chuyển sang nguyên nhân khác
  useEffect(() => {
    if (!isUnreachable) {
      setShowSmsSuggestion(false);
      setSmsActionFeedback('');
    }
  }, [isUnreachable]);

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
    if (!image1DataUri) items.push('Ảnh cuộc gọi KH');
    if (!image2DataUri) items.push('Ảnh tin nhắn cho KH');
    return items;
  }, [shd, cause, image1DataUri, image2DataUri]);

  const handleSubmit = useCallback(async () => {
    if (submitting) return;

    const validation = validateHtTruocBtSauForm({
      shd,
      cause,
      image1DataUri,
      image2DataUri,
    });

    if (!validation.ok || !validation.normalizedCause) {
      Alert.alert('Thiếu hoặc sai thông tin', validation.error || 'Vui lòng kiểm tra lại dữ liệu.');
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

      setLastSuccess({
        id: submittedId,
        shd: submittedShd,
        cause: submittedCause,
      });

      const updatedHistory = await appendHtBtRecentHistory(profile.email, {
        id: submittedId,
        shd: submittedShd,
        cause: submittedCause,
        task: HT_BT_TASK_LABEL,
        submittedAt: new Date().toISOString(),
      });
      setRecentHistory(updatedHistory);

      // Xóa trắng form để sẵn sàng nhập hợp đồng kế tiếp
      setShd('');
      setCause('');
      setImage1PreviewUri('');
      setImage1DataUri('');
      setImage2PreviewUri('');
      setImage2DataUri('');
      setShowSmsSuggestion(false);
      setSmsActionFeedback('');

      Alert.alert(
        'Gửi thành công',
        `Đã ghi nhận yêu cầu HT Trước - BT Sau (#${submittedId}) cho hợp đồng ${submittedShd}.`
      );
    } catch {
      Alert.alert('Lỗi', 'Không thể gửi yêu cầu lúc này. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }, [submitting, shd, cause, image1DataUri, image2DataUri, token, profile.email]);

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
                  SHD: {lastSuccess.shd} • Nguyên nhân: {lastSuccess.cause}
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

          {/* Khối 1: Tác vụ mặc định (khóa) & Thông tin nhân sự đang đăng nhập */}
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

          {/* Khối 2: Số hợp đồng & Nguyên nhân */}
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
  cardSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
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
  },
  lockedTaskTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
    gap: 8,
  },
  fieldLabelMuted: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  lockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  lockedBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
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
  causeOptionSub: {
    fontSize: 12,
    color: '#4F46E5',
    marginTop: 2,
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
