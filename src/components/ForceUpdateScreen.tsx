import React from 'react';
import {
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Download,
  Languages,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
} from './AppIcon';
import { CONFIG } from '../config';
import { useAuthTheme } from '../contexts/AuthThemeContext';
import { ForceUpdateInfo } from '../services/platformAuthService';
import { AUTH_METRICS } from '../theme/authTokens';

export interface ForceUpdateScreenProps {
  info: ForceUpdateInfo;
  onRetry: () => void;
}

export const ForceUpdateScreen: React.FC<ForceUpdateScreenProps> = ({
  info,
  onRetry,
}) => {
  const { lang, setLang, darkMode, toggleDarkMode, tokens, t } = useAuthTheme();

  const message =
    lang === 'en'
      ? info.messageEn || info.messageVi
      : info.messageVi || info.messageEn;

  const handleOpenUpdate = async () => {
    if (!info.updateUrl) return;
    try {
      await Linking.openURL(info.updateUrl);
    } catch {}
  };

  return (
    <View style={[styles.root, { backgroundColor: tokens.background }]}>
      <LinearGradient
        colors={tokens.backgroundGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Thanh đổi Ngôn ngữ + Sáng/Tối */}
      <View style={styles.topBar}>
        <View
          style={[
            styles.langGroup,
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
                  styles.langBtn,
                  active && { backgroundColor: tokens.card },
                ]}
              >
                <Text
                  style={[
                    styles.langBtnText,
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
            styles.themeBtn,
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

      <View style={styles.centerWrap}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.glassCardBg,
              borderColor: tokens.glassCardBorder,
            },
          ]}
        >
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: tokens.primarySoftBg },
            ]}
          >
            <ShieldCheck size={28} color={tokens.primary} />
          </View>

          <Text style={[styles.title, { color: tokens.foreground }]}>
            {t('auth.forceUpdateTitle')}
          </Text>

          <View
            style={[
              styles.versionPill,
              {
                backgroundColor: tokens.muted,
                borderColor: tokens.border,
              },
            ]}
          >
            <Text style={[styles.versionText, { color: tokens.mutedForeground }]}>
              {t('auth.forceUpdateCurrent', {
                current: CONFIG.APP_VERSION,
                min: info.minVersion,
              })}
            </Text>
          </View>

          {Boolean(message) && (
            <Text style={[styles.desc, { color: tokens.mutedForeground }]}>
              {message}
            </Text>
          )}

          {Boolean(info.updateUrl) && (
            <TouchableOpacity
              onPress={handleOpenUpdate}
              activeOpacity={0.88}
              style={styles.primaryBtnWrap}
            >
              <LinearGradient
                colors={[tokens.primary, tokens.primaryGradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.primaryBtnGradient}
              >
                <Download size={16} color={tokens.primaryForeground} />
                <Text
                  style={[
                    styles.primaryBtnText,
                    { color: tokens.primaryForeground },
                  ]}
                >
                  {t('auth.forceUpdateBtn')}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={onRetry}
            activeOpacity={0.8}
            style={[
              styles.retryBtn,
              {
                backgroundColor: tokens.inputBg,
                borderColor: tokens.border,
              },
            ]}
          >
            <RefreshCw size={14} color={tokens.foreground} />
            <Text style={[styles.retryBtnText, { color: tokens.foreground }]}>
              {t('common.retry')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  langGroup: {
    height: AUTH_METRICS.topChipHeight,
    borderRadius: AUTH_METRICS.chipRadius,
    borderWidth: 1,
    paddingHorizontal: 3,
    flexDirection: 'row',
    alignItems: 'center',
  },
  langBtn: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  langBtnText: {
    fontSize: 11,
    fontWeight: '800',
  },
  themeBtn: {
    width: AUTH_METRICS.topChipHeight,
    height: AUTH_METRICS.topChipHeight,
    borderRadius: AUTH_METRICS.chipRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  card: {
    width: '100%',
    maxWidth: AUTH_METRICS.cardMaxWidth,
    borderRadius: AUTH_METRICS.cardRadius,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 8,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  versionPill: {
    marginTop: 10,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  versionText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  desc: {
    marginTop: 14,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
  primaryBtnWrap: {
    marginTop: 20,
    width: '100%',
    borderRadius: AUTH_METRICS.controlRadius,
    overflow: 'hidden',
  },
  primaryBtnGradient: {
    height: AUTH_METRICS.inputHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  retryBtn: {
    marginTop: 10,
    width: '100%',
    height: 40,
    borderRadius: AUTH_METRICS.controlRadius,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  retryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
