#!/usr/bin/env node
/**
 * scripts/test_nestsu_kpi.js — Kiểm thử tự động cho luồng Chatbot NestSu KPIs & Code.gs queue bridge.
 * Biên dịch trực tiếp `src/services/nestsuChatService.ts` bằng TypeScript compiler (cùng mẫu test_mobile_auth.js)
 * và kiểm tra cú pháp + logic `backend/Code.gs` bằng Node vm.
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
  'react-native': {
    get Platform() {
      return { OS: 'web' };
    },
  },
  './sheetAuthService': {
    async callAppsScriptJsonApi(payload) {
      gasCalls.push(payload);
      return gasHandler(payload);
    },
  },
  './platformAuthService': {
    async platformRequest(url, opts) {
      platformCalls.push({ url, opts });
      throw new Error('KPI lookup must NOT call platformRequest (port 8090)');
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

  const customRequire = (spec) => {
    if (Object.prototype.hasOwnProperty.call(mockModules, spec)) {
      return mockModules[spec];
    }
    if (spec.startsWith('.')) {
      const base = path.resolve(path.dirname(fullPath), spec);
      for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`]) {
        if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
          if (cand.endsWith('.ts') || cand.endsWith('.tsx')) {
            return loadTsModule(path.relative(ROOT, cand));
          }
          return require(cand);
        }
      }
    }
    return require(spec);
  };

  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled.outputText);
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

// Giả lập localhost để chắc chắn KPI vẫn đi thẳng qua Code.gs
global.window = { location: { hostname: 'localhost' } };

const svc = loadTsModule('src/services/nestsuChatService.ts');

const NOW_DEC = new Date('2026-12-15T03:00:00Z'); // 10:00 VN ngày 15/12/2026
const NOW_FEB = new Date('2026-02-05T03:00:00Z'); // 10:00 VN ngày 05/02/2026

const userProfile = {
  email: 'an@fpt.net',
  name: 'Nguyễn Văn An',
  code: '0010',
  inside: 'PNC01.AN',
  role: 'User',
  title: 'Kỹ thuật viên',
};
const tlProfile = {
  email: 'phong@fpt.net',
  name: 'Nguyễn Hồng Phong',
  code: '0001',
  inside: 'PNC01.PHONG',
  role: 'User',
  title: 'Đội trưởng Triển khai bảo trì',
};
const adminProfile = {
  email: 'admin@fpt.net',
  name: 'Quản Trị',
  code: '0000',
  inside: 'PNC01.ADMIN',
  role: 'Admin',
  title: 'QL Quản lý đối tác',
};

function assertPlainTextClean(reply) {
  const dump = JSON.stringify(reply);
  assert.ok(!dump.includes('**'), `Không được chứa markdown ** trong KPI reply: ${dump}`);
  assert.ok(!/pc inside/i.test(dump), `Không được nhắc "PC Inside" trong KPI reply: ${dump}`);
}

let passed = 0;
async function test(name, fn) {
  gasCalls = [];
  platformCalls = [];
  gasHandler = async () => ({ ok: false, msg: 'not mocked' });
  await fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

(async () => {
  console.log('=== Kiểm thử NestSu KPI Service & Code.gs ===');

  await test('parseKpiMonth: các định dạng hợp lệ, tương đối, lùi năm & lỗi', () => {
    assert.equal(svc.parseKpiMonth('tháng này', { now: NOW_DEC }).month, '2026-12');
    assert.equal(svc.parseKpiMonth('tháng trước', { now: NOW_DEC }).month, '2026-11');
    assert.equal(svc.parseKpiMonth('tháng rồi', { now: NOW_DEC }).month, '2026-11');
    assert.equal(svc.parseKpiMonth('tháng trước nữa', { now: NOW_DEC }).month, '2026-10');
    assert.equal(svc.parseKpiMonth('11/2026', { now: NOW_DEC }).month, '2026-11');
    assert.equal(svc.parseKpiMonth('1/2026', { now: NOW_DEC }).month, '2026-01');
    assert.equal(svc.parseKpiMonth('10-2026', { now: NOW_DEC }).month, '2026-10');
    assert.equal(svc.parseKpiMonth('2026-09', { now: NOW_DEC }).month, '2026-09');
    assert.equal(svc.parseKpiMonth('tháng 8 năm 2026', { now: NOW_DEC }).month, '2026-08');
    assert.equal(svc.parseKpiMonth('tháng 11', { now: NOW_DEC }).month, '2026-11');
    assert.equal(svc.parseKpiMonth('t7', { now: NOW_DEC }).month, '2026-07');
    assert.equal(svc.parseKpiMonth('11', { now: NOW_DEC, allowBareNumber: true }).month, '2026-11');
    assert.equal(svc.parseKpiMonth('11', { now: NOW_DEC, allowBareNumber: false }).ok, false);

    // Lùi năm khi đang tháng 02/2026 hỏi tháng 12
    const roll = svc.parseKpiMonth('tháng 12', { now: NOW_FEB });
    assert.equal(roll.ok, true);
    assert.equal(roll.month, '2025-12');
    assert.equal(svc.parseKpiMonth('tháng trước', { now: new Date('2026-01-10T03:00:00Z') }).month, '2025-12');

    // Tương lai & không hợp lệ
    const fut = svc.parseKpiMonth('05/2027', { now: NOW_DEC });
    assert.equal(fut.ok, true);
    assert.equal(fut.isFuture, true);

    assert.equal(svc.parseKpiMonth('tháng 13', { now: NOW_DEC }).reason, 'invalid_month');
    assert.equal(svc.parseKpiMonth('2026-00', { now: NOW_DEC }).reason, 'invalid_month');
    assert.equal(svc.parseKpiMonth('13/2026', { now: NOW_DEC }).reason, 'invalid_month');
    assert.equal(svc.parseKpiMonth('0', { now: NOW_DEC, allowBareNumber: true }).reason, 'invalid_month');
  });

  await test('detectKpiIntent: phân biệt self/team/SG01/staff và giữ tên riêng tiếng Việt', () => {
    assert.equal(svc.detectKpiIntent('SGAEH4810'), null);
    assert.equal(svc.detectKpiIntent('xin chào bạn'), null);

    const iSelf = svc.detectKpiIntent('cho mình xem kpis của mình', { now: NOW_DEC });
    assert.equal(iSelf.scope, 'self');
    assert.equal(iSelf.target, '');

    const iMonth = svc.detectKpiIntent('kpi tháng 11', { now: NOW_DEC });
    assert.equal(iMonth.scope, 'self');
    assert.equal(iMonth.monthResult.month, '2026-11');

    const iTeam = svc.detectKpiIntent('kpi team tháng 11', { now: NOW_DEC });
    assert.equal(iTeam.scope, 'team');
    assert.equal(iTeam.target, '');
    assert.equal(iTeam.monthResult.month, '2026-11');

    const iSg = svc.detectKpiIntent('kpi sg01 tháng 11', { now: NOW_DEC });
    assert.equal(iSg.scope, 'team');
    assert.equal(iSg.target, '__SG01__');

    const iStaff1 = svc.detectKpiIntent('kpi tháng 11 phongnh5', { now: NOW_DEC });
    assert.equal(iStaff1.scope, 'staff');
    assert.equal(iStaff1.target, 'phongnh5');

    // Không làm mất tên riêng "Minh" / "An"
    const iStaff2 = svc.detectKpiIntent('kpi tháng 11 Nguyễn Văn Minh', { now: NOW_DEC });
    assert.equal(iStaff2.scope, 'staff');
    assert.equal(iStaff2.target, 'Nguyễn Văn Minh');

    const iStaff3 = svc.detectKpiIntent('kpi tháng 11 Minh', { now: NOW_DEC });
    assert.equal(iStaff3.scope, 'staff');
    assert.equal(iStaff3.target, 'Minh');

    const iTeamNamed = svc.detectKpiIntent('kpi đội Nguyễn Hồng Phong 10/2026', { now: NOW_DEC });
    assert.equal(iTeamNamed.scope, 'team');
    assert.equal(iTeamNamed.target, 'Nguyễn Hồng Phong');
    assert.equal(iTeamNamed.monthResult.month, '2026-10');
  });

  await test('getKpiAccessLevel & resolveNestsuMenuAction phân quyền menu', () => {
    assert.equal(svc.getKpiAccessLevel(userProfile), 'self');
    assert.equal(svc.getKpiAccessLevel(tlProfile), 'team_lead');
    assert.equal(svc.getKpiAccessLevel(adminProfile), 'admin');

    const rUser = svc.resolveNestsuMenuAction('tracuu:kpi', userProfile);
    assert.equal(rUser.pendingIntent.type, 'kpi_month');
    assert.equal(rUser.pendingIntent.scope, 'self');
    assertPlainTextClean(rUser);

    const rTl = svc.resolveNestsuMenuAction('tracuu:kpi', tlProfile);
    assert.ok(rTl.actions.some((a) => a.actionKey === 'kpi:scope:team'));
    assert.ok(rTl.actions.some((a) => a.actionKey === 'kpi:scope:staff'));
    assertPlainTextClean(rTl);

    const rBlocked = svc.resolveNestsuMenuAction('kpi:scope:team', userProfile);
    assert.equal(rBlocked.tag, 'Giới hạn quyền xem');
  });

  await test('buildKpiReply: đủ trạng thái, không bịa số, mẫu số 0 vs 0 thật, tháng cũ ẩn CSKH', () => {
    const rFoundCur = svc.buildKpiReply(
      {
        status: 'FOUND',
        view: 'employee',
        scope: 'self',
        month: '2026-12',
        month_display: '12/2026',
        period_label: '01/12/2026 – 14/12/2026',
        last_sync_time: '15/12/2026 09:00:00',
        employee: {
          account: 'PNC01.AN',
          name: 'Nguyễn Văn An',
          code: '0010',
          team_lead: 'Nguyễn Hồng Phong',
          block: 'B1',
          total_completed_work: 16,
          tk_kpi_volume: 10,
          tk_dung_hen_1: 10,
          tk_dung_hen_0: 0,
          tk_dung_hen_pct: 100,
          rt_tk_hours: 6.5,
          rt_tk_fmt: '6.50H',
          rt_tk_status: 'PASS',
          tk_swap_volume: 1,
          tk_gsafe_volume: 0,
          bt_volume: 5,
          bt_dung_hen_1: 5,
          bt_dung_hen_0: 0,
          bt_dung_hen_pct: 100,
          rt_bt_hours: 3.0,
          rt_bt_fmt: '3.00H',
          rt_bt_status: 'PASS',
          total_dung_hen_pct: 100,
          dung_hen_status: 'PASS',
          cll30n_count: 0,
          clps7n_count: 0,
          cll_denom: 10,
          cll30n_pct: 0,
          cll30n_status: 'PASS',
          clps7n_pct: 0,
          clps7n_status: 'PASS',
          clpn7n_tk_count: 0,
          clpn7n_tk_pct: 0,
          clpn7n_tk_status: 'PASS',
          dich_vu: {
            available: true,
            ti_le_da_tt: 98.5,
            roi_mang_kh: 10,
            roi_mang_du_kien: 1,
            pct_rm_hien_tai: 0.8,
          },
        },
        rankings: {
          team: { eligible: true, label: 'Nguyễn Hồng Phong', rank: 1, eligible_count: 10, total_score: 54, max_score: 60 },
          sg01: { eligible: true, label: 'SG01', rank: 3, eligible_count: 45, total_score: 250, max_score: 270 },
        },
      },
      { profile: userProfile }
    );
    assertPlainTextClean(rFoundCur);
    const curJson = JSON.stringify(rFoundCur.card);
    assert.ok(curJson.includes('#1/10 · 54/60đ'));
    assert.ok(curJson.includes('#3/45 · 250/270đ'));
    assert.ok(curJson.includes('0/10 ca (0% · Đạt'));
    assert.ok(curJson.includes('98.50%'));

    // Tháng cũ + mẫu số 0
    const rPast = svc.buildKpiReply(
      {
        status: 'FOUND',
        view: 'employee',
        scope: 'self',
        month: '2026-11',
        month_display: '11/2026',
        period_label: '01/11/2026 – 30/11/2026',
        employee: {
          account: 'PNC01.BINH',
          name: 'Trần Minh Bình',
          code: '0011',
          team_lead: 'Chưa xác nhận',
          block: 'B1',
          total_completed_work: 0,
          tk_kpi_volume: 0,
          tk_dung_hen_1: 0,
          tk_dung_hen_0: 0,
          tk_dung_hen_pct: null,
          rt_tk_hours: null,
          rt_tk_fmt: null,
          rt_tk_status: 'NONE',
          tk_swap_volume: 0,
          tk_gsafe_volume: 2,
          bt_volume: 0,
          bt_dung_hen_1: 0,
          bt_dung_hen_0: 0,
          bt_dung_hen_pct: null,
          rt_bt_hours: null,
          rt_bt_fmt: null,
          rt_bt_status: 'NONE',
          total_dung_hen_pct: null,
          dung_hen_status: 'NONE',
          cll30n_count: 0,
          clps7n_count: 0,
          cll_denom: 0,
          cll30n_pct: null,
          cll30n_status: 'NONE',
          clps7n_pct: null,
          clps7n_status: 'NONE',
          clpn7n_tk_count: 0,
          clpn7n_tk_pct: null,
          clpn7n_tk_status: 'NONE',
          dich_vu: { available: false, note: 'Không lưu lịch sử theo tháng trước.' },
        },
        rankings: {
          team: { eligible: false, reason: 'UNASSIGNED_TEAM' },
          sg01: { eligible: false, reason: 'LOW_VOLUME' },
        },
      },
      { profile: userProfile }
    );
    assertPlainTextClean(rPast);
    const pastJson = JSON.stringify(rPast.card);
    assert.ok(pastJson.includes('— (không có ca)'));
    assert.ok(pastJson.includes('Chưa xác nhận Đội trưởng'));
    assert.ok(pastJson.includes('Không xét (< 1 ca)'));
    assert.ok(pastJson.includes('Không lưu lịch sử'));

    // NO_DATA_MONTH + available_months
    const rNdm = svc.buildKpiReply(
      {
        status: 'NO_DATA_MONTH',
        month: '2026-01',
        available_months: ['2026-12', '2026-11', '2026-10', '2026-09', '2026-08', '2026-07', '2026-06'],
      },
      { profile: userProfile }
    );
    assertPlainTextClean(rNdm);
    const monthBtns = rNdm.actions.filter((a) => a.actionKey.startsWith('kpi:run:'));
    assert.equal(monthBtns.length, 6);

    // AMBIGUOUS_USER
    const rAmb = svc.buildKpiReply(
      {
        status: 'AMBIGUOUS_USER',
        month: '2026-12',
        query_keyword: 'an',
        total_candidates: 2,
        candidates: [
          { account: 'PNC01.AN', name: 'Nguyễn Văn An', code: '0010', block: 'B1' },
          { account: 'PNC01.AN2', name: 'Nguyễn Văn An Khang', code: '0012', block: 'B1' },
        ],
      },
      { profile: tlProfile }
    );
    assertPlainTextClean(rAmb);
    assert.equal(rAmb.actionLayout, 'list');
    assert.ok(rAmb.actions.some((a) => a.actionKey === 'kpi:run:2026-12:staff:PNC01.AN'));

    // Unknown / null payload -> UNAVAILABLE
    const rUnk = svc.buildKpiReply(null, { profile: userProfile, retryActionKey: 'kpi:run:2026-12:self' });
    assertPlainTextClean(rUnk);
    assert.equal(rUnk.isError, true);
    assert.ok(rUnk.actions.some((a) => a.actionKey === 'kpi:run:2026-12:self'));

    // NO_IDENTITY & FORBIDDEN & NO_DATA_USER
    assertPlainTextClean(svc.buildKpiReply({ status: 'NO_IDENTITY' }, { profile: userProfile }));
    assertPlainTextClean(svc.buildKpiReply({ status: 'FORBIDDEN' }, { profile: userProfile }));
    assertPlainTextClean(
      svc.buildKpiReply({ status: 'NO_DATA_USER', month: '2026-12', matched_account: 'PNC01.NGHI' }, { profile: userProfile })
    );
  });

  await test('requestNestsuReply: đi thẳng qua Code.gs (không gọi localhost 8090), hủy & chặn user thường', async () => {
    // User thường gõ "kpi team tháng 11" -> chặn ngay không gọi GAS
    const rForb = await svc.requestNestsuReply('kpi team tháng 11', { profile: userProfile, history: [] });
    assert.equal(rForb.tag, 'Giới hạn quyền xem');
    assert.equal(gasCalls.length, 0);

    // Hủy khi đang chờ tháng
    const rCancel = await svc.requestNestsuReply('hủy', {
      profile: userProfile,
      history: [],
      pendingIntent: { type: 'kpi_month', scope: 'self' },
    });
    assert.equal(rCancel.pendingIntent, null);
    assert.ok(rCancel.text.includes('Đã hủy'));

    // Tháng 13 -> giữ pendingIntent
    const rInv = await svc.requestNestsuReply('13', {
      profile: userProfile,
      history: [],
      pendingIntent: { type: 'kpi_month', scope: 'self' },
    });
    assert.equal(rInv.pendingIntent.type, 'kpi_month');

    // Gửi "Mạc Văn Khoa" khi đang chờ nhập nhân sự -> không bị bắt nhầm từ "mac"
    gasHandler = async (p) => {
      if (p.action === 'nestsuEnqueue') {
        assert.equal(p.query, 'kpi:2026-11:staff:Mạc Văn Khoa');
        return { ok: true, jobId: 'NS-1' };
      }
      if (p.action === 'nestsuStatus') {
        return { ok: true, status: 'DONE', result: { type: 'kpi', status: 'NO_DATA_USER', month: '2026-11' } };
      }
    };
    const rStaff = await svc.requestNestsuReply('Mạc Văn Khoa', {
      profile: tlProfile,
      history: [],
      pendingIntent: { type: 'kpi_staff_query', month: '2026-11' },
    });
    assert.equal(rStaff.pendingIntent, null);
    assert.equal(platformCalls.length, 0);
    assert.equal(gasCalls[0].action, 'nestsuEnqueue');
  });

  await test('Code.gs: cú pháp hợp lệ, detectNestsuQuery_, RBAC enqueue & đính kèm info khi claim', () => {
    const code = fs.readFileSync(path.resolve(ROOT, 'backend/Code.gs'), 'utf8');
    new vm.Script(code, { filename: 'Code.gs' });

    const appendedRows = [];
    const header = [
      'Job ID', 'Thời Gian Tạo', 'Người Hỏi Mail', 'Người Hỏi Tên', 'Loại Tra Cứu',
      'Giá Trị Tra Cứu', 'Trạng Thái', 'Worker ID', 'Thời Gian Bắt Đầu',
      'Thời Gian Hoàn Thành', 'Kết Quả JSON', 'Lỗi / Ghi Chú',
    ];
    const makeSheet = () => ({
      getLastRow: () => 1 + appendedRows.length,
      getMaxRows: () => 100,
      getLastColumn: () => header.length,
      getRange: (r, c, nr = 1, nc = 1) => ({
        setNumberFormat() { return this; },
        setValue(v) {
          if (r >= 2) appendedRows[r - 2][c - 1] = String(v);
          return this;
        },
        setValues(vals) {
          for (let i = 0; i < vals.length; i++) appendedRows[r - 2 + i] = vals[i].slice();
          return this;
        },
        getDisplayValues: () => (r === 1 ? [header] : appendedRows.slice(r - 2, r - 2 + nr)),
        getValues: () => (r === 1 ? [header] : appendedRows.slice(r - 2, r - 2 + nr)),
      }),
    });

    const empDb = {
      'an@fpt.net': { role: 'User', profile: { email: 'an@fpt.net', name: 'An', code: '10', title: 'Kỹ thuật viên', inside: 'PNC01.AN', role: 'User' } },
      'phong@fpt.net': { role: 'User', profile: { email: 'phong@fpt.net', name: 'Phong', code: '01', title: 'Đội trưởng Triển khai bảo trì', inside: 'PNC01.PHONG', role: 'User' } },
      'admin@fpt.net': { role: 'Admin', profile: { email: 'admin@fpt.net', name: 'Admin', code: '00', title: 'QL Quản lý đối tác', inside: 'PNC01.ADMIN', role: 'Admin' } },
    };

    const cacheMap = new Map([
      ['NESTSU_WORKER_HEARTBEAT_V1', JSON.stringify({ workerId: 'W1', ts: Date.now() })],
    ]);
    const sandbox = {
      console,
      Logger: { log() {} },
      SpreadsheetApp: { flush() {} },
      LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
      CacheService: { getScriptCache: () => ({ get: (k) => cacheMap.get(k) || null, put: (k, v) => cacheMap.set(k, v) }) },
      PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k === 'NESTSU_WORKER_SECRET' ? 'test-worker-secret' : '') }) },
      Utilities: {
        formatDate: () => '20261215100000',
        getUuid: () => '12345678-1234-1234-1234-1234567890ab',
      },
    };
    vm.createContext(sandbox);
    const exportsObj = vm.runInContext(
      `${code}\n;({ detectNestsuQuery_, kpiAccessLevel_, apiNestsuEnqueue, apiNestsuClaim });`,
      sandbox
    );

    // Override helper functions inside vm context for isolated test
    const fakeSh = makeSheet();
    sandbox.requireSession_ = (_tok, emailHint) => {
      const emp = empDb[String(emailHint || '').toLowerCase()];
      return emp ? { email: emp.profile.email, emp, role: emp.role } : null;
    };
    sandbox.findEmployee_ = (email) => empDb[String(email || '').toLowerCase()] || null;
    sandbox.getSheetByGidRequired_ = () => fakeSh;
    sandbox.ensureSchemaColumns_ = () => ({
      width: 12,
      colMap: {
        jobId: 0, createdAt: 1, userEmail: 2, userName: 3, kind: 4, query: 5,
        status: 6, workerId: 7, startedAt: 8, completedAt: 9, resultJson: 10, errorMsg: 11,
      },
    });
    sandbox.fmtNowVn_ = () => {
      const vn = new Date(Date.now() + 7 * 3600 * 1000);
      const p = (n) => String(n).padStart(2, '0');
      return `${p(vn.getUTCDate())}/${p(vn.getUTCMonth() + 1)}/${vn.getUTCFullYear()} ${p(vn.getUTCHours())}:${p(vn.getUTCMinutes())}:${p(vn.getUTCSeconds())}`;
    };

    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-11').value, 'kpi:2026-11:self');
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-11:team:__SG01__').scope, 'team');
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-11:staff:Nguyễn Văn An').target, 'Nguyễn Văn An');
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-13:self'), null);
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-11:self:x'), null);
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-11:staff:'), null);
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-11:staff:a:b'), null);
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-11:staff:bad\nline'), null);
    assert.equal(exportsObj.detectNestsuQuery_('SGAEH4810').kind, 'shd');

    // User thường bị chặn team/staff
    const e1 = exportsObj.apiNestsuEnqueue('', 'kpi:2026-12:team', 'an@fpt.net');
    assert.equal(e1.ok, false);
    assert.equal(e1.forbidden, true);

    // Đội trưởng bị chặn __SG01__ nhưng xem được team
    const e2 = exportsObj.apiNestsuEnqueue('', 'kpi:2026-12:team:__SG01__', 'phong@fpt.net');
    assert.equal(e2.ok, false);
    assert.equal(e2.forbidden, true);

    const e3 = exportsObj.apiNestsuEnqueue('', 'kpi:2026-12:team', 'phong@fpt.net');
    assert.equal(e3.ok, true);
    assert.equal(e3.kind, 'kpi');
    assert.equal(appendedRows[0].length, 12);

    // Claim đính kèm userInside/userCode/userRole/userTitle
    const c1 = exportsObj.apiNestsuClaim('test-worker-secret', 'W1');
    assert.equal(c1.ok, true);
    assert.equal(c1.job.userInside, 'PNC01.PHONG');
    assert.equal(c1.job.userCode, '01');
    assert.equal(c1.job.userTitle, 'Đội trưởng Triển khai bảo trì');
    assert.equal(c1.job.userRole, 'User');

    // detail query parsing & RBAC trong Code.gs
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-12:detail:late').subScope, 'self');
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-12:detail:cll30n|team|Nguyễn Hồng Phong').subTarget, 'Nguyễn Hồng Phong');
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-12:detail:both|staff|PNC01.AN').detailType, 'both');
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-12:detail:invalid'), null);
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-12:detail:late|staff|'), null);
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-12:detail:late|self|x'), null);
    assert.equal(exportsObj.detectNestsuQuery_('kpi:2026-12:detail:late|team|a|b'), null);

    assert.equal(exportsObj.apiNestsuEnqueue('', 'kpi:2026-12:detail:late|staff|PNC01.AN', 'an@fpt.net').forbidden, true);
    assert.equal(exportsObj.apiNestsuEnqueue('', 'kpi:2026-12:detail:late|team', 'an@fpt.net').forbidden, true);
    assert.equal(exportsObj.apiNestsuEnqueue('', 'kpi:2026-12:detail:late', 'an@fpt.net').ok, true);
    assert.equal(exportsObj.apiNestsuEnqueue('', 'kpi:2026-12:detail:late|team|__SG01__', 'phong@fpt.net').forbidden, true);
    assert.equal(exportsObj.apiNestsuEnqueue('', 'kpi:2026-12:detail:late|team', 'phong@fpt.net').ok, true);
  });

  await test('Hội thoại nối tiếp sau KPIs & thẻ chi tiết Cls Trễ Hẹn / Lặp 30N', async () => {
    assert.equal(svc.parseKpiFollowUpChoice('có'), 'yes');
    assert.equal(svc.parseKpiFollowUpChoice('gửi đi'), 'yes');
    assert.equal(svc.parseKpiFollowUpChoice('ok'), 'yes');
    assert.equal(svc.parseKpiFollowUpChoice('ok cảm ơn'), 'no');
    assert.equal(svc.parseKpiFollowUpChoice('không cần'), 'no');
    assert.equal(svc.parseKpiFollowUpChoice('thôi nhé'), 'no');
    assert.equal(svc.parseKpiFollowUpChoice('xem cls trễ hẹn'), 'late');
    assert.equal(svc.parseKpiFollowUpChoice('gửi lặp 30N'), 'cll30n');
    assert.equal(svc.parseKpiFollowUpChoice('cả 2'), 'both');
    assert.equal(svc.parseKpiFollowUpChoice('trễ và lặp'), 'both');
    assert.equal(svc.parseKpiFollowUpChoice('SGAEH4810'), 'other');

    // KPI có cả trễ hẹn (2 BT, 1 TK) và lặp 30N (1) -> gợi ý tiếp theo & tạo kpi_followup
    const rBoth = svc.buildKpiReply(
      {
        status: 'FOUND',
        view: 'employee',
        scope: 'self',
        month: '2026-12',
        month_display: '12/2026',
        period_label: '01/12/2026 – 14/12/2026',
        employee: {
          account: 'PNC01.AN',
          name: 'Nguyễn Văn An',
          tk_kpi_volume: 10,
          tk_dung_hen_1: 9,
          tk_dung_hen_0: 1,
          tk_dung_hen_pct: 90,
          bt_volume: 10,
          bt_dung_hen_1: 8,
          bt_dung_hen_0: 2,
          bt_dung_hen_pct: 80,
          total_dung_hen_pct: 85,
          dung_hen_status: 'FAIL',
          cll30n_count: 1,
          clps7n_count: 1,
          cll_denom: 10,
          cll30n_pct: 10,
          cll30n_status: 'FAIL',
          clps7n_pct: 10,
          clps7n_status: 'FAIL',
          clpn7n_tk_count: 0,
          clpn7n_tk_pct: 0,
          clpn7n_tk_status: 'PASS',
          dich_vu: { available: false },
        },
        rankings: {},
      },
      { profile: userProfile }
    );
    assertPlainTextClean(rBoth);
    assert.ok(rBoth.followUpText.includes('Cls Trễ Hẹn / Cls Lặp 30N'));
    assert.equal(rBoth.pendingIntent.type, 'kpi_followup');
    assert.equal(rBoth.pendingIntent.offered, 'both');
    assert.equal(rBoth.pendingIntent.lateCount, 3);
    assert.equal(rBoth.pendingIntent.cllCount, 1);

    // Thẻ chi tiết late -> gợi ý gửi tiếp Cls Lặp 30N
    const rDetLate = svc.buildKpiReply(
      {
        status: 'FOUND',
        view: 'detail',
        detail_type: 'late',
        scope: 'self',
        subject_label: 'Nguyễn Văn An (PNC01.AN)',
        month: '2026-12',
        month_display: '12/2026',
        period_label: '01/12/2026 – 14/12/2026',
        bt_late: [{ contract_no: 'SGBT001', customer_name: 'KH 1', tx_type: 'Mất mạng', dt_created: '01/12', dt_complete: '02/12', rt_fmt: '24.00H' }],
        tk_late: [{ contract_no: 'SGTK001', customer_name: 'KH 2', service_package: 'Giga', tx_type: 'TKM', dt_created: '03/12', dt_complete: '04/12', rt_fmt: '26.00H' }],
        cll30n: [],
        totals: { bt_late: 2, tk_late: 1, total_late: 3, cll30n: 2, clps7n: 1 },
        truncated: { bt_late: true, tk_late: false, cll30n: false },
      },
      { profile: userProfile }
    );
    assertPlainTextClean(rDetLate);
    const detJson = JSON.stringify(rDetLate.card);
    assert.ok(detJson.includes('SGBT001') && detJson.includes('SGTK001'));
    assert.ok(detJson.includes('1/2 ca BT trễ hẹn mới nhất'));
    assert.equal(rDetLate.pendingIntent.offered, 'cll30n');
    assert.ok(rDetLate.followUpText.includes('2 Cls Lặp 30N'));

    // Thẻ chi tiết cll30n có CLPS 7N và 0 trễ -> không còn pendingIntent
    const rDetCll = svc.buildKpiReply(
      {
        status: 'FOUND',
        view: 'detail',
        detail_type: 'cll30n',
        scope: 'self',
        subject_label: 'Nguyễn Văn An (PNC01.AN)',
        month: '2026-12',
        month_display: '12/2026',
        period_label: '01/12/2026 – 14/12/2026',
        bt_late: [],
        tk_late: [],
        cll30n: [{ contract_no: 'SGCLL01', customer_name: 'KH Lặp', dt_complete: '05/12', tinh_trang_dau_vao: 'Suy hao', huong_xu_ly: 'Hàn lại', is_clps_7n_bt: true }],
        totals: { bt_late: 0, tk_late: 0, total_late: 0, cll30n: 1, clps7n: 1 },
        truncated: { bt_late: false, tk_late: false, cll30n: false },
      },
      { profile: userProfile }
    );
    assertPlainTextClean(rDetCll);
    assert.ok(JSON.stringify(rDetCll.card).includes('CLPS 7N'));
    assert.equal(rDetCll.pendingIntent, null);

    // Trả lời "ok cảm ơn" -> đóng hội thoại ấm áp, thoát kpi_followup
    const rNo = await svc.requestNestsuReply('ok cảm ơn', {
      profile: userProfile,
      history: [],
      pendingIntent: rBoth.pendingIntent,
    });
    assert.equal(rNo.pendingIntent, null);
    assert.ok(rNo.text.includes('Dạ rõ rồi'));

    // Trả lời "có" khi offered='both' và tổng > 10 -> hỏi chọn 3 nút
    const rBig = await svc.requestNestsuReply('có', {
      profile: tlProfile,
      history: [],
      pendingIntent: { type: 'kpi_followup', month: '2026-12', scope: 'team', target: 'Nguyễn Hồng Phong', offered: 'both', lateCount: 8, cllCount: 6 },
    });
    assert.equal(rBig.pendingIntent.type, 'kpi_followup');
    assert.ok(rBig.actions.some((a) => a.label === 'Gửi cả 2'));

    // Trả lời "quy trình" -> thoát kpi_followup sang menu Quy Trình
    const rEsc = await svc.requestNestsuReply('quy trình', {
      profile: userProfile,
      history: [],
      pendingIntent: rBoth.pendingIntent,
    });
    assert.equal(rEsc.pendingIntent, null);
    assert.equal(rEsc.tag, 'Quy Trình');
  });

  console.log(`\n[OK] Toàn bộ ${passed} nhóm kiểm thử NestSu KPI & Code.gs đều đạt.`);
})().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
