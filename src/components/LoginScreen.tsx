import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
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
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  Lock,
  Mail,
  Moon,
  Sparkles,
  Sun,
} from './AppIcon';
import { useAuthTheme } from '../contexts/AuthThemeContext';
import { resolvePlatformAuthError } from '../i18n/authStrings';
import {
  apiPlatformCheckEmail,
  apiPlatformLogin,
  apiPlatformRequestOtp,
  hydrateEmployeeProfileFromPlatformUser,
  PlatformUser,
} from '../services/platformAuthService';
import { EmployeeProfile } from '../services/sheetAuthService';
import { AUTH_METRICS } from '../theme/authTokens';
import {
  formatCountdown,
  isValidCompanyEmail,
} from '../utils/passwordRules';
import { SetupPasswordModal } from './SetupPasswordModal';

export interface LoginScreenProps {
  onLoginSuccess: (profile: EmployeeProfile) => void;
}

/**
 * Màn hình Đăng nhập dùng chung giao diện, Design Tokens (Light/Dark), Song ngữ (VI/EN)
 * và luồng xác thực `/api/auth/*` với nền tảng NextSu Ai HCM-DNI (`LoginPage.tsx`).
 */
export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const { lang, setLang, darkMode, toggleDarkMode, tokens, t } = useAuthTheme();
  const { width } = useWindowDimensions();
  const isWideDesktop = width >= 1024;

  const [step, setStep] = useState<'email' | 'password'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [remember, setRemember] = useState(false);
  const [loading, setLoading] = useState(false);
  const [requestingOtp, setRequestingOtp] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [error, setError] = useState('');
  const [lockSeconds, setLockSeconds] = useState(0);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(
    null
  );

  const shakeAnim = useRef(new Animated.Value(0)).current;

  const triggerShake = () => {
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: -8, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -6, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 6, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  };

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSeconds]);

  const completeAuthenticatedFlow = async (user: PlatformUser) => {
    // Xóa mật khẩu khỏi bộ nhớ ngay lập tức trước khi chuyển màn hình
    setPassword('');
    setShowPwd(false);
    setError('');
    setLockSeconds(0);
    setLoading(true);
    try {
      const hydrated = await hydrateEmployeeProfileFromPlatformUser(user);
      onLoginSuccess(hydrated);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckEmail = async () => {
    if (loading || lockSeconds > 0) return;
    const clean = email.trim().toLowerCase();
    if (!clean) {
      setError(t('auth.emailRequired'));
      triggerShake();
      return;
    }
    if (!isValidCompanyEmail(clean)) {
      setError(t('auth.invalidCompanyEmail'));
      triggerShake();
      return;
    }

    setEmail(clean);
    setLoading(true);
    setError('');

    const res = await apiPlatformCheckEmail(clean);
    setLoading(false);

    if (res.ok && res.data?.success) {
      setStep('password');
      return;
    }

    if (res.status === 429 && res.retryAfterSec) {
      setLockSeconds(res.retryAfterSec);
    }
    setError(resolvePlatformAuthError(res.status, res.error, lang, t));
    triggerShake();
  };

  const handleLogin = async () => {
    if (loading || lockSeconds > 0) return;
    if (!password) {
      setError(t('auth.passwordRequired'));
      triggerShake();
      return;
    }

    setLoading(true);
    setError('');

    const res = await apiPlatformLogin(email, password, remember);
    setLoading(false);

    if (res.ok && res.data?.success && res.data.user) {
      await completeAuthenticatedFlow(res.data.user);
      return;
    }

    if (res.status === 429 && res.retryAfterSec) {
      setLockSeconds(res.retryAfterSec);
    }
    setError(resolvePlatformAuthError(res.status, res.error, lang, t));
    triggerShake();
  };

  const sendOtpForEmail = async () => {
    const res = await apiPlatformRequestOtp(email);
    return {
      ok: Boolean(res.ok && res.data?.success),
      status: res.status,
      error: res.error,
      retryAfterSec: res.retryAfterSec,
    };
  };

  const handleOpenSetup = async () => {
    if (requestingOtp || loading || lockSeconds > 0) return;
    setRequestingOtp(true);
    setError('');
    const res = await sendOtpForEmail();
    setRequestingOtp(false);

    if (res.ok) {
      setSetupOpen(true);
      return;
    }

    if (res.status === 429 && res.retryAfterSec) {
      setLockSeconds(res.retryAfterSec);
    }
    setError(resolvePlatformAuthError(res.status, res.error, lang, t));
    triggerShake();
  };

  return (
    <View style={[styles.root, { backgroundColor: tokens.background }]}>
      {/* Nền Gradient AI */}
      <LinearGradient
        colors={tokens.backgroundGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Lưới nơ-ron SVG mờ đồng bộ LoginPage.tsx */}
      <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern
              id="nextsu-neural-grid"
              width="48"
              height="48"
              patternUnits="userSpaceOnUse"
            >
              <Circle cx="2" cy="2" r="1.3" fill={tokens.gridDot} />
              <Path
                d="M 48 0 L 0 0 0 48"
                fill="none"
                stroke={tokens.gridLine}
                strokeWidth="0.7"
              />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#nextsu-neural-grid)" />
        </Svg>
      </View>

      {/* Hai vầng sáng mờ góc màn hình */}
      <View
        pointerEvents="none"
        style={[
          styles.glowTopLeft,
          { backgroundColor: tokens.glowPrimary },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.glowBottomRight,
          { backgroundColor: tokens.glowTeal },
        ]}
      />

      {/* Thanh trên cùng: Ngôn ngữ (VI | EN) + Giao diện (Light | Dark) */}
      <View style={styles.topControlsRow}>
        <View
          accessibilityLabel={t('header.languageLabel')}
          style={[
            styles.langSegment,
            {
              backgroundColor: tokens.glassCardBg,
              borderColor: tokens.border,
            },
          ]}
        >
          <Languages
            size={14}
            color={tokens.mutedForeground}
            style={{ marginLeft: 6, marginRight: 4 }}
          />
          {(['vi', 'en'] as const).map((code) => {
            const active = lang === code;
            return (
              <TouchableOpacity
                key={code}
                onPress={() => setLang(code)}
                style={[
                  styles.langChip,
                  active && { backgroundColor: tokens.card },
                ]}
              >
                <Text
                  style={[
                    styles.langChipText,
                    {
                      color: active ? tokens.primary : tokens.mutedForeground,
                    },
                  ]}
                >
                  {code.toUpperCase()}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          onPress={toggleDarkMode}
          accessibilityLabel={t('header.toggleTheme')}
          style={[
            styles.themeToggleBtn,
            {
              backgroundColor: tokens.glassCardBg,
              borderColor: tokens.border,
            },
          ]}
        >
          {darkMode ? (
            <Sun size={16} color={tokens.foreground} />
          ) : (
            <Moon size={16} color={tokens.foreground} />
          )}
        </TouchableOpacity>
      </View>

      {/* Thân trang: 1 cột trên Mobile, 2 cột trên Desktop Web */}
      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.mainGrid,
              isWideDesktop && styles.mainGridDesktop,
            ]}
          >
            {isWideDesktop && (
              <View style={styles.desktopBrandCol}>
                <View style={styles.brandBadgesRow}>
                  <View
                    style={[
                      styles.fptPill,
                      {
                        backgroundColor: tokens.primarySoftBg,
                        borderColor: tokens.primarySoftBorder,
                      },
                    ]}
                  >
                    <Sparkles size={15} color={tokens.primary} />
                    <Text
                      style={[styles.fptPillText, { color: tokens.primary }]}
                    >
                      FPT Telecom
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.dividerVertical,
                      { backgroundColor: tokens.border },
                    ]}
                  />
                  <View
                    style={[
                      styles.logoBadgeDesktop,
                      { borderColor: tokens.border },
                    ]}
                  >
                    <Image
                      source={require('../../assets/logo.png')}
                      style={styles.logoImgDesktop}
                      resizeMode="contain"
                    />
                  </View>
                </View>

                <Text
                  style={[
                    styles.desktopHeadline,
                    { color: tokens.foreground },
                  ]}
                >
                  {t('auth.brandTitle')}
                </Text>
                <Text
                  style={[
                    styles.desktopTagline,
                    { color: tokens.mutedForeground },
                  ]}
                >
                  {t('auth.brandTagline')}
                </Text>
              </View>
            )}

            {/* Thẻ kính mờ bo 20px */}
            <View
              style={[
                styles.authCard,
                {
                  backgroundColor: tokens.glassCardBg,
                  borderColor: tokens.glassCardBorder,
                },
              ]}
            >
              {/* Header thương hiệu gọn trên Mobile */}
              {!isWideDesktop && (
                <View style={styles.mobileBrandRow}>
                  <View
                    style={[
                      styles.mobileFptBadge,
                      {
                        backgroundColor: tokens.primarySoftBg,
                        borderColor: tokens.primarySoftBorder,
                      },
                    ]}
                  >
                    <Sparkles size={13} color={tokens.primary} />
                    <Text
                      style={[
                        styles.mobileFptBadgeText,
                        { color: tokens.primary },
                      ]}
                    >
                      FPT Telecom
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.mobileLogoBox,
                      { borderColor: tokens.border },
                    ]}
                  >
                    <Image
                      source={require('../../assets/logo.png')}
                      style={styles.mobileLogoImg}
                      resizeMode="contain"
                    />
                  </View>
                  <Text
                    style={[
                      styles.mobileBrandSub,
                      { color: tokens.mutedForeground },
                    ]}
                    numberOfLines={1}
                  >
                    NextSu AI • HCM-DNI
                  </Text>
                </View>
              )}

              {step === 'email' ? (
                /* ==================== BƯỚC 1: EMAIL CÔNG TY ==================== */
                <View>
                  <Text
                    style={[styles.stepTitle, { color: tokens.foreground }]}
                  >
                    {t('auth.emailTitle')}
                  </Text>
                  <Text
                    style={[
                      styles.stepSubtitle,
                      { color: tokens.mutedForeground },
                    ]}
                  >
                    {t('auth.emailSubtitle')}
                  </Text>

                  {Boolean(error) && (
                    <Animated.View
                      style={[
                        styles.errorAlert,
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
                        style={styles.alertIcon}
                      />
                      <View style={styles.flexOne}>
                        <Text
                          style={[
                            styles.errorAlertText,
                            { color: tokens.errorText },
                          ]}
                        >
                          {error}
                        </Text>
                        {lockSeconds > 0 && (
                          <View style={styles.lockTimerRow}>
                            <Clock size={12} color={tokens.errorText} />
                            <Text
                              style={[
                                styles.lockTimerText,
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

                  <View style={styles.fieldBlock}>
                    <Text
                      style={[styles.fieldLabel, { color: tokens.foreground }]}
                    >
                      {t('auth.emailLabel')}
                    </Text>
                    <View
                      style={[
                        styles.inputContainer,
                        {
                          backgroundColor: tokens.inputBg,
                          borderColor:
                            focusedField === 'email'
                              ? tokens.primary
                              : tokens.inputBorder,
                        },
                      ]}
                    >
                      <Mail size={16} color={tokens.mutedForeground} />
                      <TextInput
                        value={email}
                        onChangeText={(v) => {
                          setEmail(v);
                          if (error) setError('');
                        }}
                        onFocus={() => setFocusedField('email')}
                        onBlur={() => setFocusedField(null)}
                        onSubmitEditing={handleCheckEmail}
                        returnKeyType="next"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        editable={!loading && lockSeconds <= 0}
                        placeholder={t('auth.emailPlaceholder')}
                        placeholderTextColor={tokens.mutedForeground}
                        style={[styles.textInput, { color: tokens.foreground }]}
                      />
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={handleCheckEmail}
                    disabled={loading || lockSeconds > 0}
                    activeOpacity={0.88}
                    style={[
                      styles.primaryButtonWrap,
                      { opacity: loading || lockSeconds > 0 ? 0.6 : 1 },
                    ]}
                  >
                    <LinearGradient
                      colors={[tokens.primary, tokens.primaryGradientEnd]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.primaryButtonGradient}
                    >
                      {loading ? (
                        <>
                          <ActivityIndicator
                            size="small"
                            color={tokens.primaryForeground}
                          />
                          <Text
                            style={[
                              styles.primaryButtonText,
                              { color: tokens.primaryForeground },
                            ]}
                          >
                            {t('auth.checkingBtn')}
                          </Text>
                        </>
                      ) : (
                        <>
                          <Text
                            style={[
                              styles.primaryButtonText,
                              { color: tokens.primaryForeground },
                            ]}
                          >
                            {t('auth.continueBtn')}
                          </Text>
                          <ArrowRight
                            size={16}
                            color={tokens.primaryForeground}
                          />
                        </>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              ) : (
                /* ==================== BƯỚC 2: NHẬP MẬT KHẨU ==================== */
                <View>
                  <View style={styles.passwordHeaderRow}>
                    <View style={styles.passwordHeaderLeft}>
                      <Text
                        style={[styles.stepTitle, { color: tokens.foreground }]}
                      >
                        {t('auth.passwordTitle')}
                      </Text>
                      <Text
                        style={[
                          styles.emailBadgeText,
                          { color: tokens.mutedForeground },
                        ]}
                        numberOfLines={1}
                      >
                        {email}
                      </Text>
                    </View>

                    <TouchableOpacity
                      onPress={() => {
                        setStep('email');
                        setPassword('');
                        setShowPwd(false);
                        setError('');
                        setLockSeconds(0);
                      }}
                      disabled={loading || requestingOtp}
                      style={[
                        styles.changeEmailBtn,
                        {
                          backgroundColor: tokens.inputBg,
                          borderColor: tokens.border,
                          opacity: loading || requestingOtp ? 0.5 : 1,
                        },
                      ]}
                    >
                      <ArrowLeft size={14} color={tokens.foreground} />
                      <Text
                        style={[
                          styles.changeEmailBtnText,
                          { color: tokens.foreground },
                        ]}
                      >
                        {t('auth.changeEmailBtn')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {Boolean(error) && (
                    <Animated.View
                      style={[
                        styles.errorAlert,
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
                        style={styles.alertIcon}
                      />
                      <View style={styles.flexOne}>
                        <Text
                          style={[
                            styles.errorAlertText,
                            { color: tokens.errorText },
                          ]}
                        >
                          {error}
                        </Text>
                        {lockSeconds > 0 && (
                          <View style={styles.lockTimerRow}>
                            <Clock size={12} color={tokens.errorText} />
                            <Text
                              style={[
                                styles.lockTimerText,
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

                  <View style={styles.fieldBlock}>
                    <Text
                      style={[styles.fieldLabel, { color: tokens.foreground }]}
                    >
                      {t('auth.passwordLabel')}
                    </Text>
                    <View
                      style={[
                        styles.inputContainer,
                        {
                          backgroundColor: tokens.inputBg,
                          borderColor:
                            focusedField === 'password'
                              ? tokens.primary
                              : tokens.inputBorder,
                        },
                      ]}
                    >
                      <Lock size={16} color={tokens.mutedForeground} />
                      <TextInput
                        value={password}
                        onChangeText={(v) => {
                          setPassword(v);
                          if (error) setError('');
                        }}
                        onFocus={() => setFocusedField('password')}
                        onBlur={() => setFocusedField(null)}
                        onSubmitEditing={handleLogin}
                        returnKeyType="done"
                        secureTextEntry={!showPwd}
                        autoCapitalize="none"
                        autoCorrect={false}
                        editable={!loading && lockSeconds <= 0}
                        placeholder={t('auth.passwordPlaceholder')}
                        placeholderTextColor={tokens.mutedForeground}
                        style={[styles.textInput, { color: tokens.foreground }]}
                      />
                      <TouchableOpacity
                        onPress={() => setShowPwd((s) => !s)}
                        accessibilityLabel={
                          showPwd
                            ? t('auth.hidePassword')
                            : t('auth.showPassword')
                        }
                        style={styles.eyeToggle}
                      >
                        {showPwd ? (
                          <EyeOff size={16} color={tokens.mutedForeground} />
                        ) : (
                          <Eye size={16} color={tokens.mutedForeground} />
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Ghi nhớ đăng nhập & Tạo mật khẩu lần đầu / Quên mật khẩu */}
                  <View style={styles.optionsRow}>
                    <TouchableOpacity
                      accessibilityRole="switch"
                      accessibilityState={{ checked: remember }}
                      onPress={() => setRemember((r) => !r)}
                      activeOpacity={0.8}
                      style={styles.rememberSwitchBtn}
                    >
                      <View
                        style={[
                          styles.switchTrack,
                          {
                            backgroundColor: remember
                              ? tokens.primary
                              : tokens.border,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.switchThumb,
                            {
                              transform: [{ translateX: remember ? 16 : 2 }],
                            },
                          ]}
                        />
                      </View>
                      <Text
                        style={[
                          styles.rememberLabel,
                          { color: tokens.foreground },
                        ]}
                      >
                        {t('auth.rememberMe')}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={handleOpenSetup}
                      disabled={loading || requestingOtp || lockSeconds > 0}
                      style={[
                        styles.forgotLinkBtn,
                        {
                          opacity:
                            loading || requestingOtp || lockSeconds > 0
                              ? 0.5
                              : 1,
                        },
                      ]}
                    >
                      {requestingOtp && (
                        <ActivityIndicator
                          size="small"
                          color={tokens.primary}
                        />
                      )}
                      <Text
                        style={[
                          styles.forgotLinkText,
                          { color: tokens.primary },
                        ]}
                      >
                        {t('auth.firstTimeOrForgot')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    onPress={handleLogin}
                    disabled={loading || lockSeconds > 0}
                    activeOpacity={0.88}
                    style={[
                      styles.primaryButtonWrap,
                      { opacity: loading || lockSeconds > 0 ? 0.6 : 1 },
                    ]}
                  >
                    <LinearGradient
                      colors={[tokens.primary, tokens.primaryGradientEnd]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.primaryButtonGradient}
                    >
                      {loading ? (
                        <>
                          <ActivityIndicator
                            size="small"
                            color={tokens.primaryForeground}
                          />
                          <Text
                            style={[
                              styles.primaryButtonText,
                              { color: tokens.primaryForeground },
                            ]}
                          >
                            {t('auth.signingInBtn')}
                          </Text>
                        </>
                      ) : (
                        <>
                          <KeyRound
                            size={16}
                            color={tokens.primaryForeground}
                          />
                          <Text
                            style={[
                              styles.primaryButtonText,
                              { color: tokens.primaryForeground },
                            ]}
                          >
                            {t('auth.signInBtn')}
                          </Text>
                        </>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Hộp thoại Thiết lập mật khẩu lần đầu / Quên mật khẩu bằng OTP */}
      <SetupPasswordModal
        visible={setupOpen}
        onClose={() => setSetupOpen(false)}
        email={email}
        remember={remember}
        onResendOtp={sendOtpForEmail}
        onSuccess={(user) => {
          void completeAuthenticatedFlow(user);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    overflow: 'hidden',
  },
  flexOne: {
    flex: 1,
    minHeight: 0,
  },
  glowTopLeft: {
    position: 'absolute',
    top: -96,
    left: -96,
    width: 300,
    height: 300,
    borderRadius: 999,
  },
  glowBottomRight: {
    position: 'absolute',
    bottom: -110,
    right: -110,
    width: 340,
    height: 340,
    borderRadius: 999,
  },
  topControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 12,
    zIndex: 10,
  },
  langSegment: {
    height: AUTH_METRICS.topChipHeight,
    borderRadius: AUTH_METRICS.chipRadius,
    borderWidth: 1,
    paddingHorizontal: 3,
    flexDirection: 'row',
    alignItems: 'center',
  },
  langChip: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  langChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  themeToggleBtn: {
    width: AUTH_METRICS.topChipHeight,
    height: AUTH_METRICS.topChipHeight,
    borderRadius: AUTH_METRICS.chipRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  mainGrid: {
    width: '100%',
    maxWidth: AUTH_METRICS.cardMaxWidth,
    alignItems: 'center',
  },
  mainGridDesktop: {
    maxWidth: 1040,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 40,
  },
  desktopBrandCol: {
    flex: 1,
    paddingRight: 16,
  },
  brandBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 20,
  },
  fptPill: {
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fptPillText: {
    fontSize: 14,
    fontWeight: '800',
  },
  dividerVertical: {
    width: 1,
    height: 28,
  },
  logoBadgeDesktop: {
    height: 42,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImgDesktop: {
    width: 84,
    height: 30,
  },
  desktopHeadline: {
    fontSize: 32,
    fontWeight: '800',
    lineHeight: 40,
  },
  desktopTagline: {
    marginTop: 12,
    fontSize: 15,
    lineHeight: 23,
    maxWidth: 500,
  },
  authCard: {
    width: '100%',
    maxWidth: AUTH_METRICS.cardMaxWidth,
    borderRadius: AUTH_METRICS.cardRadius,
    borderWidth: 1,
    padding: 24,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.14,
    shadowRadius: 28,
    elevation: 8,
  },
  mobileBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 18,
    flexWrap: 'wrap',
  },
  mobileFptBadge: {
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  mobileFptBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  mobileLogoBox: {
    height: 28,
    paddingHorizontal: 6,
    borderRadius: 7,
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileLogoImg: {
    width: 54,
    height: 20,
  },
  mobileBrandSub: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 'auto',
  },
  stepTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  stepSubtitle: {
    marginTop: 4,
    fontSize: 12.5,
    lineHeight: 18,
  },
  passwordHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  passwordHeaderLeft: {
    flex: 1,
  },
  emailBadgeText: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
  },
  changeEmailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  changeEmailBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  errorAlert: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  alertIcon: {
    marginTop: 2,
  },
  errorAlertText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  lockTimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  lockTimerText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  fieldBlock: {
    marginTop: 16,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
  },
  inputContainer: {
    height: AUTH_METRICS.inputHeight,
    borderRadius: AUTH_METRICS.controlRadius,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 13,
    paddingRight: 10,
    gap: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  eyeToggle: {
    width: 30,
    height: 30,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionsRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  rememberSwitchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 3,
  },
  switchTrack: {
    width: 36,
    height: 20,
    borderRadius: 999,
    justifyContent: 'center',
  },
  switchThumb: {
    width: 15,
    height: 15,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  rememberLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  forgotLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 3,
  },
  forgotLinkText: {
    fontSize: 12,
    fontWeight: '700',
  },
  primaryButtonWrap: {
    marginTop: 16,
    borderRadius: AUTH_METRICS.controlRadius,
    overflow: 'hidden',
  },
  primaryButtonGradient: {
    height: AUTH_METRICS.inputHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
