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
  RefreshCw,
  ShieldCheck,
  X,
} from './AppIcon';
import { useAuthTheme } from '../contexts/AuthThemeContext';
import { resolvePlatformAuthError } from '../i18n/authStrings';
import {
  apiPlatformSetupPassword,
  PlatformUser,
} from '../services/platformAuthService';
import { AUTH_METRICS } from '../theme/authTokens';
import {
  evaluatePasswordRules,
  formatCountdown,
} from '../utils/passwordRules';

const OTP_EXPIRE_SECONDS = 300;

export interface SetupPasswordModalProps {
  visible: boolean;
  onClose: () => void;
  email: string;
  remember: boolean;
  onResendOtp: () => Promise<{
    ok: boolean;
    status: number;
    error?: string;
    retryAfterSec?: number;
  }>;
  onSuccess: (user: PlatformUser) => void;
}

export const SetupPasswordModal: React.FC<SetupPasswordModalProps> = ({
  visible,
  onClose,
  email,
  remember,
  onResendOtp,
  onSuccess,
}) => {
  const { lang, tokens, t } = useAuthTheme();
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(OTP_EXPIRE_SECONDS);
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
      setOtp('');
      setPassword('');
      setConfirmPassword('');
      setShowPwd(false);
      setShowConfirm(false);
      setError('');
      setSubmitting(false);
      setResending(false);
      setLockSeconds(0);
      setFocusedField(null);
      return;
    }

    setSecondsLeft(OTP_EXPIRE_SECONDS);
    const otpTimer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(otpTimer);
  }, [visible]);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSeconds]);

  const rules = useMemo(
    () => evaluatePasswordRules(password, confirmPassword),
    [password, confirmPassword]
  );

  const strengthLabel = !password
    ? t('auth.strengthEmpty')
    : rules.strengthCount <= 2
      ? t('auth.strengthWeak')
      : rules.strengthCount <= 3
        ? t('auth.strengthMedium')
        : t('auth.strengthStrong');

  const strengthColor =
    rules.strengthCount <= 2
      ? tokens.strengthWeak
      : rules.strengthCount <= 3
        ? tokens.strengthMedium
        : tokens.strengthStrong;

  const allValid =
    /^\d{6}$/.test(otp.trim()) && rules.allRulesValid && lockSeconds <= 0;

  const handleResend = async () => {
    if (resending || lockSeconds > 0) return;
    setResending(true);
    setError('');
    const res = await onResendOtp();
    setResending(false);

    if (res.ok) {
      setSecondsLeft(OTP_EXPIRE_SECONDS);
    } else {
      if (res.status === 429 && res.retryAfterSec) {
        setLockSeconds(res.retryAfterSec);
      }
      setError(resolvePlatformAuthError(res.status, res.error, lang, t));
      triggerShake();
    }
  };

  const handleSubmit = async () => {
    if (!allValid || submitting) return;
    setSubmitting(true);
    setError('');

    const res = await apiPlatformSetupPassword(
      email,
      otp.trim(),
      password,
      remember
    );
    setSubmitting(false);

    if (res.ok && res.data?.success && res.data.user) {
      const verifiedUser = res.data.user;
      setOtp('');
      setPassword('');
      setConfirmPassword('');
      onClose();
      onSuccess(verifiedUser);
      return;
    }

    if (res.status === 429 && res.retryAfterSec) {
      setLockSeconds(res.retryAfterSec);
    }
    setError(resolvePlatformAuthError(res.status, res.error, lang, t));
    triggerShake();
  };

  const ruleItems = [
    { ok: rules.minLen, label: t('auth.ruleMinLen') },
    { ok: rules.hasLetter, label: t('auth.ruleHasLetter') },
    { ok: rules.hasNumber, label: t('auth.ruleHasNumber') },
    { ok: rules.maxBytes, label: t('auth.ruleMaxBytes') },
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
            {/* Header */}
            <View style={styles.headerRow}>
              <View style={styles.headerLeft}>
                <View
                  style={[
                    styles.iconBadge,
                    { backgroundColor: tokens.primarySoftBg },
                  ]}
                >
                  <ShieldCheck size={20} color={tokens.primary} />
                </View>
                <View style={styles.headerTextWrap}>
                  <Text style={[styles.title, { color: tokens.foreground }]}>
                    {t('auth.setupTitle')}
                  </Text>
                  <Text
                    style={[styles.subtitle, { color: tokens.mutedForeground }]}
                  >
                    {t('auth.setupDesc')}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={onClose}
                accessibilityLabel={t('common.close')}
                style={[styles.closeBtn, { backgroundColor: tokens.muted }]}
              >
                <X size={16} color={tokens.mutedForeground} />
              </TouchableOpacity>
            </View>

            {/* Cảnh báo chung cho mọi tài khoản (không lộ h_kind) */}
            <View
              style={[
                styles.warnBox,
                {
                  backgroundColor: tokens.warnBg,
                  borderColor: tokens.warnBorder,
                },
              ]}
            >
              <AlertCircle
                size={15}
                color={tokens.warnText}
                style={styles.inlineIconTop}
              />
              <Text style={[styles.warnText, { color: tokens.warnText }]}>
                {t('auth.setupLegacyApkWarning')}
              </Text>
            </View>

            {/* Khung báo lỗi + đếm ngược khóa tạm */}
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

            {/* OTP 6 số + đếm ngược + gửi lại */}
            <View style={styles.fieldGroup}>
              <View style={styles.labelRowBetween}>
                <Text style={[styles.label, { color: tokens.foreground }]}>
                  {t('auth.otpLabel')}
                </Text>
                <Text
                  style={[styles.expireText, { color: tokens.mutedForeground }]}
                >
                  {t('auth.otpExpiresIn')}{' '}
                  <Text style={[styles.expireStrong, { color: tokens.foreground }]}>
                    {formatCountdown(secondsLeft)}
                  </Text>
                </Text>
              </View>

              <View style={styles.otpRow}>
                <TextInput
                  value={otp}
                  onChangeText={(val) => {
                    setOtp(val.replace(/\D/g, '').slice(0, 6));
                    if (error) setError('');
                  }}
                  onFocus={() => setFocusedField('otp')}
                  onBlur={() => setFocusedField(null)}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="• • • • • •"
                  placeholderTextColor={tokens.mutedForeground}
                  editable={!submitting && lockSeconds <= 0}
                  style={[
                    styles.otpInput,
                    {
                      backgroundColor: tokens.inputBg,
                      borderColor:
                        focusedField === 'otp'
                          ? tokens.primary
                          : tokens.inputBorder,
                      color: tokens.foreground,
                    },
                  ]}
                />
                <TouchableOpacity
                  onPress={handleResend}
                  disabled={resending || lockSeconds > 0}
                  activeOpacity={0.8}
                  style={[
                    styles.resendBtn,
                    {
                      backgroundColor: tokens.inputBg,
                      borderColor: tokens.inputBorder,
                      opacity: resending || lockSeconds > 0 ? 0.55 : 1,
                    },
                  ]}
                >
                  {resending ? (
                    <ActivityIndicator size="small" color={tokens.primary} />
                  ) : (
                    <RefreshCw size={14} color={tokens.foreground} />
                  )}
                  <Text
                    style={[styles.resendBtnText, { color: tokens.foreground }]}
                  >
                    {t('auth.resendBtn')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Mật khẩu mới */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: tokens.foreground }]}>
                {t('auth.newPasswordLabel')}
              </Text>
              <View
                style={[
                  styles.pwdWrap,
                  {
                    backgroundColor: tokens.inputBg,
                    borderColor:
                      focusedField === 'newPwd'
                        ? tokens.primary
                        : tokens.inputBorder,
                  },
                ]}
              >
                <TextInput
                  value={password}
                  onChangeText={(v) => {
                    setPassword(v);
                    if (error) setError('');
                  }}
                  onFocus={() => setFocusedField('newPwd')}
                  onBlur={() => setFocusedField(null)}
                  secureTextEntry={!showPwd}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder={t('auth.newPasswordPlaceholder')}
                  placeholderTextColor={tokens.mutedForeground}
                  editable={!submitting && lockSeconds <= 0}
                  style={[styles.pwdInput, { color: tokens.foreground }]}
                />
                <TouchableOpacity
                  onPress={() => setShowPwd((s) => !s)}
                  accessibilityLabel={
                    showPwd ? t('auth.hidePassword') : t('auth.showPassword')
                  }
                  style={styles.eyeBtn}
                >
                  {showPwd ? (
                    <EyeOff size={16} color={tokens.mutedForeground} />
                  ) : (
                    <Eye size={16} color={tokens.mutedForeground} />
                  )}
                </TouchableOpacity>
              </View>

              {/* Thanh độ mạnh 4 nấc */}
              <View style={styles.strengthWrap}>
                <View style={styles.labelRowBetween}>
                  <Text
                    style={[
                      styles.strengthTitle,
                      { color: tokens.mutedForeground },
                    ]}
                  >
                    {t('auth.strengthTitle')}
                  </Text>
                  <Text
                    style={[
                      styles.strengthValue,
                      {
                        color: password
                          ? strengthColor
                          : tokens.mutedForeground,
                      },
                    ]}
                  >
                    {strengthLabel}
                  </Text>
                </View>
                <View style={styles.strengthBarsRow}>
                  {[1, 2, 3, 4].map((bar) => {
                    const active =
                      password.length > 0 && rules.strengthCount >= bar;
                    return (
                      <View
                        key={bar}
                        style={[
                          styles.strengthBar,
                          {
                            backgroundColor: active
                              ? strengthColor
                              : tokens.muted,
                          },
                        ]}
                      />
                    );
                  })}
                </View>
              </View>
            </View>

            {/* Xác nhận mật khẩu */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: tokens.foreground }]}>
                {t('auth.confirmPasswordLabel')}
              </Text>
              <View
                style={[
                  styles.pwdWrap,
                  {
                    backgroundColor: tokens.inputBg,
                    borderColor:
                      focusedField === 'confirmPwd'
                        ? tokens.primary
                        : tokens.inputBorder,
                  },
                ]}
              >
                <TextInput
                  value={confirmPassword}
                  onChangeText={(v) => {
                    setConfirmPassword(v);
                    if (error) setError('');
                  }}
                  onFocus={() => setFocusedField('confirmPwd')}
                  onBlur={() => setFocusedField(null)}
                  secureTextEntry={!showConfirm}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder={t('auth.confirmPasswordPlaceholder')}
                  placeholderTextColor={tokens.mutedForeground}
                  editable={!submitting && lockSeconds <= 0}
                  style={[styles.pwdInput, { color: tokens.foreground }]}
                />
                <TouchableOpacity
                  onPress={() => setShowConfirm((s) => !s)}
                  accessibilityLabel={
                    showConfirm
                      ? t('auth.hidePassword')
                      : t('auth.showPassword')
                  }
                  style={styles.eyeBtn}
                >
                  {showConfirm ? (
                    <EyeOff size={16} color={tokens.mutedForeground} />
                  ) : (
                    <Eye size={16} color={tokens.mutedForeground} />
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* 5 Quy tắc mật khẩu trực quan */}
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

            {/* Nút hành động */}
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
                  {t('common.cancel')}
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
                    {t('auth.setupSubmitBtn')}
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
    maxWidth: AUTH_METRICS.dialogMaxWidth,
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
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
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
  warnBox: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  warnText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 17,
    fontWeight: '500',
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
  flexOne: {
    flex: 1,
  },
  fieldGroup: {
    marginTop: 14,
  },
  labelRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  expireText: {
    fontSize: 11.5,
    marginBottom: 6,
  },
  expireStrong: {
    fontWeight: '800',
  },
  otpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  otpInput: {
    flex: 1,
    height: AUTH_METRICS.dialogInputHeight,
    borderRadius: AUTH_METRICS.controlRadius,
    borderWidth: 1,
    paddingHorizontal: 12,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 6,
  },
  resendBtn: {
    height: AUTH_METRICS.dialogInputHeight,
    borderRadius: AUTH_METRICS.controlRadius,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resendBtnText: {
    fontSize: 12,
    fontWeight: '700',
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
  strengthWrap: {
    marginTop: 8,
  },
  strengthTitle: {
    fontSize: 11,
  },
  strengthValue: {
    fontSize: 11,
    fontWeight: '700',
  },
  strengthBarsRow: {
    flexDirection: 'row',
    gap: 5,
  },
  strengthBar: {
    flex: 1,
    height: 5,
    borderRadius: 999,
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
    marginTop: 18,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
  },
  cancelBtn: {
    height: 40,
    borderRadius: AUTH_METRICS.controlRadius,
    borderWidth: 1,
    paddingHorizontal: 16,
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
    height: 40,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  submitBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
});
