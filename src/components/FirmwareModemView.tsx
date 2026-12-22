import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { AlertTriangle, ExternalLink, FolderOpen } from 'lucide-react-native';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Cpu,
  Download,
  Info,
  RefreshCw,
  Search,
  X,
} from './AppIcon';
import { Alert } from '../utils/alert';
import {
  extractFirmwareFilterOptions,
  fetchFirmwareModemList,
  filterFirmwareItems,
  FirmwareModemItem,
  triggerFirmwareDownload,
} from '../services/firmwareModemService';

interface FirmwareModemViewProps {
  token?: string;
  email?: string;
  onBack: () => void;
}

interface BadgePalette {
  bg: string;
  text: string;
  border: string;
}

const VENDOR_PALETTES: Record<string, BadgePalette> = {
  cig: { bg: '#FFF7ED', text: '#C2410C', border: '#FED7AA' },
  hisense: { bg: '#FEF3C7', text: '#92400E', border: '#FDE68A' },
  zte: { bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE' },
  'tp link': { bg: '#F0FDFA', text: '#0F766E', border: '#99F6E4' },
  skyworth: { bg: '#FFF1F2', text: '#BE123C', border: '#FECDD3' },
  foxconn: { bg: '#F5F3FF', text: '#6D28D9', border: '#DDD6FE' },
  mitrastar: { bg: '#EEF2FF', text: '#4338CA', border: '#C7D2FE' },
  'draytek vigor': { bg: '#F1F5F9', text: '#334155', border: '#CBD5E1' },
};

const DEFAULT_VENDOR_PALETTE: BadgePalette = {
  bg: '#EFF6FF',
  text: '#1E40AF',
  border: '#BFDBFE',
};

function getVendorPalette(vendor: string): BadgePalette {
  const key = vendor.trim().toLowerCase();
  return VENDOR_PALETTES[key] || DEFAULT_VENDOR_PALETTE;
}

function getTypePalette(type: string): BadgePalette {
  const k = type.trim().toLowerCase();
  if (k.includes('mesh')) {
    return { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' };
  }
  if (k.includes('sfu')) {
    return { bg: '#E0F2FE', text: '#0369A1', border: '#BAE6FD' };
  }
  if (k.includes('access point') || k === 'ap') {
    return { bg: '#F3E8FF', text: '#7E22CE', border: '#E9D5FF' };
  }
  if (k.includes('ont') || k.includes('gpon')) {
    return { bg: '#EFF6FF', text: '#1D4ED8', border: '#DBEAFE' };
  }
  return { bg: '#F1F5F9', text: '#475569', border: '#E2E8F0' };
}

function isSevereWarning(warning: string): boolean {
  return /warning|rollback|cần reset|không báo|dhsp/i.test(warning);
}

function formatTimeShort(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

async function copyTextCrossPlatform(text: string, label: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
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
        if (ok) return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  try {
    await Share.share({
      message: `${label}\n${text}`,
      url: text,
      title: label,
    });
    return true;
  } catch {
    return false;
  }
}

export const FirmwareModemView: React.FC<FirmwareModemViewProps> = ({
  token,
  email,
  onBack,
}) => {
  const { width } = useWindowDimensions();
  const isCompactMobile = width < 400;
  const isWideWeb = width >= 860;

  const [items, setItems] = useState<FirmwareModemItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [noticeMsg, setNoticeMsg] = useState<string>('');
  const [fetchedAt, setFetchedAt] = useState<string>('');

  const [search, setSearch] = useState<string>('');
  const [selectedVendor, setSelectedVendor] = useState<string>('');
  const [selectedType, setSelectedType] = useState<string>('');
  const [onlyWarning, setOnlyWarning] = useState<boolean>(false);

  const [downloadedId, setDownloadedId] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');
  const downloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadData = useCallback(async (isPullRefresh = false) => {
    if (isPullRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg('');

    try {
      const result = await fetchFirmwareModemList({
        token,
        email,
        forceRefresh: isPullRefresh,
      });
      setItems(result.items);
      setFetchedAt(result.fetchedAt);
      setNoticeMsg(result.notice || '');
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'Không thể tải dữ liệu Firmware Modem. Vui lòng thử lại.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, email]);

  useEffect(() => {
    loadData(false);
    return () => {
      if (downloadTimerRef.current) clearTimeout(downloadTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, [loadData]);

  const { vendors, types } = useMemo(
    () => extractFirmwareFilterOptions(items),
    [items]
  );

  const stats = useMemo(() => {
    let withLink = 0;
    let withWarning = 0;
    for (const item of items) {
      if (item.hasLink) withLink += 1;
      if (item.warning) withWarning += 1;
    }
    return { total: items.length, withLink, withWarning };
  }, [items]);

  const filteredItems = useMemo(
    () =>
      filterFirmwareItems(items, {
        search,
        vendor: selectedVendor,
        type: selectedType,
        onlyWarning,
      }),
    [items, search, selectedVendor, selectedType, onlyWarning]
  );

  const hasActiveFilter = Boolean(
    search.trim() || selectedVendor || selectedType || onlyWarning
  );

  const resetFilters = () => {
    setSearch('');
    setSelectedVendor('');
    setSelectedType('');
    setOnlyWarning(false);
  };

  const handleDownload = async (item: FirmwareModemItem) => {
    const res = await triggerFirmwareDownload(item);
    if (!res.ok) {
      Alert.alert(
        'Chưa thể tải Firmware',
        res.error || 'Thiết bị này hiện không có đường dẫn tải hợp lệ.'
      );
      return;
    }

    setDownloadedId(item.id);
    if (downloadTimerRef.current) clearTimeout(downloadTimerRef.current);
    downloadTimerRef.current = setTimeout(() => {
      setDownloadedId('');
    }, 2400);
  };

  const handleCopyLink = async (item: FirmwareModemItem) => {
    if (!item.linkUrl) return;
    const ok = await copyTextCrossPlatform(
      item.linkUrl,
      `Firmware ${item.vendor} ${item.model} (${item.firmware})`
    );
    if (ok) {
      setCopiedId(item.id);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopiedId('');
      }, 2000);
    } else {
      Alert.alert('Không thể sao chép', `Đường dẫn: ${item.linkUrl}`);
    }
  };

  return (
    <View style={styles.root}>
      {/* Thanh tiêu đề trên cùng đồng bộ giao diện NextSu AI */}
      <LinearGradient
        colors={['#0B1736', '#0A265A', '#0052CC']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View style={[styles.headerInner, isWideWeb && styles.containerWide]}>
          <TouchableOpacity
            style={styles.headerIconBtn}
            activeOpacity={0.8}
            onPress={onBack}
            accessibilityLabel="Quay lại"
          >
            <ArrowLeft size={20} color="#FFFFFF" strokeWidth={2.3} />
          </TouchableOpacity>

          <View style={styles.headerTitleWrap}>
            <View style={styles.headerTitleRow}>
              <Cpu size={18} color="#38BDF8" strokeWidth={2.3} />
              <Text style={styles.headerTitle} numberOfLines={1}>
                Firmware Modem
              </Text>
            </View>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {loading
                ? 'Đang đồng bộ danh sách firmware...'
                : `${stats.total} dòng thiết bị${fetchedAt ? ` · Cập nhật ${formatTimeShort(fetchedAt)}` : ''}`}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.headerIconBtn}
            activeOpacity={0.8}
            disabled={loading || refreshing}
            onPress={() => loadData(true)}
            accessibilityLabel="Tải lại danh sách"
          >
            {refreshing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <RefreshCw size={18} color="#FFFFFF" strokeWidth={2.2} />
            )}
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isCompactMobile && styles.scrollContentCompact,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
            colors={['#0066FF']}
            tintColor="#0066FF"
          />
        }
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.contentInner, isWideWeb && styles.containerWide]}>
          {/* Thông báo nguồn dự phòng / offline nếu có */}
          {!!noticeMsg && (
            <View style={styles.noticeBanner}>
              <Info size={16} color="#1D4ED8" strokeWidth={2.2} />
              <Text style={styles.noticeBannerText}>{noticeMsg}</Text>
            </View>
          )}

          {/* Thẻ tóm tắt nhanh */}
          <View style={styles.statsRow}>
            <TouchableOpacity
              style={[styles.statCard, !onlyWarning && styles.statCardActiveNeutral]}
              activeOpacity={0.85}
              onPress={() => setOnlyWarning(false)}
            >
              <Text style={styles.statValue}>{stats.total}</Text>
              <Text style={styles.statLabel}>Tổng firmware</Text>
            </TouchableOpacity>

            <View style={styles.statCard}>
              <Text style={[styles.statValue, { color: '#059669' }]}>
                {stats.withLink}
              </Text>
              <Text style={styles.statLabel}>Có link tải</Text>
            </View>

            <TouchableOpacity
              style={[
                styles.statCard,
                onlyWarning && styles.statCardWarningActive,
              ]}
              activeOpacity={0.85}
              onPress={() => setOnlyWarning((prev) => !prev)}
            >
              <Text style={[styles.statValue, { color: '#D97706' }]}>
                {stats.withWarning}
              </Text>
              <Text
                style={[
                  styles.statLabel,
                  onlyWarning && { color: '#B45309', fontWeight: '700' },
                ]}
              >
                {onlyWarning ? 'Đang lọc cảnh báo' : 'Có cảnh báo'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Bộ tìm kiếm & lọc nhanh */}
          <View style={styles.filterCard}>
            <View style={styles.searchBox}>
              <Search size={18} color="#64748B" strokeWidth={2.2} />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={setSearch}
                placeholder="Tìm Model (VD: AX3000S, G97RG3, AC1000F), hãng, FW..."
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
              />
              {!!search && (
                <TouchableOpacity
                  onPress={() => setSearch('')}
                  style={styles.clearSearchBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <X size={16} color="#64748B" />
                </TouchableOpacity>
              )}
            </View>

            {/* Lọc theo Hãng (Vendor) */}
            {vendors.length > 0 && (
              <View style={styles.chipGroup}>
                <Text style={styles.chipGroupLabel}>Hãng (Vendor)</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipScrollContent}
                >
                  <TouchableOpacity
                    style={[
                      styles.filterChip,
                      selectedVendor === '' && styles.filterChipActive,
                    ]}
                    onPress={() => setSelectedVendor('')}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        selectedVendor === '' && styles.filterChipTextActive,
                      ]}
                    >
                      Tất cả
                    </Text>
                  </TouchableOpacity>
                  {vendors.map((v) => {
                    const active = selectedVendor === v;
                    return (
                      <TouchableOpacity
                        key={v}
                        style={[styles.filterChip, active && styles.filterChipActive]}
                        onPress={() => setSelectedVendor(active ? '' : v)}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            active && styles.filterChipTextActive,
                          ]}
                        >
                          {v}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Lọc theo Loại thiết bị (Type) */}
            {types.length > 0 && (
              <View style={styles.chipGroup}>
                <Text style={styles.chipGroupLabel}>Loại thiết bị (Type)</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipScrollContent}
                >
                  <TouchableOpacity
                    style={[
                      styles.filterChip,
                      selectedType === '' && styles.filterChipActive,
                    ]}
                    onPress={() => setSelectedType('')}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        selectedType === '' && styles.filterChipTextActive,
                      ]}
                    >
                      Tất cả
                    </Text>
                  </TouchableOpacity>
                  {types.map((t) => {
                    const active = selectedType === t;
                    return (
                      <TouchableOpacity
                        key={t}
                        style={[styles.filterChip, active && styles.filterChipActive]}
                        onPress={() => setSelectedType(active ? '' : t)}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            active && styles.filterChipTextActive,
                          ]}
                        >
                          {t}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Thanh trạng thái kết quả lọc */}
            <View style={styles.filterFooter}>
              <Text style={styles.resultCountText}>
                Hiển thị{' '}
                <Text style={styles.resultCountBold}>{filteredItems.length}</Text> /{' '}
                {items.length} firmware
              </Text>
              {hasActiveFilter && (
                <TouchableOpacity onPress={resetFilters} style={styles.resetFilterBtn}>
                  <X size={13} color="#0066FF" />
                  <Text style={styles.resetFilterText}>Xóa lọc</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Trạng thái đang tải lần đầu */}
          {loading ? (
            <View style={styles.stateBox}>
              <ActivityIndicator size="large" color="#0066FF" />
              <Text style={styles.stateTitle}>Đang tải danh sách Firmware Modem...</Text>
              <Text style={styles.stateDesc}>
                Dữ liệu được đồng bộ trực tiếp từ bảng quản lý Firmware.
              </Text>
            </View>
          ) : errorMsg && items.length === 0 ? (
            <View style={styles.stateBox}>
              <AlertCircle size={36} color="#EF4444" strokeWidth={2} />
              <Text style={styles.stateTitle}>Không thể tải dữ liệu</Text>
              <Text style={styles.stateDesc}>{errorMsg}</Text>
              <TouchableOpacity
                style={styles.retryBtn}
                activeOpacity={0.85}
                onPress={() => loadData(false)}
              >
                <RefreshCw size={16} color="#FFFFFF" />
                <Text style={styles.retryBtnText}>Thử lại</Text>
              </TouchableOpacity>
            </View>
          ) : filteredItems.length === 0 ? (
            <View style={styles.stateBox}>
              <Search size={34} color="#94A3B8" strokeWidth={2} />
              <Text style={styles.stateTitle}>Không tìm thấy Firmware phù hợp</Text>
              <Text style={styles.stateDesc}>
                Thử từ khóa khác hoặc bấm xóa bộ lọc để xem toàn bộ danh sách.
              </Text>
              {hasActiveFilter && (
                <TouchableOpacity
                  style={styles.retryBtn}
                  activeOpacity={0.85}
                  onPress={resetFilters}
                >
                  <Text style={styles.retryBtnText}>Xem tất cả firmware</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={[styles.cardsGrid, isWideWeb && styles.cardsGridWide]}>
              {filteredItems.map((item) => {
                const vendorStyle = getVendorPalette(item.vendor);
                const typeStyle = getTypePalette(item.type);
                const severe = item.warning ? isSevereWarning(item.warning) : false;
                const isDownloaded = downloadedId === item.id;
                const isCopied = copiedId === item.id;
                const hasCustomLinkCaption =
                  item.hasLink &&
                  item.linkLabel &&
                  item.linkLabel.toLowerCase() !== item.linkUrl.toLowerCase();

                return (
                  <View
                    key={item.id}
                    style={[styles.fwCard, isWideWeb && styles.fwCardWide]}
                  >
                    {/* Nhãn Hãng + Loại thiết bị */}
                    <View style={styles.cardTopMeta}>
                      <View style={styles.badgeRow}>
                        <View
                          style={[
                            styles.badge,
                            {
                              backgroundColor: vendorStyle.bg,
                              borderColor: vendorStyle.border,
                            },
                          ]}
                        >
                          <Text
                            style={[styles.badgeText, { color: vendorStyle.text }]}
                            numberOfLines={1}
                          >
                            {item.vendor}
                          </Text>
                        </View>

                        <View
                          style={[
                            styles.badge,
                            {
                              backgroundColor: typeStyle.bg,
                              borderColor: typeStyle.border,
                            },
                          ]}
                        >
                          <Text
                            style={[styles.badgeText, { color: typeStyle.text }]}
                            numberOfLines={1}
                          >
                            {item.type}
                          </Text>
                        </View>
                      </View>

                      {!!item.warning && (
                        <View
                          style={[
                            styles.warnPill,
                            severe && styles.warnPillSevere,
                          ]}
                        >
                          <AlertTriangle
                            size={12}
                            color={severe ? '#DC2626' : '#D97706'}
                            strokeWidth={2.4}
                          />
                          <Text
                            style={[
                              styles.warnPillText,
                              severe && { color: '#DC2626' },
                            ]}
                          >
                            Lưu ý
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* Tên Model */}
                    <Text style={styles.modelTitle} selectable>
                      {item.model}
                    </Text>

                    {/* Phiên bản Firmware */}
                    <View style={styles.fwVersionBox}>
                      <Cpu size={14} color="#0066FF" strokeWidth={2.2} />
                      <Text style={styles.fwVersionLabel}>FW:</Text>
                      <Text style={styles.fwVersionValue} selectable>
                        {item.firmware}
                      </Text>
                    </View>

                    {/* Ô Cảnh báo!!! nổi bật nếu có */}
                    {!!item.warning && (
                      <View
                        style={[
                          styles.warningBox,
                          severe && styles.warningBoxSevere,
                        ]}
                      >
                        <View style={styles.warningHeaderRow}>
                          <AlertTriangle
                            size={15}
                            color={severe ? '#DC2626' : '#B45309'}
                            strokeWidth={2.3}
                          />
                          <Text
                            style={[
                              styles.warningTitle,
                              severe && styles.warningTitleSevere,
                            ]}
                          >
                            Cảnh báo!!!
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.warningText,
                            severe && styles.warningTextSevere,
                          ]}
                          selectable
                        >
                          {item.warning}
                        </Text>
                      </View>
                    )}

                    {/* Ghi chú phụ của link hoặc tên file tải trực tiếp */}
                    {!!item.fileName && item.directDownload && (
                      <Text style={styles.fileNameCaption} numberOfLines={1} selectable>
                        Tệp tải trực tiếp: {item.fileName}
                      </Text>
                    )}
                    {hasCustomLinkCaption && (
                      <Text style={styles.linkCaption} numberOfLines={2}>
                        {item.linkLabel}
                      </Text>
                    )}

                    {/* Khu vực nút Tải Firmware */}
                    <View style={styles.cardFooter}>
                      {item.hasLink ? (
                        <View style={styles.actionRow}>
                          <TouchableOpacity
                            style={[
                              styles.downloadBtn,
                              item.isFolder && styles.folderBtn,
                              !item.isFolder && !item.directDownload && styles.externalBtn,
                              isDownloaded && styles.downloadBtnDone,
                            ]}
                            activeOpacity={0.85}
                            onPress={() => handleDownload(item)}
                          >
                            {isDownloaded ? (
                              <Check size={17} color="#FFFFFF" strokeWidth={2.5} />
                            ) : item.isFolder ? (
                              <FolderOpen size={17} color="#FFFFFF" strokeWidth={2.2} />
                            ) : (
                              <Download size={17} color="#FFFFFF" strokeWidth={2.3} />
                            )}
                            <Text style={styles.downloadBtnText} numberOfLines={1}>
                              {isDownloaded
                                ? item.isFolder
                                  ? 'Đã mở thư mục'
                                  : item.directDownload
                                    ? 'Đang tải về máy...'
                                    : 'Đã mở link tải'
                                : item.isFolder
                                  ? 'Mở thư mục chọn file'
                                  : item.directDownload
                                    ? 'Tải file ngay'
                                    : 'Mở link tải'}
                            </Text>
                            {!isDownloaded && (item.isFolder || !item.directDownload) && (
                              <ExternalLink
                                size={13}
                                color="rgba(255,255,255,0.85)"
                                strokeWidth={2.2}
                              />
                            )}
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[
                              styles.copyBtn,
                              isCopied && styles.copyBtnDone,
                            ]}
                            activeOpacity={0.8}
                            onPress={() => handleCopyLink(item)}
                            accessibilityLabel="Sao chép link tải"
                          >
                            {isCopied ? (
                              <Check size={16} color="#059669" strokeWidth={2.5} />
                            ) : (
                              <Copy size={16} color="#334155" strokeWidth={2.1} />
                            )}
                            <Text
                              style={[
                                styles.copyBtnText,
                                isCopied && { color: '#059669' },
                              ]}
                            >
                              {isCopied ? 'Đã copy' : 'Copy'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <View style={styles.noLinkBox}>
                          <Info size={15} color="#64748B" strokeWidth={2.1} />
                          <Text style={styles.noLinkText}>
                            {item.noLinkNote || 'Chưa có đường dẫn tải firmware'}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F4F7FE',
  },
  header: {
    paddingTop: Platform.OS === 'ios' ? 50 : Platform.OS === 'android' ? 40 : 16,
    paddingBottom: 14,
    paddingHorizontal: 14,
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    alignSelf: 'center',
  },
  containerWide: {
    maxWidth: 1120,
    alignSelf: 'center',
    width: '100%',
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  headerSubtitle: {
    color: 'rgba(226, 232, 240, 0.9)',
    fontSize: 12,
    marginTop: 2,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 104,
  },
  scrollContentCompact: {
    padding: 10,
    paddingBottom: 104,
  },
  contentInner: {
    width: '100%',
    gap: 12,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  noticeBannerText: {
    flex: 1,
    fontSize: 12.5,
    color: '#1E3A8A',
    lineHeight: 18,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  statCardActiveNeutral: {
    borderColor: '#BFDBFE',
    backgroundColor: '#F8FBFF',
  },
  statCardWarningActive: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  statLabel: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
    textAlign: 'center',
  },
  filterCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 8,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  clearSearchBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipGroup: {
    gap: 6,
  },
  chipGroupLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  chipScrollContent: {
    flexDirection: 'row',
    gap: 6,
    paddingRight: 4,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  filterChipActive: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  filterFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  resultCountText: {
    fontSize: 12.5,
    color: '#64748B',
  },
  resultCountBold: {
    fontWeight: '800',
    color: '#0F172A',
  },
  resetFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
  },
  resetFilterText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0066FF',
  },
  stateBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 36,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  stateTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
    marginTop: 4,
  },
  stateDesc: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 340,
  },
  retryBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0066FF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  cardsGrid: {
    gap: 10,
  },
  cardsGridWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  fwCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
    ...(Platform.OS === 'web'
      ? ({ boxShadow: '0 2px 10px rgba(15, 23, 42, 0.05)' } as any)
      : {
          shadowColor: '#0F172A',
          shadowOpacity: 0.05,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
          elevation: 2,
        }),
  },
  fwCardWide: {
    width: '48.8%' as any,
    justifyContent: 'space-between',
  },
  cardTopMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '100%',
  },
  badgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  warnPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  warnPillSevere: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  warnPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  modelTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 0.1,
  },
  fwVersionBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  fwVersionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginTop: 1,
  },
  fwVersionValue: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    lineHeight: 18,
  },
  warningBox: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderLeftWidth: 4,
    borderLeftColor: '#F59E0B',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 4,
  },
  warningBoxSevere: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
    borderLeftColor: '#DC2626',
  },
  warningHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  warningTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B45309',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  warningTitleSevere: {
    color: '#B91C1C',
  },
  warningText: {
    fontSize: 12.5,
    color: '#78350F',
    lineHeight: 18,
  },
  warningTextSevere: {
    color: '#7F1D1D',
  },
  fileNameCaption: {
    fontSize: 11.5,
    color: '#0369A1',
    fontWeight: '600',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  linkCaption: {
    fontSize: 12,
    color: '#475569',
    fontStyle: 'italic',
  },
  cardFooter: {
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  downloadBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0066FF',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    minHeight: 44,
  },
  folderBtn: {
    backgroundColor: '#0F766E',
  },
  externalBtn: {
    backgroundColor: '#334155',
  },
  downloadBtnDone: {
    backgroundColor: '#059669',
  },
  downloadBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  copyBtnDone: {
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
  },
  copyBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  noLinkBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noLinkText: {
    flex: 1,
    fontSize: 12.5,
    color: '#64748B',
    lineHeight: 18,
  },
});
