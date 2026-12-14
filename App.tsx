import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  MD3DarkTheme,
  MD3LightTheme,
  PaperProvider,
} from 'react-native-paper';
import { AppIcon, Clock } from './src/components/AppIcon';
import { CONFIG } from './src/config';
import {
  AuthThemeProvider,
  useAuthTheme,
} from './src/contexts/AuthThemeContext';
import { ForceUpdateScreen } from './src/components/ForceUpdateScreen';
import { HomeScreen } from './src/components/HomeScreen';
import { LoginScreen } from './src/components/LoginScreen';
import { NestsuChatbot } from './src/components/NestsuChatbot';
import {
  ForceUpdateInfo,
  purgeLegacyPlaintextAuth,
} from './src/services/platformAuthService';
import {
  EmployeeProfile,
  logoutSimpleSession,
  restoreSimpleSession,
} from './src/services/sheetAuthService';

const AppShell: React.FC = () => {
  const { darkMode, tokens, t } = useAuthTheme();
  const [initializing, setInitializing] = useState<boolean>(true);
  const [forceUpdateInfo] = useState<ForceUpdateInfo | null>(null);
  const [token, setToken] = useState<string>('');
  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [sessionExpiredNotice, setSessionExpiredNotice] =
    useState<boolean>(false);

  const paperTheme = useMemo(() => {
    const base = darkMode ? MD3DarkTheme : MD3LightTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: tokens.primary,
        secondaryContainer: darkMode ? '#1E3A8A' : '#DBEAFE',
      },
    };
  }, [darkMode, tokens.primary]);

  const bootstrapSession = useCallback(async () => {
    setInitializing(true);
    try {
      // 1. Dọn dẹp triệt để dữ liệu mật khẩu plaintext từ phiên bản cũ (nếu còn sót)
      await purgeLegacyPlaintextAuth();

      // 2. Khôi phục phiên đăng nhập SHA-256 đã lưu trên thiết bị/trình duyệt
      const saved = await restoreSimpleSession();
      if (saved && saved.profile) {
        setToken(saved.token || '');
        setProfile(saved.profile);
      } else {
        setToken('');
        setProfile(null);
      }
    } finally {
      setInitializing(false);
    }
  }, []);

  useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  // Tối ưu viewport động trên trình duyệt Mobile/Desktop Web (tránh thanh công cụ trình duyệt che khuất trang)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const styleId = 'nextsu-mobile-web-viewport-fix';
    if (document.getElementById(styleId)) return;
    const styleEl = document.createElement('style');
    styleEl.id = styleId;
    styleEl.textContent = `
      html, body, #root {
        width: 100%;
        max-width: 100vw;
        height: 100%;
        height: 100dvh;
        max-height: 100dvh;
        margin: 0;
        padding: 0;
        overflow: hidden;
        overscroll-behavior: none;
        -webkit-text-size-adjust: 100%;
      }
      * {
        box-sizing: border-box;
        -webkit-tap-highlight-color: transparent;
      }
    `;
    document.head.appendChild(styleEl);
    return () => {
      styleEl.remove();
    };
  }, []);

  const handleLoginSuccess = useCallback(
    (newProfile: EmployeeProfile, newToken?: string) => {
      setSessionExpiredNotice(false);
      setToken(newToken || '');
      setProfile(newProfile);
    },
    []
  );

  const handleLogout = useCallback(async () => {
    await logoutSimpleSession(token);
    setToken('');
    setProfile(null);
  }, [token]);

  const isAuthSurface = initializing || Boolean(forceUpdateInfo) || !profile;
  const topBarBg = isAuthSurface
    ? tokens.background
    : CONFIG.COLORS.STATUS_BAR_BG;
  const statusBarStyle = isAuthSurface && !darkMode ? 'dark' : 'light';

  return (
    <PaperProvider
      theme={paperTheme}
      settings={{
        icon: (props) => (
          <AppIcon
            name={typeof props.name === 'string' ? props.name : 'info'}
            size={props.size || 20}
            color={props.color || tokens.primary}
          />
        ),
      }}
    >
      <View
        style={[
          styles.statusBarBackground,
          { backgroundColor: topBarBg },
        ]}
      >
        <StatusBar
          style={statusBarStyle}
          backgroundColor={topBarBg}
          translucent={false}
        />
        <SafeAreaView
          style={[styles.safeArea, { backgroundColor: topBarBg }]}
          edges={['top', 'left', 'right', 'bottom']}
        >
          {initializing ? (
            <View
              style={[
                styles.splashLoading,
                { backgroundColor: tokens.background },
              ]}
            >
              <ActivityIndicator size="large" color={tokens.primary} />
              <Text
                style={[
                  styles.splashText,
                  { color: tokens.mutedForeground },
                ]}
              >
                {t('auth.checkingSession')}
              </Text>
            </View>
          ) : forceUpdateInfo ? (
            <ForceUpdateScreen
              info={forceUpdateInfo}
              onRetry={() => void bootstrapSession()}
            />
          ) : profile ? (
            <View style={styles.authenticatedRoot}>
              <HomeScreen
                token={token}
                profile={profile}
                onLogout={handleLogout}
              />
              <NestsuChatbot profile={profile} />
            </View>
          ) : (
            <LoginScreen onLoginSuccess={handleLoginSuccess} />
          )}

          {/* Thông báo phiên đã kết thúc / bị thu hồi */}
          <Modal
            visible={sessionExpiredNotice}
            animationType="fade"
            transparent
            onRequestClose={() => setSessionExpiredNotice(false)}
          >
            <View
              style={[
                styles.expiredModalOverlay,
                { backgroundColor: tokens.overlayBg },
              ]}
            >
              <View
                style={[
                  styles.expiredModalCard,
                  {
                    backgroundColor: tokens.card,
                    borderColor: tokens.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.expiredIconCircle,
                    { backgroundColor: tokens.errorBg },
                  ]}
                >
                  <Clock size={28} color={tokens.errorText} strokeWidth={2} />
                </View>
                <Text
                  style={[
                    styles.expiredModalTitle,
                    { color: tokens.foreground },
                  ]}
                >
                  {t('auth.sessionExpiredTitle')}
                </Text>
                <Text
                  style={[
                    styles.expiredModalDesc,
                    { color: tokens.mutedForeground },
                  ]}
                >
                  {t('auth.sessionExpiredDesc')}
                </Text>
                <TouchableOpacity
                  style={[
                    styles.expiredModalBtn,
                    { backgroundColor: tokens.primary },
                  ]}
                  onPress={() => setSessionExpiredNotice(false)}
                  activeOpacity={0.85}
                >
                  <Text
                    style={[
                      styles.expiredModalBtnText,
                      { color: tokens.primaryForeground },
                    ]}
                  >
                    {t('auth.sessionExpiredBtn')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
        </SafeAreaView>
      </View>
    </PaperProvider>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthThemeProvider>
        <AppShell />
      </AuthThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  statusBarBackground: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    width: '100%',
    overflow: 'hidden',
    paddingTop: Platform.OS === 'android' ? 0 : RNStatusBar.currentHeight,
    ...(Platform.OS === 'web'
      ? ({ height: '100dvh', maxHeight: '100dvh' } as any)
      : null),
  },
  safeArea: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    width: '100%',
    overflow: 'hidden',
  },
  authenticatedRoot: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    width: '100%',
    overflow: 'hidden',
  },
  splashLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  splashText: {
    fontSize: 13,
    fontWeight: '600',
  },
  expiredModalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  expiredModalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
  },
  expiredIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  expiredModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  expiredModalDesc: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  expiredModalBtn: {
    width: '100%',
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expiredModalBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
