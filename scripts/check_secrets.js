#!/usr/bin/env node
/**
 * scripts/check_secrets.js — Quét bí mật & chống lưu mật khẩu plaintext cho MobileApp_v2.
 * - TUYỆT ĐỐI không in giá trị khớp ra màn hình (chỉ in tên file, dòng, mã quy tắc).
 * - Exit code 0 nếu an toàn; exit code 1 nếu phát hiện vi phạm.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

const RULES = [
  {
    name: 'POSTGRES_URL_WITH_PASSWORD',
    re: /postgres(?:ql)?(?:\+\w+)?:\/\/[^:\s'"]+:[^@\s'"]+@/i,
  },
  {
    name: 'SUPABASE_KEY_LITERAL',
    re: /sb_(?:publishable|secret)_[A-Za-z0-9_-]{12,}/,
  },
  {
    name: 'JWT_TOKEN_LITERAL',
    re: /eyJhbGciOi[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  },
  {
    name: 'PRIVATE_KEY_HEADER',
    re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  },
  {
    name: 'HARDCODED_SECRET_ASSIGNMENT',
    re: /\b(AUTH_SECRET_KEY|FLASK_SECRET_KEY|SHEET_WEBHOOK_SECRET|MOBILE_APP_GAS_SECRET|SMTP_PASS|INSIDE_PASSWORD|FPT_EMAIL_PASSWORD|TOTP_SECRET|SUPABASE_KEY|API_SECRET|PRIVATE_KEY)\s*[:=]\s*['"](?!replace-with|fake|test|dummy|<|\{)[^'"]{4,}['"]/,
  },
  {
    name: 'PLAINTEXT_PASSWORD_STORAGE',
    re: /AsyncStorage\.setItem\([^)]*STORAGE_LOCAL_PASS_PREFIX|JSON\.stringify\(\s*\{[^}]*\bpassword\s*:/,
  },
  {
    name: 'SENSITIVE_AUTH_CONSOLE_LOG',
    re: /console\.(?:log|info|debug|warn|error)\([^)]*\b(?:password|newPassword|currentPassword|otpCode|rawToken|bearerToken)\b/i,
  },
];

const SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  '.expo',
  'dist',
  'web-build',
  'build',
  '.gradle',
  'graphify-out',
  '.npm-cache',
]);

const SKIP_FILES = new Set([
  'package-lock.json',
  'check_secrets.js',
]);

const BINARY_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.ico', '.webp', '.svg',
  '.ttf', '.otf', '.woff', '.woff2', '.apk', '.aab', '.jar',
  '.keystore', '.jks', '.p12', '.zip', '.gz', '.zst',
]);

function walk(dir, findings) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (SKIP_DIRS.has(ent.name)) continue;
      // Bỏ qua thư mục build sinh tự động trong android/ios
      if ((ent.name === 'build' || ent.name === 'Pods') && (full.includes(path.sep + 'android') || full.includes(path.sep + 'ios'))) {
        continue;
      }
      walk(full, findings);
    } else if (ent.isFile()) {
      if (SKIP_FILES.has(ent.name)) continue;
      const ext = path.extname(ent.name).toLowerCase();
      if (BINARY_EXTS.has(ext)) continue;
      let content;
      try {
        content = fs.readFileSync(full, 'utf8');
      } catch {
        continue;
      }
      const lines = content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        for (const rule of RULES) {
          if (rule.re.test(line)) {
            findings.push({
              file: path.relative(ROOT, full),
              line: i + 1,
              rule: rule.name,
            });
          }
        }
      }
    }
  }
}

const findings = [];
walk(ROOT, findings);

if (findings.length > 0) {
  console.error(`[FAIL] Phát hiện ${findings.length} cảnh báo bí mật / lưu mật khẩu không an toàn:`);
  for (const f of findings) {
    console.error(`  - [${f.rule}] ${f.file}:${f.line}`);
  }
  process.exit(1);
}

console.log('[OK] Không phát hiện bí mật cứng hoặc lưu mật khẩu plaintext trong MobileApp_v2.');
process.exit(0);
