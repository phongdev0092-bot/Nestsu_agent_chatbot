#!/usr/bin/env node
/**
 * scripts/test_recall_cap_port.js — Kiểm thử chức năng Thu/Cấp Port (đặc biệt Cấp Port):
 * 1. Cấu hình nguyên nhân Cấp Port / Thu Hồi Port trong src/config.ts
 * 2. Backend Code.gs (Sheet ID 1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M, GID 966043489):
 *    - Khớp 12 cột gồm tiêu đề dấu NFD thực tế ("Ta\u0301c Vu\u0323", "Nga\u0300y C\u00e2\u0323p Nh\u00e2\u0323t")
 *    - Cấp Port: ID = MAX+1, Tác Vụ = "Cấp Port", Email/MSNV/Account Inside từ tài khoản đăng nhập,
 *      SHD bắt buộc & tự ghi hoa, Tập Điểm & Port 1..16, Nguyên Nhân 1 ("Triển Khai Mới- CDD" / "KPDV" / "Khác: ..."),
 *      Ngày Cập Nhật tự điền, Kết Quả = "Chưa xử lý", Thao Tác = "Chưa xử lý"
 *    - Validation từ chối: thiếu SHD, SHD không hợp lệ, thiếu Tập Điểm, Port ngoài 1..16, chọn Khác nhưng rỗng, sai nguyên nhân của tác vụ
 *    - Thu Hồi Port: vẫn hoạt động ổn định với Tác Vụ = "Thu Hồi Port" và nguyên nhân riêng
 *    - Tra cứu trạng thái recallPortStatus_: nhận diện pending cho "Chưa xử lý" và hoàn tất khi cập nhật "Đã xử lý" / "Đã xử lí" / "Không thành công"
 * 3. Kiểm tra giao diện HomeScreen.tsx không ẩn ô SHD khi chọn Cấp Port và đổi danh sách nguyên nhân đúng chế độ
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

function loadConfigTs() {
  const fullPath = path.resolve(ROOT, 'src/config.ts');
  const source = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });
  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled.outputText);
  fn(mod.exports, require, mod, fullPath, path.dirname(fullPath));
  return mod.exports.CONFIG;
}

function makeSheetMock(name, headers, gid, initialRows = []) {
  const data = [headers.slice(), ...initialRows.map((r) => r.slice())];
  const formats = [];
  let maxRows = Math.max(20, data.length + 10);
  return {
    data,
    formats,
    getName: () => name,
    getSheetId: () => gid,
    getLastRow: () => data.length,
    getLastColumn: () => headers.length,
    getMaxRows: () => maxRows,
    insertRowsAfter: (_a, n) => { maxRows += n; },
    getRange: (r1, c1, nr = 1, nc = 1) => {
      const slice = () => {
        const out = [];
        for (let i = 0; i < nr; i++) {
          const src = data[r1 - 1 + i] || [];
          const row = [];
          for (let j = 0; j < nc; j++) row.push(src[c1 - 1 + j] ?? '');
          out.push(row);
        }
        return out;
      };
      const range = {
        getValues: () => slice(),
        getDisplayValues: () =>
          slice().map((r) => r.map((v) => (v instanceof Date ? v.toISOString() : String(v ?? '')))),
        setNumberFormat: (fmt) => {
          formats.push({ r: r1, c: c1, fmt });
          return range;
        },
        setValue: (v) => {
          while (data.length < r1) data.push(new Array(headers.length).fill(''));
          data[r1 - 1][c1 - 1] = v;
          return range;
        },
        createTextFinder: (needle) => {
          let entire = false;
          const finder = {
            matchEntireCell: (flag) => {
              entire = Boolean(flag);
              return finder;
            },
            findAll: () => {
              const hits = [];
              const target = String(needle || '').toLowerCase();
              for (let i = 0; i < nr; i++) {
                const rowIdx = r1 + i;
                const src = data[rowIdx - 1] || [];
                for (let j = 0; j < nc; j++) {
                  const cellVal = String(src[c1 - 1 + j] ?? '').toLowerCase();
                  const ok = entire ? cellVal === target : cellVal.includes(target);
                  if (ok) hits.push({ getRow: () => rowIdx, getColumn: () => c1 + j });
                }
              }
              return hits;
            },
          };
          return finder;
        },
      };
      return range;
    },
  };
}

function makeGasHarness(initialRows = []) {
  // Exact live headers including NFD accents on col 2 ("Tác Vụ") and col 10 ("Ngày Cập Nhật")
  const recallHeaders = [
    'ID',
    'Ta\u0301c Vu\u0323',
    'Email',
    'MSNV',
    'Account Inside',
    'SHD',
    'Tập Điểm',
    'Port',
    'Nguyên Nhân 1',
    'Nga\u0300y C\u00e2\u0323p Nh\u00e2\u0323t',
    'Kết Quả',
    'Thao Tác',
  ];
  const recallSheet = makeSheetMock('Thu/Cấp Port', recallHeaders, 966043489, initialRows);
  const spreadsheets = {
    '1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M': {
      getSheets: () => [recallSheet],
    },
  };

  const cacheStore = new Map();
  cacheStore.set('S_tok_ktv', 'ktv.a@fpt.net|User');

  const sandbox = {
    console: { log: () => {}, warn: () => {}, error: () => {} },
    SpreadsheetApp: {
      openById: (id) => {
        if (!spreadsheets[id]) throw new Error('Unknown sheet ' + id);
        return spreadsheets[id];
      },
      flush: () => {},
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {},
        releaseLock: () => {},
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cacheStore.has(k) ? cacheStore.get(k) : null),
        put: (k, v) => cacheStore.set(k, String(v)),
        remove: (k) => cacheStore.delete(k),
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: () => 'test-pepper', setProperty: () => {} }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        _txt: txt,
        setMimeType() { return this; },
        getContent() { return this._txt; },
      }),
    },
  };

  vm.createContext(sandbox);
  const code = fs.readFileSync(path.resolve(ROOT, 'backend/Code.gs'), 'utf8');
  vm.runInContext(code, sandbox, { filename: 'Code.gs' });

  // Override requireSession_ to simulate authenticated employee profile
  sandbox.requireSession_ = (token, emailHint) => {
    if (token === 'tok_ktv' || emailHint === 'ktv.a@fpt.net') {
      return {
        email: 'ktv.a@fpt.net',
        emp: {
          profile: {
            code: '001234',
            inside: 'PNC01.KTVA',
            name: 'Nguyen Van A',
            title: 'CB Kỹ thuật TKBT',
          },
        },
      };
    }
    return null;
  };

  return { sandbox, recallSheet };
}

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}\n        ${err && err.stack ? err.stack : err}`);
    process.exitCode = 1;
  }
}

console.log('Running Thu/Cấp Port tests...');

test('config.ts có đủ danh sách nguyên nhân riêng cho Cấp Port và Thu Hồi Port', () => {
  const cfg = loadConfigTs();
  assert.equal(cfg.RECALL_PORT_SHEET_ID, '1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M');
  assert.equal(cfg.RECALL_PORT_SHEET_GID, 966043489);
  assert.deepEqual(cfg.CAP_PORT_CAUSE_OPTIONS, ['Triển Khai Mới- CDD', 'KPDV', 'Khác']);
  assert.deepEqual(cfg.RECALL_PORT_CAUSE_OPTIONS, ['KH cũ dọn đi', 'HD cũ đã hủy', 'Khác']);
});

test('Cấp Port ghi đúng 12 cột (ID=MAX+1, Tác Vụ=Cấp Port, SHD ghi hoa, Chưa xử lý)', () => {
  const { sandbox, recallSheet } = makeGasHarness([
    ['34', 'Thu Hồi Port', 'old@fpt.net', '000001', 'PNC01.OLD', 'SGH000001', 'BDGP001', '12', 'HD cũ đã hủy', '21/12/2026 14:47:58', 'Đã xử lý', 'Đã xử lý'],
  ]);

  const res = sandbox.apiRecallPortSubmit(
    'tok_ktv',
    'TAP_DIEM',
    'sgh123456',
    'bdgp017,HO',
    4,
    'Triển Khai Mới- CDD',
    '',
    'ktv.a@fpt.net',
    'Cấp Port'
  );

  assert.equal(res.ok, true);
  assert.equal(res.id, '35');
  assert.equal(res.task, 'Cấp Port');
  assert.equal(res.status, 'Chưa xử lý');
  assert.equal(res.shd, 'SGH123456 • BDGP017 (P.4)');

  const row = recallSheet.data[2];
  assert.equal(row[0], '35');                  // ID = MAX + 1
  assert.equal(row[1], 'Cấp Port');            // Tác Vụ (NFD col)
  assert.equal(row[2], 'ktv.a@fpt.net');       // Email
  assert.equal(row[3], '001234');              // MSNV
  assert.equal(row[4], 'PNC01.KTVA');          // Account Inside
  assert.equal(row[5], 'SGH123456');           // SHD (auto uppercase)
  assert.equal(row[6], 'BDGP017');             // Tập Điểm
  assert.equal(row[7], '4');                   // Port
  assert.equal(row[8], 'Triển Khai Mới- CDD'); // Nguyên Nhân 1
  assert.equal(Object.prototype.toString.call(row[9]), '[object Date]'); // Ngày Cập Nhật (auto Date)
  assert.ok(!Number.isNaN(row[9].getTime()));
  assert.equal(row[10], 'Chưa xử lý');         // Kết Quả
  assert.equal(row[11], 'Chưa xử lý');         // Thao Tác
});

test('Cấp Port hỗ trợ nguyên nhân KPDV và Khác (yêu cầu ghi rõ)', () => {
  const { sandbox, recallSheet } = makeGasHarness([]);

  const r1 = sandbox.apiRecallPortSubmit('tok_ktv', 'TAP_DIEM', 'sgf888999', 'SGTD01', 16, 'KPDV', '', 'ktv.a@fpt.net', 'Cấp Port');
  assert.equal(r1.ok, true);
  assert.equal(r1.id, '1');
  assert.equal(recallSheet.data[1][8], 'KPDV');

  const r2 = sandbox.apiRecallPortSubmit('tok_ktv', 'TAP_DIEM', 'sgf888998', 'SGTD02', 2, 'Khác', 'Bổ sung port nhánh mới', 'ktv.a@fpt.net', 'Cấp Port');
  assert.equal(r2.ok, true);
  assert.equal(r2.id, '2');
  assert.equal(recallSheet.data[2][8], 'Khác: Bổ sung port nhánh mới');

  // Từ chối khi chọn Khác nhưng để trống mô tả
  const rEmptyOther = sandbox.apiRecallPortSubmit('tok_ktv', 'TAP_DIEM', 'sgf888997', 'SGTD02', 2, 'Khác', '   ', 'ktv.a@fpt.net', 'Cấp Port');
  assert.equal(rEmptyOther.ok, false);
  assert.match(rEmptyOther.msg, /nguyên nhân khác/i);
});

test('Cấp Port chặn thiếu SHD, SHD sai định dạng, thiếu Tập Điểm, Port ngoài 1..16, và sai nguyên nhân', () => {
  const { sandbox } = makeGasHarness([]);

  const missingShd = sandbox.apiRecallPortSubmit('tok_ktv', 'TAP_DIEM', '', 'SGTD01', 1, 'KPDV', '', 'ktv.a@fpt.net', 'Cấp Port');
  assert.equal(missingShd.ok, false);
  assert.match(missingShd.msg, /SHD/i);

  const shortShd = sandbox.apiRecallPortSubmit('tok_ktv', 'TAP_DIEM', 'AB', 'SGTD01', 1, 'KPDV', '', 'ktv.a@fpt.net', 'Cấp Port');
  assert.equal(shortShd.ok, false);

  const missingTd = sandbox.apiRecallPortSubmit('tok_ktv', 'TAP_DIEM', 'SGH123456', '', 1, 'KPDV', '', 'ktv.a@fpt.net', 'Cấp Port');
  assert.equal(missingTd.ok, false);

  const badPort = sandbox.apiRecallPortSubmit('tok_ktv', 'TAP_DIEM', 'SGH123456', 'SGTD01', 17, 'KPDV', '', 'ktv.a@fpt.net', 'Cấp Port');
  assert.equal(badPort.ok, false);

  const wrongCause = sandbox.apiRecallPortSubmit('tok_ktv', 'TAP_DIEM', 'SGH123456', 'SGTD01', 5, 'KH cũ dọn đi', '', 'ktv.a@fpt.net', 'Cấp Port');
  assert.equal(wrongCause.ok, false);
  assert.match(wrongCause.msg, /Cấp Port/);
});

test('handleJsonApi_ route recallPortSubmit truyền đúng task=Cấp Port và shd', () => {
  const { sandbox, recallSheet } = makeGasHarness([]);
  const out = sandbox.handleJsonApi_({
    action: 'recallPortSubmit',
    token: 'tok_ktv',
    email: 'ktv.a@fpt.net',
    searchBy: 'TAP_DIEM',
    task: 'Cấp Port',
    shd: 'sgdl112233',
    tapDiem: 'SGTD99',
    port: 8,
    cause: 'Triển Khai Mới - CDD', // cho phép biến thể khoảng trắng quanh dấu '-'
    other: '',
  });
  const parsed = JSON.parse(out.getContent());
  assert.equal(parsed.ok, true);
  assert.equal(parsed.task, 'Cấp Port');
  assert.equal(recallSheet.data[1][1], 'Cấp Port');
  assert.equal(recallSheet.data[1][5], 'SGDL112233');
  assert.equal(recallSheet.data[1][8], 'Triển Khai Mới- CDD');
});

test('Thu Hồi Port vẫn giữ nguyên hành vi (Tác Vụ=Thu Hồi Port, nguyên nhân riêng, Chưa xử lý)', () => {
  const { sandbox, recallSheet } = makeGasHarness([]);
  const res = sandbox.apiRecallPortSubmit('tok_ktv', 'SHD', 'sgh999111', '', '', 'KH cũ dọn đi', '', 'ktv.a@fpt.net', 'Thu Hồi Port');
  assert.equal(res.ok, true);
  assert.equal(res.task, 'Thu Hồi Port');
  assert.equal(res.shd, 'SGH999111');
  assert.equal(recallSheet.data[1][1], 'Thu Hồi Port');
  assert.equal(recallSheet.data[1][5], 'SGH999111');
  assert.equal(recallSheet.data[1][6], '');
  assert.equal(recallSheet.data[1][7], '');
  assert.equal(recallSheet.data[1][8], 'KH cũ dọn đi');
  assert.equal(recallSheet.data[1][10], 'Chưa xử lý');
  assert.equal(recallSheet.data[1][11], 'Chưa xử lý');
});

test('recallPortStatus_ trả pending=true khi Chưa xử lý và cập nhật gọn khi Đã xử lý / Không thành công', () => {
  const { sandbox, recallSheet } = makeGasHarness([]);
  const created = sandbox.apiRecallPortSubmit('tok_ktv', 'TAP_DIEM', 'SGH555666', 'SGTD05', 3, 'KPDV', '', 'ktv.a@fpt.net', 'Cấp Port');
  assert.equal(created.ok, true);

  const st1 = sandbox.apiRecallPortStatus('tok_ktv', created.id, 'ktv.a@fpt.net');
  assert.equal(st1.ok, true);
  assert.equal(st1.status, 'Chưa xử lý');
  assert.equal(st1.note, '');
  assert.equal(st1.pending, true);

  // Mô phỏng nhân sự xử lý thành công ("Đã xử lý" giống nhau ở cả 2 cột -> không lặp note)
  recallSheet.data[1][10] = 'Đã xử lý';
  recallSheet.data[1][11] = 'Đã xử lý';
  const st2 = sandbox.apiRecallPortStatus('tok_ktv', created.id, 'ktv.a@fpt.net');
  assert.equal(st2.ok, true);
  assert.equal(st2.status, 'Đã xử lý');
  assert.equal(st2.note, '');
  assert.equal(st2.pending, false);

  // Mô phỏng xử lý thất bại kèm lý do ở Thao Tác
  recallSheet.data[1][10] = 'Không thành công';
  recallSheet.data[1][11] = 'Không thành công : Port đang có tín hiệu';
  const st3 = sandbox.apiRecallPortStatus('tok_ktv', created.id, 'ktv.a@fpt.net');
  assert.equal(st3.ok, true);
  assert.equal(st3.status, 'Không thành công');
  assert.equal(st3.note, 'Không thành công : Port đang có tín hiệu');
  assert.equal(st3.pending, false);
});

test('HomeScreen.tsx luôn hiện ô SHD tự ghi hoa cho Cấp Port và dùng CAP_PORT_CAUSE_OPTIONS', () => {
  const ui = fs.readFileSync(path.resolve(ROOT, 'src/components/HomeScreen.tsx'), 'utf8');
  assert.ok(!ui.includes("!(activeTab === 'RECALL_PORT' && recallSearchBy === 'TAP_DIEM')"), 'Không được ẩn ô SHD khi ở chế độ Cấp Port');
  assert.ok(ui.includes('CONFIG.CAP_PORT_CAUSE_OPTIONS'), 'Phải dùng CONFIG.CAP_PORT_CAUSE_OPTIONS cho Cấp Port');
  assert.ok(ui.includes('onChangeText={(text) => setShd(text.toUpperCase())}'), 'Ô SHD phải tự động ghi hoa toàn bộ');
  assert.ok(ui.includes("action: 'recallPortSubmit'") && ui.includes('task: taskLabel') && ui.includes('shd: cleanShd'), 'Payload recallPortSubmit phải gửi task và shd');
});

if (process.exitCode && process.exitCode !== 0) {
  console.error(`\nThu/Cấp Port tests FAILED.`);
  process.exit(process.exitCode);
}
console.log(`\nALL ${passed}/${passed} Thu/Cấp Port tests PASSED.`);
