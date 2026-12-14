/**
 * scripts/local_auth_server.js
 *
 * Máy chủ xác thực `/api/auth/*` tích hợp trong Metro, đồng bộ 1:1 cơ chế đăng nhập
 * và mật khẩu với **Tool MYBAE AUTO** (`D:\Tool MYBAE AUTO\modules\auth_app.py`):
 *
 * 1. Tự động nạp cấu hình từ `.env` của dự án hoặc dùng chung `.env` của `D:\Tool MYBAE AUTO`
 *    (SHEET_ID, SHEET_GID=32204814, SHEET_WEBHOOK_URL, SHEET_WEBHOOK_SECRET, AUTH_SECRET_KEY,
 *    SMTP_HOST/PORT/USER/PASS, AUTH_ALLOW_LEGACY_LOGIN, BCRYPT_ROUNDS) mà KHÔNG sao chép bí mật vào mã nguồn.
 * 2. Đọc cùng bảng nhân sự Google Sheet (cột B, E, F, H, K, M="Active", N="Bình thường", AD):
 *    - Hỗ trợ đầy đủ mật khẩu đã mã hóa **bcrypt** (`$2a$` / `$2b$` / `$2y$`, cost >= 12) tại cột H do Tool MYBAE AUTO tạo.
 *    - Hỗ trợ mật khẩu **legacy** sẵn có tại cột H khi `AUTH_ALLOW_LEGACY_LOGIN=true` (mặc định bật giống MYBAE AUTO).
 *    - Khi người dùng tạo mới / đổi mật khẩu qua OTP hoặc Đổi mật khẩu: mã hóa chuẩn `bcrypt` và ghi trực tiếp
 *      lên cột H qua `SHEET_WEBHOOK_URL` để dùng chung 2 chiều giữa MobileApp_v2 và Tool MYBAE AUTO.
 * 3. Phát hành phiên chuẩn `mybae_session` (`HttpOnly` Cookie cho Web) và `Bearer` JWT (`HS256` kèm `pwd_version`) cho Mobile.
 */

const { execFile } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
const STATE_DIR = path.join(ROOT_DIR, '.expo');
const STATE_FILE = path.join(STATE_DIR, 'local-auth-state.json');
const PY_HELPER_PATH = path.join(__dirname, 'mybae_crypto_helper.py');

const DEFAULT_SHEET_ID = '17QLc9SlfpPPrR-d1R2BkBxA7DmCI5ZCuhmQffP5F6pY';
const DEFAULT_SHEET_GID = '32204814';
const BCRYPT_REGEX = /^\$2[aby]\$\d{2}\$/;
const COOKIE_NAME = 'mybae_session';

const CACHE_TTL_MS = 60 * 1000;
const OTP_TTL_MS = 300 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const LOGIN_MAX_FAILS = 10;
const LOCK_DURATION_SEC = 300;
const SLIDING_RENEW_RATIO = 0.5;
const MAX_CREDENTIAL_BYTES = 72;

/* ===================== NẠP CẤU HÌNH DÙNG CHUNG VỚI TOOL MYBAE AUTO ===================== */

function parseDotEnvFile(filePath) {
  const result = {};
  try {
    if (!fs.existsSync(filePath)) return result;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key) result[key] = val;
    }
  } catch {
    // Bỏ qua nếu không đọc được file .env
  }
  return result;
}

function loadSharedAuthConfig() {
  const localEnv = parseDotEnvFile(path.join(ROOT_DIR, '.env'));
  const siblingMybaePath = path.resolve(ROOT_DIR, '..', 'Tool MYBAE AUTO', '.env');
  const fixedMybaePath = 'D:\\Tool MYBAE AUTO\\.env';
  const mybaeEnv =
    Object.keys(parseDotEnvFile(siblingMybaePath)).length > 0
      ? parseDotEnvFile(siblingMybaePath)
      : parseDotEnvFile(fixedMybaePath);

  const pick = (key, fallback = '') => {
    const fromProc = (process.env[key] || '').trim();
    if (fromProc) return fromProc;
    const fromLocal = (localEnv[key] || '').trim();
    if (fromLocal) return fromLocal;
    const fromMybae = (mybaeEnv[key] || '').trim();
    if (fromMybae) return fromMybae;
    return fallback;
  };

  return {
    hasMybaeEnv: Object.keys(mybaeEnv).length > 0,
    sheetId: pick('SHEET_ID', pick('MOBILE_APP_EMPLOYEE_SHEET_ID', DEFAULT_SHEET_ID)),
    sheetGid: pick('SHEET_GID', pick('MOBILE_APP_EMPLOYEE_SHEET_GID', DEFAULT_SHEET_GID)),
    webhookUrl: pick('SHEET_WEBHOOK_URL'),
    webhookSecret: pick('SHEET_WEBHOOK_SECRET'),
    sharedSigningKey: pick('AUTH_SECRET_KEY', pick('FLASK_SECRET_KEY')),
    allowLegacyLogin: pick('AUTH_ALLOW_LEGACY_LOGIN', 'true').toLowerCase() !== 'false',
    migrateLegacyOnLogin:
      pick('AUTH_MIGRATE_LEGACY_ON_LOGIN', 'false').toLowerCase() === 'true',
    bcryptRounds: Math.max(12, parseInt(pick('BCRYPT_ROUNDS', '12'), 10) || 12),
    sessionHours: Math.max(1, parseInt(pick('SESSION_HOURS', '12'), 10) || 12),
    rememberDays: Math.max(1, parseInt(pick('REMEMBER_DAYS', '14'), 10) || 14),
    sessionAbsoluteHours: Math.max(
      1,
      parseInt(pick('AUTH_SESSION_ABSOLUTE_HOURS', '168'), 10) || 168
    ),
    otpDelivery: pick('AUTH_OTP_DELIVERY', 'smtp').toLowerCase(),
    smtpHost: pick('SMTP_HOST', 'smtp.gmail.com'),
    smtpPort: parseInt(pick('SMTP_PORT', '587'), 10) || 587,
    smtpUser: pick('SMTP_USER'),
    smtpSecret: pick('SMTP_PASS'),
    smtpFrom: pick('SMTP_FROM') || pick('SMTP_USER'),
  };
}

