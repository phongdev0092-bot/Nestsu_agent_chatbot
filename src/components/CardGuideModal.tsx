import React from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { BookOpen } from 'lucide-react-native';
import { ArrowRight, Info, X } from './AppIcon';
import { HomeCardGuide } from '../utils/homeCardGuides';

interface CardGuideModalProps {
  visible: boolean;
  guide: HomeCardGuide | null;
  iconBg?: string;
  icon?: React.ReactNode;
  onClose: () => void;
  onOpenCard?: () => void;
}

export const CardGuideModal: React.FC<CardGuideModalProps> = ({
  visible,
  guide,
  iconBg,
  icon,
  onClose,
  onOpenCard,
}) => {
  if (!guide) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Đóng hướng dẫn"
        />

        <View style={styles.dialogCard}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: iconBg || '#EFF6FF' },
              ]}
            >
              {icon || <BookOpen size={22} color="#0066FF" strokeWidth={2.2} />}
            </View>

            <View style={styles.headerTextCol}>
              <View style={styles.eyebrowRow}>
                <BookOpen size={12} color="#0066FF" strokeWidth={2.4} />
                <Text style={styles.eyebrowText}>HƯỚNG DẪN SỬ DỤNG</Text>
              </View>
              <Text style={styles.titleText} numberOfLines={2}>
                {guide.title}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.closeIconBtn}
              onPress={onClose}
              activeOpacity={0.75}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
            >
              <X size={18} color="#475569" strokeWidth={2.4} />
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          {/* Nội dung cuộn được trên màn hình nhỏ */}
          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {Boolean(guide.purpose) && (
              <View style={styles.purposeBox}>
                <View style={styles.purposeIconWrap}>
                  <Info size={16} color="#0066FF" strokeWidth={2.3} />
                </View>
                <Text style={styles.purposeText}>{guide.purpose}</Text>
              </View>
            )}

            <Text style={styles.sectionLabel}>
              {guide.sectionHeading || 'Chi tiết hướng dẫn'}
            </Text>

            <View style={styles.itemsList}>
              {guide.items.map((itemText, idx) => (
                <View key={`${guide.cardId}-${idx}`} style={styles.itemRow}>
                  <View style={styles.itemIndexBadge}>
                    <Text style={styles.itemIndexText}>{idx + 1}</Text>
                  </View>
                  <Text style={styles.itemText}>{itemText}</Text>
                </View>
              ))}
            </View>

            {Boolean(guide.note) && (
              <View style={styles.noteBox}>
                <Text style={styles.noteText}>{guide.note}</Text>
              </View>
            )}
          </ScrollView>

          {/* Footer actions */}
          <View style={styles.footerRow}>
            <TouchableOpacity
              style={[
                styles.secondaryBtn,
                !onOpenCard && styles.secondaryBtnFull,
              ]}
              onPress={onClose}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.secondaryBtnText,
                  !onOpenCard && styles.secondaryBtnTextFull,
                ]}
              >
                Đóng
              </Text>
            </TouchableOpacity>

            {Boolean(onOpenCard) && (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={onOpenCard}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>Mở chức năng</Text>
                <ArrowRight size={15} color="#FFFFFF" strokeWidth={2.4} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 24,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '85%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    elevation: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 14,
    gap: 12,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },
  eyebrowText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0066FF',
    letterSpacing: 0.6,
  },
  titleText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 22,
  },
  closeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 16,
  },
  purposeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 14,
  },
  purposeIconWrap: {
    marginTop: 2,
    flexShrink: 0,
  },
  purposeText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '600',
    color: '#1E3A8A',
  },
  sectionLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 9,
  },
  itemsList: {
    gap: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  itemIndexBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#0066FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  itemIndexText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  itemText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 20,
    color: '#0F172A',
    fontWeight: '500',
  },
  noteBox: {
    marginTop: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noteText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#92400E',
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  secondaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  secondaryBtnFull: {
    backgroundColor: '#0066FF',
    borderColor: '#0066FF',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  secondaryBtnTextFull: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  primaryBtn: {
    flex: 1.35,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#0066FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
