#!/usr/bin/env node
/**
 * scripts/test_nestsu_billing.js — Kiểm thử tự động cho luồng Chatbot NestSu Liệt Kê Cước & Code.gs.
 */
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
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
  const customRequire = (spec) => {
    if (Object.prototype.hasOwnProperty.call(mockModules, spec)) return mockModules[spec];
    if (spec.startsWith('.')) {
      const base = path.resolve(path.dirname(fullPath), spec);
      for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`]) {
        if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
          return cand.endsWith('.ts') || cand.endsWith('.tsx')
            ? loadTsModule(path.relative(ROOT, cand))
            : require(cand);
        }
      }
    }
    return require(spec);
  };
  new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled.outputText)(
    mod.exports, customRequire, mod, fullPath, path.dirname(fullPath)
  );
  return mod.exports;
}

global.window = { location: { hostname: 'localhost' } };
const svc = loadTsModule('src/services/nestsuChatService.ts');

const userProfile = {
  email: 'an@fpt.net',
  name: 'Nguyễn Văn An',
  code: '0010',
  inside: 'PNC01.AN',
  role: 'User',
  title: 'Kỹ thuật viên',
};

function assertNoInternalLeak(reply) {
  const dump = JSON.stringify(reply);
  assert.ok(!dump.includes('**'), `Không được chứa markdown ** trong reply cước: ${dump}`);
  assert.ok(!/inside\.fpt|pc inside|inside báo|quản lý kế toán|data retrieval|selenium|chrome/i.test(dump),
    `Không được lộ flow/thuật ngữ nội bộ trên UI: ${dump}`);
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
  console.log('=== Kiểm thử NestSu Liệt Kê Cước & Code.gs ===');

  await test('detectBillingIntent & parseBillingFollowUpChoice', () => {
    assert.deepEqual(svc.detectBillingIntent('cước SGAFN8012'), { shd: 'SGAFN8012' });
    assert.deepEqual(svc.detectBillingIntent('liệt kê cước sgafn8012'), { shd: 'SGAFN8012' });
    assert.deepEqual(svc.detectBillingIntent('kiểm tra nợ cước SGAEH4810'), { shd: 'SGAEH4810' });
    assert.deepEqual(svc.detectBillingIntent('xem cước'), { shd: null });
    assert.equal(svc.detectBillingIntent('gói cước internet'), null);
    assert.equal(svc.detectBillingIntent('xin chào'), null);

    assert.equal(svc.parseBillingFollowUpChoice('có'), 'yes');
    assert.equal(svc.parseBillingFollowUpChoice('gửi đi'), 'yes');
    assert.equal(svc.parseBillingFollowUpChoice('ok'), 'yes');
    assert.equal(svc.parseBillingFollowUpChoice('liệt kê cước'), 'yes');
    assert.equal(svc.parseBillingFollowUpChoice('xem cước'), 'yes');
    assert.equal(svc.parseBillingFollowUpChoice('không'), 'no');
    assert.equal(svc.parseBillingFollowUpChoice('ok cảm ơn'), 'no');
    assert.equal(svc.parseBillingFollowUpChoice('thôi nhé'), 'no');
    assert.equal(svc.parseBillingFollowUpChoice('quy trình'), 'other');
  });

  await test('buildBillingReply: đủ trạng thái (PREPAID, POSTPAID, NỢ, NO_DATA, UNAVAILABLE) và không lộ Inside', () => {
    // Ảnh 1: Trả trước Internet + FPT Play ngày 22/07/2026
    const rPre = svc.buildBillingReply({
      status: 'PREPAID_PAID',
      query: 'SGAFN8012',
      subscriber_code: 'SGFDL-260721-8012',
      httt: 'Qua Ngan hang',
      prepaid_primary: { noi_dung: 'Trả trước Internet', date: '22/07/2026', so_tien: 1134000, da_tt: 1134000 },
      prepaid_items: [
        { noi_dung: 'Trả trước Internet', date: '22/07/2026', so_tien: 1134000, da_tt: 1134000 },
        { noi_dung: 'Trả trước truyền hình FPT Play', date: '22/07/2026', so_tien: 480000, da_tt: 480000 },
      ],
      unpaid: { bill_count: 0, total_amount: 0, rows: [] },
      recent_rows: [
        { noi_dung: 'Trả trước Internet', date: '22/07/2026', so_tien: 1134000, da_tt: 1134000, channel: 'Trừ đặt cọc' },
      ],
      pager: { current_page: 1, total_pages: 1, has_more: false, scanned_rows: 3 },
    });
    assertNoInternalLeak(rPre);
    const preTxt = JSON.stringify(rPre.card);
    assert.ok(preTxt.includes('Trả trước Internet từ ngày 22/07/2026'));
    assert.ok(preTxt.includes('Trả trước truyền hình FPT Play'));
    assert.ok(preTxt.includes('1,134,000đ'));
    assert.ok(rPre.followUpText);

    // Ảnh 3: Trả sau không nợ
    const rPost = svc.buildBillingReply({
      status: 'POSTPAID_PAID',
      query: 'SGAEH4810',
      subscriber_code: 'SGFDL-161021-406',
      warning: '15-V.VIP-Khong goi nhac cuoc, thanh toan Auto',
      monthly_fee: { period_display: '11/2026', total_amount: 230000, total_paid: 230000, items: [{ noi_dung: 'Cuoc Internet 2026.11', so_tien: 230000 }] },
      previous_prepaid: { noi_dung: 'Trả trước Internet', date: '15/01/2026' },
      unpaid: { bill_count: 0, total_amount: 0, rows: [] },
      recent_rows: [],
      pager: { current_page: 1, total_pages: 2, has_more: true, scanned_rows: 20 },
    });
    assertNoInternalLeak(rPost);
    const postTxt = JSON.stringify(rPost.card);
    assert.ok(postTxt.includes('KH không nợ cước và đang trả sau'));
    assert.ok(postTxt.includes('230,000đ'));
    assert.ok(postTxt.includes('15/01/2026'));
    assert.ok(postTxt.includes('trang 1/2'));

    // Trả sau nợ cước
    const rDebt = svc.buildBillingReply({
      status: 'POSTPAID_UNPAID',
      query: 'SGAEH4810',
      monthly_fee: { period_display: '11/2026', total_amount: 230000, items: [{ noi_dung: 'Cuoc Internet 2026.11', so_tien: 230000 }] },
      unpaid: {
        bill_count: 2,
        total_amount: 330000,
        rows: [
          { noi_dung: 'Cuoc Internet 2026.11', period_display: '11/2026', so_tien: 230000, da_tt: 0, unpaid_amount: 230000 },
          { noi_dung: 'Cuoc Internet 2026.10', period_display: '10/2026', so_tien: 230000, da_tt: 130000, unpaid_amount: 100000 },
        ],
      },
      overpaid_count: 1,
      unparseable_count: 1,
      recent_rows: [],
      pager: { current_page: 1, total_pages: 1, has_more: false, scanned_rows: 2 },
    });
    assertNoInternalLeak(rDebt);
    const debtTxt = JSON.stringify(rDebt.card);
    assert.ok(debtTxt.includes('KH nợ cước và đang trả sau'));
    assert.ok(debtTxt.includes('2 bill · 330,000đ'));
    assert.ok(debtTxt.includes('Cuoc Internet 2026.11'));
    assert.ok(debtTxt.includes('Cuoc Internet 2026.10'));
    assert.ok(debtTxt.includes('Nộp dư'));

    // NO_DATA & UNAVAILABLE & null
    const rNd = svc.buildBillingReply({ status: 'NO_DATA', query: 'SGAFN8012' });
    assertNoInternalLeak(rNd);
    assert.ok(rNd.text.includes('Không tìm thấy dữ liệu cước'));

    const rUn = svc.buildBillingReply(null, { shd: 'SGAFN8012' });
    assertNoInternalLeak(rUn);
    assert.equal(rUn.isError, true);
    assert.ok(rUn.actions.some((a) => a.actionKey === 'bill:run:SGAFN8012'));
  });

  await test('Menu Cước, shd_followup, billing_shd & đi thẳng qua Code.gs', async () => {
    const rMenu = svc.resolveNestsuMenuAction('tracuu:cuoc', userProfile);
    assertNoInternalLeak(rMenu);
    assert.equal(rMenu.pendingIntent.type, 'billing_shd');

    // Khi đang ở billing_shd mà gõ SHD -> phải tra cước (bill:SGAFN8012), không tra Thông Tin HĐ
    gasHandler = async (p) => {
      if (p.action === 'nestsuEnqueue') {
        assert.equal(p.query, 'bill:SGAFN8012');
        return { ok: true, jobId: 'NS-B1' };
      }
      if (p.action === 'nestsuStatus') {
        return { ok: true, status: 'DONE', result: { type: 'bill', status: 'NO_DATA', query: 'SGAFN8012' } };
      }
    };
    const rInBill = await svc.requestNestsuReply('SGAFN8012', {
      profile: userProfile,
      history: [],
      pendingIntent: { type: 'billing_shd' },
    });
    assertNoInternalLeak(rInBill);
    assert.equal(platformCalls.length, 0);
    assert.equal(gasCalls[0].query, 'bill:SGAFN8012');

    // Sau Thông Tin HĐ trả lời "không" -> đóng ấm áp
    const rNo = await svc.requestNestsuReply('ok cảm ơn', {
      profile: userProfile,
      history: [],
      pendingIntent: { type: 'shd_followup', shd: 'SGAFN8012' },
    });
    assert.equal(rNo.pendingIntent, null);
    assert.ok(rNo.text.includes('Dạ rõ rồi'));

    // "gói cước" vẫn vào Bán Hàng
    const rPkg = await svc.requestNestsuReply('gói cước', { profile: userProfile, history: [] });
    assert.equal(rPkg.tag, 'Bán Hàng');

    // Đang ở billing_shd gõ "hủy" -> thoát
    const rCancel = await svc.requestNestsuReply('hủy', {
      profile: userProfile,
      history: [],
      pendingIntent: { type: 'billing_shd' },
    });
    assert.equal(rCancel.pendingIntent, null);
  });

  await test('Code.gs detectNestsuQuery_ cho bill:SG...', () => {
    const code = fs.readFileSync(path.resolve(ROOT, 'backend/Code.gs'), 'utf8');
    new vm.Script(code, { filename: 'Code.gs' });
    const ctx = vm.createContext({ console });
    const { detectNestsuQuery_ } = vm.runInContext(`${code}\n;({ detectNestsuQuery_ });`, ctx);

    assert.deepEqual({ ...detectNestsuQuery_('bill:sgafn8012') }, { kind: 'bill', value: 'bill:SGAFN8012', shd: 'SGAFN8012' });
    assert.deepEqual({ ...detectNestsuQuery_('BILL: SGAEH4810') }, { kind: 'bill', value: 'bill:SGAEH4810', shd: 'SGAEH4810' });
    assert.equal(detectNestsuQuery_('bill:INVALID'), null);
    assert.equal(detectNestsuQuery_('bill:SG12'), null);
    assert.equal(detectNestsuQuery_('SGAFN8012').kind, 'shd');
  });

  await test('Hóa đơn Đã Hủy Hóa Đơn (VD SGH263406 66,000đ) KHÔNG tính nợ cước, chỉ ghi chú nhỏ Hủy Hóa Đơn', () => {
    const pyScript = `
import json, sys
sys.path.insert(0, r'${path.resolve(ROOT, 'chatbot_server').replace(/\\/g, '\\\\')}')
from inside_lookup import analyze_billing_rows

rows = [
    {'STT': '16', 'Nội dung': 'Cuoc Internet 2025.10', 'Hóa đơn': 'M25SG05689188', 'Ngày Phát Hành': '31/10/2025 00:00:00', 'Loại hóa đơn': 'Hóa đơn điện tử', 'Số tiền': '272,600', 'Đã TT': '272,600', 'Ghi chú': 'M-Service-Online\\n16/11/2025\\n04:26:19'},
    {'STT': '17', 'Nội dung': 'Trả trước Cloud Camera Recare', 'Hóa đơn': 'U24SG00778959', 'Ngày Phát Hành': '03/05/2024 00:00:00', 'Loại hóa đơn': 'Hóa đơn điện tử', 'Số tiền': '132,000', 'Đã TT': '132,000', 'Ghi chú': 'M-Service-Online\\n13/05/2024\\n22:11:26'},
    {'STT': '21', 'Nội dung': '1T Tra truoc truyen hinh', 'Hóa đơn': 'USGG0587710', 'Ngày Phát Hành': '04/01/2019 00:00:00', 'Loại hóa đơn': 'Hóa đơn giấy', 'Số tiền': '66,000', 'Đã TT': '0', 'Ghi chú': 'Đã Hủy Hóa Đơn\\nIn BB thay thế'},
]
out = analyze_billing_rows(rows, shd='SGH263406')

# Trường hợp dòng mới nhất bị hủy là Trả trước -> không được tính là đang trả trước hoặc nợ
rows_newest_cancelled = [
    {'STT': '1', 'Nội dung': 'Trả trước Internet', 'Hóa đơn': 'U26SG001', 'Ngày Phát Hành': '20/12/2026 00:00:00', 'Loại hóa đơn': 'Hóa đơn điện tử', 'Số tiền': '1,200,000', 'Đã TT': '0', 'Ghi chú': 'Đã Hủy Hóa Đơn'},
    {'STT': '2', 'Nội dung': 'Cuoc Internet 2026.11', 'Hóa đơn': 'M26SG002', 'Ngày Phát Hành': '30/11/2026 00:00:00', 'Loại hóa đơn': 'Hóa đơn điện tử', 'Số tiền': '230,000', 'Đã TT': '230,000', 'Ghi chú': 'ZaloPay Billing\\n05/12/2026 10:00:00'},
]
out2 = analyze_billing_rows(rows_newest_cancelled, shd='SGH263406')
print(json.dumps({'out': out, 'out2': out2}, ensure_ascii=False))
`;
    const stdout = execFileSync('python', ['-c', pyScript], { encoding: 'utf8' });
    const { out, out2 } = JSON.parse(stdout);

    assert.equal(out.status, 'POSTPAID_PAID');
    assert.equal(out.unpaid.bill_count, 0);
    assert.equal(out.unpaid.total_amount, 0);
    assert.equal(out.cancelled.bill_count, 1);
    assert.equal(out.cancelled.total_amount, 66000);
    assert.equal(out.cancelled.rows[0].noi_dung, '1T Tra truoc truyen hinh');
    assert.equal(out.cancelled.rows[0].is_cancelled, true);

    assert.equal(out2.status, 'POSTPAID_PAID');
    assert.equal(out2.payment_mode, 'postpaid');
    assert.equal(out2.unpaid.bill_count, 0);
    assert.equal(out2.cancelled.bill_count, 1);

    const reply = svc.buildBillingReply(out);
    assertNoInternalLeak(reply);
    const dump = JSON.stringify(reply);
    assert.ok(dump.includes('KH không nợ cước và đang trả sau'));
    assert.ok(dump.includes('Không nợ cước'));
    assert.ok(dump.includes('Hủy Hóa Đơn'));
    assert.ok(dump.includes('không tính nợ'));
    assert.ok(!dump.includes('còn 1 bill nợ'));
    assert.ok(!dump.includes('Tổng bill nợ'));
  });

  console.log(`\n[OK] Toàn bộ ${passed} nhóm kiểm thử NestSu Cước đều đạt.`);
})().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