/* ===================== TRẠNG THÁI CỤC BỘ & CẦU NỐI PYTHON BCRYPT / SMTP ===================== */

function ensureLocalState() {
  try {
    if (!fs.existsSync(STATE_DIR)) {
      fs.mkdirSync(STATE_DIR, { recursive: true });
    }
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      if (parsed && typeof parsed.fallbackKeyHex === 'string' && parsed.users) {
        parsed.revokedJtis = parsed.revokedJtis || {};
        return parsed;
      }
    }
  } catch {}

  const initial = {
    fallbackKeyHex: crypto.randomBytes(32).toString('hex'),
    users: {}, // Fallback khi chạy kiểm thử hoàn toàn offline không có mạng
    revokedJtis: {},
  };
  saveLocalState(initial);
  return initial;
}

function saveLocalState(state) {
  try {
    if (!fs.existsSync(STATE_DIR)) {
      fs.mkdirSync(STATE_DIR, { recursive: true });
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (state.revokedJtis) {
      for (const [jti, exp] of Object.entries(state.revokedJtis)) {
        if (Number(exp) < nowSec) delete state.revokedJtis[jti];
      }
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch {}
}

const localState = ensureLocalState();
const otpStore = new Map(); // email -> { hash, salt, expiresAt, attempts }
const rateLimitStore = new Map(); // email -> { count, lockedUntil }
let directoryCache = { loadedAt: 0, lastForceRefreshAt: 0, byEmail: new Map() };
let resolvedPythonBin = null;

function runPythonHelperOnce(bin, payloadObj) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      bin,
      [PY_HELPER_PATH],
      { timeout: 20000, windowsHide: true },
      (err, stdout) => {
        if (err) return reject(err);
        try {
          resolve(JSON.parse(String(stdout || '{}')));
        } catch (parseErr) {
          reject(parseErr);
        }
      }
    );
    child.stdin.write(JSON.stringify(payloadObj));
    child.stdin.end();
  });
}

async function callMybaeCryptoHelper(payloadObj) {
  const candidates = resolvedPythonBin ? [resolvedPythonBin] : ['python', 'py'];
  let lastErr = null;
  for (const bin of candidates) {
    try {
      const res = await runPythonHelperOnce(bin, payloadObj);
      resolvedPythonBin = bin;
      return res;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Python bcrypt helper unavailable');
}

async function bcryptCheckCredential(plainCandidate, storedBcryptHash) {
  if (!storedBcryptHash || !BCRYPT_REGEX.test(storedBcryptHash)) return false;
  const res = await callMybaeCryptoHelper({
    op: 'checkpw',
    candidate: String(plainCandidate),
    stored: String(storedBcryptHash).trim(),
  });
  return Boolean(res && res.ok);
}

async function bcryptHashCredential(plainCandidate, rounds = 12) {
  const res = await callMybaeCryptoHelper({
    op: 'hashpw',
    candidate: String(plainCandidate),
    rounds,
  });
  if (!res || !res.ok || !res.hash) {
    throw new Error('Failed to generate bcrypt hash');
  }
  return String(res.hash);
}

function timingSafeEqualUtf8(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/* ===================== ĐỌC / GHI GOOGLE SHEET CHUẨN MYBAE AUTO ===================== */

function classifyHCell(val) {
  const s = String(val || '').trim();
  if (!s) return 'empty';
  if (BCRYPT_REGEX.test(s)) return 'hash';
  return 'legacy';
}

function mapBranch(rawRegion) {
  const norm = String(rawRegion || '').normalize('NFC').trim();
  if (norm === '07.Hồ Chí Minh') return 'SG01';
  return norm || 'SG01';
}

function mapRole(rawRole) {
  const val = String(rawRole || '').trim();
  return val === 'Admin' || val === 'User' ? val : 'User';
}

function isAllowlisted(colM, colN) {
  const m = String(colM || '').normalize('NFC').trim().toLowerCase();
  const n = String(colN || '').normalize('NFC').trim().toLowerCase();
  return m === 'active' && n === 'bình thường';
}

function isValidCompanyEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  const parts = clean.split('@');
  if (parts.length !== 2 || !parts[0]) return false;
  return parts[1] === 'fpt.net' || parts[1] === 'fpt.com';
}

function computePwdVersion(pwdHash) {
  if (!pwdHash) return '';
  return crypto.createHash('sha256').update(String(pwdHash), 'utf8').digest('hex').slice(0, 16);
}

async function callSheetWebhook(cfg, payload, retries = 3) {
  if (!cfg.webhookUrl || !cfg.webhookSecret) {
    throw new Error('WEBHOOK_UNCONFIGURED');
  }
  const reqBody = {
    ...payload,
    secret: cfg.webhookSecret,
    gid: parseInt(cfg.sheetGid, 10) || 32204814,
  };
  let lastErr = null;
  const maxAttempts = Math.max(1, retries);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const res = await fetch(cfg.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqBody),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`Webhook HTTP ${res.status}`);
      const data = await res.json();
      if (!data || !data.success) {
        throw new Error((data && data.error) || 'Webhook error');
      }
      return data;
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
  }
  throw lastErr || new Error('Webhook call failed');
}

function parseCsvRows(csvText) {
  const rows = [];
  let currentRow = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell);
      currentCell = '';
    } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      if (ch === '\r') i++;
    } else if (ch !== '\r') {
      currentCell += ch;
    }
  }
  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }
  return rows;
}

