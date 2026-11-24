/**
 * passwordRules.ts — Kiểm tra quy tắc mật khẩu đồng bộ 1:1 với nền tảng NextSu Ai HCM-DNI:
 * - Tối thiểu 8 ký tự
 * - Có ít nhất 1 chữ cái (A–Z, a–z)
 * - Có ít nhất 1 chữ số (0–9)
 * - Tối đa 72 byte UTF-8 (giới hạn chuẩn của bcrypt)
 * - Khớp mật khẩu xác nhận
 */

export function getUtf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export interface PasswordRuleEvaluation {
  minLen: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
  maxBytes: boolean;
  matches: boolean;
  strengthCount: number;
  allRulesValid: boolean;
}

export function evaluatePasswordRules(
  password: string,
  confirmPassword: string
): PasswordRuleEvaluation {
  const byteLen = getUtf8ByteLength(password);
  const minLen = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const maxBytes = password.length > 0 && byteLen <= 72;
  const matches = password.length > 0 && password === confirmPassword;

  let strengthCount = 0;
  if (minLen) strengthCount++;
  if (hasLetter) strengthCount++;
  if (hasNumber) strengthCount++;
  if (password.length >= 12) strengthCount++;
  if (/[^A-Za-z0-9]/.test(password)) strengthCount++;

  const allRulesValid = minLen && hasLetter && hasNumber && maxBytes && matches;

  return {
    minLen,
    hasLetter,
    hasNumber,
    maxBytes,
    matches,
    strengthCount,
    allRulesValid,
  };
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(clamped / 60)).padStart(2, '0');
  const ss = String(clamped % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function isValidCompanyEmail(email: string): boolean {
  return /^[^\s@]+@(fpt\.net|fpt\.com)$/i.test(email.trim());
}
