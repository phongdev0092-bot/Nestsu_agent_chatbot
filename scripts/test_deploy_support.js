#!/usr/bin/env node
/**
 * scripts/test_deploy_support.js — Kiểm thử tự động cho Hỗ trợ triển khai
 * (backend/Code.gs: apiDeploySupportList, apiDeploySupportSubmit + src/services/deploySupportService.ts).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

let gasCalls = [];
let gasHandler = async () => ({ ok: false, msg: 'not mocked' });

const mockModules = {
  './sheetAuthService': {
    async callAppsScriptJsonApi(payload) {
      gasCalls.push(payload);
      return gasHandler(payload);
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

function makeSheetMock(rows, gid, stats, writeError) {
  const data = rows.map((r) => r.slice());
  let maxRows = Math.max(data.length, 5);
  return {
    _data: data,
    getSheetId: () => gid,
    getLastRow: () => data.length,
    getLastColumn: () => data.reduce((m, r) => Math.max(m, r.length), 0),
    getMaxRows: () => maxRows,
    insertRowsAfter: (_after, count) => {
      maxRows += count;
    },
    getRange: (r1, c1, nr = 1, nc = 1) => {
      if (stats) stats.rangeCalls.push({ gid, r1, c1, nr, nc });
      const slice = () => {
        const out = [];
        for (let i = 0; i < nr; i++) {
          const src = data[r1 - 1 + i] || [];
          const row = [];
          for (let j = 0; j < nc; j++) {
            const v = src[c1 - 1 + j];
            row.push(v === undefined || v === null ? '' : v);
          }
          out.push(row);
        }
        return out;
      };
      const rangeObj = {
        getValues: () => slice(),
        getDisplayValues: () => slice().map((r) => r.map((v) => String(v))),
        setValues: (vals) => {
          if (writeError) throw writeError;
          for (let i = 0; i < vals.length; i++) {
            while (data.length < r1 + i) data.push([]);
            const dst = data[r1 - 1 + i];
            for (let j = 0; j < vals[i].length; j++) {
              dst[c1 - 1 + j] = vals[i][j];
            }
          }
          if (stats) stats.writes.push({ gid, r1, c1, vals });
          return rangeObj;
        },
        setNumberFormat: (fmt) => {
          if (stats) stats.formats.push({ gid, r1, c1, fmt });
          return rangeObj;
        },
      };
      return rangeObj;
    },
  };
}

function makeGasHarness({
  rows,
  empRows = [],
  openByIdError,
  writeError,
  sessionMap,
  gid = 1128124142,
}) {
  const cacheStore = new Map();
  const stats = {
    rangeCalls: [],
    writes: [],
    formats: [],
    cachePuts: 0,
    cacheRemoves: 0,
    locks: 0,
    unlocks: 0,
    flushes: 0,
  };

  const deploySheet = makeSheetMock(rows, gid, stats, writeError);
  const empSheet = makeSheetMock(empRows, 32204814, null, null);

  const scriptCache = {
    get: (k) => (cacheStore.has(k) ? cacheStore.get(k) : null),
    put: (k, v) => { stats.cachePuts++; cacheStore.set(k, String(v)); },
    remove: (k) => { stats.cacheRemoves++; cacheStore.delete(k); },
  };

  const code = fs.readFileSync(path.resolve(ROOT, 'backend/Code.gs'), 'utf8');
  const ctx = vm.createContext({
    console: { log: () => {}, warn: () => {}, error: () => {} },
    CacheService: { getScriptCache: () => scriptCache },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => { stats.locks++; return true; },
        releaseLock: () => { stats.unlocks++; },
      }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        setMimeType: () => ({ getContent: () => txt }),
      }),
    },
    Utilities: {
      newBlob: (s) => ({ getBytes: () => Buffer.from(String(s), 'utf8') }),
      formatDate: (dt, tz, fmt) => {
        const offsetMs = tz === 'Asia/Ho_Chi_Minh' ? 7 * 3600 * 1000 : 0;
        const vn = new Date(dt.getTime() + offsetMs);
        const pad = (n) => (n < 10 ? `0${n}` : String(n));
        const y = vn.getUTCFullYear();
        const m = pad(vn.getUTCMonth() + 1);
        const d = pad(vn.getUTCDate());
        const hh = pad(vn.getUTCHours());
        const mm = pad(vn.getUTCMinutes());
        const ss = pad(vn.getUTCSeconds());
        if (fmt === 'dd/MM/yyyy') return `${d}/${m}/${y}`;
        if (fmt === 'yyyy-MM-dd') return `${y}-${m}-${d}`;
        return `${d}/${m}/${y} ${hh}:${mm}:${ss}`;
      },
    },
    SpreadsheetApp: {
      flush: () => { stats.flushes++; },
      openById: (id) => {
        if (id === '17QLc9SlfpPPrR-d1R2BkBxA7DmCI5ZCuhmQffP5F6pY') {
          return { getSheets: () => [empSheet] };
        }
        if (openByIdError) throw openByIdError;
        assert.equal(id, '1XIkHDecRAsL5fq4ZtRDkyQiiDh0vDXz6mk607P_T1Qo');
        return { getSheets: () => [deploySheet] };
      },
    },
    Session: { getScriptTimeZone: () => 'Asia/Ho_Chi_Minh' },
  });

  const api = vm.runInContext(
    `${code}
     requireSession_ = function(token, emailHint) {
       const k = String(emailHint || token || '').toLowerCase();
       return __sessions[k] || null;
     };
     fmtNowVn_ = function() { return '16/12/2026 23:55:00'; };
     ;({ apiDeploySupportList, apiDeploySupportSubmit, handleJsonApi_, dsCalcAmount_ });`,
    Object.assign(ctx, { __sessions: sessionMap || {} })
  );

  return { api, stats, cacheStore, deploySheet };
}

// Header đúng NFD như trên Google Sheet thực tế "Hỗ Trợ TKM"
const HEADER_NFD = [
  'ID',
  'Số Hợp Đồng',
  'Loại Giao Dịch',
  'Nhân Sự Đóng',
  'Nhân Sự Hỗ Trợ',
  'Số Lượng Ap',
  'Số Lượng Box',
  'Số Lượng NoBox',
  'Số Lượng Camera',
  'Thành Tiền',
  'Ngày Cập Nhật',
];

function makeEmpRow({ partner, block, name, inside, status }) {
  const r = new Array(13).fill('');
  r[2] = partner;
  r[3] = block;
  r[4] = name;
  r[6] = inside;
  r[12] = status;
  return r;
}

const EMP_ROWS = [
  new Array(13).fill('H'),
  makeEmpRow({ partner: 'PNC', block: 'SG01', name: 'Nguyễn Hồng Phong', inside: 'pnc01.phongnt27', status: 'Active' }),
  makeEmpRow({ partner: 'PNC', block: 'SG01', name: 'Trần Hữu Báu', inside: 'PNC01.BAUTH', status: 'Active' }),
  makeEmpRow({ partner: 'PNC', block: 'SG02', name: 'Đã Nghỉ Việc', inside: 'PNC01.INACTIVE', status: 'Inactive' }),
  makeEmpRow({ partner: 'PNC', block: 'SG01', name: 'Trùng Inside', inside: 'PNC01.BAUTH', status: 'Active' }),
];

const SESSIONS = {
  'phongnh5@fpt.net': {
    email: 'phongnh5@fpt.net',
    role: 'User',
    emp: { profile: { inside: 'PNC01.PHONGNT27', name: 'Nguyễn Hồng Phong' } },
  },
};

(async () => {
  const svc = loadTsModule('src/services/deploySupportService.ts');
  let passed = 0;

  async function test(name, fn) {
    gasCalls = [];
    gasHandler = async () => ({ ok: false, msg: 'not mocked' });
    await fn();
    passed++;
    console.log(`[PASS] ${name}`);
  }

  await test('Code.gs: từ chối cả list & submit khi chưa đăng nhập', () => {
    const { api } = makeGasHarness({ rows: [HEADER_NFD], sessionMap: SESSIONS });
    const l = api.apiDeploySupportList('', false, 'unknown@fpt.net');
    const s = api.apiDeploySupportSubmit('', { soHopDong: 'SG1' }, 'unknown@fpt.net');
    assert.equal(l.expired, true);
    assert.equal(s.expired, true);
  });

  await test('Code.gs: apiDeploySupportList trả đủ 7 loại chuẩn + activeStaff và KHÔNG lộ script URL / cột A', () => {
    const rows = [
      HEADER_NFD,
      [1, 'SG100001', 'Triển Khai Mới', 'PNC01.BAUTH', 'PNC01.PHONGNT27', 1, 0, 1, 0, 185000, '16/12/2026 09:30:00'],
      [2, '', 'Dòng trống', 'PNC01.BAUTH', '', 0, 0, 0, 0, 999, '16/12/2026'],
      [3, 'SG100002', 'Swap', 'PNC01.BAUTH', 'PNC01.PHONGNT27', 0, 0, 0, 0, 70000, new Date('2026-12-15T18:00:00.000Z')],
    ];
    const { api, stats } = makeGasHarness({ rows, empRows: EMP_ROWS, sessionMap: SESSIONS });
    const res = JSON.parse(JSON.stringify(api.apiDeploySupportList('', false, 'phongnh5@fpt.net')));
    assert.equal(res.ok, true);
    assert.equal(res.rows.length, 2);
    assert.equal(res.typeList.length, 7);
    assert.deepEqual(res.activeStaff.map((x) => x.inside), ['PNC01.BAUTH', 'PNC01.PHONGNT27']);
    assert.equal(res.activeStaff[0].name, 'Trần Hữu Báu');

    for (const rc of stats.rangeCalls) {
      assert.ok(rc.c1 >= 2, `apiDeploySupportList không được đọc cột ${rc.c1}`);
    }
    const serialized = JSON.stringify(res);
    assert.equal(/"id"\s*:/i.test(serialized), false);
    assert.equal(/script\.google\.com|AKfycbw/i.test(serialized), false);
    assert.deepEqual(res.rows.map((r) => r.soHopDong), ['SG100001', 'SG100002']);
  });

  await test('Code.gs: apiDeploySupportSubmit ghi thẳng Sheet, tự tăng ID, tự tính Thành Tiền, mặc định NS Hỗ Trợ', () => {
    const rows = [
      HEADER_NFD,
      [29, 'SGAGA6903', 'Triển Khai Mới', 'PNC01.BAUTH', 'PNC01.PHONGNT27', 0, 0, 0, 0, 80000, '16/12/2026 20:00:01'],
    ];
    const { api, stats, deploySheet } = makeGasHarness({ rows, empRows: EMP_ROWS, sessionMap: SESSIONS });

    // 1. Nạp cache trước rồi submit để kiểm tra invalidation
    api.apiDeploySupportList('', false, 'phongnh5@fpt.net');
    const removesBefore = stats.cacheRemoves;

    // 2. Client cố tình truyền thanhTien giả & bỏ trống nhanSuHoTro
    const raw = api.handleJsonApi_({
      action: 'deploySupportSubmit',
      token: '',
      email: 'phongnh5@fpt.net',
      soHopDong: '  sgtest001 ',
      loaiGiaoDich: 'Triển Khai Mới',
      nhanSuDong: 'pnc01.bauth',
      nhanSuHoTro: '',
      soLuongAp: 1,
      soLuongBox: 2,
      soLuongNoBox: 0,
      soLuongCamera: 1,
      thanhTien: 999999999,
    }).getContent();

    const parsed = JSON.parse(raw);
    assert.equal(parsed.ok, true);
    // 80k + 1*45k + 2*60k + 1*80k = 325,000
    assert.equal(parsed.thanhTien, 325000);
    assert.equal('id' in parsed, false);
    assert.equal('id' in parsed.row, false);
    assert.equal(parsed.row.soHopDong, 'SGTEST001');
    assert.equal(parsed.row.nhanSuDong, 'PNC01.BAUTH');
    assert.equal(parsed.row.nhanSuHoTro, 'PNC01.PHONGNT27');

    // Kiểm tra dòng thực tế ghi vào Sheet (dòng 3, index 2)
    assert.equal(deploySheet._data.length, 3);
    const written = deploySheet._data[2];
    assert.equal(written[0], 30); // maxId(29) + 1
    assert.equal(written[1], 'SGTEST001');
    assert.equal(written[2], 'Triển Khai Mới');
    assert.equal(written[3], 'PNC01.BAUTH');
    assert.equal(written[4], 'PNC01.PHONGNT27');
    assert.equal(written[5], 1);
    assert.equal(written[6], 2);
    assert.equal(written[7], 0);
    assert.equal(written[8], 1);
    assert.equal(written[9], 325000);
    assert.equal(Object.prototype.toString.call(written[10]), '[object Date]');
    assert.ok(stats.cacheRemoves > removesBefore);
    assert.equal(stats.locks, 1);
    assert.equal(stats.unlocks, 1);
  });

  await test('Code.gs: apiDeploySupportSubmit ép 0 trường ẩn, cảnh báo Chuyển Địa Điểm & chặn formula injection', () => {
    const { api } = makeGasHarness({ rows: [HEADER_NFD], sessionMap: SESSIONS });

    const bad = api.apiDeploySupportSubmit('', { soHopDong: '=CMD|1', loaiGiaoDich: 'Swap', nhanSuDong: 'PNC01.A' }, 'phongnh5@fpt.net');
    assert.equal(bad.ok, false);

    // Swap chỉ nhận AP/Box (40k/cái), phải ép NoBox & Cam về 0
    const swap = JSON.parse(JSON.stringify(api.apiDeploySupportSubmit('', {
      soHopDong: 'SGSWAP1',
      loaiGiaoDich: 'Swap',
      nhanSuDong: 'PNC01.A',
      soLuongAp: 1,
      soLuongBox: 2,
      soLuongNoBox: 5,
      soLuongCamera: 3,
    }, 'phongnh5@fpt.net')));
    assert.equal(swap.ok, true);
    assert.equal(swap.thanhTien, 190000); // 70k + 40k + 80k
    assert.equal(swap.row.soLuongNoBox, 0);
    assert.equal(swap.row.soLuongCamera, 0);

    // Chuyển Địa Điểm: không cộng AP/Cam vào tổng và trả cảnh báo CBQL
    const cdd = JSON.parse(JSON.stringify(api.apiDeploySupportSubmit('', {
      soHopDong: 'SGCDD1',
      loaiGiaoDich: 'Chuyển Địa Điểm',
      nhanSuDong: 'PNC01.A',
      soLuongAp: 1,
      soLuongBox: 1,
      soLuongNoBox: 0,
      soLuongCamera: 1,
    }, 'phongnh5@fpt.net')));
    assert.equal(cdd.ok, true);
    assert.equal(cdd.thanhTien, 140000); // 80k + 60k
    assert.match(cdd.notice, /CBQL/);

    // Lỗi thiếu quyền Editor
    const denied = makeGasHarness({
      rows: [HEADER_NFD],
      sessionMap: SESSIONS,
      writeError: new Error('You do not have permission to edit this sheet'),
    });
    const out = denied.api.apiDeploySupportSubmit('', {
      soHopDong: 'SGPERM1',
      loaiGiaoDich: 'Gsafe',
      nhanSuDong: 'PNC01.A',
    }, 'phongnh5@fpt.net');
    assert.equal(out.ok, false);
    assert.match(out.msg, /Editor|Chỉnh sửa/i);
  });

  await test('Service: bảng đơn giá & ẩn hiện trường khớp toàn bộ 7 loại giao dịch', () => {
    assert.deepEqual(svc.getVisibleDeploySupportQtyFields('Triển Khai Mới'), ['ap', 'box', 'nobox', 'cam']);
    assert.deepEqual(svc.getVisibleDeploySupportQtyFields('Swap'), ['ap', 'box']);
    assert.deepEqual(svc.getVisibleDeploySupportQtyFields('Swap Box Only'), []);
    assert.deepEqual(svc.getVisibleDeploySupportQtyFields('Gsafe'), []);

    assert.equal(svc.calculateDeploySupportAmount('Triển Khai Mới', 0, 0, 0, 0).total, 80000);
    assert.equal(svc.calculateDeploySupportAmount('Triển Khai Mới', 1, 0, 0, 0).total, 125000);
    assert.equal(svc.calculateDeploySupportAmount('Triển Khai Mới', 0, 0, 1, 0).total, 140000);
    assert.equal(svc.calculateDeploySupportAmount('Triển Khai Mới', 0, 0, 0, 1).total, 160000);
    assert.equal(svc.calculateDeploySupportAmount('Triển Khai Mới', 1, 0, 1, 0).total, 185000);
    assert.equal(svc.calculateDeploySupportAmount('Triển Khai Mới', 0, 0, 1, 1).total, 220000);
    assert.equal(svc.calculateDeploySupportAmount('Khôi Phục Dịch Vụ', 1, 1, 0, 0).total, 185000);
    assert.equal(svc.calculateDeploySupportAmount('Nâng Cấp Dịch Vụ Gia Tăng', 1, 0, 0, 0).total, 45000);
    assert.equal(svc.calculateDeploySupportAmount('Swap', 0, 0, 0, 0).total, 70000);
    assert.equal(svc.calculateDeploySupportAmount('Swap', 2, 1, 9, 9).total, 190000);
    assert.equal(svc.calculateDeploySupportAmount('Swap Box Only', 3, 3, 3, 3).total, 70000);
    assert.equal(svc.calculateDeploySupportAmount('Gsafe', 3, 3, 3, 3).total, 140000);

    const cdd = svc.calculateDeploySupportAmount('Chuyển Địa Điểm', 1, 1, 0, 0);
    assert.equal(cdd.total, 140000);
    assert.match(cdd.notice, /CBQL/);
    assert.equal(svc.calculateDeploySupportAmount('Chuyển Địa Điểm', 0, 1, 0, 0).notice, '');
  });

  await test('Service: buildDefaultFilters mặc định Hôm nay + Nhân sự Hỗ trợ = Inside đang đăng nhập', () => {
    const now = new Date('2026-12-16T03:00:00.000Z');
    const f = svc.buildDefaultFilters(' pnc01.phongnt27 ', now);
    assert.equal(f.preset, 'today');
    assert.equal(f.fromIso, '2026-12-16');
    assert.equal(f.toIso, '2026-12-16');
    assert.equal(f.helper, 'PNC01.PHONGNT27');
    assert.equal(f.staff, '');
    assert.equal(f.type, '');
  });

  await test('Service: lọc theo Nhân sự Hỗ trợ, Account Đóng, thống kê & gộp danh sách nhân sự active', () => {
    const sample = [
      { soHopDong: 'HD1', loaiGiaoDich: 'Triển Khai Mới', nhanSuDong: 'PNC01.BAUTH', nhanSuHoTro: 'PNC01.PHONGNT27', soLuongAp: 1, soLuongBox: 0, soLuongNoBox: 1, soLuongCamera: 0, thanhTien: 185000, ngayCapNhat: '16/12/2026', ngayCapNhatIso: '2026-12-16', ngayCapNhatTs: 300 },
      { soHopDong: 'HD2', loaiGiaoDich: 'Swap', nhanSuDong: 'PNC01.PHONGNT27', nhanSuHoTro: 'PNC01.OTHER', soLuongAp: 0, soLuongBox: 0, soLuongNoBox: 0, soLuongCamera: 0, thanhTien: 70000, ngayCapNhat: '16/12/2026', ngayCapNhatIso: '2026-12-16', ngayCapNhatTs: 200 },
      { soHopDong: 'HD3', loaiGiaoDich: 'Gsafe', nhanSuDong: 'PNC01.KHAC', nhanSuHoTro: 'PNC01.PHONGNT27', soLuongAp: 0, soLuongBox: 0, soLuongNoBox: 0, soLuongCamera: 0, thanhTien: 140000, ngayCapNhat: '20/11/2026', ngayCapNhatIso: '2026-11-20', ngayCapNhatTs: 100 },
    ];

    const myToday = svc.filterDeploySupportRows(sample, {
      preset: 'today',
      fromIso: '2026-12-16',
      toIso: '2026-12-16',
      helper: 'pnc01.phongnt27',
      staff: '',
      type: '',
      search: '',
    });
    assert.deepEqual(myToday.map((r) => r.soHopDong), ['HD1']);

    const byDong = svc.filterDeploySupportRows(sample, {
      preset: 'all',
      fromIso: '',
      toIso: '',
      helper: '',
      staff: 'pnc01.khac',
      type: '',
      search: '',
    });
    assert.deepEqual(byDong.map((r) => r.soHopDong), ['HD3']);

    const stats = svc.computeDeploySupportStats(sample);
    assert.equal(stats.totalCount, 3);
    assert.equal(stats.totalMoney, 395000);
    assert.equal(stats.totalAp, 1);
    assert.equal(stats.totalNoBox, 1);

    const merged = svc.mergeActiveStaffOptions(
      [{ inside: 'pnc01.bauth', name: 'Trần Hữu Báu', block: 'SG01', partner: 'PNC' }],
      [{ inside: 'PNC01.BAUTH', name: '', block: '', partner: '' }, { inside: 'PNC01.A', name: 'A', block: 'SG02', partner: 'PNC' }],
      ['PNC01.EXTRA']
    );
    assert.deepEqual(merged.map((x) => x.inside), ['PNC01.A', 'PNC01.BAUTH', 'PNC01.EXTRA']);
    assert.equal(merged[1].name, 'Trần Hữu Báu');
  });

  await test('Service: CSV xuất UTF-8 BOM 10 cột không có ID & submitDeploySupportEntry strip id', async () => {
    const csv = svc.buildDeploySupportCsv([
      {
        id: 'MUST_NOT_APPEAR',
        soHopDong: '=CMD|1',
        loaiGiaoDich: 'Triển Khai Mới',
        nhanSuDong: 'PNC01.A',
        nhanSuHoTro: '+PNC01.B',
        soLuongAp: 1,
        soLuongBox: 0,
        soLuongNoBox: 0,
        soLuongCamera: 2,
        thanhTien: 285000,
        ngayCapNhat: '16/12/2026',
        ngayCapNhatIso: '2026-12-16',
        ngayCapNhatTs: 1,
      },
    ]);
    assert.equal(csv.startsWith('\ufeff'), true);
    assert.equal(csv.includes('MUST_NOT_APPEAR'), false);
    assert.equal(csv.slice(1).split('\n')[0].split(',').length, 10);
    assert.equal(csv.includes('"\'=CMD|1"'), true);

    gasHandler = async () => ({
      ok: true,
      id: 99,
      thanhTien: 125000,
      notice: '',
      row: { id: 99, soHopDong: 'SG99', loaiGiaoDich: 'Triển Khai Mới', nhanSuDong: 'PNC01.A', nhanSuHoTro: 'PNC01.B', soLuongAp: 1, soLuongBox: 0, soLuongNoBox: 0, soLuongCamera: 0, thanhTien: 125000, ngayCapNhat: '16/12/2026', ngayCapNhatIso: '2026-12-16', ngayCapNhatTs: 1 },
    });
    const res = await svc.submitDeploySupportEntry({
      email: 'phongnh5@fpt.net',
      soHopDong: 'sg99',
      loaiGiaoDich: 'Triển Khai Mới',
      nhanSuDong: 'pnc01.a',
      nhanSuHoTro: 'pnc01.b',
      soLuongAp: 1,
      soLuongBox: 0,
      soLuongNoBox: 0,
      soLuongCamera: 0,
    });
    assert.equal(res.ok, true);
    assert.equal(gasCalls[0].action, 'deploySupportSubmit');
    assert.equal('id' in res.row, false);
    assert.equal(res.thanhTien, 125000);

    gasHandler = async () => ({ ok: false, msg: 'Action không hợp lệ: deploySupportSubmit' });
    const oldGas = await svc.submitDeploySupportEntry({
      email: 'phongnh5@fpt.net',
      soHopDong: 'SG100',
      loaiGiaoDich: 'Gsafe',
      nhanSuDong: 'PNC01.A',
      nhanSuHoTro: 'PNC01.B',
      soLuongAp: 0,
      soLuongBox: 0,
      soLuongNoBox: 0,
      soLuongCamera: 0,
    });
    assert.equal(oldGas.ok, false);
    assert.match(oldGas.msg, /Deploy/i);
  });

  console.log(`\nTất cả ${passed} bài kiểm thử Hỗ trợ triển khai đều ĐẠT.`);
})().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
