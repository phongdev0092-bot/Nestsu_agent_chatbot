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
  CheckCircle2,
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
  TaskAssignmentScope,
} from '../services/taskAssignmentService';

interface TaskAssignmentViewProps {
  token: string;
  profile: EmployeeProfile;
  onTasksChanged?: (pendingCount: number) => void;
}

const STATUS_FILTERS = ['Tất cả', 'Đã giao', 'Đã nhận', 'Đã xử lý'] as const;

function getStatusColors(status: string) {
  switch (status) {
    case 'Đã xử lý':
      return { bg: '#ECFDF5', border: '#A7F3D0', text: '#047857', label: 'Đã xử lý' };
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

  const [scope, setScope] = useState<TaskAssignmentScope>('mine');
  const [statusFilter, setStatusFilter] = useState<string>('Tất cả');
  const [tasks, setTasks] = useState<AssignedTask[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [warningText, setWarningText] = useState<string>('');
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  // Modal nhập thông tin / kết quả xử lý khi hoàn thành việc
  const [completingTask, setCompletingTask] = useState<AssignedTask | null>(null);
  const [resultNote, setResultNote] = useState<string>('');
  const [submittingResult, setSubmittingResult] = useState<boolean>(false);

  const loadTasks = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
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
            const activeCnt = res.items.filter(
              (t) => t.tinhTrang === 'Đã giao' || t.tinhTrang === 'Đã nhận'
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

  const stats = useMemo(() => {
    let waiting = 0;
    let doing = 0;
    let done = 0;
    for (const t of tasks) {
      if (t.tinhTrang === 'Đã xử lý') done += 1;
      else if (t.tinhTrang === 'Đã nhận') doing += 1;
      else if (t.tinhTrang === 'Đã giao') waiting += 1;
    }
    return { waiting, doing, done };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    if (statusFilter === 'Tất cả') return tasks;
    return tasks.filter((t) => t.tinhTrang === statusFilter);
  }, [tasks, statusFilter]);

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

  const openCompleteModal = (task: AssignedTask) => {
    setCompletingTask(task);
    setResultNote(task.ketQuaXuLy || '');
  };

  const handleSubmitComplete = async () => {
    if (!completingTask) return;
    const cleanNote = resultNote.trim();
    if (!cleanNote) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập thông tin / kết quả xử lý trước khi gửi.');
      return;
    }
    setSubmittingResult(true);
    try {
      const res = await completeAssignedTask({
        taskId: completingTask.maViec,
        email: profile.email,
        resultNote: cleanNote,
        token,
      });
      if (!res.ok) {
        Alert.alert('Chưa thể cập nhật', res.msg);
        return;
      }
      setCompletingTask(null);
      setResultNote('');
      Alert.alert('Hoàn thành', res.msg);
      await loadTasks(true);
    } finally {
      setSubmittingResult(false);
    }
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
            Nhận việc được giao, cập nhật kết quả và gửi thông báo hoàn thành.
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

      {/* 3 thẻ tóm tắt trạng thái */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
          <Text style={[styles.kpiNum, { color: '#B45309' }]}>{stats.waiting}</Text>
          <Text style={[styles.kpiLabel, { color: '#92400E' }]} numberOfLines={1}>
            Chờ nhận
          </Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
          <Text style={[styles.kpiNum, { color: '#1D4ED8' }]}>{stats.doing}</Text>
          <Text style={[styles.kpiLabel, { color: '#1E40AF' }]} numberOfLines={1}>
            Đang xử lý
          </Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
          <Text style={[styles.kpiNum, { color: '#047857' }]}>{stats.done}</Text>
          <Text style={[styles.kpiLabel, { color: '#065F46' }]} numberOfLines={1}>
            Đã xử lý
          </Text>
        </View>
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
          <Text style={styles.emptyTitle}>Chưa có công việc nào</Text>
          <Text style={styles.emptyDesc}>
            Khi quản lý gửi giao việc trên Tool MYBAE AUTO, đầu việc sẽ xuất hiện ngay tại đây để bạn nhận và cập nhật kết quả.
          </Text>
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

                {/* Kết quả xử lý nếu đã hoàn thành */}
                {Boolean(task.ketQuaXuLy) && (
                  <View style={styles.resultBox}>
                    <Text style={styles.resultTitle}>KẾT QUẢ XỬ LÝ</Text>
                    <Text style={styles.resultText}>{task.ketQuaXuLy}</Text>
                    {Boolean(task.thoiGianHoanThanh) && (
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

                {canAct && task.tinhTrang === 'Đã nhận' && (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => openCompleteModal(task)}
                    style={styles.actionBtnWrap}
                  >
                    <LinearGradient
                      colors={['#059669', '#047857']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.actionBtnGradient}
                    >
                      <Send size={16} color="#FFFFFF" strokeWidth={2.4} />
                      <Text style={styles.actionBtnText}>
                        Cập nhật kết quả & Hoàn thành
                      </Text>
                    </LinearGradient>
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Modal cập nhật kết quả xử lý -> chuyển trạng thái Đã xử lý */}
      <Modal
        visible={Boolean(completingTask)}
        transparent
        animationType="fade"
        onRequestClose={() => !submittingResult && setCompletingTask(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.modalTitle}>Cập nhật kết quả xử lý</Text>
                <Text style={styles.modalSub} numberOfLines={1}>
                  Đầu việc {completingTask?.maViec} → Chuyển trạng thái Đã xử lý
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => !submittingResult && setCompletingTask(null)}
                style={styles.modalCloseBtn}
              >
                <X size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            {Boolean(completingTask?.noiDungGiao) && (
              <View style={styles.modalTaskPreview}>
                <Text style={styles.modalTaskPreviewLabel}>Yêu cầu đã giao:</Text>
                <Text style={styles.modalTaskPreviewText} numberOfLines={3}>
                  {completingTask?.noiDungGiao}
                </Text>
              </View>
            )}

            <Text style={styles.inputLabel}>THÔNG TIN / KẾT QUẢ XỬ LÝ *</Text>
            <TextInput
              style={styles.resultInput}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              placeholder="Nhập chi tiết kết quả đã xử lý (VD: Đã xử lý xong, kiểm tra tín hiệu ổn định...)"
              placeholderTextColor="#94A3B8"
              value={resultNote}
              onChangeText={setResultNote}
              maxLength={2000}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                disabled={submittingResult}
                onPress={() => setCompletingTask(null)}
              >
                <Text style={styles.modalCancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitBtn, submittingResult && { opacity: 0.7 }]}
                disabled={submittingResult}
                onPress={() => void handleSubmitComplete()}
              >
                {submittingResult ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSubmitText}>Gửi Đã xử lý</Text>
                )}
              </TouchableOpacity>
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
    gap: 8,
    marginBottom: 12,
  },
  kpiCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  kpiNum: {
    fontSize: 20,
    fontWeight: '900',
  },
  kpiLabel: {
    fontSize: 11,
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
  resultTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#047857',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  resultText: {
    fontSize: 13,
    color: '#065F46',
    lineHeight: 19,
    fontWeight: '600',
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
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    ...(Platform.OS === 'web' ? ({ maxHeight: '90vh', overflowY: 'auto' } as any) : null),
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
  modalSubmitText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
