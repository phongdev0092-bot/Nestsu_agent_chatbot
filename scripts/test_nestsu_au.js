#!/usr/bin/env node
/**
 * scripts/test_nestsu_au.js — Kiểm thử tự động cho luồng Chatbot NestSu
 * Tra cứu Quản lý AU / KTV & Tuyến đường (Code.gs + nestsuChatService.ts).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

let gasCalls = [];
let platformCalls = [];
let gasHandler = async () => ({ ok: false, msg: 'not mocked' });

const mockModules = {
  'react-native': { get Platform() { return { OS: 'web' }; } },
  './sheetAuthService': {
    async callAppsScriptJsonApi(payload) {
      gasCalls.push(payload);
      return gasHandler(payload);
    },
  },
  './platformAuthService': {
    async platformRequest(url, opts) {
      platformCalls.push({ url, opts });
      return { ok: false, status: 503, data: null };
    },
  },
};

const tsCache = new Map();
function loadTsModule(relPath) {
  const fullPath = path.resolve(ROOT, relPath);
  if (tsCache.has(fullPath)) return tsCache.get(fullPath).exports;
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
  mod._compile(transpiled.outputText, fullPath);
  return mod.exports;
}

// Intercept require inside transpiled TS module
const origResolve = Module._resolveFilename;
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (parent && parent.filename && parent.filename.startsWith(ROOT)) {
    if (Object.prototype.hasOwnProperty.call(mockModules, request)) {
      return mockModules[request];
    }
    if (request.startsWith('.')) {
      const base = path.resolve(path.dirname(parent.filename), request);
      if (fs.existsSync(`${base}.ts`) && !fs.existsSync(`${base}.js`)) {
        return loadTsModule(path.relative(ROOT, `${base}.ts`));
      }
    }
  }
  return origLoad.call(this, request, parent, isMain);
};
void origResolve;

const FORBIDDEN_PATTERNS = [
  /\*\*/,
  /inside\.fpt\.net/i,
  /\bpc inside\b/i,
  /\binside\b/i,
  /quản lý kế toán/i,
  /google sheet/i,
  /\bcode\.gs\b/i,
  /\bselenium\b/i,
  /\bchrome\b/i,
  /data retrieval tool/i,
  /\bgid\s*=/i,
];

function collectReplyText(reply) {
  const parts = [];
  if (!reply || typeof reply !== 'object') return '';
  for (const k of ['tag', 'text', 'followUpText', 'suggestedPlaceholder']) {
    if (typeof reply[k] === 'string') parts.push(reply[k]);
  }
  if (reply.card) {
    if (reply.card.title) parts.push(reply.card.title);
    if (reply.card.subtitle) parts.push(reply.card.subtitle);
    if (Array.isArray(reply.card.sectionTitles)) {
      parts.push(...reply.card.sectionTitles.filter(Boolean));
    }
    for (const sec of reply.card.sections || []) {
      for (const f of sec || []) {
        if (f.label) parts.push(f.label);
        if (f.value) parts.push(f.value);
      }
    }
  }
  for (const a of reply.actions || []) {
    if (a.label) parts.push(a.label);
    if (a.desc) parts.push(a.desc);
  }
  return parts.join('\n');
}

function assertCleanUi(reply, label = '') {
  const blob = collectReplyText(reply);
  for (const re of FORBIDDEN_PATTERNS) {
    assert.equal(re.test(blob), false, `${label}: phát hiện chuỗi cấm ${re} trong:\n${blob}`);
  }
}

