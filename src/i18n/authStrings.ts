/**
 * Bộ từ điển Song ngữ (VI / EN) đồng bộ 1:1 với nền tảng NextSu Ai HCM-DNI
 * (`frontend/src/i18n/vi.ts`, `en.ts`, `lib/authError.ts`).
 */

export type AppLanguage = 'vi' | 'en';

export const AUTH_STRINGS = {
  vi: {
    'common.close': 'Đóng',
    'common.cancel': 'Hủy',
    'common.retry': 'Thử lại',
    'header.toggleTheme': 'Chuyển giao diện Sáng / Tối',
    'header.toLightMode': 'Chuyển sang chế độ Sáng',
    'header.toDarkMode': 'Chuyển sang chế độ Tối',
    'header.languageLabel': 'Chuyển ngôn ngữ Tiếng Việt / English',
    'auth.checkingSession': 'Đang kiểm tra phiên đăng nhập...',
    'auth.brandTitle': 'NextSu AI • HCM-DNI',
    'auth.brandTagline':
      'Phân tích thông minh, vận hành đồng bộ — dùng chung một tài khoản cho Web và Mobile App.',
    'auth.emailTitle': 'Đăng nhập hệ thống',
    'auth.emailSubtitle': 'Sử dụng email công ty (@fpt.net hoặc @fpt.com) để tiếp tục',
    'auth.emailLabel': 'Email công ty',
    'auth.emailPlaceholder': 'ten@fpt.net',
    'auth.emailRequired': 'Vui lòng nhập email công ty',
    'auth.invalidCompanyEmail': 'Vui lòng sử dụng email công ty (@fpt.net hoặc @fpt.com)',
    'auth.continueBtn': 'Tiếp tục',
    'auth.checkingBtn': 'Đang kiểm tra...',
    'auth.passwordTitle': 'Nhập mật khẩu',
    'auth.changeEmailBtn': 'Đổi email',
    'auth.passwordLabel': 'Mật khẩu',
    'auth.passwordPlaceholder': 'Nhập mật khẩu của bạn',
    'auth.passwordRequired': 'Vui lòng nhập mật khẩu',
    'auth.showPassword': 'Hiện mật khẩu',
    'auth.hidePassword': 'Ẩn mật khẩu',
    'auth.rememberMe': 'Ghi nhớ đăng nhập',
    'auth.firstTimeOrForgot': 'Tạo mật khẩu lần đầu / Quên mật khẩu',
    'auth.signInBtn': 'Đăng nhập',
    'auth.signingInBtn': 'Đang đăng nhập...',
    'auth.networkError': 'Không thể kết nối máy chủ xác thực. Vui lòng kiểm tra mạng và thử lại.',
    'auth.http400': 'Dữ liệu nhập không hợp lệ',
    'auth.http401': 'Email hoặc mật khẩu không đúng',
    'auth.http409': 'Dữ liệu tài khoản vừa thay đổi, vui lòng thử lại',
    'auth.http429': 'Thao tác quá nhiều lần, vui lòng thử lại sau ít phút',
    'auth.http503': 'Hệ thống xác thực tạm thời bận, vui lòng thử lại sau',
    'auth.lockCountdown': 'Tự động mở khóa sau {time}',
    'auth.setupTitle': 'Tạo mật khẩu lần đầu / Đặt lại',
    'auth.setupDesc': 'Nhập mã OTP 6 số vừa gửi tới email công ty và đặt mật khẩu mới.',
    'auth.setupLegacyApkWarning':
      'Lưu ý: Đặt mật khẩu tại đây sẽ mã hóa theo chuẩn bảo mật mới (bcrypt). Sau khi đặt, tài khoản sẽ không đăng nhập được trên bản APK cũ.',
    'auth.otpLabel': 'Mã xác nhận OTP (6 số)',
    'auth.otpExpiresIn': 'Hết hạn sau',
    'auth.resendBtn': 'Gửi lại',
    'auth.newPasswordLabel': 'Mật khẩu mới',
    'auth.newPasswordPlaceholder': 'Tối thiểu 8 ký tự, gồm chữ và số',
    'auth.confirmPasswordLabel': 'Xác nhận mật khẩu',
    'auth.confirmPasswordPlaceholder': 'Nhập lại mật khẩu mới',
    'auth.strengthTitle': 'Độ mạnh mật khẩu',
    'auth.strengthEmpty': 'Chưa nhập',
    'auth.strengthWeak': 'Yếu',
    'auth.strengthMedium': 'Trung bình',
    'auth.strengthStrong': 'Mạnh',
    'auth.ruleMinLen': 'Tối thiểu 8 ký tự',
    'auth.ruleHasLetter': 'Có chữ cái (A–Z)',
    'auth.ruleHasNumber': 'Có chữ số (0–9)',
    'auth.ruleMaxBytes': 'Tối đa 72 byte',
    'auth.ruleMatches': 'Khớp mật khẩu xác nhận',
    'auth.setupSubmitBtn': 'Tạo mật khẩu & Đăng nhập',
    'auth.changePwdTitle': 'Đổi mật khẩu đăng nhập',
    'auth.changePwdDesc': 'Phiên trên các thiết bị khác sẽ tự động đăng xuất sau khi đổi mật khẩu.',
    'auth.currentPasswordLabel': 'Mật khẩu hiện tại',
    'auth.confirmNewPasswordLabel': 'Xác nhận mật khẩu mới',
    'auth.changePwdSuccess': 'Đổi mật khẩu thành công',
    'auth.changePwdSubmitBtn': 'Cập nhật mật khẩu',
    'auth.sessionExpiredTitle': 'Phiên đăng nhập đã kết thúc',
    'auth.sessionExpiredDesc':
      'Phiên làm việc đã hết hạn hoặc mật khẩu vừa được cập nhật trên thiết bị khác. Vui lòng đăng nhập lại.',
    'auth.sessionExpiredBtn': 'Đăng nhập lại',
    'auth.forceUpdateTitle': 'Cần cập nhật ứng dụng',
    'auth.forceUpdateCurrent': 'Phiên bản hiện tại: v{current} • Yêu cầu tối thiểu: v{min}',
    'auth.forceUpdateBtn': 'Tải bản cập nhật mới',
  },
  en: {
    'common.close': 'Close',
    'common.cancel': 'Cancel',
    'common.retry': 'Retry',
    'header.toggleTheme': 'Toggle Light / Dark theme',
    'header.toLightMode': 'Switch to Light mode',
    'header.toDarkMode': 'Switch to Dark mode',
    'header.languageLabel': 'Switch language Vietnamese / English',
    'auth.checkingSession': 'Checking session...',
    'auth.brandTitle': 'NextSu AI • HCM-DNI',
    'auth.brandTagline':
      'Smart diagnostics, unified workflow — one shared account across Web and Mobile App.',
    'auth.emailTitle': 'Sign in',
    'auth.emailSubtitle': 'Use your company email (@fpt.net or @fpt.com) to continue',
    'auth.emailLabel': 'Company email',
    'auth.emailPlaceholder': 'name@fpt.net',
    'auth.emailRequired': 'Please enter your company email',
    'auth.invalidCompanyEmail': 'Please use a company email (@fpt.net or @fpt.com)',
    'auth.continueBtn': 'Continue',
    'auth.checkingBtn': 'Checking...',
    'auth.passwordTitle': 'Enter password',
    'auth.changeEmailBtn': 'Change email',
    'auth.passwordLabel': 'Password',
    'auth.passwordPlaceholder': 'Enter your password',
    'auth.passwordRequired': 'Please enter your password',
    'auth.showPassword': 'Show password',
    'auth.hidePassword': 'Hide password',
    'auth.rememberMe': 'Remember me',
    'auth.firstTimeOrForgot': 'First-time setup / Forgot password',
    'auth.signInBtn': 'Sign in',
    'auth.signingInBtn': 'Signing in...',
    'auth.networkError': 'Cannot reach authentication server. Please check your connection and try again.',
    'auth.http400': 'Invalid input data',
    'auth.http401': 'Incorrect email, password, or OTP',
    'auth.http409': 'Account data just changed, please try again',
    'auth.http429': 'Too many attempts, please try again in a few minutes',
    'auth.http503': 'Authentication service is temporarily unavailable',
    'auth.lockCountdown': 'Unlocks automatically in {time}',
    'auth.setupTitle': 'Password setup / Reset',
    'auth.setupDesc': 'Enter the 6-digit OTP sent to your company email and set a new password.',
    'auth.setupLegacyApkWarning':
      'Note: Setting or resetting your password here upgrades it to bcrypt. Legacy Android APK builds will no longer be able to sign in.',
    'auth.otpLabel': '6-digit OTP code',
    'auth.otpExpiresIn': 'Expires in',
    'auth.resendBtn': 'Resend',
    'auth.newPasswordLabel': 'New password',
    'auth.newPasswordPlaceholder': 'At least 8 characters, letters and numbers',
    'auth.confirmPasswordLabel': 'Confirm password',
    'auth.confirmPasswordPlaceholder': 'Re-enter new password',
    'auth.strengthTitle': 'Password strength',
    'auth.strengthEmpty': 'Not entered',
    'auth.strengthWeak': 'Weak',
    'auth.strengthMedium': 'Medium',
    'auth.strengthStrong': 'Strong',
    'auth.ruleMinLen': 'At least 8 characters',
    'auth.ruleHasLetter': 'Contains a letter (A–Z)',
    'auth.ruleHasNumber': 'Contains a number (0–9)',
    'auth.ruleMaxBytes': 'Up to 72 bytes',
    'auth.ruleMatches': 'Passwords match',
    'auth.setupSubmitBtn': 'Create password & Sign in',
    'auth.changePwdTitle': 'Change password',
    'auth.changePwdDesc': 'Sessions on other devices will be signed out after changing your password.',
    'auth.currentPasswordLabel': 'Current password',
    'auth.confirmNewPasswordLabel': 'Confirm new password',
    'auth.changePwdSuccess': 'Password changed successfully',
    'auth.changePwdSubmitBtn': 'Update password',
    'auth.sessionExpiredTitle': 'Session ended',
    'auth.sessionExpiredDesc':
      'Your session has expired or your password was changed on another device. Please sign in again.',
    'auth.sessionExpiredBtn': 'Sign in again',
    'auth.forceUpdateTitle': 'Update required',
    'auth.forceUpdateCurrent': 'Current version: v{current} • Minimum required: v{min}',
    'auth.forceUpdateBtn': 'Download latest update',
  },
} as const;

export type AuthStringKey = keyof typeof AUTH_STRINGS.vi;

const KNOWN_HTTP_STATUSES = new Set([400, 401, 409, 429, 503]);

/**
 * Ánh xạ thông báo lỗi thân thiện đồng bộ với `frontend/src/lib/authError.ts`,
 * không lộ email có tồn tại trong danh sách hay không.
 */
export function resolvePlatformAuthError(
  status: number,
  serverError: string | undefined,
  lang: AppLanguage,
  t: (key: AuthStringKey) => string
): string {
  if (lang === 'en' && KNOWN_HTTP_STATUSES.has(status)) {
    return t(`auth.http${status}` as AuthStringKey);
  }
  if (serverError) return serverError;
  if (KNOWN_HTTP_STATUSES.has(status)) {
    return t(`auth.http${status}` as AuthStringKey);
  }
  return t('auth.networkError');
}