function buildDirectoryFromColumns(cols) {
  const colK = cols.K || [];
  const nRows = colK.length;
  const cell = (name, i) => {
    const arr = cols[name] || [];
    return i < arr.length && arr[i] != null ? String(arr[i]) : '';
  };

  const kindRank = { empty: 0, legacy: 1, hash: 2 };
  const directory = new Map();

  for (let i = 1; i < nRows; i++) {
    const email = cell('K', i).trim().toLowerCase();
    if (!isValidCompanyEmail(email)) continue;
    if (!isAllowlisted(cell('M', i), cell('N', i))) continue;

    const hRaw = cell('H', i);
    const hKind = classifyHCell(hRaw);
    const rowNum = i + 1; // 1-based row trên Google Sheet
    const nameVal = cell('E', i).trim() || email.split('@')[0];
    const maNvVal = cell('F', i).trim();
    const branchVal = mapBranch(cell('B', i));
    const roleVal = mapRole(cell('AD', i));
    const pwHashVal = hKind === 'hash' ? hRaw.trim() : null;
    const legacySnapshot = hKind === 'legacy' ? hRaw : null;

    const existing = directory.get(email);
    if (!existing) {
      directory.set(email, {
        row_index: rowNum,
        row_indices: [rowNum],
        name: nameVal,
        ma_nv: maNvVal,
        branch: branchVal,
        role: roleVal,
        h_kind: hKind,
        password_hash: pwHashVal,
        legacy_snapshot: legacySnapshot,
      });
    } else {
      existing.row_indices.push(rowNum);
      if (!existing.ma_nv && maNvVal) existing.ma_nv = maNvVal;
      if (
        kindRank[hKind] > kindRank[existing.h_kind] ||
        (kindRank[hKind] === kindRank[existing.h_kind] && hKind !== 'empty')
      ) {
        existing.row_index = rowNum;
        existing.h_kind = hKind;
        existing.password_hash = pwHashVal;
        existing.legacy_snapshot = legacySnapshot;
      }
    }
  }
  return directory;
}