function makeMockSheet(gid, rows, stats) {
  const getLastRow = () => rows.length;
  const getLastColumn = () => rows.reduce((m, r) => Math.max(m, r.length), 0);
  const slice = (r1, c1, nr, nc) => {
    const out = [];
    for (let i = 0; i < nr; i++) {
      const src = rows[r1 - 1 + i] || [];
      const row = [];
      for (let j = 0; j < nc; j++) {
        const v = src[c1 - 1 + j];
        row.push(v === undefined || v === null ? '' : v);
      }
      out.push(row);
    }
    return out;
  };
  return {
    getSheetId: () => gid,
    getLastRow,
    getLastColumn,
    getRange: (r1, c1, nr, nc) => ({
      getValues: () => {
        if (stats && nr > 10) stats.bulkReads++;
        return slice(r1, c1, nr, nc);
      },
      getDisplayValues: () => {
        if (stats && nr > 10) stats.bulkReads++;
        return slice(r1, c1, nr, nc).map((r) => r.map((v) => String(v)));
      },
      createTextFinder: (pattern) => {
        let useRegex = false;
        let matchCase = true;
        const finder = {
          useRegularExpression(b) { useRegex = !!b; return finder; },
          matchCase(b) { matchCase = !!b; return finder; },
          matchEntireCell() { return finder; },
          findAll() {
            const hits = [];
            const re = useRegex ? new RegExp(pattern, matchCase ? '' : 'i') : null;
            for (let i = 0; i < nr; i++) {
              const rowArr = rows[r1 - 1 + i] || [];
              const cell = String(rowArr[c1 - 1] ?? '');
              const ok = useRegex
                ? re.test(cell)
                : (matchCase ? cell.includes(pattern) : cell.toLowerCase().includes(String(pattern).toLowerCase()));
              if (ok) hits.push({ getRow: () => r1 + i, getColumn: () => c1 });
            }
            return hits;
          },
        };
        return finder;
      },
    }),
  };
}

function makeGasHarness(auRows, empRows, sessionMap) {
  const cacheStore = new Map();
  const stats = { bulkReads: 0, cachePuts: 0 };
  const auSheet = makeMockSheet(1939803573, auRows, stats);
  const empSheet = makeMockSheet(32204814, empRows, null);

  const scriptCache = {
    get: (k) => (cacheStore.has(k) ? cacheStore.get(k) : null),
    put: (k, v) => { stats.cachePuts++; cacheStore.set(k, String(v)); },
    putAll: (obj) => {
      for (const [k, v] of Object.entries(obj || {})) {
        stats.cachePuts++;
        cacheStore.set(k, String(v));
      }
    },
    remove: (k) => cacheStore.delete(k),
  };

  const code = fs.readFileSync(path.resolve(ROOT, 'backend/Code.gs'), 'utf8');
  new vm.Script(code, { filename: 'Code.gs' });
  const ctx = vm.createContext({
    console,
    CacheService: { getScriptCache: () => scriptCache },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    Utilities: { newBlob: (s) => ({ getBytes: () => Buffer.from(String(s), 'utf8') }) },
    SpreadsheetApp: {
      openById: () => ({ getSheets: () => [empSheet, auSheet] }),
    },
    Session: { getScriptTimeZone: () => 'Asia/Ho_Chi_Minh' },
  });

  const exportsObj = vm.runInContext(
    `${code}
     requireSession_ = function(token, emailHint) {
       const k = String(emailHint || token || '').toLowerCase();
       return __sessions[k] || null;
     };
     fmtNowVn_ = function() { return '16/12/2026 17:35:00'; };
     ;({ apiNestsuAuByShd, apiNestsuAuSummary, apiNestsuAuStreets, auCleanKtv_, auNormStreet_ });`,
    Object.assign(ctx, { __sessions: sessionMap })
  );

  return { api: exportsObj, cacheStore, stats };
}

function padRow(len, map) {
  const r = Array(len).fill('');
  for (const [col1, val] of Object.entries(map)) r[Number(col1) - 1] = val;
  return r;
}

