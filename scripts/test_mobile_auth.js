#!/usr/bin/env node
/**
 * scripts/test_mobile_auth.js — Kiểm thử tự động toàn diện cho MobileApp_v2:
 * Biên dịch trực tiếp các module TypeScript thực tế trong `src/` bằng TypeScript compiler
 * và kiểm chứng toàn bộ ma trận trạng thái đăng nhập/phiên (Native Android/iOS & Web).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

// Bộ nhớ giả lập cho AsyncStorage, SecureStore và Platform
const asyncStoreMem = new Map();
const secureStoreMem = new Map();
let currentPlatformOS = 'android';

const mockModules = {
  'react-native': {
    get Platform() {
      return { OS: currentPlatformOS };
    },
  },
  '@react-native-async-storage/async-storage': {
    default: {
      async getItem(k) {
        return asyncStoreMem.has(k) ? asyncStoreMem.get(k) : null;
      },
      async setItem(k, v) {
        asyncStoreMem.set(k, String(v));
      },
      async removeItem(k) {
        asyncStoreMem.delete(k);
      },
      async getAllKeys() {
        return Array.from(asyncStoreMem.keys());
      },
      async multiRemove(keys) {
        for (const k of keys) asyncStoreMem.delete(k);
      },
    },
  },
  'expo-secure-store': {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
    async getItemAsync(k) {
      return secureStoreMem.has(k) ? secureStoreMem.get(k) : null;
    },
    async setItemAsync(k, v) {
      secureStoreMem.set(k, String(v));
    },
    async deleteItemAsync(k) {
      secureStoreMem.delete(k);
    },
  },
};

const tsCache = new Map();

function loadTsModule(relPath) {
  const fullPath = path.resolve(ROOT, relPath);
  if (tsCache.has(fullPath)) {
    return tsCache.get(fullPath).exports;
  }

  const source = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      jsx: ts.JsxEmit.React,
    },
    fileName: fullPath,
  });

  const mod = new Module(fullPath, module);
  mod.filename = fullPath;
  mod.paths = Module._nodeModulePaths(path.dirname(fullPath));
  tsCache.set(fullPath, mod);

  const customRequire = (spec) => {
    if (Object.prototype.hasOwnProperty.call(mockModules, spec)) {
      const m = mockModules[spec];
      return m.default ? Object.assign(m.default, m) : m;
    }
    if (spec.startsWith('.')) {
      const base = path.resolve(path.dirname(fullPath), spec);
      for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          if (candidate.endsWith('.ts') || candidate.endsWith('.tsx')) {
            return loadTsModule(path.relative(ROOT, candidate));
          }
          return require(candidate);
        }
      }
    }
    return require(spec);
  };

  const wrapper = new Function(
    'exports',
    'require',
    'module',
    '__filename',
    '__dirname',
    transpiled.outputText
  );
  wrapper(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

process.env.EXPO_PUBLIC_API_BASE_URL = 'https://auth.example.test';

const passwordRules = loadTsModule('src/utils/passwordRules.ts');
const authStrings = loadTsModule('src/i18n/authStrings.ts');
const sheetService = loadTsModule('src/services/sheetAuthService.ts');
const platformAuth = loadTsModule('src/services/platformAuthService.ts');

let passed = 0;
async function runCase(name, fn) {
  await fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

function makeJsonResponse(status, body, extraHeaders = {}) {
  const hdrMap = new Map();
  for (const [k, v] of Object.entries(extraHeaders)) {
    hdrMap.set(k.toLowerCase(), String(v));
  }
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get(name) {
        return hdrMap.get(String(name).toLowerCase()) || null;
      },
    },
    async json() {
      return body;
    },
    async text() {
      return JSON.stringify(body);
    },
  };
}

(async () => {
  console.log('=== KIỂM THỬ TỰ ĐỘNG MOBILEAPP_V2 AUTH MATRIX ===');

  await runCase('1. Quy tắc mật khẩu (>=8 ký tự, chữ, số, <=72 byte UTF-8, khớp xác nhận) & email công ty', async () => {
    assert.equal(passwordRules.isValidCompanyEmail('user@fpt.net'), true);
    assert.equal(passwordRules.isValidCompanyEmail('USER@FPT.COM'), true);
    assert.equal(passwordRules.isValidCompanyEmail('user@gmail.com'), false);

    const weak = passwordRules.evaluatePasswordRules('abc123', 'abc123');
    assert.equal(weak.minLen, false);
    assert.equal(weak.allRulesValid, false);

    // Chuỗi tiếng Việt vượt 72 byte UTF-8 (mỗi ký tự 'ậ' chiếm 3 byte -> 25 ký tự = 75 byte)
    const over72 = 'A1' + 'ậ'.repeat(25);
    assert.ok(passwordRules.getUtf8ByteLength(over72) > 72);
    const overEval = passwordRules.evaluatePasswordRules(over72, over72);
    assert.equal(overEval.maxBytes, false);
    assert.equal(overEval.allRulesValid, false);

    const strong = passwordRules.evaluatePasswordRules('NextSu@2026Strong', 'NextSu@2026Strong');
    assert.equal(strong.allRulesValid, true);
    assert.ok(strong.strengthCount >= 4);
    assert.equal(passwordRules.formatCountdown(300), '05:00');
    assert.equal(passwordRules.formatCountdown(65), '01:05');
  });

  await runCase('2. Khởi động bản v2 tự động xóa sạch khóa phiên & mật khẩu plaintext cũ trong AsyncStorage', async () => {
    asyncStoreMem.clear();
    const legacyPassKey = ['@nextsu_ai_user', 'pass_nv1@fpt.net'].join('_');
    asyncStoreMem.set('@nextsu_ai_session_v2', '{"token":"old_session"}');
    asyncStoreMem.set('@nextsu_ai_last_active_at', '1700000000000');
    asyncStoreMem.set(legacyPassKey, 'legacy_plain_secret');
    asyncStoreMem.set('@nextsu_ui_theme_v2', 'dark');

    await platformAuth.purgeLegacyPlaintextAuth();

    assert.equal(asyncStoreMem.has('@nextsu_ai_session_v2'), false);
    assert.equal(asyncStoreMem.has('@nextsu_ai_last_active_at'), false);
    assert.equal(asyncStoreMem.has(legacyPassKey), false);
    // Dữ liệu giao diện không nhạy cảm vẫn được bảo toàn
    assert.equal(asyncStoreMem.get('@nextsu_ui_theme_v2'), 'dark');
  });

  await runCase('3. Trạng thái (a) Chưa có mật khẩu -> check_email -> request_otp -> setup_password lưu SecureStore trên Native', async () => {
    currentPlatformOS = 'android';
    secureStoreMem.clear();
    const calls = [];

    global.fetch = async (url, init) => {
      calls.push({ url, init });
      if (url.endsWith('/api/auth/check_email')) {
        return makeJsonResponse(200, { success: true, status: 'ok' });
      }
      if (url.endsWith('/api/auth/request_otp')) {
        return makeJsonResponse(200, {
          success: true,
          message: 'Nếu email hợp lệ, mã OTP đã được gửi.',
        });
      }
      if (url.endsWith('/api/auth/setup_password')) {
        const parsed = JSON.parse(init.body);
        assert.equal(parsed.want_token, true);
        assert.equal(init.headers['X-Client-Type'], 'mobile');
        assert.equal(init.credentials, 'omit');
        return makeJsonResponse(200, {
          success: true,
          token: 'mobile_tok_setup_1',
          user: { email: 'newstaff@fpt.net', name: 'New Staff', branch: 'SG01', role: 'User' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const chk = await platformAuth.apiPlatformCheckEmail('NewStaff@fpt.net');
    assert.equal(chk.ok, true);

    const otpRes = await platformAuth.apiPlatformRequestOtp('NewStaff@fpt.net');
    assert.equal(otpRes.ok, true);

    const setupRes = await platformAuth.apiPlatformSetupPassword(
      'NewStaff@fpt.net',
      '123456',
      'NextSu2026A',
      true
    );
    assert.equal(setupRes.ok, true);
    assert.equal(await platformAuth.getStoredBearerToken(), 'mobile_tok_setup_1');
    // Tuyệt đối không có mật khẩu nào nằm trong AsyncStorage hoặc SecureStore
    for (const v of asyncStoreMem.values()) {
      assert.equal(v.includes('NextSu2026A'), false);
    }
    for (const v of secureStoreMem.values()) {
      assert.equal(v.includes('NextSu2026A'), false);
    }
  });

  await runCase('4. Trạng thái (b)/(c) Đăng nhập Native vs Web (Cookie cùng Origin, không lưu/yêu cầu token trên Web)', async () => {
    // Trên Web
    currentPlatformOS = 'web';
    secureStoreMem.clear();
    global.fetch = async (url, init) => {
      const parsed = JSON.parse(init.body);
      assert.equal('want_token' in parsed, false);
      assert.equal('X-Client-Type' in init.headers, false);
      assert.equal(init.credentials, 'include');
      return makeJsonResponse(200, {
        success: true,
        user: { email: 'webuser@fpt.net', name: 'Web User', branch: 'DNI', role: 'Admin' },
      });
    };

    const webLogin = await platformAuth.apiPlatformLogin('webuser@fpt.net', 'ValidPass123', false);
    assert.equal(webLogin.ok, true);
    assert.equal(secureStoreMem.size, 0);

    // Trên Native (Android)
    currentPlatformOS = 'android';
    global.fetch = async (url, init) => {
      const parsed = JSON.parse(init.body);
      assert.equal(parsed.want_token, true);
      assert.equal(init.headers['X-Client-Type'], 'mobile');
      return makeJsonResponse(200, {
        success: true,
        token: 'mobile_tok_bcrypt_1',
        user: { email: 'appuser@fpt.net', name: 'App User', branch: 'SG02', role: 'User' },
      });
    };

    const nativeLogin = await platformAuth.apiPlatformLogin('appuser@fpt.net', 'ValidPass123', true);
    assert.equal(nativeLogin.ok, true);
    assert.equal(await platformAuth.getStoredBearerToken(), 'mobile_tok_bcrypt_1');
  });

  await runCase('5. Trạng thái (d) Đổi mật khẩu & Quên mật khẩu cấp lại Bearer mới và vô hiệu phiên cũ', async () => {
    currentPlatformOS = 'android';
    await platformAuth.saveBearerToken('old_tok_before_change');

    global.fetch = async (url, init) => {
      assert.equal(init.headers['Authorization'], 'Bearer old_tok_before_change');
      const parsed = JSON.parse(init.body);
      assert.equal(parsed.want_token, true);
      return makeJsonResponse(200, {
        success: true,
        message: 'Đổi mật khẩu thành công',
        token: 'new_tok_after_change',
      });
    };

    const chg = await platformAuth.apiPlatformChangePassword('OldPass123', 'NewPass456');
    assert.equal(chg.ok, true);
    assert.equal(await platformAuth.getStoredBearerToken(), 'new_tok_after_change');
  });

  await runCase('6. Trạng thái (e) Bị khóa tạm 429 đọc đúng Retry-After để đếm ngược mở khóa', async () => {
    currentPlatformOS = 'android';
    global.fetch = async () =>
      makeJsonResponse(
        429,
        { success: false, error: 'Tài khoản tạm khóa 15 phút do nhập sai nhiều lần.' },
        { 'Retry-After': '900' }
      );

    const locked = await platformAuth.apiPlatformLogin('locked@fpt.net', 'Wrong123', false);
    assert.equal(locked.ok, false);
    assert.equal(locked.status, 429);
    assert.equal(locked.retryAfterSec, 900);

    const tVi = (k) => authStrings.AUTH_STRINGS.vi[k];
    const tEn = (k) => authStrings.AUTH_STRINGS.en[k];
    assert.equal(
      authStrings.resolvePlatformAuthError(429, locked.error, 'vi', tVi),
      'Tài khoản tạm khóa 15 phút do nhập sai nhiều lần.'
    );
    assert.equal(
      authStrings.resolvePlatformAuthError(429, locked.error, 'en', tEn),
      authStrings.AUTH_STRINGS.en['auth.http429']
    );
  });

  await runCase('7. Trạng thái (f)/(g) Gia hạn trượt /api/auth/refresh, thu hồi 401 tự động đăng xuất & /api/auth/logout', async () => {
    currentPlatformOS = 'android';
    await platformAuth.saveBearerToken('sliding_tok_v1');

    // Gia hạn trượt thành công -> lưu token mới
    global.fetch = async (url, init) => {
      assert.ok(url.endsWith('/api/auth/refresh'));
      assert.equal(init.headers['Authorization'], 'Bearer sliding_tok_v1');
      return makeJsonResponse(200, {
        success: true,
        renewed: true,
        token: 'sliding_tok_v2',
        user: { email: 'appuser@fpt.net', name: 'App User', branch: 'SG02', role: 'User' },
      });
    };

    const refreshed = await platformAuth.apiPlatformRefreshIfNeeded();
    assert.equal(refreshed.email, 'appuser@fpt.net');
    assert.equal(await platformAuth.getStoredBearerToken(), 'sliding_tok_v2');

    // Khi server trả 401 (do jti bị thu hồi hoặc đổi mật khẩu nơi khác) -> kích hoạt listener & xóa SecureStore
    let unauthorizedTriggered = 0;
    platformAuth.setOnUnauthorizedListener(() => {
      unauthorizedTriggered++;
    });

    global.fetch = async () => makeJsonResponse(401, { success: false, error: 'Phiên đã hết hạn' });
    const expiredRes = await platformAuth.apiPlatformRefreshIfNeeded();
    assert.equal(expiredRes, null);
    assert.equal(unauthorizedTriggered, 1);
    assert.equal(await platformAuth.getStoredBearerToken(), null);

    // Logout chủ động -> xóa sạch SecureStore
    await platformAuth.saveBearerToken('tok_to_logout');
    let logoutCalled = false;
    global.fetch = async (url) => {
      if (url.endsWith('/api/auth/logout')) logoutCalled = true;
      return makeJsonResponse(200, { success: true });
    };
    await platformAuth.apiPlatformLogout();
    assert.equal(logoutCalled, true);
    assert.equal(await platformAuth.getStoredBearerToken(), null);
    platformAuth.setOnUnauthorizedListener(null);
  });

  await runCase('8. Trạng thái (h) Mất mạng (status=0) & DB lỗi fail-closed (503) trả thông báo an toàn', async () => {
    global.fetch = async () => {
      throw new Error('Network unreachable');
    };
    const netFail = await platformAuth.apiPlatformCheckEmail('staff@fpt.net');
    assert.equal(netFail.ok, false);
    assert.equal(netFail.status, 0);

    const tVi = (k) => authStrings.AUTH_STRINGS.vi[k];
    assert.equal(
      authStrings.resolvePlatformAuthError(netFail.status, netFail.error, 'vi', tVi),
      authStrings.AUTH_STRINGS.vi['auth.networkError']
    );
    assert.equal(
      authStrings.resolvePlatformAuthError(503, undefined, 'vi', tVi),
      authStrings.AUTH_STRINGS.vi['auth.http503']
    );
  });

  await runCase('9. Cổng ép cập nhật APK (GET /api/app/version) & chặn rò rỉ JWT sang Code.gs', async () => {
    currentPlatformOS = 'android';
    global.fetch = async (url) => {
      if (url.endsWith('/api/app/version')) {
        return makeJsonResponse(200, {
          success: true,
          min_version: '3.0.0',
          min_version_code: 3,
          latest_version: '3.1.0',
          update_url: 'https://example.com/nextsu-v3.apk',
          message_vi: 'Vui lòng cập nhật ứng dụng mới.',
          message_en: 'Please update the app.',
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const gate = await platformAuth.checkAppVersionGate();
    assert.ok(gate);
    assert.equal(gate.required, true);
    assert.equal(gate.minVersion, '3.0.0');

    // Khi min_version_code <= APP_VERSION_CODE (2) -> cho phép vào app bình thường
    global.fetch = async () =>
      makeJsonResponse(200, {
        success: true,
        min_version: '2.0.0',
        min_version_code: 2,
        latest_version: '2.0.0',
      });
    const okGate = await platformAuth.checkAppVersionGate();
    assert.equal(okGate, null);

    // Kiểm tra callAppsScriptJsonApi tuyệt đối xóa trắng trường token trước khi gửi sang Code.gs
    let capturedGasBody = null;
    global.fetch = async (_url, init) => {
      capturedGasBody = JSON.parse(init.body);
      return makeJsonResponse(200, { ok: true });
    };
    await sheetService.callAppsScriptJsonApi({
      action: 'bypassSubmit',
      token: 'SENSITIVE_PLATFORM_BEARER',
      email: 'staff@fpt.net',
      shd: 'SGH123456',
    });
    assert.equal(capturedGasBody.token, '');
    assert.equal(capturedGasBody.email, 'staff@fpt.net');
  });

  console.log(`\n[OK] Tất cả ${passed}/9 kịch bản kiểm thử MobileApp_v2 đều PASS.`);
})();
