/**
 * Design Tokens đồng bộ 1:1 với `D:\Tool MYBAE AUTO\frontend\src\index.css`
 * (Light & Dark Mode — SaaS Linear/Vercel + FPT Primary Blue & Orange Accent).
 */

export interface AuthThemePalette {
  isDark: boolean;
  background: string;
  backgroundGradient: [string, string, string];
  foreground: string;
  card: string;
  glassCardBg: string;
  glassCardBorder: string;
  primary: string;
  primaryGradientEnd: string;
  primaryForeground: string;
  primarySoftBg: string;
  primarySoftBorder: string;
  accent: string;
  muted: string;
  mutedForeground: string;
  border: string;
  inputBorder: string;
  inputBg: string;
  ring: string;
  errorBg: string;
  errorBorder: string;
  errorText: string;
  warnBg: string;
  warnBorder: string;
  warnText: string;
  success: string;
  strengthWeak: string;
  strengthMedium: string;
  strengthStrong: string;
  overlayBg: string;
  glowPrimary: string;
  glowTeal: string;
  gridDot: string;
  gridLine: string;
}

export const LIGHT_AUTH_TOKENS: AuthThemePalette = {
  isDark: false,
  background: '#F8FAFC',            // --background: 210 40% 98%
  backgroundGradient: ['#E8F0FE', '#EEF2FF', '#ECFEFF'],
  foreground: '#0F172A',            // --foreground: 222 47% 11%
  card: '#FFFFFF',                  // --card: 0 0% 100%
  glassCardBg: 'rgba(255, 255, 255, 0.88)',
  glassCardBorder: 'rgba(255, 255, 255, 0.65)',
  primary: '#2563EB',               // --primary: 221 83% 53% (FPT Blue)
  primaryGradientEnd: '#1D4ED8',    // blue-700
  primaryForeground: '#F8FAFC',
  primarySoftBg: 'rgba(37, 99, 235, 0.10)',
  primarySoftBorder: 'rgba(37, 99, 235, 0.25)',
  accent: '#EA580C',                // --accent: 21 90% 48% (FPT Orange)
  muted: '#F1F5F9',                 // --muted: 210 40% 96%
  mutedForeground: '#64748B',       // --muted-foreground: 215 16% 47%
  border: '#E2E8F0',                // --border: 214 32% 91%
  inputBorder: '#D8E0EB',           // --input: 214 32% 88%
  inputBg: 'rgba(248, 250, 252, 0.85)',
  ring: 'rgba(37, 99, 235, 0.25)',
  errorBg: 'rgba(254, 242, 242, 0.95)',
  errorBorder: '#FECACA',
  errorText: '#B91C1C',
  warnBg: 'rgba(245, 158, 11, 0.10)',
  warnBorder: 'rgba(245, 158, 11, 0.40)',
  warnText: '#92400E',
  success: '#059669',
  strengthWeak: '#EF4444',
  strengthMedium: '#F59E0B',
  strengthStrong: '#10B981',
  overlayBg: 'rgba(2, 6, 23, 0.55)',
  glowPrimary: 'rgba(37, 99, 235, 0.16)',
  glowTeal: 'rgba(20, 184, 166, 0.16)',
  gridDot: 'rgba(37, 99, 235, 0.22)',
  gridLine: 'rgba(37, 99, 235, 0.07)',
};

export const DARK_AUTH_TOKENS: AuthThemePalette = {
  isDark: true,
  background: '#090E1A',            // --background: 222 47% 7%
  backgroundGradient: ['#090E1A', '#11182E', '#0B1D26'],
  foreground: '#F1F5F9',            // --foreground: 210 40% 96%
  card: '#0E1525',                  // --card: 222 47% 10%
  glassCardBg: 'rgba(14, 21, 37, 0.88)',
  glassCardBorder: 'rgba(51, 65, 85, 0.65)',
  primary: '#3B82F6',               // --primary: 217 91% 60%
  primaryGradientEnd: '#2563EB',
  primaryForeground: '#FFFFFF',
  primarySoftBg: 'rgba(59, 130, 246, 0.15)',
  primarySoftBorder: 'rgba(59, 130, 246, 0.32)',
  accent: '#F97316',                // --accent: 24 95% 53%
  muted: '#1B263B',                 // --muted: 217 33% 16%
  mutedForeground: '#94A3B8',       // --muted-foreground: 215 20% 65%
  border: '#1E293B',                // --border: 217 33% 18%
  inputBorder: '#233044',           // --input: 217 33% 20%
  inputBg: 'rgba(9, 14, 26, 0.80)',
  ring: 'rgba(59, 130, 246, 0.30)',
  errorBg: 'rgba(69, 10, 10, 0.50)',
  errorBorder: 'rgba(127, 29, 29, 0.70)',
  errorText: '#FCA5A5',
  warnBg: 'rgba(245, 158, 11, 0.12)',
  warnBorder: 'rgba(245, 158, 11, 0.40)',
  warnText: '#FCD34D',
  success: '#34D399',
  strengthWeak: '#EF4444',
  strengthMedium: '#F59E0B',
  strengthStrong: '#10B981',
  overlayBg: 'rgba(2, 6, 23, 0.72)',
  glowPrimary: 'rgba(30, 64, 175, 0.32)',
  glowTeal: 'rgba(15, 118, 110, 0.28)',
  gridDot: 'rgba(59, 130, 246, 0.25)',
  gridLine: 'rgba(59, 130, 246, 0.08)',
};

export const AUTH_METRICS = {
  cardRadius: 20,
  dialogRadius: 16,
  controlRadius: 12,
  chipRadius: 12,
  inputHeight: 44,
  dialogInputHeight: 40,
  topChipHeight: 36,
  cardMaxWidth: 420,
  dialogMaxWidth: 460,
} as const;