(async () => {
  let passed = 0;
  async function test(name, fn) {
    gasCalls = [];
    platformCalls = [];
    gasHandler = async () => ({ ok: false, msg: 'not mocked' });
    await fn();
    passed++;
    console.log(`[PASS] ${name}`);
  }

  // Build fixture rows matching actual GID 1939803573 (21 cols) & GID 32204814 (31 cols)
  const auHeader = padRow(21, {
    1: 'STT', 2: 'Số hợp đồng', 3: 'Vùng', 4: 'Đối tác', 5: 'Block',
    8: 'KTV Chính', 9: 'KTV Kiêm nhiệm', 15: 'Phường/Xã', 16: 'Tên đường',
    17: 'Loại dịch vụ', 18: 'Tình trạng HĐ', 20: 'Tập điểm',
  });
  const empHeader = padRow(31, {
    4: 'Block', 5: 'Họ Tên NV', 6: 'Mã NV', 7: 'Inside Account',
    11: 'Email', 13: 'Tình trạng Tài khoản', 15: 'Chức danh',
    24: 'Mã NV Đội trưởng', 25: 'Họ tên Đội trưởng', 30: 'Roles',
  });

  const empRows = [
    empHeader,
    padRow(31, { 4: 'B1', 5: 'Nguyễn Văn An', 6: 'NV001', 7: 'sg01.an', 11: 'an@fpt.net', 15: 'KTV', 24: 'NV010', 25: 'Trần Đội Trưởng', 30: 'User' }),
    padRow(31, { 4: 'B1', 5: 'Lê Văn Bình', 6: 'NV002', 7: 'sg01.binh', 11: 'binh@fpt.net', 15: 'KTV', 24: 'NV010', 25: 'Trần Đội Trưởng', 30: 'User' }),
    padRow(31, { 4: 'B2', 5: 'Phạm Văn An', 6: 'NV003', 7: 'sg01.an2', 11: 'an2@fpt.net', 15: 'KTV', 24: 'NV020', 25: 'Đội Trưởng Khác', 30: 'User' }),
    padRow(31, { 4: 'B1', 5: 'Trần Đội Trưởng', 6: 'NV010', 7: 'sg01.lead1', 11: 'lead1@fpt.net', 15: 'Đội trưởng Triển khai bảo trì', 30: 'User' }),
    padRow(31, { 4: 'B1', 5: 'Võ Quản Lý', 6: 'NV099', 7: 'sg01.admin', 11: 'admin@fpt.net', 15: 'Admin', 30: 'Admin' }),
    padRow(31, { 4: 'B1', 5: 'Hoàng Chưa Gắn', 6: 'NV004', 7: '', 11: 'noid@fpt.net', 15: 'KTV', 24: 'NV010', 25: 'Trần Đội Trưởng', 30: 'User' }),
    padRow(31, { 4: 'B1', 5: 'Đỗ Không AU', 6: 'NV005', 7: 'sg01.zero', 11: 'zero@fpt.net', 15: 'KTV', 24: 'NV010', 25: 'Trần Đội Trưởng', 30: 'User' }),
  ];

  const auRows = [auHeader];
  let stt = 1;
  // 11 KH trên Lê Văn Việt cho sg01.an (> 10 -> major)
  for (let i = 1; i <= 11; i++) {
    auRows.push(padRow(21, {
      1: stt++, 2: `SGAFN${String(1000 + i)}`, 5: 'B1', 8: 'sg01.an',
      9: i === 1 ? 'sg01.binh' : (i === 2 ? 'N/A' : (i === 3 ? 'sg01.an' : '')),
      15: 'Tăng Nhơn Phú A', 16: 'Lê Văn Việt', 17: 'Internet', 18: i === 11 ? 'Tạm ngưng' : 'Active', 20: 'TP01',
    }));
  }
  // 1 dòng trùng SHD SGAFN1001 cho sg01.an (không được cộng thêm!)
  auRows.push(padRow(21, {
    1: stt++, 2: 'SGAFN1001', 5: 'B1', 8: 'sg01.an', 9: '-', 16: 'Lê Văn Việt', 18: 'Tạm ngưng',
  }));
  // Đúng 10 KH trên "Đường 10" (trộn hoa/thường & khoảng trắng -> gộp thành 1, == 10 -> small!)
  for (let i = 1; i <= 10; i++) {
    auRows.push(padRow(21, {
      1: stt++, 2: `SGBCD${String(2000 + i)}`, 5: 'B1', 8: 'sg01.an',
      16: i % 2 === 0 ? 'Đường  10' : 'đường 10', 18: 'Active',
    }));
  }
  // 2 KH trống tên đường cho sg01.an (1 ô rỗng, 1 ô '-')
  auRows.push(padRow(21, { 1: stt++, 2: 'SGBLK3001', 5: 'B1', 8: 'sg01.an', 16: '', 18: 'Active' }));
  auRows.push(padRow(21, { 1: stt++, 2: 'SGBLK3002', 5: 'B1', 8: 'sg01.an', 16: '-', 18: 'Active' }));
  // 1 HĐ có khoảng trắng 2 đầu cho sg01.binh
  auRows.push(padRow(21, { 1: stt++, 2: ' SGBIN4001 ', 5: 'B1', 8: 'sg01.binh', 9: 'Chưa phân công', 16: 'Man Thiện', 18: 'Active' }));
  // 1 HĐ không bắt đầu bằng SG
  auRows.push(padRow(21, { 1: stt++, 2: 'AB1234567', 5: 'B2', 8: 'sg01.an2', 16: 'Nguyễn Xiển', 18: 'Active' }));
  // 1 HĐ chưa phân công KTV Chính
  auRows.push(padRow(21, { 1: stt++, 2: 'SGNEW5001', 5: 'B2', 8: '0', 9: '', 16: 'Lã Xuân Oai', 18: 'Active' }));

  const sessions = {
    'an@fpt.net': { email: 'an@fpt.net', role: 'User', emp: { profile: { name: 'Nguyễn Văn An', code: 'NV001', inside: 'sg01.an', title: 'KTV', block: 'B1' } } },
    'binh@fpt.net': { email: 'binh@fpt.net', role: 'User', emp: { profile: { name: 'Lê Văn Bình', code: 'NV002', inside: 'sg01.binh', title: 'KTV', block: 'B1' } } },
    'lead1@fpt.net': { email: 'lead1@fpt.net', role: 'User', emp: { profile: { name: 'Trần Đội Trưởng', code: 'NV010', inside: 'sg01.lead1', title: 'Đội trưởng Triển khai bảo trì', block: 'B1' } } },
    'admin@fpt.net': { email: 'admin@fpt.net', role: 'Admin', emp: { profile: { name: 'Võ Quản Lý', code: 'NV099', inside: 'sg01.admin', title: 'Admin', block: 'B1' } } },
    'noid@fpt.net': { email: 'noid@fpt.net', role: 'User', emp: { profile: { name: 'Hoàng Chưa Gắn', code: 'NV004', inside: '', title: 'KTV', block: 'B1' } } },
    'zero@fpt.net': { email: 'zero@fpt.net', role: 'User', emp: { profile: { name: 'Đỗ Không AU', code: 'NV005', inside: 'sg01.zero', title: 'KTV', block: 'B1' } } },
  };

  await test('Code.gs apiNestsuAuByShd: exact, kiêm nhiệm, placeholder, trùng SHD, khoảng trắng & non-SG', () => {
    const { api } = makeGasHarness(auRows, empRows, sessions);

    // SHD trùng 2 dòng, dòng 1 có kiêm nhiệm sg01.binh, dòng 2 placeholder '-'
    const r1 = api.apiNestsuAuByShd('', 'sgafn1001', 'an@fpt.net');
    assert.equal(r1.ok, true);
    assert.equal(r1.status, 'FOUND');
    assert.equal(r1.matchCount, 2);
    assert.equal(r1.matches[0].ktvMain.label, 'Nguyễn Văn An (sg01.an)');
    assert.equal(r1.matches[0].ktvSub.label, 'Lê Văn Bình (sg01.binh)');
    assert.equal(r1.matches[1].ktvSub, null);

    // SHD có placeholder 'N/A' ở cột I -> null
    const r2 = api.apiNestsuAuByShd('', 'SGAFN1002', 'an@fpt.net');
    assert.equal(r2.matches[0].ktvSub, null);

    // SHD có khoảng trắng 2 đầu trong Sheet & placeholder 'Chưa phân công'
    const r3 = api.apiNestsuAuByShd('', 'SGBIN4001', 'an@fpt.net');
    assert.equal(r3.status, 'FOUND');
    assert.equal(r3.matches[0].ktvMain.account, 'sg01.binh');
    assert.equal(r3.matches[0].ktvSub, null);

    // SHD không bắt đầu SG
    const r4 = api.apiNestsuAuByShd('', 'ab1234567', 'an@fpt.net');
    assert.equal(r4.status, 'FOUND');
    assert.equal(r4.matches[0].ktvMain.account, 'sg01.an2');

    // SHD có cột H = '0' (placeholder) -> ktvMain null
    const r5 = api.apiNestsuAuByShd('', 'SGNEW5001', 'an@fpt.net');
    assert.equal(r5.status, 'FOUND');
    assert.equal(r5.matches[0].ktvMain, null);

    // Không tồn tại & không hợp lệ
    assert.equal(api.apiNestsuAuByShd('', 'SGNOTFOUND', 'an@fpt.net').status, 'NO_DATA');
    assert.equal(api.apiNestsuAuByShd('', '@@', 'an@fpt.net').status, 'INVALID');
  });

  await test('Code.gs apiNestsuAuSummary: dedup AU, tách kiêm nhiệm, batch-warm cache & cooldown refresh', () => {
    const { api, stats } = makeGasHarness(auRows, empRows, sessions);

    // sg01.an: 11 + 10 + 2 = 23 unique SHD (1 dup SGAFN1001, 22 Active + 1 Tạm ngưng)
    // SGAFN1003 có sg01.an ở cả H và I -> không tính vào totalSub!
    const rAn = api.apiNestsuAuSummary('', '', false, 'an@fpt.net');
    assert.equal(rAn.ok, true);
    assert.equal(rAn.status, 'FOUND');
    assert.equal(rAn.totalMain, 23);
    assert.equal(rAn.activeMain, 22);
    assert.equal(rAn.suspendedMain, 1);
    assert.equal(rAn.duplicateMain, 1);
    assert.equal(rAn.totalSub, 0);
    assert.equal(rAn.totalStreets, 3);
    assert.equal(rAn.majorStreetCount, 1);
    assert.equal(rAn.smallStreetCount, 2);
    assert.equal(rAn.fromCache, false);
    const readsAfterFirst = stats.bulkReads;
    assert.ok(readsAfterFirst > 0);

    // sg01.binh: 1 chính (SGBIN4001) + 1 kiêm nhiệm (SGAFN1001) -> PHẢI hit cache!
    const rBinh = api.apiNestsuAuSummary('', '', false, 'binh@fpt.net');
    assert.equal(rBinh.fromCache, true);
    assert.equal(stats.bulkReads, readsAfterFirst);
    assert.equal(rBinh.totalMain, 1);
    assert.equal(rBinh.totalSub, 1);

    // sg01.zero: 0 AU -> cũng hit cache qua AU_KEYS_V1!
    const rZero = api.apiNestsuAuSummary('', '', false, 'zero@fpt.net');
    assert.equal(rZero.fromCache, true);
    assert.equal(stats.bulkReads, readsAfterFirst);
    assert.equal(rZero.totalMain, 0);
    assert.equal(rZero.totalSub, 0);

    // Chưa có Inside Account -> NO_IDENTITY
    assert.equal(api.apiNestsuAuSummary('', '', false, 'noid@fpt.net').status, 'NO_IDENTITY');

    // forceRefresh lần 1 -> quét lại; lần 2 trong cooldown -> fromCache + refreshCooldown
    const rRef1 = api.apiNestsuAuSummary('', '', true, 'an@fpt.net');
    assert.equal(rRef1.fromCache, false);
    assert.equal(rRef1.refreshCooldown, false);
    const readsAfterRef = stats.bulkReads;
    assert.ok(readsAfterRef > readsAfterFirst);

    const rRef2 = api.apiNestsuAuSummary('', '', true, 'an@fpt.net');
    assert.equal(rRef2.fromCache, true);
    assert.equal(rRef2.refreshCooldown, true);
    assert.equal(stats.bulkReads, readsAfterRef);
  });

  await test('Code.gs RBAC (User / Đội trưởng / Admin) & AMBIGUOUS', () => {
    const { api } = makeGasHarness(auRows, empRows, sessions);

    // User hỏi chính mình -> OK; hỏi người khác -> FORBIDDEN
    assert.equal(api.apiNestsuAuSummary('', 'sg01.an', false, 'an@fpt.net').status, 'FOUND');
    assert.equal(api.apiNestsuAuSummary('', 'sg01.binh', false, 'an@fpt.net').status, 'FORBIDDEN');

    // Đội trưởng NV010 hỏi sg01.an (cùng đội) -> FOUND; hỏi sg01.an2 (đội khác) -> FORBIDDEN
    const rLeadOk = api.apiNestsuAuSummary('', 'sg01.an', false, 'lead1@fpt.net');
    assert.equal(rLeadOk.status, 'FOUND');
    assert.equal(rLeadOk.ktv.account, 'sg01.an');
    assert.equal(api.apiNestsuAuSummary('', 'sg01.an2', false, 'lead1@fpt.net').status, 'FORBIDDEN');

    // Đội trưởng gõ "An" -> chỉ lọc trong đội nên khớp duy nhất Nguyễn Văn An!
    const rLeadAn = api.apiNestsuAuSummary('', 'An', false, 'lead1@fpt.net');
    assert.equal(rLeadAn.status, 'FOUND');
    assert.equal(rLeadAn.ktv.account, 'sg01.an');

    // Admin gõ "An" -> AMBIGUOUS (2 người)
    const rAdmAmb = api.apiNestsuAuSummary('', 'An', false, 'admin@fpt.net');
    assert.equal(rAdmAmb.status, 'AMBIGUOUS');
    assert.equal(rAdmAmb.candidates.length, 2);

    // Admin hỏi đội khác -> FOUND; hỏi tài khoản không có -> NO_DATA
    assert.equal(api.apiNestsuAuSummary('', 'sg01.an2', false, 'admin@fpt.net').status, 'FOUND');
    assert.equal(api.apiNestsuAuSummary('', 'sg01.khongco', false, 'admin@fpt.net').status, 'NO_DATA');
  });

  await test('Code.gs apiNestsuAuStreets: ranh giới > 10 vs == 10, gộp khoảng trắng, tuyến trống & tìm 1 đường', () => {
    const { api } = makeGasHarness(auRows, empRows, sessions);

    const rCompact = api.apiNestsuAuStreets('', '', false, '', false, 'an@fpt.net');
    assert.equal(rCompact.status, 'FOUND');
    assert.equal(rCompact.mode, 'list');
    assert.equal(rCompact.major.length, 1);
    assert.equal(rCompact.major[0].street, 'Lê Văn Việt');
    assert.equal(rCompact.major[0].count, 11);
    assert.equal(rCompact.smallSummary.streetCount, 2); // Đường 10 (10 KH) + trống (2 KH)
    assert.equal(rCompact.smallSummary.customerCount, 12);
    assert.equal(rCompact.small.length, 0);

    const rAll = api.apiNestsuAuStreets('', '', true, '', false, 'an@fpt.net');
    assert.equal(rAll.small.length, 2);
    assert.equal(rAll.small[0].count, 10);
    assert.equal(rAll.small[1].street, 'Chưa cập nhật tuyến đường');
    assert.equal(rAll.small[1].count, 2);
    assert.equal(rAll.small[1].isBlank, true);

    // Tìm theo tên đường (có tiền tố "đường")
    const rSearch = api.apiNestsuAuStreets('', '', false, 'đường Lê Văn Việt', false, 'an@fpt.net');
    assert.equal(rSearch.mode, 'search');
    assert.equal(rSearch.matched.length, 1);
    assert.equal(rSearch.matchedTotal, 11);

    const rMiss = api.apiNestsuAuStreets('', '', false, 'Võ Văn Ngân', false, 'an@fpt.net');
    assert.equal(rMiss.matched.length, 0);
  });

  const svc = loadTsModule('src/services/nestsuChatService.ts');
  const userProfile = { email: 'an@fpt.net', name: 'Nguyễn Văn An', code: 'NV001', inside: 'sg01.an', role: 'User', title: 'KTV' };
  const adminProfile = { email: 'admin@fpt.net', name: 'Võ Quản Lý', code: 'NV099', inside: 'sg01.admin', role: 'Admin', title: 'Admin' };

  await test('nestsuChatService: detectAuIntent, async labels & menu', () => {
    assert.deepEqual(svc.detectAuIntent('ai quản lý SGAFN1001'), { kind: 'shd', shd: 'SGAFN1001' });
    assert.deepEqual(svc.detectAuIntent('HĐ sgafn1001 của ai?'), { kind: 'shd', shd: 'SGAFN1001' });
    assert.deepEqual(svc.detectAuIntent('tôi đang quản lý bao nhiêu'), { kind: 'summary' });
    assert.deepEqual(svc.detectAuIntent('tổng au của sg01.binh'), { kind: 'summary', target: 'sg01.binh' });
    assert.deepEqual(svc.detectAuIntent('tuyến đường'), { kind: 'streets' });
    assert.deepEqual(svc.detectAuIntent('tuyến đường quản lý của tôi'), { kind: 'streets' });
    assert.deepEqual(svc.detectAuIntent('đường Lê Văn Việt có bao nhiêu KH'), { kind: 'streets', streetQuery: 'Lê Văn Việt' });
    assert.deepEqual(svc.detectAuIntent('tuyến đường Lê Văn Việt có mấy kh?'), { kind: 'streets', streetQuery: 'Lê Văn Việt' });
    assert.deepEqual(svc.detectAuIntent('tuyến đường của ktv sg01.binh'), { kind: 'streets', target: 'sg01.binh' });
    assert.deepEqual(svc.detectAuIntent('xem chi tiết tuyến nhỏ'), { kind: 'streets', includeSmall: true });
    assert.deepEqual(svc.detectAuIntent('quản lý au'), { kind: 'menu' });

    // Không cướp intent khác
    assert.equal(svc.detectAuIntent('gói cước'), null);
    assert.equal(svc.detectAuIntent('xem kpi tháng 11'), null);
    assert.equal(svc.detectAuIntent('bypass đi đường dây âm tường'), null);
    assert.equal(svc.detectAuIntent('xin chào'), null);

    assert.equal(svc.isNestsuAsyncAction('au:run:summary'), true);
    assert.equal(svc.isNestsuAsyncAction('au:run:streets_all:sg01.an'), true);
    assert.ok(svc.getNestsuActionPendingLabel('au:run:shd:SGAFN1001').includes('SGAFN1001'));
    assert.ok(svc.getNestsuActionPendingLabel('au:run:summary').includes('AU'));
    assert.ok(svc.getNestsuActionPendingLabel('au:run:streets').includes('tuyến đường'));

    const tcMenu = svc.resolveNestsuMenuAction('menu:tracuu', userProfile);
    assert.ok(tcMenu.actions.some((a) => a.actionKey === 'tracuu:au'));
    const auMenuUser = svc.resolveNestsuMenuAction('tracuu:au', userProfile);
    assertCleanUi(auMenuUser, 'auMenuUser');
    assert.equal(auMenuUser.actions.some((a) => a.actionKey === 'au:ask_staff:summary'), false);
    const auMenuAdmin = svc.resolveNestsuMenuAction('tracuu:au', adminProfile);
    assert.equal(auMenuAdmin.actions.some((a) => a.actionKey === 'au:ask_staff:summary'), true);
  });

  await test('nestsuChatService: gõ SHD song song gắn KTV, fallback 24/7 khi PC tắt & pending au_shd', async () => {
    const auFound = {
      ok: true, status: 'FOUND', shd: 'SGAFN1001', matchCount: 1, updatedAt: '16/12/2026 17:35:00',
      matches: [{
        shd: 'SGAFN1001',
        ktvMain: { account: 'sg01.an', name: 'Nguyễn Văn An', label: 'Nguyễn Văn An (sg01.an)' },
        ktvSub: { account: 'sg01.binh', name: 'Lê Văn Bình', label: 'Lê Văn Bình (sg01.binh)' },
        street: 'Lê Văn Việt', ward: 'Tăng Nhơn Phú A', block: 'B1', status: 'Active',
      }],
    };

    // 1. Khi PC offline -> vẫn trả thẻ KTV quản lý 24/7!
    gasHandler = async (p) => {
      if (p.action === 'nestsuAuByShd') return auFound;
      if (p.action === 'nestsuEnqueue') return { ok: false, workerOffline: true };
      return { ok: false };
    };
    const rOff = await svc.requestNestsuReply('SGAFN1001', { profile: userProfile, history: [] });
    assertCleanUi(rOff, 'bareShdOfflineFallback');
    assert.equal(Boolean(rOff.isError), false);
    assert.equal(rOff.tag, 'NestSu • Quản lý AU');
    assert.ok(collectReplyText(rOff).includes('Nguyễn Văn An (sg01.an)'));
    assert.ok(collectReplyText(rOff).includes('Lê Văn Bình (sg01.binh)'));
    assert.ok(rOff.followUpText.includes('tạm chưa sẵn sàng'));

    // 2. Khi ở pendingIntent au_shd -> chỉ gọi nestsuAuByShd, không đụng queue!
    gasCalls = [];
    gasHandler = async (p) => {
      assert.equal(p.action, 'nestsuAuByShd');
      return auFound;
    };
    const rDirect = await svc.requestNestsuReply('SGAFN1001', {
      profile: userProfile, history: [], pendingIntent: { type: 'au_shd' },
    });
    assertCleanUi(rDirect, 'directAuShd');
    assert.equal(gasCalls.length, 1);
    assert.equal(rDirect.pendingIntent.type, 'au_shd_followup');

    // 3. mergeAuIntoShdReply gắn section vào Thông Tin HĐ
    const fakeShd = {
      tag: 'NestSu • Thông Tin HĐ',
      text: 'Kết quả tra cứu hợp đồng SGAFN1001',
      card: { title: 'Hợp đồng SGAFN1001', sections: [[{ label: 'Số HĐ', value: 'SGAFN1001' }]] },
      followUpText: 'Kiểm tra cước?',
      pendingIntent: { type: 'shd_followup', shd: 'SGAFN1001' },
    };
    const merged = svc.mergeAuIntoShdReply(fakeShd, auFound, 'SGAFN1001');
    assertCleanUi(merged, 'mergedShd');
    assert.equal(merged.card.sections.length, 2);
    assert.equal(merged.card.sectionTitles[1], 'Phân công quản lý AU');
    assert.ok(collectReplyText(merged).includes('KTV kiêm nhiệm'));
  });

  await test('nestsuChatService: luồng follow-up tổng AU -> tuyến đường -> tuyến nhỏ & sạch UI', async () => {
    const sumReply = svc.buildAuSummaryReply({
      ok: true, status: 'FOUND', access: 'admin',
      ktv: { account: 'sg01.an', name: 'Nguyễn Văn An', label: 'Nguyễn Văn An (sg01.an)', block: 'B1', isSelf: false },
      totalMain: 23, activeMain: 22, suspendedMain: 1, otherMain: 0, duplicateMain: 1, totalSub: 2,
      threshold: 10, totalStreets: 3, majorStreetCount: 1, majorCustomerCount: 11, smallStreetCount: 2, smallCustomerCount: 12,
      updatedAt: '16/12/2026 17:35:00', fromCache: true,
    });
    assertCleanUi(sumReply, 'sumReply');
    assert.equal(sumReply.pendingIntent.type, 'au_summary_followup');
    assert.equal(sumReply.pendingIntent.target, 'sg01.an');
    assert.ok(collectReplyText(sumReply).includes('KTV kiêm nhiệm'));

    // Trả lời "xem tuyến đường" khi đang xem sg01.an -> phải giữ nguyên target sg01.an!
    let seenReq = null;
    gasHandler = async (p) => {
      seenReq = p;
      return {
        ok: true, status: 'FOUND', mode: 'list', access: 'admin', threshold: 10,
        ktv: { account: 'sg01.an', name: 'Nguyễn Văn An', label: 'Nguyễn Văn An (sg01.an)', isSelf: false },
        totalMain: 23, activeMain: 22, suspendedMain: 1, totalSub: 2, duplicateMain: 1, totalStreets: 3,
        major: [{ street: 'Lê Văn Việt', count: 11, isBlank: false }],
        smallSummary: { streetCount: 2, customerCount: 12 },
        includeSmall: false, small: [], smallTruncated: false, updatedAt: '16/12/2026 17:35:00',
      };
    };
    const rStr = await svc.requestNestsuReply('xem tuyến đường', {
      profile: adminProfile, history: [], pendingIntent: sumReply.pendingIntent,
    });
    assertCleanUi(rStr, 'streetsCompact');
    assert.equal(seenReq.action, 'nestsuAuStreets');
    assert.equal(seenReq.target, 'sg01.an');
    assert.equal(seenReq.includeSmall, false);
    assert.equal(rStr.pendingIntent.type, 'au_streets_followup');
    assert.ok(collectReplyText(rStr).includes('Còn 2 tuyến — tổng 12 KH'));

    // Trả lời "xem chi tiết" -> includeSmall: true
    const rSmall = await svc.requestNestsuReply('xem chi tiết', {
      profile: adminProfile, history: [], pendingIntent: rStr.pendingIntent,
    });
    assert.equal(seenReq.includeSmall, true);
    assertCleanUi(rSmall, 'streetsSmall');

    // Trả lời "không" -> đóng ấm áp
    const rNo = await svc.requestNestsuReply('không cảm ơn', {
      profile: userProfile, history: [], pendingIntent: { type: 'au_streets_followup', smallStreetCount: 2 },
    });
    assert.equal(rNo.pendingIntent, null);
    assertCleanUi(rNo, 'streetsNo');

    // au_shd_followup trả lời "có" -> hỏi chọn Thông Tin HĐ hay Liệt Kê Cước
    const rPick = await svc.requestNestsuReply('có', {
      profile: userProfile, history: [], pendingIntent: { type: 'au_shd_followup', shd: 'SGAFN1001' },
    });
    assertCleanUi(rPick, 'auShdPick');
    assert.equal(rPick.pendingIntent.type, 'au_shd_followup');
    assert.ok(rPick.actions.some((a) => a.actionKey === 'bill:run:SGAFN1001'));
  });

  console.log(`\n[OK] Toàn bộ ${passed} nhóm kiểm thử NestSu AU / KTV & Tuyến đường đều đạt.`);
})().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
