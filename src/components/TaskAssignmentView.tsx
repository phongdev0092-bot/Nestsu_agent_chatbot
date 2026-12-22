import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { LinearGradient } from 'expo-linear-gradient';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Ionicons,
  RefreshCw,
  Send,
  X,
} from './AppIcon';
import { Alert } from '../utils/alert';
import { EmployeeProfile } from '../services/sheetAuthService';
import {
  acceptAssignedTask,
  AssignedTask,
  completeAssignedTask,
  fetchAssignedTasks,
  filterTasksByAssignedDate,
  formatDateKeyVn,
  getTaskDateCounts,
  getTodayVnDateKey,
  isActiveAssignedTaskStatus,
  resolveDateFilterBounds,
  shiftDateKey,
  TaskAssignmentScope,
  TaskDateFilterPreset,
  updateAssignedTaskProgress,
} from '../services/taskAssignmentService';

interface TaskAssignmentViewProps {
  token: string;
  profile: EmployeeProfile;
  onTasksChanged?: (pendingCount: number) => void;
}

type TaskUpdateMode = 'incomplete' | 'complete';
type DatePickerMode = 'single' | 'range';

const STATUS_FILTERS = ['Tất cả', 'Đã giao', 'Đã nhận', 'Chưa xử lý xong', 'Đã xử lý'] as const;
const DATE_PRESET_OPTIONS: ReadonlyArray<{ key: Exclude<TaskDateFilterPreset, 'custom'>; label: string }> = [
  { key: 'today', label: 'Hôm nay' },
  { key: 'yesterday', label: 'Hôm qua' },
  { key: '7days', label: '7 ngày' },
  { key: 'month', label: 'Tháng này' },
  { key: 'all', label: 'Tất cả' },
];
const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function buildCalendarWeeks(year: number, monthIndex0: number): Array<Array<string | null>> {
  const firstDay = new Date(Date.UTC(year, monthIndex0, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  // Thứ 2 = 0, ..., Chủ nhật = 6
  const startOffset = (firstDay.getUTCDay() + 6) % 7;
  const cells: Array<string | null> = [];
  for (let i = 0; i < startOffset; i += 1) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(`${year}-${pad2(monthIndex0 + 1)}-${pad2(d)}`);
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  const weeks: Array<Array<string | null>> = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

function formatShortDm(dateKey: string): string {
  const m = String(dateKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateKey;
  return `${m[3]}/${m[2]}`;
}

function getStatusColors(status: string) {
  switch (status) {
    case 'Đã xử lý':
      return { bg: '#ECFDF5', border: '#A7F3D0', text: '#047857', label: 'Đã xử lý' };
    case 'Chưa xử lý xong':
      return { bg: '#FFF1F2', border: '#FECDD3', text: '#BE123C', label: 'Chưa xử lý xong' };
    case 'Đã nhận':
      return { bg: '#EFF6FF', border: '#BFDBFE', text: '#1D4ED8', label: 'Đã nhận' };
    case 'Đã hủy':
      return { bg: '#F1F5F9', border: '#CBD5E1', text: '#64748B', label: 'Đã hủy' };
    default:
      return { bg: '#FFFBEB', border: '#FDE68A', text: '#B45309', label: 'Đã giao' };
  }
}

export const TaskAssignmentView: React.FC<TaskAssignmentViewProps> = ({
  token,
  profile,
  onTasksChanged,
}) => {
  const { width: winWidth } = useWindowDimensions();
  const isCompact = winWidth < 400;
  const isNarrowActions = winWidth < 430;

  const [todayKey, setTodayKey] = useState<string>(() => getTodayVnDateKey());
  const [datePreset, setDatePreset] = useState<TaskDateFilterPreset>('today');
  const [customFromDate, setCustomFromDate] = useState<string>(() => getTodayVnDateKey());
  const [customToDate, setCustomToDate] = useState<string>(() => getTodayVnDateKey());

  // Modal lịch chọn ngày (1 ngày hoặc khoảng Từ ngày – Đến ngày)
  const [showDateModal, setShowDateModal] = useState<boolean>(false);
  const [pickerMode, setPickerMode] = useState<DatePickerMode>('single');
  const [calYear, setCalYear] = useState<number>(() => Number(getTodayVnDateKey().slice(0, 4)));
  const [calMonth0, setCalMonth0] = useState<number>(
    () => Math.max(0, Number(getTodayVnDateKey().slice(5, 7)) - 1)
  );
  const [draftFrom, setDraftFrom] = useState<string>(() => getTodayVnDateKey());
  const [draftTo, setDraftTo] = useState<string>(() => getTodayVnDateKey());

  const [scope, setScope] = useState<TaskAssignmentScope>('mine');
  const [statusFilter, setStatusFilter] = useState<string>('Tất cả');
  const [tasks, setTasks] = useState<AssignedTask[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [warningText, setWarningText] = useState<string>('');
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  // Modal cập nhật thông tin (Chưa xử lý xong hoặc Đã xử lý)
  const [updatingTask, setUpdatingTask] = useState<AssignedTask | null>(null);
  const [updateMode, setUpdateMode] = useState<TaskUpdateMode>('complete');
  const [resultNote, setResultNote] = useState<string>('');
  const [submittingResult, setSubmittingResult] = useState<boolean>(false);

  const loadTasks = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      const freshToday = getTodayVnDateKey();
      setTodayKey((prev) => (prev === freshToday ? prev : freshToday));
      try {
        const res = await fetchAssignedTasks({
          email: profile.email,
          inside: profile.inside,
          role: profile.role,
          scope,
          token,
        });
        if (res.ok) {
          setTasks(res.items);
          setWarningText(res.warning || '');
          if (scope === 'mine' && onTasksChanged) {
            const activeCnt = res.items.filter((t) =>
              isActiveAssignedTaskStatus(t.tinhTrang)
            ).length;
            onTasksChanged(activeCnt);
          }
        } else if (!silent && res.msg) {
          Alert.alert('Lỗi tải công việc', res.msg);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [profile.email, profile.inside, profile.role, scope, token, onTasksChanged]
  );

  useEffect(() => {
    void loadTasks(false);
  }, [loadTasks]);

  const dateBounds = useMemo(
    () =>
      resolveDateFilterBounds({
        preset: datePreset,
        fromDate: customFromDate,
        toDate: customToDate,
        todayKey,
      }),
    [datePreset, customFromDate, customToDate, todayKey]
  );

  const dateFilteredTasks = useMemo(
    () =>
      filterTasksByAssignedDate(tasks, {
        preset: datePreset,
        fromDate: customFromDate,
        toDate: customToDate,
        todayKey,
      }),
    [tasks, datePreset, customFromDate, customToDate, todayKey]
  );

  const taskDateCounts = useMemo(() => getTaskDateCounts(tasks), [tasks]);

  const activeDateLabel = useMemo(() => {
    if (datePreset === 'all') return 'Tất cả ngày';
    if (datePreset === 'today') return `Hôm nay · ${formatDateKeyVn(todayKey)}`;
    if (datePreset === 'yesterday') {
      return `Hôm qua · ${formatDateKeyVn(shiftDateKey(todayKey, -1))}`;
    }
    if (datePreset === '7days') {
      return `7 ngày · ${formatShortDm(shiftDateKey(todayKey, -6))} → ${formatShortDm(todayKey)}`;
    }
    if (datePreset === 'month') {
      return `Tháng ${todayKey.slice(5, 7)}/${todayKey.slice(0, 4)}`;
    }
    if (dateBounds.from && dateBounds.to) {
      if (dateBounds.from === dateBounds.to) {
        if (dateBounds.from === todayKey) return `Hôm nay · ${formatDateKeyVn(todayKey)}`;
        if (dateBounds.from === shiftDateKey(todayKey, -1)) {
          return `Hôm qua · ${formatDateKeyVn(dateBounds.from)}`;
        }
        return `Ngày ${formatDateKeyVn(dateBounds.from)}`;
      }
      return `${formatDateKeyVn(dateBounds.from)} → ${formatDateKeyVn(dateBounds.to)}`;
    }
    return `Hôm nay · ${formatDateKeyVn(todayKey)}`;
  }, [datePreset, dateBounds, todayKey]);

  const otherDaysActiveCount = useMemo(() => {
    if (datePreset === 'all') return 0;
    const totalActive = tasks.filter((t) => isActiveAssignedTaskStatus(t.tinhTrang)).length;
    const filteredActive = dateFilteredTasks.filter((t) =>
      isActiveAssignedTaskStatus(t.tinhTrang)
    ).length;
    return Math.max(0, totalActive - filteredActive);
  }, [datePreset, tasks, dateFilteredTasks]);

  const stats = useMemo(() => {
    let waiting = 0;
    let doing = 0;
    let incomplete = 0;
    let done = 0;
    for (const t of dateFilteredTasks) {
      if (t.tinhTrang === 'Đã xử lý') done += 1;
      else if (t.tinhTrang === 'Chưa xử lý xong') incomplete += 1;
      else if (t.tinhTrang === 'Đã nhận') doing += 1;
      else if (t.tinhTrang === 'Đã giao') waiting += 1;
    }
    return { waiting, doing, incomplete, done };
  }, [dateFilteredTasks]);

  const filteredTasks = useMemo(() => {
    if (statusFilter === 'Tất cả') return dateFilteredTasks;
    return dateFilteredTasks.filter((t) => t.tinhTrang === statusFilter);
  }, [dateFilteredTasks, statusFilter]);

  const applySingleDate = useCallback(
    (targetKey: string) => {
      const freshToday = getTodayVnDateKey();
      setTodayKey(freshToday);
      setCustomFromDate(targetKey);
      setCustomToDate(targetKey);
      if (targetKey === freshToday) {
        setDatePreset('today');
      } else if (targetKey === shiftDateKey(freshToday, -1)) {
        setDatePreset('yesterday');
      } else {
        setDatePreset('custom');
      }
    },
    []
  );

  const handleStepDate = (deltaDays: number) => {
    const freshToday = getTodayVnDateKey();
    setTodayKey(freshToday);
    if (dateBounds.from && dateBounds.to && dateBounds.from === dateBounds.to) {
      applySingleDate(shiftDateKey(dateBounds.from, deltaDays));
      return;
    }
    const base = deltaDays < 0 ? shiftDateKey(freshToday, -1) : freshToday;
    applySingleDate(base);
  };

  const handleSelectDatePreset = (preset: Exclude<TaskDateFilterPreset, 'custom'>) => {
    const freshToday = getTodayVnDateKey();
    setTodayKey(freshToday);
    setDatePreset(preset);
    if (preset === 'today') {
      setCustomFromDate(freshToday);
      setCustomToDate(freshToday);
    } else if (preset === 'yesterday') {
      const yest = shiftDateKey(freshToday, -1);
      setCustomFromDate(yest);
      setCustomToDate(yest);
    } else if (preset === '7days') {
      setCustomFromDate(shiftDateKey(freshToday, -6));
      setCustomToDate(freshToday);
    } else if (preset === 'month') {
      setCustomFromDate(`${freshToday.slice(0, 7)}-01`);
      setCustomToDate(freshToday);
    }
  };

  const openDatePickerModal = () => {
    const freshToday = getTodayVnDateKey();
    setTodayKey(freshToday);
    const bounds = resolveDateFilterBounds({
      preset: datePreset,
      fromDate: customFromDate,
      toDate: customToDate,
      todayKey: freshToday,
    });
    const initFrom = bounds.from || freshToday;
    const initTo = bounds.to || initFrom;
    setPickerMode(initFrom !== initTo ? 'range' : 'single');
    setDraftFrom(initFrom);
    setDraftTo(initTo);
    setCalYear(Number(initTo.slice(0, 4)) || Number(freshToday.slice(0, 4)));
    setCalMonth0(Math.max(0, (Number(initTo.slice(5, 7)) || 1) - 1));
    setShowDateModal(true);
  };

  const handleCalendarMonthShift = (deltaMonths: number) => {
    const dt = new Date(Date.UTC(calYear, calMonth0 + deltaMonths, 1));
    setCalYear(dt.getUTCFullYear());
    setCalMonth0(dt.getUTCMonth());
  };

  const handlePickCalendarDay = (dayKey: string) => {
    if (pickerMode === 'single') {
      applySingleDate(dayKey);
      setShowDateModal(false);
      return;
    }
    if (!draftFrom || (draftFrom && draftTo && draftFrom !== draftTo)) {
      setDraftFrom(dayKey);
      setDraftTo(dayKey);
      return;
    }
    if (dayKey < draftFrom) {
      setDraftTo(draftFrom);
      setDraftFrom(dayKey);
    } else {
      setDraftTo(dayKey);
    }
  };

  const handleApplyDraftDate = () => {
    const f = draftFrom || todayKey;
    const t = draftTo || f;
    const lo = f <= t ? f : t;
    const hi = f <= t ? t : f;
    if (lo === hi) {
      applySingleDate(lo);
    } else {
      setCustomFromDate(lo);
      setCustomToDate(hi);
      setDatePreset('custom');
    }
    setShowDateModal(false);
  };

  const calendarWeeks = useMemo(
    () => buildCalendarWeeks(calYear, calMonth0),
    [calYear, calMonth0]
  );

  const handleAcceptTask = async (task: AssignedTask) => {
    setAcceptingId(task.maViec);
    try {
      const res = await acceptAssignedTask({
        taskId: task.maViec,
        email: profile.email,
        token,
      });
      if (!res.ok) {
        Alert.alert('Chưa thể nhận việc', res.msg);
        return;
      }
      Alert.alert('Đã nhận việc', res.msg);
      await loadTasks(true);
    } finally {
      setAcceptingId(null);
    }
  };

  const openUpdateModal = (task: AssignedTask, mode: TaskUpdateMode) => {
    setUpdatingTask(task);
    setUpdateMode(mode);
    setResultNote('');
  };

  const handleSubmitUpdate = async () => {
    if (!updatingTask) return;
    const cleanNote = resultNote.trim();
    if (!cleanNote) {
      Alert.alert(
        'Thiếu thông tin',
        updateMode === 'incomplete'
          ? 'Vui lòng nhập lý do / tình hình chưa xử lý xong trước khi gửi.'
          : 'Vui lòng nhập thông tin / kết quả xử lý trước khi gửi.'
      );
      return;
    }
    setSubmittingResult(true);
    try {
      const res =
        updateMode === 'incomplete'
          ? await updateAssignedTaskProgress({
              taskId: updatingTask.maViec,
              email: profile.email,
              resultNote: cleanNote,
              token,
            })
          : await completeAssignedTask({
              taskId: updatingTask.maViec,
              email: profile.email,
              resultNote: cleanNote,
              token,
            });
      if (!res.ok) {
        Alert.alert('Chưa thể cập nhật', res.msg);
        return;
      }
      setUpdatingTask(null);
      setResultNote('');
      Alert.alert(
        updateMode === 'incomplete' ? 'Đã cập nhật tiến độ' : 'Hoàn thành',
        res.msg
      );
      await loadTasks(true);
    } finally {
      setSubmittingResult(false);
    }
  };

  const toggleKpiFilter = (target: string) => {
    setStatusFilter((prev) => (prev === target ? 'Tất cả' : target));
  };

  return (
    <View style={styles.root}>
      {/* Tiêu đề & nút làm mới */}
      <View style={styles.topHeaderRow}>
        <View style={styles.topHeaderTextCol}>
          <View style={styles.titleRow}>
            <ClipboardCheck size={19} color="#0066FF" strokeWidth={2.4} />
            <Text style={styles.pageTitle}>Giao / Nhận Việc</Text>
          </View>
          <Text style={styles.pageSub}>
            Nhận việc được giao, cập nhật tiến độ chưa xong hoặc gửi kết quả hoàn thành.
          </Text>
        </View>

        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => void loadTasks(true)}
          disabled={refreshing}
          activeOpacity={0.75}
        >
          {refreshing ? (
            <ActivityIndicator size="small" color="#0066FF" />
          ) : (
            <RefreshCw size={15} color="#0066FF" strokeWidth={2.3} />
          )}
          <Text style={styles.refreshBtnText}>Làm mới</Text>
        </TouchableOpacity>
      </View>

      {/* Admin có thể chuyển nhanh giữa Việc của tôi / Toàn bộ việc đã giao */}
      {profile.role === 'Admin' && (
        <View style={styles.scopeRow}>
          <TouchableOpacity
            style={[styles.scopeBtn, scope === 'mine' && styles.scopeBtnActive]}
            onPress={() => setScope('mine')}
          >
            <Text style={[styles.scopeBtnText, scope === 'mine' && styles.scopeBtnTextActive]}>
              Việc của tôi
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.scopeBtn, scope === 'assigned' && styles.scopeBtnActive]}
            onPress={() => setScope('assigned')}
          >
            <Text style={[styles.scopeBtnText, scope === 'assigned' && styles.scopeBtnTextActive]}>
              Việc đã giao đi
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Bộ lọc thời gian theo Ngày giao việc (mặc định: Hôm nay) */}
      <View style={styles.dateFilterCard}>
        <View style={styles.dateNavRow}>
          <TouchableOpacity
            style={styles.dateStepBtn}
            onPress={() => handleStepDate(-1)}
            activeOpacity={0.75}
            accessibilityLabel="Ngày trước"
          >
            <ChevronLeft size={16} color="#334155" strokeWidth={2.4} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.datePickerPill}
            onPress={openDatePickerModal}
            activeOpacity={0.8}
          >
            <Calendar size={15} color="#0066FF" strokeWidth={2.3} />
            <Text style={styles.datePickerPillText} numberOfLines={1}>
              {activeDateLabel}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.dateStepBtn}
            onPress={() => handleStepDate(1)}
            activeOpacity={0.75}
            accessibilityLabel="Ngày sau"
          >
            <ChevronRight size={16} color="#334155" strokeWidth={2.4} />
          </TouchableOpacity>

          <View style={styles.dateCountBadge}>
            <Text style={styles.dateCountBadgeText}>
              {dateFilteredTasks.length}/{tasks.length}
            </Text>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.datePresetScroll}
          contentContainerStyle={styles.datePresetContent}
        >
          {DATE_PRESET_OPTIONS.map((opt) => {
            const active = datePreset === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[styles.datePresetChip, active && styles.datePresetChipActive]}
                onPress={() => handleSelectDatePreset(opt.key)}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.datePresetChipText,
                    active && styles.datePresetChipTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            style={[
              styles.datePresetChip,
              datePreset === 'custom' && styles.datePresetChipActive,
            ]}
            onPress={openDatePickerModal}
            activeOpacity={0.75}
          >
            <Text
              style={[
                styles.datePresetChipText,
                datePreset === 'custom' && styles.datePresetChipTextActive,
              ]}
            >
              Chọn ngày...
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {otherDaysActiveCount > 0 && (
          <TouchableOpacity
            style={styles.otherDaysNotice}
            onPress={() => handleSelectDatePreset('all')}
            activeOpacity={0.8}
          >
            <AlertCircle size={14} color="#B45309" strokeWidth={2.3} />
            <Text style={styles.otherDaysNoticeText} numberOfLines={1}>
              Còn {otherDaysActiveCount} việc chưa xử lý ở ngày khác
            </Text>
            <Text style={styles.otherDaysNoticeLink}>Xem tất cả →</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* 4 thẻ tóm tắt trạng thái (bấm để lọc nhanh — tính theo ngày giao đang chọn) */}
      <View style={styles.kpiRow}>
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => toggleKpiFilter('Đã giao')}
          style={[
            styles.kpiCard,
            { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
            statusFilter === 'Đã giao' && { borderColor: '#B45309', borderWidth: 1.8 },
          ]}
        >
          <Text style={[styles.kpiNum, { color: '#B45309' }]}>{stats.waiting}</Text>
          <Text style={[styles.kpiLabel, { color: '#92400E' }]} numberOfLines={1}>
            Chờ nhận
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => toggleKpiFilter('Đã nhận')}
          style={[
            styles.kpiCard,
            { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
            statusFilter === 'Đã nhận' && { borderColor: '#1D4ED8', borderWidth: 1.8 },
          ]}
        >
          <Text style={[styles.kpiNum, { color: '#1D4ED8' }]}>{stats.doing}</Text>
          <Text style={[styles.kpiLabel, { color: '#1E40AF' }]} numberOfLines={1}>
            Đang xử lý
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => toggleKpiFilter('Chưa xử lý xong')}
          style={[
            styles.kpiCard,
            { backgroundColor: '#FFF1F2', borderColor: '#FECDD3' },
            statusFilter === 'Chưa xử lý xong' && { borderColor: '#BE123C', borderWidth: 1.8 },
          ]}
        >
          <Text style={[styles.kpiNum, { color: '#BE123C' }]}>{stats.incomplete}</Text>
          <Text style={[styles.kpiLabel, { color: '#9F1239' }]} numberOfLines={1}>
            Chưa xong
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => toggleKpiFilter('Đã xử lý')}
          style={[
            styles.kpiCard,
            { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
            statusFilter === 'Đã xử lý' && { borderColor: '#047857', borderWidth: 1.8 },
          ]}
        >
          <Text style={[styles.kpiNum, { color: '#047857' }]}>{stats.done}</Text>
          <Text style={[styles.kpiLabel, { color: '#065F46' }]} numberOfLines={1}>
            Đã xử lý
          </Text>
        </TouchableOpacity>
      </View>

      {/* Bộ lọc trạng thái */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        contentContainerStyle={styles.filterContent}
      >
        {STATUS_FILTERS.map((st) => {
          const active = statusFilter === st;
          return (
            <TouchableOpacity
              key={st}
              style={[styles.filterChip, active && styles.filterChipActive]}
              onPress={() => setStatusFilter(st)}
              activeOpacity={0.75}
            >
              <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                {st}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {Boolean(warningText) && (
        <View style={styles.warningBox}>
          <Ionicons name="alert-circle" size={16} color="#B45309" style={{ marginTop: 1 }} />
          <Text style={styles.warningText}>{warningText}</Text>
        </View>
      )}

      {/* Danh sách công việc */}
      {loading && tasks.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#0066FF" />
          <Text style={styles.centerText}>Đang tải danh sách công việc...</Text>
        </View>
      ) : filteredTasks.length === 0 ? (
        <View style={styles.emptyBox}>
          <ClipboardCheck size={36} color="#94A3B8" strokeWidth={1.7} />
          <Text style={styles.emptyTitle}>
            {tasks.length === 0
              ? 'Chưa có công việc nào'
              : dateFilteredTasks.length === 0
                ? `Không có việc giao trong ${activeDateLabel}`
                : `Không có việc "${statusFilter}" trong ${activeDateLabel}`}
          </Text>
          <Text style={styles.emptyDesc}>
            {tasks.length === 0
              ? 'Khi quản lý gửi giao việc trên Tool MYBAE AUTO, đầu việc sẽ xuất hiện ngay tại đây để bạn nhận và cập nhật kết quả.'
              : dateFilteredTasks.length === 0
                ? `Hiện có ${tasks.length} công việc ở các ngày khác${otherDaysActiveCount > 0 ? ` (trong đó ${otherDaysActiveCount} việc chưa xử lý xong)` : ''}. Bạn có thể chọn ngày khác hoặc xem tất cả.`
                : 'Thử chuyển về "Tất cả" trạng thái hoặc chọn khoảng ngày khác.'}
          </Text>
          {tasks.length > 0 && (
            <View style={styles.emptyActionRow}>
              {statusFilter !== 'Tất cả' && dateFilteredTasks.length > 0 && (
                <TouchableOpacity
                  style={styles.emptySecondaryBtn}
                  onPress={() => setStatusFilter('Tất cả')}
                  activeOpacity={0.8}
                >
                  <Text style={styles.emptySecondaryBtnText}>Tất cả trạng thái</Text>
                </TouchableOpacity>
              )}
              {datePreset !== 'today' && (
                <TouchableOpacity
                  style={styles.emptySecondaryBtn}
                  onPress={() => handleSelectDatePreset('today')}
                  activeOpacity={0.8}
                >
                  <Text style={styles.emptySecondaryBtnText}>Về Hôm nay</Text>
                </TouchableOpacity>
              )}
              {datePreset !== 'all' && (
                <TouchableOpacity
                  style={styles.emptyPrimaryBtn}
                  onPress={() => handleSelectDatePreset('all')}
                  activeOpacity={0.8}
                >
                  <Text style={styles.emptyPrimaryBtnText}>Xem tất cả ngày</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      ) : (
        <View style={styles.listWrap}>
          {filteredTasks.map((task) => {
            const st = getStatusColors(task.tinhTrang);
            const isMineTask =
              task.nhanSuMail === profile.email.trim().toLowerCase() ||
              (Boolean(profile.inside) &&
                task.insideAccount.toLowerCase() === profile.inside.trim().toLowerCase());
            const canAct = isMineTask || profile.role === 'Admin';

            return (
              <View
                key={task.maViec || `${task.ngayGiao}-${task.noiDungGiao.slice(0, 16)}`}
                style={[styles.taskCard, isCompact && styles.taskCardCompact]}
              >
                {/* Header thẻ */}
                <View style={styles.cardTopRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.taskCode}>{task.maViec || 'Đầu việc mới'}</Text>
                    <View style={styles.metaTimeRow}>
                      <Clock size={12} color="#64748B" />
                      <Text style={styles.metaTimeText}>Giao lúc: {task.ngayGiao || '—'}</Text>
                    </View>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: st.bg, borderColor: st.border },
                    ]}
                  >
                    <Text style={[styles.statusBadgeText, { color: st.text }]}>{st.label}</Text>
                  </View>
                </View>

                {/* Người giao / Nhân sự */}
                <View style={styles.peopleBox}>
                  <Text style={styles.peopleLine}>
                    <Text style={styles.peopleLabel}>Người giao: </Text>
                    {task.nguoiGiaoTen || task.nguoiGiaoMail || 'Quản lý'}
                  </Text>
                  <Text style={styles.peopleLine}>
                    <Text style={styles.peopleLabel}>Nhân sự: </Text>
                    {task.nhanSuTen || task.nhanSuMail || '—'}
                    {task.insideAccount ? ` (Inside: ${task.insideAccount})` : ''}
                  </Text>
                  {Boolean(task.hanXuLy) && (
                    <Text style={[styles.peopleLine, { color: '#B45309', fontWeight: '700' }]}>
                      Hạn xử lý: {task.hanXuLy}
                    </Text>
                  )}
                </View>

                {/* Nội dung giao việc */}
                <View style={styles.contentBox}>
                  <Text style={styles.contentLabel}>NỘI DUNG GIAO VIỆC</Text>
                  <Text style={styles.contentText}>{task.noiDungGiao}</Text>
                </View>

                {/* Thời gian đã nhận */}
                {Boolean(task.thoiGianNhan) && (
                  <Text style={styles.acceptedTimeText}>
                    ✓ Đã nhận việc lúc: {task.thoiGianNhan}
                  </Text>
                )}

                {/* Thông tin cập nhật / kết quả xử lý */}
                {Boolean(task.ketQuaXuLy) && (
                  <View
                    style={[
                      styles.resultBox,
                      task.tinhTrang !== 'Đã xử lý' && styles.resultBoxIncomplete,
                    ]}
                  >
                    <Text
                      style={[
                        styles.resultTitle,
                        task.tinhTrang !== 'Đã xử lý' && styles.resultTitleIncomplete,
                      ]}
                    >
                      {task.tinhTrang === 'Đã xử lý'
                        ? task.ketQuaXuLy.includes('\n')
                          ? 'KẾT QUẢ & LỊCH SỬ XỬ LÝ'
                          : 'KẾT QUẢ XỬ LÝ'
                        : 'THÔNG TIN CẬP NHẬT (CHƯA XỬ LÝ XONG)'}
                    </Text>
                    <Text
                      style={[
                        styles.resultText,
                        task.tinhTrang !== 'Đã xử lý' && styles.resultTextIncomplete,
                      ]}
                    >
                      {task.ketQuaXuLy}
                    </Text>
                    {task.tinhTrang === 'Đã xử lý' && Boolean(task.thoiGianHoanThanh) && (
                      <Text style={styles.resultTime}>
                        Hoàn thành lúc: {task.thoiGianHoanThanh}
                      </Text>
                    )}
                  </View>
                )}

                {/* Nút thao tác theo trạng thái */}
                {canAct && task.tinhTrang === 'Đã giao' && (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={acceptingId === task.maViec}
                    onPress={() => void handleAcceptTask(task)}
                    style={styles.actionBtnWrap}
                  >
                    <LinearGradient
                      colors={['#0072FF', '#0051CC']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.actionBtnGradient}
                    >
                      {acceptingId === task.maViec ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <CheckCircle2 size={17} color="#FFFFFF" strokeWidth={2.4} />
                          <Text style={styles.actionBtnText}>Nhận việc ngay</Text>
                        </>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                )}

                {canAct &&
                  (task.tinhTrang === 'Đã nhận' || task.tinhTrang === 'Chưa xử lý xong') && (
                    <View
                      style={[
                        styles.dualActionRow,
                        isNarrowActions && styles.dualActionCol,
                      ]}
                    >
                      <TouchableOpacity
                        activeOpacity={0.82}
                        onPress={() => openUpdateModal(task, 'incomplete')}
                        style={[
                          styles.incompleteBtn,
                          !isNarrowActions && styles.dualActionItem,
                        ]}
                      >
                        <AlertCircle size={16} color="#BE123C" strokeWidth={2.4} />
                        <Text style={styles.incompleteBtnText}>
                          {task.tinhTrang === 'Chưa xử lý xong'
                            ? 'Cập nhật thêm (Chưa xong)'
                            : 'Cập nhật chưa xong'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => openUpdateModal(task, 'complete')}
                        style={[
                          styles.completeBtnWrap,
                          !isNarrowActions && styles.dualActionItem,
                        ]}
                      >
                        <LinearGradient
                          colors={['#059669', '#047857']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={styles.actionBtnGradient}
                        >
                          <Send size={15} color="#FFFFFF" strokeWidth={2.4} />
                          <Text style={styles.actionBtnText}>Hoàn thành (Đã xử lý)</Text>
                        </LinearGradient>
                      </TouchableOpacity>
                    </View>
                  )}
              </View>
            );
          })}
        </View>
      )}

      {/* Modal cập nhật thông tin: Chưa xử lý xong hoặc Đã xử lý */}
      <Modal
        visible={Boolean(updatingTask)}
        transparent
        animationType="fade"
        onRequestClose={() => !submittingResult && setUpdatingTask(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.modalTitle}>
                  {updateMode === 'incomplete'
                    ? 'Cập nhật chưa xử lý xong'
                    : 'Cập nhật kết quả xử lý'}
                </Text>
                <Text
                  style={[
                    styles.modalSub,
                    updateMode === 'incomplete' && { color: '#BE123C' },
                  ]}
                  numberOfLines={1}
                >
                  Đầu việc {updatingTask?.maViec} →{' '}
                  {updateMode === 'incomplete'
                    ? 'Chưa xử lý xong (giữ mở)'
                    : 'Chuyển trạng thái Đã xử lý'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => !submittingResult && setUpdatingTask(null)}
                style={styles.modalCloseBtn}
              >
                <X size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Chuyển đổi nhanh trạng thái gửi */}
              <View style={styles.modeSwitchRow}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  disabled={submittingResult}
                  onPress={() => setUpdateMode('incomplete')}
                  style={[
                    styles.modeSwitchBtn,
                    updateMode === 'incomplete' && styles.modeSwitchBtnIncomplete,
                  ]}
                >
                  <AlertCircle
                    size={14}
                    color={updateMode === 'incomplete' ? '#BE123C' : '#64748B'}
                    strokeWidth={2.4}
                  />
                  <Text
                    style={[
                      styles.modeSwitchText,
                      updateMode === 'incomplete' && styles.modeSwitchTextIncomplete,
                    ]}
                  >
                    Chưa xử lý xong
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.8}
                  disabled={submittingResult}
                  onPress={() => setUpdateMode('complete')}
                  style={[
                    styles.modeSwitchBtn,
                    updateMode === 'complete' && styles.modeSwitchBtnComplete,
                  ]}
                >
                  <CheckCircle2
                    size={14}
                    color={updateMode === 'complete' ? '#047857' : '#64748B'}
                    strokeWidth={2.4}
                  />
                  <Text
                    style={[
                      styles.modeSwitchText,
                      updateMode === 'complete' && styles.modeSwitchTextComplete,
                    ]}
                  >
                    Đã xử lý xong
                  </Text>
                </TouchableOpacity>
              </View>

              {Boolean(updatingTask?.noiDungGiao) && (
                <View style={styles.modalTaskPreview}>
                  <Text style={styles.modalTaskPreviewLabel}>Yêu cầu đã giao:</Text>
                  <Text style={styles.modalTaskPreviewText} numberOfLines={3}>
                    {updatingTask?.noiDungGiao}
                  </Text>
                </View>
              )}

              {Boolean(updatingTask?.ketQuaXuLy) && (
                <View style={styles.modalHistoryBox}>
                  <Text style={styles.modalHistoryLabel}>Lịch sử cập nhật trước đó:</Text>
                  <ScrollView style={styles.modalHistoryScroll} nestedScrollEnabled>
                    <Text style={styles.modalHistoryText}>{updatingTask?.ketQuaXuLy}</Text>
                  </ScrollView>
                </View>
              )}

              <Text style={styles.inputLabel}>
                {updateMode === 'incomplete'
                  ? 'LÝ DO / TÌNH HÌNH CHƯA XỬ LÝ XONG *'
                  : 'THÔNG TIN / KẾT QUẢ XỬ LÝ *'}
              </Text>
              <TextInput
                style={styles.resultInput}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                placeholder={
                  updateMode === 'incomplete'
                    ? 'Nhập lý do chưa xử lý xong hoặc tiến độ hiện tại (VD: Gọi KHG 2 lần chưa nghe máy, hẹn 15h gọi lại...)'
                    : 'Nhập chi tiết kết quả đã xử lý (VD: Đã xử lý xong, kiểm tra tín hiệu ổn định...)'
                }
                placeholderTextColor="#94A3B8"
                value={resultNote}
                onChangeText={setResultNote}
                maxLength={2000}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.modalCancelBtn}
                  disabled={submittingResult}
                  onPress={() => setUpdatingTask(null)}
                >
                  <Text style={styles.modalCancelText}>Hủy</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.modalSubmitBtn,
                    updateMode === 'incomplete' && styles.modalSubmitBtnIncomplete,
                    submittingResult && { opacity: 0.7 },
                  ]}
                  disabled={submittingResult}
                  onPress={() => void handleSubmitUpdate()}
                >
                  {submittingResult ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.modalSubmitText}>
                      {updateMode === 'incomplete'
                        ? 'Gửi Chưa xử lý xong'
                        : 'Gửi Đã xử lý'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal lịch chọn ngày / khoảng ngày giao việc (Android + iOS + Web) */}
      <Modal
        visible={showDateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDateModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.modalTitle}>Lọc theo Ngày giao việc</Text>
                <Text style={styles.dateModalSub}>
                  {pickerMode === 'single'
                    ? 'Chạm 1 ngày để lọc ngay · Dấu chấm xanh là ngày có việc'
                    : 'Chọn ngày bắt đầu và ngày kết thúc rồi bấm Áp dụng'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowDateModal(false)}
                style={styles.modalCloseBtn}
              >
                <X size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            {/* Chế độ chọn 1 ngày vs Khoảng Từ – Đến */}
            <View style={styles.dateModeRow}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  setPickerMode('single');
                  setDraftTo(draftFrom || todayKey);
                }}
                style={[
                  styles.dateModeBtn,
                  pickerMode === 'single' && styles.dateModeBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.dateModeText,
                    pickerMode === 'single' && styles.dateModeTextActive,
                  ]}
                >
                  Chọn 1 ngày
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setPickerMode('range')}
                style={[
                  styles.dateModeBtn,
                  pickerMode === 'range' && styles.dateModeBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.dateModeText,
                    pickerMode === 'range' && styles.dateModeTextActive,
                  ]}
                >
                  Từ ngày – Đến ngày
                </Text>
              </TouchableOpacity>
            </View>

            {pickerMode === 'range' && (
              <View style={styles.rangePreviewBox}>
                <View style={styles.rangePreviewItem}>
                  <Text style={styles.rangePreviewLabel}>Từ ngày</Text>
                  <Text style={styles.rangePreviewValue}>
                    {formatDateKeyVn(draftFrom || todayKey)}
                  </Text>
                </View>
                <Text style={styles.rangePreviewArrow}>→</Text>
                <View style={styles.rangePreviewItem}>
                  <Text style={styles.rangePreviewLabel}>Đến ngày</Text>
                  <Text style={styles.rangePreviewValue}>
                    {formatDateKeyVn(draftTo || draftFrom || todayKey)}
                  </Text>
                </View>
              </View>
            )}

            {/* Điều hướng Tháng / Năm */}
            <View style={styles.calHeaderRow}>
              <TouchableOpacity
                style={styles.calNavBtn}
                onPress={() => handleCalendarMonthShift(-1)}
                activeOpacity={0.75}
              >
                <ChevronLeft size={18} color="#334155" strokeWidth={2.4} />
              </TouchableOpacity>
              <Text style={styles.calHeaderTitle}>
                Tháng {pad2(calMonth0 + 1)} / {calYear}
              </Text>
              <TouchableOpacity
                style={styles.calNavBtn}
                onPress={() => handleCalendarMonthShift(1)}
                activeOpacity={0.75}
              >
                <ChevronRight size={18} color="#334155" strokeWidth={2.4} />
              </TouchableOpacity>
            </View>

            {/* Hàng tiêu đề thứ */}
            <View style={styles.calWeekRow}>
              {WEEKDAY_HEADERS.map((wd) => (
                <View key={wd} style={styles.calWeekdayCell}>
                  <Text style={styles.calWeekdayText}>{wd}</Text>
                </View>
              ))}
            </View>

            {/* Lưới ngày trong tháng */}
            <View style={styles.calGrid}>
              {calendarWeeks.map((week, wIdx) => (
                <View key={`w-${wIdx}`} style={styles.calWeekRow}>
                  {week.map((dayKey, dIdx) => {
                    if (!dayKey) {
                      return <View key={`e-${wIdx}-${dIdx}`} style={styles.calDayCell} />;
                    }
                    const dayNum = Number(dayKey.slice(8, 10));
                    const isToday = dayKey === todayKey;
                    const rangeLo = draftFrom && draftTo ? (draftFrom <= draftTo ? draftFrom : draftTo) : draftFrom;
                    const rangeHi = draftFrom && draftTo ? (draftFrom <= draftTo ? draftTo : draftFrom) : draftFrom;
                    const isSelectedEdge =
                      pickerMode === 'single'
                        ? dayKey === draftFrom
                        : dayKey === rangeLo || dayKey === rangeHi;
                    const isInRange =
                      pickerMode === 'range' &&
                      Boolean(rangeLo && rangeHi && dayKey > rangeLo && dayKey < rangeHi);
                    const countOnDay = taskDateCounts[dayKey] || 0;

                    return (
                      <TouchableOpacity
                        key={dayKey}
                        activeOpacity={0.75}
                        onPress={() => handlePickCalendarDay(dayKey)}
                        style={[
                          styles.calDayCell,
                          isInRange && styles.calDayCellInRange,
                        ]}
                      >
                        <View
                          style={[
                            styles.calDayInner,
                            isToday && !isSelectedEdge && styles.calDayInnerToday,
                            isSelectedEdge && styles.calDayInnerSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.calDayText,
                              isToday && !isSelectedEdge && styles.calDayTextToday,
                              isSelectedEdge && styles.calDayTextSelected,
                            ]}
                          >
                            {dayNum}
                          </Text>
                          {countOnDay > 0 && (
                            <View
                              style={[
                                styles.calDayDot,
                                isSelectedEdge && styles.calDayDotSelected,
                              ]}
                            />
                          )}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ))}
            </View>

            {/* Nút nhanh dưới modal */}
            <View style={styles.calFooterRow}>
              <TouchableOpacity
                style={styles.calQuickBtn}
                activeOpacity={0.8}
                onPress={() => {
                  handleSelectDatePreset('today');
                  setShowDateModal(false);
                }}
              >
                <Text style={styles.calQuickBtnText}>Hôm nay</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.calQuickBtn}
                activeOpacity={0.8}
                onPress={() => {
                  handleSelectDatePreset('all');
                  setShowDateModal(false);
                }}
              >
                <Text style={styles.calQuickBtnText}>Tất cả</Text>
              </TouchableOpacity>
              {pickerMode === 'range' && (
                <TouchableOpacity
                  style={styles.calApplyBtn}
                  activeOpacity={0.85}
                  onPress={handleApplyDraftDate}
                >
                  <Text style={styles.calApplyBtnText}>Áp dụng</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    width: '100%',
    minWidth: 0,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  topHeaderTextCol: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  pageTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  pageSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 17,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 5,
    flexShrink: 0,
  },
  refreshBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0066FF',
  },
  scopeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  scopeBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scopeBtnActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  scopeBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
  },
  scopeBtnTextActive: {
    color: '#FFFFFF',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  kpiCard: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  kpiNum: {
    fontSize: 18,
    fontWeight: '900',
  },
  kpiLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    marginTop: 2,
  },
  filterScroll: {
    marginBottom: 12,
    maxHeight: 38,
  },
  filterContent: {
    gap: 8,
    alignItems: 'center',
  },
  filterChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  filterChipActive: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    color: '#92400E',
    lineHeight: 17,
  },
  centerBox: {
    paddingVertical: 36,
    alignItems: 'center',
    gap: 10,
  },
  centerText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#334155',
    marginTop: 4,
  },
  emptyDesc: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  listWrap: {
    gap: 12,
  },
  taskCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  taskCardCompact: {
    padding: 12,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  taskCode: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0066FF',
  },
  metaTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  metaTimeText: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
  },
  statusBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexShrink: 0,
  },
  statusBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  peopleBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
    gap: 3,
  },
  peopleLine: {
    fontSize: 12,
    color: '#334155',
  },
  peopleLabel: {
    fontWeight: '700',
    color: '#64748B',
  },
  contentBox: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
    backgroundColor: '#FFFFFF',
  },
  contentLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  contentText: {
    fontSize: 13.5,
    color: '#0F172A',
    lineHeight: 20,
    fontWeight: '500',
  },
  acceptedTimeText: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  resultBox: {
    marginTop: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    padding: 10,
  },
  resultBoxIncomplete: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
  },
  resultTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#047857',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  resultTitleIncomplete: {
    color: '#BE123C',
  },
  resultText: {
    fontSize: 13,
    color: '#065F46',
    lineHeight: 19,
    fontWeight: '600',
  },
  resultTextIncomplete: {
    color: '#881337',
  },
  resultTime: {
    fontSize: 11,
    color: '#047857',
    marginTop: 4,
  },
  actionBtnWrap: {
    marginTop: 12,
    borderRadius: 12,
    overflow: 'hidden',
  },
  dualActionRow: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
  },
  dualActionCol: {
    flexDirection: 'column',
  },
  dualActionItem: {
    flex: 1,
  },
  incompleteBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#FDA4AF',
    backgroundColor: '#FFF1F2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  incompleteBtnText: {
    color: '#BE123C',
    fontSize: 13,
    fontWeight: '800',
  },
  completeBtnWrap: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  actionBtnGradient: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    ...(Platform.OS === 'web' ? ({ maxHeight: '90vh' } as any) : null),
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSub: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '700',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTaskPreview: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  modalTaskPreviewLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 2,
  },
  modalTaskPreviewText: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 18,
  },
  modeSwitchRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  modeSwitchBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
  modeSwitchBtnIncomplete: {
    borderColor: '#FB7185',
    backgroundColor: '#FFF1F2',
  },
  modeSwitchBtnComplete: {
    borderColor: '#10B981',
    backgroundColor: '#ECFDF5',
  },
  modeSwitchText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  modeSwitchTextIncomplete: {
    color: '#BE123C',
  },
  modeSwitchTextComplete: {
    color: '#047857',
  },
  modalHistoryBox: {
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  modalHistoryLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#BE123C',
    marginBottom: 4,
  },
  modalHistoryScroll: {
    maxHeight: 110,
  },
  modalHistoryText: {
    fontSize: 12,
    color: '#881337',
    lineHeight: 18,
    fontWeight: '500',
  },
  inputLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
    marginBottom: 6,
  },
  resultInput: {
    minHeight: 108,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: '#0F172A',
    lineHeight: 20,
    marginBottom: 14,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  modalSubmitBtn: {
    flex: 1.4,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSubmitBtnIncomplete: {
    backgroundColor: '#E11D48',
  },
  modalSubmitText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  dateFilterCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    marginBottom: 10,
    gap: 8,
  },
  dateNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateStepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  datePickerPill: {
    flex: 1,
    minWidth: 0,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  datePickerPillText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1E40AF',
  },
  dateCountBadge: {
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCountBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#334155',
  },
  datePresetScroll: {
    maxHeight: 32,
  },
  datePresetContent: {
    gap: 6,
    alignItems: 'center',
  },
  datePresetChip: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  datePresetChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  datePresetChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  datePresetChipTextActive: {
    color: '#FFFFFF',
  },
  otherDaysNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  otherDaysNoticeText: {
    flex: 1,
    minWidth: 0,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#92400E',
  },
  otherDaysNoticeLink: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#B45309',
    flexShrink: 0,
  },
  emptyActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
  },
  emptySecondaryBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  emptySecondaryBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  emptyPrimaryBtn: {
    borderRadius: 10,
    backgroundColor: '#0066FF',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  emptyPrimaryBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  dateModalSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  dateModeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  dateModeBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateModeBtnActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#0066FF',
  },
  dateModeText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
  },
  dateModeTextActive: {
    color: '#0066FF',
  },
  rangePreviewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  rangePreviewItem: {
    flex: 1,
    alignItems: 'center',
  },
  rangePreviewLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
  },
  rangePreviewValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  rangePreviewArrow: {
    fontSize: 15,
    fontWeight: '800',
    color: '#94A3B8',
  },
  calHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  calNavBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calHeaderTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  calWeekRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  calWeekdayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
  },
  calWeekdayText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
  },
  calGrid: {
    gap: 3,
    marginBottom: 12,
  },
  calDayCell: {
    flex: 1,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDayCellInRange: {
    backgroundColor: '#DBEAFE',
  },
  calDayInner: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDayInnerToday: {
    borderWidth: 1.5,
    borderColor: '#0066FF',
    backgroundColor: '#EFF6FF',
  },
  calDayInnerSelected: {
    backgroundColor: '#0066FF',
  },
  calDayText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  calDayTextToday: {
    color: '#0066FF',
    fontWeight: '800',
  },
  calDayTextSelected: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  calDayDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#0066FF',
    marginTop: 1,
  },
  calDayDotSelected: {
    backgroundColor: '#FFFFFF',
  },
  calFooterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  calQuickBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calQuickBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  calApplyBtn: {
    flex: 1.3,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#0066FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calApplyBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
