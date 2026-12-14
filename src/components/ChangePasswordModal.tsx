import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  AlertCircle,
  Check,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  X,
} from './AppIcon';
import { useAuthTheme } from '../contexts/AuthThemeContext';
import { changePasswordSha256 } from '../services/sheetAuthService';
import { AUTH_METRICS } from '../theme/authTokens';
import { formatCountdown } from '../utils/passwordRules';

export interface ChangePasswordModalProps {
  visible: boolean;
  email: string;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  visible,
  email,
  onClose,
  onSuccess,
}) => {
  const { lang, tokens, t } = useAuthTheme();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCur, setShowCur] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lockSeconds, setLockSeconds] = useState(0);
  const [error, setError] = useState('');
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const shakeAnim = useRef(new Animated.Value(0)).current;

  const triggerShake = () => {
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: -7, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 7, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -5, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 5, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  };

  useEffect(() => {
    if (!visible) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCur(false);
      setShowNew(false);
      setShowConfirm(false);
      setError('');
      setSubmitting(false);
      setLockSeconds(0);
      setFocusedField(null);
    }
  }, [visible]);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSeconds]);

  const rules = useMemo(() => {
    const minLen = newPassword.length >= 6;
    const diffFromOld = newPassword.length > 0 && newPassword !== currentPassword;
    const matches = newPassword.length > 0 && newPassword === confirmPassword;
    return {
      minLen,
      diffFromOld,
      matches,
      allRulesValid: minLen && diffFromOld && matches,
    };
  }, [currentPassword, newPassword, confirmPassword]);

  const allValid =
    currentPassword.length > 0 && rules.allRulesValid && lockSeconds <= 0;

  const handleSubmit = async () => {
    if (!allValid || submitting) return;
    setSubmitting(true);
    setError('');

    const res = await changePasswordSha256(
      email,
      currentPassword,
      newPassword,
      confirmPassword
    );
    setSubmitting(false);

    if (res.ok) {
      const msg = res.msg || t('auth.changePwdSuccess');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onClose();
      if (onSuccess) {
        onSuccess(msg);
      }
      return;
    }

    setError(res.msg || 'Không thể đổi mật khẩu. Vui lòng thử lại.');
    triggerShake();
  };

  const fields = [
    {
      id: 'cur',
      label: t('auth.currentPasswordLabel'),
      val: currentPassword,
      setVal: setCurrentPassword,
      show: showCur,
      toggle: () => setShowCur((s) => !s),
    },
    {
      id: 'new',
      label: t('auth.newPasswordLabel'),
      val: newPassword,
      setVal: setNewPassword,
      show: showNew,
      toggle: () => setShowNew((s) => !s),
    },
    {
      id: 'confirm',
      label: t('auth.confirmNewPasswordLabel'),
      val: confirmPassword,
      setVal: setConfirmPassword,
      show: showConfirm,
      toggle: () => setShowConfirm((s) => !s),
    },
  ];

  const ruleItems = [
    {
      ok: rules.minLen,
      label: lang === 'en' ? 'At least 6 characters' : 'Mật khẩu mới từ 6 ký tự trở lên',
    },
    {
      ok: rules.diffFromOld,
      label: lang === 'en' ? 'Different from old password' : 'Khác mật khẩu cũ',
    },
    { ok: rules.matches, label: t('auth.ruleMatches') },
  ];

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[styles.overlay, { backgroundColor: tokens.overlayBg }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollCenter}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.card,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.border,
              },
            ]}
          >
            <View style={styles.headerRow}>
              <View style={styles.flexOne}>
                <Text style={[styles.title, { color: tokens.foreground }]}>
                  {t('auth.changePwdTitle')}
                </Text>
                <Text
                  style={[styles.subtitle, { color: tokens.mutedForeground }]}
                >
                  {t('auth.changePwdDesc')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={onClose}
                accessibilityLabel={t('common.close')}
                style={[styles.closeBtn, { backgroundColor: tokens.muted }]}
              >
                <X size={16} color={tokens.mutedForeground} />
              </TouchableOpacity>
            </View>

            {Boolean(error) && (
              <Animated.View
                style={[
                  styles.errorBox,
                  {
                    backgroundColor: tokens.errorBg,
                    borderColor: tokens.errorBorder,
                    transform: [{ translateX: shakeAnim }],
                  },
                ]}
              >
                <AlertCircle
                  size={16}
                  color={tokens.errorText}
                  style={styles.inlineIconTop}
                />
                <View style={styles.flexOne}>
                  <Text style={[styles.errorText, { color: tokens.errorText }]}>
                    {error}
                  </Text>
                  {lockSeconds > 0 && (
                    <View style={styles.lockRow}>
                      <Clock size={12} color={tokens.errorText} />
                      <Text
                        style={[
                          styles.lockCountdownText,
                          { color: tokens.errorText },
                        ]}
                      >
                        {t('auth.lockCountdown', {
                          time: formatCountdown(lockSeconds),
                        })}
                      </Text>
                    </View>
                  )}
                </View>
              </Animated.View>
            )}

            {fields.map((f) => (
              <View key={f.id} style={styles.fieldGroup}>
                <Text style={[styles.label, { color: tokens.foreground }]}>
                  {f.label}
                </Text>
                <View
                  style={[
                    styles.pwdWrap,
                    {
                      backgroundColor: tokens.inputBg,
                      borderColor:
                        focusedField === f.id
                          ? tokens.primary
                          : tokens.inputBorder,
                    },
                  ]}
                >
                  <TextInput
                    value={f.val}
                    onChangeText={(v) => {
                      f.setVal(v);
                      if (error) setError('');
                    }}
                    onFocus={() => setFocusedField(f.id)}
                    onBlur={() => setFocusedField(null)}
                    secureTextEntry={!f.show}
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!submitting && lockSeconds <= 0}
                    style={[styles.pwdInput, { color: tokens.foreground }]}
                  />
                  <TouchableOpacity
                    onPress={f.toggle}
                    accessibilityLabel={
                      f.show ? t('auth.hidePassword') : t('auth.showPassword')
                    }
                    style={styles.eyeBtn}
                  >
                    {f.show ? (
                      <EyeOff size={16} color={tokens.mutedForeground} />
                    ) : (
                      <Eye size={16} color={tokens.mutedForeground} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ))}

            <View
              style={[
                styles.rulesBox,
                {
                  backgroundColor: tokens.muted,
                  borderColor: tokens.border,
                },
              ]}
            >
              {ruleItems.map((item) => (
                <View key={item.label} style={styles.ruleItem}>
                  <Check
                    size={13}
                    color={item.ok ? tokens.success : tokens.mutedForeground}
                    style={{ opacity: item.ok ? 1 : 0.35 }}
                  />
                  <Text
                    style={[
                      styles.ruleText,
                      {
                        color: item.ok
                          ? tokens.success
                          : tokens.mutedForeground,
                      },
                    ]}
                  >
                    {item.label}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.footerBtns}>
              <TouchableOpacity
                onPress={onClose}
                disabled={submitting}
                style={[
                  styles.cancelBtn,
                  {
                    backgroundColor: tokens.inputBg,
                    borderColor: tokens.border,
                  },
                ]}
              >
                <Text style={[styles.cancelBtnText, { color: tokens.foreground }]}>
                  {t('common.close')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSubmit}
                disabled={!allValid || submitting}
                activeOpacity={0.88}
                style={[
                  styles.submitBtnWrap,
                  { opacity: !allValid || submitting ? 0.55 : 1 },
                ]}
              >
                <LinearGradient
                  colors={[tokens.primary, tokens.primaryGradientEnd]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.submitBtnGradient}
                >
                  {submitting ? (
                    <ActivityIndicator
                      size="small"
                      color={tokens.primaryForeground}
                    />
                  ) : (
                    <KeyRound size={15} color={tokens.primaryForeground} />
                  )}
                  <Text
                    style={[
                      styles.submitBtnText,
                      { color: tokens.primaryForeground },
                    ]}
                  >
                    {t('auth.changePwdSubmitBtn')}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
  },
  scrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    borderRadius: AUTH_METRICS.dialogRadius,
    borderWidth: 1,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  flexOne: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  lockCountdownText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  inlineIconTop: {
    marginTop: 2,
  },
  fieldGroup: {
    marginTop: 12,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 5,
  },
  pwdWrap: {
    height: AUTH_METRICS.dialogInputHeight,
    borderRadius: AUTH_METRICS.controlRadius,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 6,
  },
  pwdInput: {
    flex: 1,
    fontSize: 13.5,
    height: '100%',
  },
  eyeBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  rulesBox: {
    marginTop: 14,
    borderWidth: 1,
    borderRadius: AUTH_METRICS.controlRadius,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 6,
  },
  ruleItem: {
    width: '50%',
    minWidth: 140,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 6,
  },
  ruleText: {
    fontSize: 11,
    fontWeight: '600',
  },
  footerBtns: {
    marginTop: 16,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
  },
  cancelBtn: {
    height: 38,
    borderRadius: AUTH_METRICS.controlRadius,
    borderWidth: 1,
    paddingHorizontal: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  submitBtnWrap: {
    borderRadius: AUTH_METRICS.controlRadius,
    overflow: 'hidden',
  },
  submitBtnGradient: {
    height: 38,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  submitBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
});