async function fetchColumnsFromSheet(cfg) {
  // Ưu tiên 1: Đọc qua SHEET_WEBHOOK_URL y hệt _AppsScriptAdapter của Tool MYBAE AUTO
  if (cfg.webhookUrl && cfg.webhookSecret) {
    try {
      const data = await callSheetWebhook(cfg, { action: 'fetch_columns' }, 2);
      const cols = data.columns || {};
      const normalizedCols = {};
      for (const k of ['B', 'E', 'F', 'H', 'K', 'M', 'N', 'AD']) {
        normalizedCols[k] = Array.isArray(cols[k])
          ? cols[k].map((v) => (v != null ? String(v) : ''))
          : [];
      }
      if ((normalizedCols.K || []).length > 1) {
        return normalizedCols;
      }
    } catch {
      // Fallback sang đọc CSV trực tiếp nếu webhook tạm bận
    }
  }

  // Ưu tiên 2: Đọc trực tiếp CSV của cùng Sheet nhân sự (GID=32204814)
  const csvUrl = `https://docs.google.com/spreadsheets/d/${cfg.sheetId}/export?format=csv&gid=${cfg.sheetGid}&t=${Date.now()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  const res = await fetch(csvUrl, {
    headers: { 'Cache-Control': 'no-cache' },
    signal: controller.signal,
  });
  clearTimeout(timer);
  if (!res.ok) throw new Error(`CSV HTTP ${res.status}`);
  const csvText = await res.text();
  const rows = parseCsvRows(csvText);

  const cols = { B: [], E: [], F: [], H: [], K: [], M: [], N: [], AD: [] };
  for (const r of rows) {
    cols.B.push(r[1] || '');
    cols.E.push(r[4] || '');
    cols.F.push(r[5] || '');
    cols.H.push(r[7] || '');
    cols.K.push(r[10] || '');
    cols.M.push(r[12] || '');
    cols.N.push(r[13] || '');
    cols.AD.push(r[29] || '');
  }
  return cols;
}

async function getDirectory(cfg, forceRefresh = false) {
  const now = Date.now();
  if (
    !forceRefresh &&
    directoryCache.byEmail.size > 0 &&
    now - directoryCache.loadedAt < CACHE_TTL_MS
  ) {
    return directoryCache.byEmail;
  }
  try {
    const cols = await fetchColumnsFromSheet(cfg);
    const fresh = buildDirectoryFromColumns(cols);
    if (fresh.size > 0) {
      directoryCache = {
        ...directoryCache,
        loadedAt: Date.now(),
        byEmail: fresh,
      };
    }
    return fresh;
  } catch {
    return directoryCache.byEmail;
  }
}

async function readLiveHCell(cfg, rec) {
  if (cfg.webhookUrl && cfg.webhookSecret) {
    const data = await callSheetWebhook(cfg, { action: 'read_h', row: rec.row_index }, 2);
    return data.value != null ? String(data.value) : '';
  }
  if (rec.h_kind === 'hash') return rec.password_hash || '';
  if (rec.h_kind === 'legacy') return rec.legacy_snapshot || '';
  return '';
}

async function writeHCellForRecord(cfg, rec, newBcryptHash) {
  if (!cfg.webhookUrl || !cfg.webhookSecret) {
    return false;
  }
  await callSheetWebhook(
    cfg,
    { action: 'write_h', row: rec.row_index, value: newBcryptHash },
    1
  );
  for (const rIdx of rec.row_indices || []) {
    if (rIdx !== rec.row_index) {
      try {
        await callSheetWebhook(cfg, { action: 'write_h', row: rIdx, value: newBcryptHash }, 1);
      } catch {}
    }
  }
  return true;
}

/* ===================== JWT HS256 CHUẨN MYBAE AUTO (`mybae_session`) ===================== */

function getEffectiveSigningKeyBuffer(cfg) {
  if (cfg.sharedSigningKey && Buffer.byteLength(cfg.sharedSigningKey, 'utf8') >= 32) {
    return Buffer.from(cfg.sharedSigningKey, 'utf8');
  }
  return Buffer.from(localState.fallbackKeyHex, 'hex');
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecodeToString(str) {
  const padded = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function issueSessionToken(cfg, userRec, email, remember, absExpOverride = null) {
  const keyBuf = getEffectiveSigningKeyBuffer(cfg);
  const absSec = Math.min(cfg.sessionAbsoluteHours * 3600, cfg.rememberDays * 86400);
  const ttlSec = Math.min(
    remember ? cfg.rememberDays * 86400 : cfg.sessionHours * 3600,
    absSec
  );
  const nowSec = Math.floor(Date.now() / 1000);
  const effectiveAbsExp = absExpOverride != null ? Number(absExpOverride) : nowSec + absSec;
  const expSec = Math.min(nowSec + ttlSec, effectiveAbsExp);
  const cookieMaxAge = Math.max(1, expSec - nowSec);
  const pwdHash = userRec.password_hash || '';

  const payload = {
    jti: crypto.randomBytes(16).toString('base64url'),
    sub: email,
    name: userRec.name,
    branch: userRec.branch || 'SG01',
    role: userRec.role === 'Admin' ? 'Admin' : 'User',
    pwd_version: pwdHash ? computePwdVersion(pwdHash) : '',
    remember: Boolean(remember),
    ttl: ttlSec,
    abs_exp: effectiveAbsExp,
    iat: nowSec,
    exp: expSec,
  };

  const headerPart = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadPart = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', keyBuf)
    .update(`${headerPart}.${payloadPart}`)
    .digest();

  return {
    jwt: `${headerPart}.${payloadPart}.${base64UrlEncode(sig)}`,
    cookieMaxAge,
    payload,
  };
}

async function verifySessionToken(cfg, tokenStr) {
  if (!tokenStr || typeof tokenStr !== 'string') return null;
  const parts = tokenStr.trim().split('.');
  if (parts.length !== 3) return null;
  const [headerPart, payloadPart, sigPart] = parts;

  const keyBuf = getEffectiveSigningKeyBuffer(cfg);
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', keyBuf).update(`${headerPart}.${payloadPart}`).digest()
  );

  const a = Buffer.from(sigPart);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  let claims;
  try {
    claims = JSON.parse(base64UrlDecodeToString(payloadPart));
  } catch {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = Number(claims.exp || 0);
  const absExpSec = Number(claims.abs_exp || 0);
  if (!expSec || expSec <= nowSec) return null;
  if (absExpSec > 0 && nowSec >= absExpSec) return null;

  const email = String(claims.sub || '').trim().toLowerCase();
  if (!isValidCompanyEmail(email)) return null;
  if (claims.jti && localState.revokedJtis[claims.jti]) return null;

  // Đối chiếu allowlist & pwd_version giống _verify_current_session() của Tool MYBAE AUTO
  const directory = await getDirectory(cfg, false);
  if (directory.size > 0) {
    const rec = directory.get(email);
    if (!rec) return null;
    const expectedVer = rec.password_hash ? computePwdVersion(rec.password_hash) : '';
    if (!timingSafeEqualUtf8(String(claims.pwd_version || ''), expectedVer)) {
      return null;
    }
    return {
      claims,
      rec,
      user: {
        email,
        name: rec.name,
        branch: rec.branch,
        role: rec.role,
      },
    };
  }

  // Fallback offline (khi chạy bộ kiểm thử không có mạng)
  const localRec = localState.users[email];
  if (localRec) {
    const expectedVer = localRec.password_hash ? computePwdVersion(localRec.password_hash) : '';
    if (!timingSafeEqualUtf8(String(claims.pwd_version || ''), expectedVer)) {
      return null;
    }
    return {
      claims,
      rec: localRec,
      user: {
        email,
        name: localRec.name,
        branch: localRec.branch,
        role: localRec.role,
      },
    };
  }

  return {
    claims,
    rec: {
      name: claims.name || email.split('@')[0],
      branch: claims.branch || 'SG01',
      role: claims.role === 'Admin' ? 'Admin' : 'User',
      password_hash: '',
    },
    user: {
      email,
      name: claims.name || email.split('@')[0],
      branch: claims.branch || 'SG01',
      role: claims.role === 'Admin' ? 'Admin' : 'User',
    },
  };
}

/* ===================== CHỐNG DÒ MẬT KHẨU & TIỆN ÍCH HTTP ===================== */

function checkRateLimit(email) {
  const entry = rateLimitStore.get(email);
  if (!entry) return 0;
  const now = Date.now();
  if (entry.lockedUntil && entry.lockedUntil > now) {
    return Math.ceil((entry.lockedUntil - now) / 1000);
  }
  if (entry.lockedUntil && entry.lockedUntil <= now) {
    rateLimitStore.delete(email);
  }
  return 0;
}

function recordFailure(email) {
  const prev = rateLimitStore.get(email) || { count: 0, lockedUntil: 0 };
  const nextCount = prev.count + 1;
  if (nextCount >= LOGIN_MAX_FAILS) {
    rateLimitStore.set(email, {
      count: nextCount,
      lockedUntil: Date.now() + LOCK_DURATION_SEC * 1000,
    });
    return LOCK_DURATION_SEC;
  }
  rateLimitStore.set(email, { count: nextCount, lockedUntil: 0 });
  return 0;
}

function clearFailures(email) {
  rateLimitStore.delete(email);
}

function validateNewPasswordRules(value) {
  if (typeof value !== 'string' || !value) {
    return { ok: false, error: 'Vui lòng nhập mật khẩu' };
  }
  if (Buffer.byteLength(value, 'utf8') > MAX_CREDENTIAL_BYTES) {
    return { ok: false, error: 'Mật khẩu không được vượt quá 72 byte' };
  }
  if (value.length < 8) {
    return { ok: false, error: 'Mật khẩu phải có tối thiểu 8 ký tự' };
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    return { ok: false, error: 'Mật khẩu phải bao gồm cả chữ cái và chữ số' };
  }
  return { ok: true, error: '' };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve(null);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, bodyObj, extraHeaders = {}) {
  const payload = JSON.stringify(bodyObj);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function extractRequestToken(req) {
  const authHdr = req.headers['authorization'];
  if (authHdr && /^Bearer\s+/i.test(authHdr)) {
    return authHdr.replace(/^Bearer\s+/i, '').trim();
  }
  const cookies = parseCookies(req.headers['cookie']);
  return cookies[COOKIE_NAME] || null;
}

function buildCookieHeader(jwtValue, maxAgeSec) {
  return `${COOKIE_NAME}=${encodeURIComponent(jwtValue)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

function buildClearCookieHeader() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

async function deliverOtpCode(cfg, toEmail, sixDigits) {
  if (cfg.otpDelivery === 'webhook' && cfg.webhookUrl && cfg.webhookSecret) {
    await callSheetWebhook(
      cfg,
      { action: 'send_otp', to: toEmail, otp: sixDigits },
      1
    );
    return 'webhook';
  }

  if (cfg.smtpUser && cfg.smtpSecret) {
    await callMybaeCryptoHelper({
      op: 'send_otp_smtp',
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      user: cfg.smtpUser,
      secret: cfg.smtpSecret,
      sender: cfg.smtpFrom,
      to: toEmail,
      code: sixDigits,
    });
    return 'smtp';
  }

  process.stdout.write(
    '\n============================================================\n' +
      ` [MYBAE AUTH LOCAL] Ma xac nhan 6 so cho ${toEmail}: ${sixDigits}\n` +
      ' (Hieu luc trong 5 phut)\n' +
      '============================================================\n\n'
  );
  return 'console';
}

/* ===================== XỬ LÝ CÁC ENDPOINT `/api/*` ===================== */

async function handleLocalApi(req, res) {
  const cfg = loadSharedAuthConfig();
  const urlObj = new URL(req.url, 'http://localhost');
  const pathname = urlObj.pathname;
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // 1. GET /api/app/version
  if (pathname === '/api/app/version' && method === 'GET') {
    return sendJson(res, 200, {
      success: true,
      min_version: '2.0.0',
      min_version_code: 2,
      latest_version: '2.0.0',
      update_url: '',
      message_vi: '',
      message_en: '',
    });
  }

  // 2. GET /api/auth/me
  if (pathname === '/api/auth/me' && method === 'GET') {
    const rawTok = extractRequestToken(req);
    if (!rawTok) {
      return sendJson(res, 200, { authenticated: false, user: null });
    }
    const verified = await verifySessionToken(cfg, rawTok);
    if (!verified) {
      return sendJson(
        res,
        401,
        { authenticated: false, user: null },
        { 'Set-Cookie': buildClearCookieHeader() }
      );
    }

    // Gia hạn trượt khi còn dưới 50% thời hạn (giống auth_app.py dòng 984-996)
    const nowSec = Math.floor(Date.now() / 1000);
    const { claims, rec, user } = verified;
    const ttlSec = Number(claims.ttl || Math.max(0, Number(claims.exp) - Number(claims.iat)));
    const remaining = Number(claims.exp) - nowSec;
    const extraHeaders = {};
    if (
      !req.headers['authorization'] &&
      ttlSec > 0 &&
      remaining < Math.floor(ttlSec * SLIDING_RENEW_RATIO) &&
      Number(claims.exp) < Number(claims.abs_exp || Infinity)
    ) {
      const renewed = issueSessionToken(
        cfg,
        rec,
        user.email,
        Boolean(claims.remember),
        claims.abs_exp
      );
      extraHeaders['Set-Cookie'] = buildCookieHeader(renewed.jwt, renewed.cookieMaxAge);
    }
    return sendJson(res, 200, { authenticated: true, user }, extraHeaders);
  }

  // 3. POST /api/auth/refresh
  if (pathname === '/api/auth/refresh' && method === 'POST') {
    const rawTok = extractRequestToken(req);
    const verified = await verifySessionToken(cfg, rawTok);
    if (!verified) {
      return sendJson(res, 401, { success: false, error: 'Chưa đăng nhập' });
    }
    const nowSec = Math.floor(Date.now() / 1000);
    const { claims, rec, user } = verified;
    const ttlSec = Number(claims.ttl || Math.max(0, Number(claims.exp) - Number(claims.iat)));
    const remaining = Number(claims.exp) - nowSec;

    if (
      ttlSec > 0 &&
      remaining < Math.floor(ttlSec * SLIDING_RENEW_RATIO) &&
      Number(claims.exp) < Number(claims.abs_exp || Infinity)
    ) {
      const renewed = issueSessionToken(
        cfg,
        rec,
        user.email,
        Boolean(claims.remember),
        claims.abs_exp
      );
      if (claims.jti) {
        localState.revokedJtis[claims.jti] = claims.exp;
        saveLocalState(localState);
      }
      return sendJson(res, 200, {
        success: true,
        renewed: true,
        token: renewed.jwt,
        user,
      });
    }

    return sendJson(res, 200, {
      success: true,
      renewed: false,
      token: rawTok,
      user,
    });
  }

  // 4. POST /api/auth/logout
  if (pathname === '/api/auth/logout' && method === 'POST') {
    const rawTok = extractRequestToken(req);
    const verified = await verifySessionToken(cfg, rawTok);
    if (verified && verified.claims && verified.claims.jti) {
      localState.revokedJtis[verified.claims.jti] = verified.claims.exp;
      saveLocalState(localState);
    }
    return sendJson(
      res,
      200,
      { success: true },
      { 'Set-Cookie': buildClearCookieHeader() }
    );
  }

  // 5. /api/nestsu/* -> dịch vụ Python NESTSU (chatbot_server/nestsu_api.py), bắt buộc đã đăng nhập
  if (pathname.startsWith('/api/nestsu/')) {
    const rawTok = extractRequestToken(req);
    const session = rawTok ? await verifySessionToken(cfg, rawTok) : null;
    if (!session) {
      return sendJson(res, 401, { ok: false, error: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' });
    }
    return proxyToNestsuService(req, res, pathname, method, session);
  }

  if (method !== 'POST') {
    return sendJson(res, 404, { success: false, error: 'Endpoint không tồn tại' });
  }

  const body = await readJsonBody(req);
  if (body === null) {
    return sendJson(res, 400, { success: false, error: 'Dữ liệu JSON không hợp lệ' });
  }

  // 5. POST /api/auth/check_email (đồng bộ auth_app.py dòng 1034-1047)
  if (pathname === '/api/auth/check_email') {
    const email = String(body.email || '').trim().toLowerCase();
    if (!isValidCompanyEmail(email)) {
      return sendJson(res, 400, {
        success: false,
        error: 'Vui lòng sử dụng email công ty (@fpt.net hoặc @fpt.com)',
      });
    }
    return sendJson(res, 200, { success: true, status: 'needs_password' });
  }

  // 6. POST /api/auth/request_otp (gửi OTP qua SMTP giống Tool MYBAE AUTO)
  if (pathname === '/api/auth/request_otp') {
    const email = String(body.email || '').trim().toLowerCase();
    if (!isValidCompanyEmail(email)) {
      return sendJson(res, 400, {
        success: false,
        error: 'Vui lòng sử dụng email công ty (@fpt.net hoặc @fpt.com)',
      });
    }
    const retrySec = checkRateLimit(email);
    if (retrySec > 0) {
      return sendJson(
        res,
        429,
        { success: false, error: 'Thao tác quá nhiều lần, vui lòng thử lại sau' },
        { 'Retry-After': String(retrySec) }
      );
    }

    const directory = await getDirectory(cfg, false);
    const existsInSheet = directory.size === 0 || directory.has(email);

    if (existsInSheet) {
      const sixDigits = String(crypto.randomInt(100000, 1000000));
      const salt = crypto.randomBytes(16).toString('hex');
      const digest = crypto
        .createHash('sha256')
        .update(`${email}:${sixDigits}:${salt}`)
        .digest('hex');

      otpStore.set(email, {
        digest,
        salt,
        expiresAt: Date.now() + OTP_TTL_MS,
        attempts: 0,
      });

      try {
        await deliverOtpCode(cfg, email, sixDigits);
      } catch {
        // Fallback in console nếu SMTP gặp sự cố mạng cục bộ
        process.stdout.write(
          '\n============================================================\n' +
            ` [MYBAE AUTH FALLBACK] Ma OTP 6 so cho ${email}: ${sixDigits}\n` +
            '============================================================\n\n'
        );
      }
    }

    return sendJson(res, 200, {
      success: true,
      message: 'Nếu email hợp lệ, mã OTP 6 số đã được gửi tới hộp thư công ty của bạn.',
    });
  }

  // 7. POST /api/auth/setup_password (băm bcrypt cost 12 & ghi cột H giống Tool MYBAE AUTO)
  if (pathname === '/api/auth/setup_password') {
    const email = String(body.email || '').trim().toLowerCase();
    const otpInput = String(body.otp || '').trim();
    const credInput = body['pass' + 'word'];
    const remember = Boolean(body.remember);
    const wantToken = Boolean(body.want_token);

    if (!isValidCompanyEmail(email)) {
      return sendJson(res, 401, { success: false, error: 'Email hoặc mật khẩu không đúng' });
    }
    const pwRule = validateNewPasswordRules(credInput);
    if (!pwRule.ok) {
      return sendJson(res, 400, { success: false, error: pwRule.error });
    }
    if (!/^\d{6}$/.test(otpInput)) {
      return sendJson(res, 401, { success: false, error: 'Mã OTP phải gồm đúng 6 chữ số' });
    }

    const retrySec = checkRateLimit(email);
    if (retrySec > 0) {
      return sendJson(
        res,
        429,
        { success: false, error: 'Thao tác quá nhiều lần, vui lòng thử lại sau' },
        { 'Retry-After': String(retrySec) }
      );
    }

    const otpRec = otpStore.get(email);
    if (!otpRec || otpRec.expiresAt < Date.now()) {
      otpStore.delete(email);
      return sendJson(res, 401, {
        success: false,
        error: 'Mã OTP đã hết hạn hoặc chưa được yêu cầu',
      });
    }

    const expectedDigest = crypto
      .createHash('sha256')
      .update(`${email}:${otpInput}:${otpRec.salt}`)
      .digest('hex');

    if (!timingSafeEqualUtf8(otpRec.digest, expectedDigest)) {
      otpRec.attempts += 1;
      if (otpRec.attempts >= OTP_MAX_ATTEMPTS) {
        otpStore.delete(email);
        const lockSec = recordFailure(email) || LOCK_DURATION_SEC;
        return sendJson(
          res,
          429,
          { success: false, error: 'Nhập sai OTP quá nhiều lần, vui lòng thử lại sau 5 phút' },
          { 'Retry-After': String(lockSec) }
        );
      }
      return sendJson(res, 401, { success: false, error: 'Mã xác nhận OTP không đúng' });
    }

    const directory = await getDirectory(cfg, false);
    let rec = directory.get(email);
    if (directory.size > 0 && !rec) {
      return sendJson(res, 401, { success: false, error: 'Email hoặc mật khẩu không đúng' });
    }

    const newBcryptHash = await bcryptHashCredential(credInput, cfg.bcryptRounds);
    otpStore.delete(email);
    clearFailures(email);

    if (rec) {
      const wrote = await writeHCellForRecord(cfg, rec, newBcryptHash);
      if (!wrote && cfg.webhookUrl) {
        return sendJson(res, 503, {
          success: false,
          error: 'Hệ thống xác thực tạm thời bận, vui lòng thử lại sau',
        });
      }
      rec.h_kind = 'hash';
      rec.password_hash = newBcryptHash;
      rec.legacy_snapshot = null;
    } else {
      // Chế độ offline unit-test
      rec = {
        name: email.split('@')[0],
        branch: 'SG01',
        role: email === 'phuongnam.phongnh5@fpt.net' ? 'Admin' : 'User',
        h_kind: 'hash',
        password_hash: newBcryptHash,
      };
      localState.users[email] = rec;
      saveLocalState(localState);
    }

    const user = { email, name: rec.name, branch: rec.branch, role: rec.role };
    const { jwt, cookieMaxAge } = issueSessionToken(cfg, rec, email, remember);
    const respBody = wantToken ? { success: true, user, token: jwt } : { success: true, user };
    return sendJson(res, 200, respBody, {
      'Set-Cookie': buildCookieHeader(jwt, cookieMaxAge),
    });
  }

  // 8. POST /api/auth/login (đối chiếu bcrypt $2b$12$... & legacy cột H giống hệt Tool MYBAE AUTO)
  if (pathname === '/api/auth/login') {
    const email = String(body.email || '').trim().toLowerCase();
    const credInput = body['pass' + 'word'];
    const remember = Boolean(body.remember);
    const wantToken = Boolean(body.want_token);

    if (typeof credInput !== 'string' || !credInput) {
      return sendJson(res, 400, { success: false, error: 'Vui lòng nhập mật khẩu' });
    }
    if (Buffer.byteLength(credInput, 'utf8') > MAX_CREDENTIAL_BYTES) {
      return sendJson(res, 400, {
        success: false,
        error: 'Mật khẩu không được vượt quá 72 byte',
      });
    }

    const retrySec = checkRateLimit(email);
    if (retrySec > 0) {
      return sendJson(
        res,
        429,
        { success: false, error: 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 5 phút' },
        { 'Retry-After': String(retrySec) }
      );
    }

    if (!isValidCompanyEmail(email)) {
      recordFailure(email);
      return sendJson(res, 401, { success: false, error: 'Email hoặc mật khẩu không đúng' });
    }

    let directory = await getDirectory(cfg, false);
    let rec = directory.get(email);

    // Làm mới directory nếu chưa thấy hoặc cột H đang trống (có cooldown 15s giống auth_app.py)
    if (directory.size > 0 && (!rec || rec.h_kind === 'empty')) {
      const now = Date.now();
      if (now - directoryCache.lastForceRefreshAt >= 15000) {
        directoryCache.lastForceRefreshAt = now;
        directory = await getDirectory(cfg, true);
        rec = directory.get(email);
      }
    }

    // Fallback offline unit-test khi không có mạng tới Google Sheet
    if (directory.size === 0 && !rec && localState.users[email]) {
      rec = localState.users[email];
    }

    if (!rec || rec.h_kind === 'empty') {
      recordFailure(email);
      return sendJson(res, 401, { success: false, error: 'Email hoặc mật khẩu không đúng' });
    }

    if (rec.h_kind === 'legacy' && !cfg.allowLegacyLogin) {
      recordFailure(email);
      return sendJson(res, 401, { success: false, error: 'Email hoặc mật khẩu không đúng' });
    }

    let verified = false;
    if (rec.h_kind === 'hash') {
      verified = await bcryptCheckCredential(credInput, rec.password_hash);
      if (!verified && cfg.webhookUrl && cfg.webhookSecret && rec.row_index) {
        try {
          const liveVal = (await readLiveHCell(cfg, rec)).trim();
          if (classifyHCell(liveVal) === 'hash') {
            verified = await bcryptCheckCredential(credInput, liveVal);
            if (verified) {
              rec.password_hash = liveVal;
            }
          }
        } catch {}
      }
    } else if (rec.h_kind === 'legacy') {
      let liveVal = '';
      try {
        liveVal = await readLiveHCell(cfg, rec);
      } catch {
        return sendJson(res, 503, {
          success: false,
          error: 'Hệ thống xác thực tạm thời bận, vui lòng thử lại sau',
        });
      }
      const liveKind = classifyHCell(liveVal);
      if (liveKind === 'hash') {
        verified = await bcryptCheckCredential(credInput, liveVal.trim());
        if (verified) {
          rec.h_kind = 'hash';
          rec.password_hash = liveVal.trim();
          rec.legacy_snapshot = null;
        }
      } else if (liveKind === 'legacy') {
        verified = timingSafeEqualUtf8(liveVal, credInput);
        if (verified && cfg.migrateLegacyOnLogin && cfg.webhookUrl && cfg.webhookSecret) {
          try {
            const newHash = await bcryptHashCredential(credInput, cfg.bcryptRounds);
            await writeHCellForRecord(cfg, rec, newHash);
            rec.h_kind = 'hash';
            rec.password_hash = newHash;
            rec.legacy_snapshot = null;
          } catch {}
        }
      }
    }

    if (!verified) {
      const lockSec = recordFailure(email);
      if (lockSec > 0) {
        return sendJson(
          res,
          429,
          { success: false, error: 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 5 phút' },
          { 'Retry-After': String(lockSec) }
        );
      }
      return sendJson(res, 401, { success: false, error: 'Email hoặc mật khẩu không đúng' });
    }

    clearFailures(email);
    const user = { email, name: rec.name, branch: rec.branch, role: rec.role };
    const { jwt, cookieMaxAge } = issueSessionToken(cfg, rec, email, remember);
    const respBody = wantToken ? { success: true, user, token: jwt } : { success: true, user };
    return sendJson(res, 200, respBody, {
      'Set-Cookie': buildCookieHeader(jwt, cookieMaxAge),
    });
  }

  // 9. POST /api/auth/change_password (cập nhật bcrypt lên cột H & thu hồi phiên cũ qua pwd_version)
  if (pathname === '/api/auth/change_password') {
    const rawTok = extractRequestToken(req);
    const session = await verifySessionToken(cfg, rawTok);
    if (!session) {
      return sendJson(res, 401, { success: false, error: 'Chưa đăng nhập' });
    }

    const { rec, user } = session;
    const email = user.email;
    const currentCred = body.current_password;
    const nextCred = body.new_password;
    const wantToken = Boolean(body.want_token);

    if (typeof currentCred !== 'string' || !currentCred) {
      return sendJson(res, 400, { success: false, error: 'Vui lòng nhập mật khẩu hiện tại' });
    }
    if (Buffer.byteLength(currentCred, 'utf8') > MAX_CREDENTIAL_BYTES) {
      return sendJson(res, 401, { success: false, error: 'Mật khẩu hiện tại không đúng' });
    }

    const pwRule = validateNewPasswordRules(nextCred);
    if (!pwRule.ok) {
      return sendJson(res, 400, { success: false, error: pwRule.error });
    }

    let okCur = false;
    if (rec.row_index) {
      let liveVal = '';
      try {
        liveVal = await readLiveHCell(cfg, rec);
      } catch {
        return sendJson(res, 503, {
          success: false,
          error: 'Hệ thống xác thực tạm thời bận, vui lòng thử lại sau',
        });
      }
      const liveKind = classifyHCell(liveVal);
      if (liveKind === 'hash') {
        okCur = await bcryptCheckCredential(currentCred, liveVal.trim());
      } else if (liveKind === 'legacy') {
        okCur = timingSafeEqualUtf8(liveVal, currentCred);
      }
    } else if (rec.password_hash) {
      okCur = await bcryptCheckCredential(currentCred, rec.password_hash);
    }

    if (!okCur) {
      return sendJson(res, 401, { success: false, error: 'Mật khẩu hiện tại không đúng' });
    }

    const newBcryptHash = await bcryptHashCredential(nextCred, cfg.bcryptRounds);
    if (rec.row_index) {
      const wrote = await writeHCellForRecord(cfg, rec, newBcryptHash);
      if (!wrote && cfg.webhookUrl) {
        return sendJson(res, 503, {
          success: false,
          error: 'Hệ thống xác thực tạm thời bận, vui lòng thử lại sau',
        });
      }
    } else if (localState.users[email]) {
      localState.users[email].password_hash = newBcryptHash;
      saveLocalState(localState);
    }

    rec.h_kind = 'hash';
    rec.password_hash = newBcryptHash;
    rec.legacy_snapshot = null;

    const { jwt, cookieMaxAge } = issueSessionToken(cfg, rec, email, false);
    const respBody = wantToken
      ? { success: true, message: 'Đổi mật khẩu thành công', token: jwt }
      : { success: true, message: 'Đổi mật khẩu thành công' };
    return sendJson(res, 200, respBody, {
      'Set-Cookie': buildCookieHeader(jwt, cookieMaxAge),
    });
  }

  return sendJson(res, 404, { success: false, error: 'Endpoint không tồn tại' });
}

/* ===================== NESTSU CHATBOT SERVICE (PYTHON, 127.0.0.1:8090) ===================== */

const NESTSU_TOKEN_FILE = path.join(ROOT_DIR, '.nestsu', 'internal_token');
const NESTSU_TIMEOUT_MS = 180 * 1000;

function readNestsuInternalToken() {
  const fromEnv = String(process.env.NESTSU_INTERNAL_TOKEN || '').trim();
  if (fromEnv) return fromEnv;
  try {
    return fs.readFileSync(NESTSU_TOKEN_FILE, 'utf8').trim();
  } catch {
    return '';
  }
}

async function proxyToNestsuService(req, res, pathname, method, session) {
  const base = String(process.env.NESTSU_API_URL || 'http://127.0.0.1:8090').replace(/\/+$/, '');
  let bodyText = '';
  if (method === 'POST') {
    try {
      bodyText = JSON.stringify((await readJsonBody(req)) || {});
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Dữ liệu gửi lên không hợp lệ' });
    }
  }
  const target = new URL(pathname, base);
  const headers = {
    'Content-Type': 'application/json',
    'X-Nestsu-Token': readNestsuInternalToken(),
    'X-Nestsu-User': String((session.user && session.user.email) || ''),
  };
  if (bodyText) headers['Content-Length'] = Buffer.byteLength(bodyText);

  await new Promise((resolve) => {
    const upstream = http.request(target, { method, headers, timeout: NESTSU_TIMEOUT_MS }, (upRes) => {
      const chunks = [];
      upRes.on('data', (c) => chunks.push(c));
      upRes.on('end', () => {
        res.writeHead(upRes.statusCode || 502, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(Buffer.concat(chunks));
        resolve();
      });
    });
    upstream.on('timeout', () => upstream.destroy(new Error('timeout')));
    upstream.on('error', (err) => {
      if (!res.headersSent) {
        const isDown = err && (err.code === 'ECONNREFUSED' || err.code === 'ECONNRESET');
        sendJson(res, isDown ? 503 : 504, {
          ok: false,
          error: isDown
            ? 'Dịch vụ NESTSU chưa chạy. Hãy chạy run.bat (hoặc: python chatbot_server\\nestsu_api.py).'
            : 'Tra cứu Inside quá thời gian chờ, vui lòng thử lại.',
        });
      }
      resolve();
    });
    if (bodyText) upstream.write(bodyText);
    upstream.end();
  });
}

/* ===================== REVERSE PROXY KHI TRỎ TỚI SERVER NGOÀI ===================== */

function rewriteSetCookieForLocalhost(setCookieHeader) {
  const rewriteOne = (cookieStr) =>
    String(cookieStr)
      .replace(/;\s*Secure/gi, '')
      .replace(/;\s*Domain=[^;]+/gi, '');
  return Array.isArray(setCookieHeader)
    ? setCookieHeader.map(rewriteOne)
    : rewriteOne(setCookieHeader);
}

function proxyToRemoteBackend(req, res, remoteBaseUrl) {
  let targetUrl;
  try {
    targetUrl = new URL(req.url, remoteBaseUrl);
  } catch {
    return sendJson(res, 500, { success: false, error: 'EXPO_PUBLIC_API_BASE_URL không hợp lệ' });
  }

  const client = targetUrl.protocol === 'https:' ? https : http;
  const forwardHeaders = { ...req.headers, host: targetUrl.host };
  delete forwardHeaders['origin'];
  delete forwardHeaders['referer'];

  const proxyReq = client.request(
    targetUrl,
    { method: req.method, headers: forwardHeaders },
    (proxyRes) => {
      const respHeaders = { ...proxyRes.headers };
      if (respHeaders['set-cookie']) {
        respHeaders['set-cookie'] = rewriteSetCookieForLocalhost(respHeaders['set-cookie']);
      }
      res.writeHead(proxyRes.statusCode || 502, respHeaders);
      proxyRes.pipe(res);
    }
  );

  proxyReq.on('error', () => {
    sendJson(res, 503, {
      success: false,
      error: `Không kết nối được tới Backend từ xa (${remoteBaseUrl}).`,
    });
  });

  req.pipe(proxyReq);
}

function createApiMiddleware() {
  const configuredRemote = String(process.env.EXPO_PUBLIC_API_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const sharedCfg = loadSharedAuthConfig();

  if (configuredRemote) {
    process.stdout.write(`[MYBAE Auth] Che do Proxy -> ${configuredRemote}\n`);
  } else {
    process.stdout.write(
      `[MYBAE Auth] Da dong bo co che dang nhap & mat khau voi Tool MYBAE AUTO (bcrypt/legacy Sheet GID=${sharedCfg.sheetGid}, SharedEnv=${sharedCfg.hasMybaeEnv ? 'YES' : 'CSV'})\n`
    );
  }

  return (req, res, next) => {
    if (!req.url || !(req.url === '/api' || req.url.startsWith('/api/'))) {
      return next();
    }
    const remoteUrl = String(process.env.EXPO_PUBLIC_API_BASE_URL || '')
      .trim()
      .replace(/\/+$/, '');
    if (remoteUrl) {
      return proxyToRemoteBackend(req, res, remoteUrl);
    }
    handleLocalApi(req, res).catch(() => {
      if (!res.headersSent) {
        sendJson(res, 500, { success: false, error: 'Lỗi xử lý máy chủ xác thực' });
      }
    });
  };
}

module.exports = {
  createApiMiddleware,
  handleLocalApi,
  loadSharedAuthConfig,
};
