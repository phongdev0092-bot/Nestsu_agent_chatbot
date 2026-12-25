#!/usr/bin/env node
/**
 * scripts/test_ht_truoc_bt_sau.js — Kiểm thử tính năng "HT Trước - BT Sau":
 * 1. Cấu hình CONFIG (SheetID 1dXsWnon9myjDlcWM6BRLqDt_pxWBmTYFgb17k7R24vc, GID 1991119284)
 * 2. Service htTruocBtSauService.ts: chuẩn hóa SHD tự ghi hoa, kiểm tra form, tạo tin nhắn gợi ý chủ động
 * 3. Phân quyền cardPermissions.ts cho tab HT_TRUOC_BT_SAU
 * 4. Backend Code.gs (VM): cú pháp, không trùng hàm, NFD header, RBAC, ID tự sinh duy nhất không trùng lặp,
 *    upload 2 ảnh lên Google Drive, ép cố định Tác Vụ = "Hoàn tất trước Bảo Trì sau"
 * 5. Tích hợp UI HomeScreen.tsx & HtTruocBtSauView.tsx
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

const memoryStorage = new Map();
const mockModules = {
  'react-native': { Platform: { OS: 'web' } },
  '@react-native-async-storage/async-storage': {
    default: {
      async getItem(k) { return memoryStorage.has(k) ? memoryStorage.get(k) : null; },
      async setItem(k, v) { memoryStorage.set(k, String(v)); },
      async removeItem(k) { memoryStorage.delete(k); },
    },
  },
  'expo-crypto': {},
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

function makeSheetMock(name, headers, gid, initialRows = []) {
  const data = [headers.slice(), ...initialRows.map((r) => r.slice())];
  let maxRows = Math.max(20, data.length + 10);
  return {
    data,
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
        setNumberFormat: () => range,
        setValue: (v) => {
          while (data.length < r1) data.push(new Array(headers.length).fill(''));
          data[r1 - 1][c1 - 1] = v;
          return range;
        },
      };
      return range;
    },
  };
}

function makeGasHarness(sessions) {
  // Exact row 1 headers verified from live Google Sheet (bao gồm NFD "Tác Vụ" & Ngay_Hen_lai / Gio_Hen_lai)
  const htBtHeaders = [
    'ID',
    'Ta\u0301c Vu\u0323',
    'Email',
    'MSNV',
    'Account Inside',
    'SHD',
    'Nguyên Nhân',
    'Hinh_anh_1',
    'Hinh_anh_2',
    'Ngay_Hen_lai',
    'Gio_Hen_lai',
  ];
  const htBtSheet = makeSheetMock('HT Trước - BT Sau', htBtHeaders, 1991119284);

  const scriptProps = new Map();
  const driveFiles = [];
  let fileSeq = 1;
  const fakeFolder = {
    getId: () => 'FOLDER_HTBT_01',
    getName: () => 'NextSu_HTTruoc_BTSau_Images',
    isTrashed: () => false,
    setSharing: () => {},
    createFile: (blob) => {
      const fid = `DRV_HTBT_${fileSeq++}`;
      driveFiles.push({ id: fid, name: blob.name, mime: blob.mime, bytesLen: blob.bytes.length });
      return {
        getId: () => fid,
        setSharing: () => {},
      };
    },
  };

  const sandbox = {
    console: { log: () => {}, error: () => {}, warn: () => {} },
    Logger: { log: () => {} },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {},
        releaseLock: () => {},
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (scriptProps.has(k) ? scriptProps.get(k) : null),
        setProperty: (k, v) => { scriptProps.set(k, String(v)); },
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: () => null,
        put: () => {},
        remove: () => {},
      }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        text: txt,
        setMimeType() { return this; },
      }),
    },
    Utilities: {
      base64Decode: (b64) => Buffer.from(b64, 'base64'),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name }),
      formatDate: () => '20261225_160500',
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
      Permission: { VIEW: 'VIEW' },
      getFolderById: (id) => (id === 'FOLDER_HTBT_01' ? fakeFolder : null),
      getFoldersByName: () => ({ hasNext: () => false, next: () => fakeFolder }),
      createFolder: () => fakeFolder,
    },
    SpreadsheetApp: {
      flush: () => {},
      openById: (id) => {
        if (id === '1dXsWnon9myjDlcWM6BRLqDt_pxWBmTYFgb17k7R24vc') {
          return { getSheets: () => [htBtSheet] };
        }
        throw new Error('Unexpected openById: ' + id);
      },
    },
  };

  const codePath = path.join(ROOT, 'backend', 'Code.gs');
  const codeText = fs.readFileSync(codePath, 'utf8');

  // Kiểm tra cú pháp & đảm bảo 0 hàm khai báo trùng tên trong Code.gs
  new vm.Script(codeText, { filename: 'Code.gs' });
  const fnNames = [...codeText.matchAll(/^function\s+([A-Za-z0-9_$]+)\s*\(/gm)].map((m) => m[1]);
  const dupFns = fnNames.filter((n, idx) => fnNames.indexOf(n) !== idx);
  assert.deepEqual(dupFns, [], `Code.gs không được có hàm trùng tên: ${dupFns.join(', ')}`);

  vm.createContext(sandbox);
  vm.runInContext(codeText, sandbox, { filename: 'Code.gs' });

  // Override requireSession_ trong VM để kiểm thử RBAC & ghi Sheet độc lập
  sandbox.requireSession_ = (token, emailHint) => {
    const key = token || emailHint;
    return sessions[key] || null;
  };

  return { sandbox, htBtSheet, driveFiles, scriptProps };
}

const TINY_JPG_DATA_URI = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAg=';
const TINY_PNG_DATA_URI = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=';

async function main() {
  let passed = 0;
  function step(name, fn) {
    fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  }

  const { CONFIG } = loadTsModule('src/config.ts');
  const perms = loadTsModule('src/utils/cardPermissions.ts');
  const svc = loadTsModule('src/services/htTruocBtSauService.ts');

  console.log('=== Kiểm thử HT Trước - BT Sau ===');

  step('1. CONFIG chứa đúng SheetID, GID, Tác Vụ mặc định và 2 Nguyên nhân', () => {
    assert.equal(CONFIG.HT_TRUOC_BT_SAU_SHEET_ID, '1dXsWnon9myjDlcWM6BRLqDt_pxWBmTYFgb17k7R24vc');
    assert.equal(CONFIG.HT_TRUOC_BT_SAU_GID, 1991119284);
    assert.equal(CONFIG.HT_TRUOC_BT_SAU_TASK_NAME, 'Hoàn tất trước Bảo Trì sau');
    assert.deepEqual([...CONFIG.HT_TRUOC_BT_SAU_CAUSE_OPTIONS], [
      'KHG hẹn lại',
      'KH liên hệ không được',
    ]);
  });

  step('2. normalizeHtBtShd tự ghi hoa toàn bộ & loại khoảng trắng', () => {
    assert.equal(svc.normalizeHtBtShd(' sgfdl-260721 '), 'SGFDL-260721');
    assert.equal(svc.normalizeHtBtShd('hnd 123456'), 'HND123456');
  });

  step('3. buildCustomerUnreachableSms điền đúng họ tên user đang đăng nhập', () => {
    const msg = svc.buildCustomerUnreachableSms('Nguyễn Hoàng Phong');
    assert.equal(
      msg,
      'Chào anh chị em là Nguyễn Hoàng Phong bên FPT Telecom. Em nhận thông tin wifi nhà anh/chị cần bảo trì. Tuy nhiên, liên hệ anh chị không được. Phiền anh chị gọi lại em hoặc tổng đài FPT Telecom. Em cảm ơn'
    );
    const fallback = svc.buildCustomerUnreachableSms('   ');
    assert.ok(!fallback.includes('{'), 'Không còn placeholder chưa thay thế');
    assert.ok(fallback.includes('bên FPT Telecom'));
  });

  step('4. isUnreachableCause chỉ trả true với "KH liên hệ không được"', () => {
    assert.equal(svc.isUnreachableCause('KH liên hệ không được'), true);
    assert.equal(svc.isUnreachableCause('KHG hẹn lại'), false);
    assert.equal(svc.isUnreachableCause(''), false);
  });

  step('5. validateHtTruocBtSauForm chặn đầy đủ lỗi thiếu SHD, Nguyên nhân, Ngày/Giờ hẹn lại, Hinh_anh_1, Hinh_anh_2', () => {
    assert.equal(
      svc.validateHtTruocBtSauForm({
        shd: '',
        cause: 'KHG hẹn lại',
        rescheduleDateIso: '2026-12-26',
        rescheduleTime: '09:30',
        image1DataUri: TINY_JPG_DATA_URI,
        image2DataUri: TINY_PNG_DATA_URI,
      }).ok,
      false
    );
    assert.equal(
      svc.validateHtTruocBtSauForm({
        shd: 'sg123456',
        cause: 'Nguyên nhân lạ',
        image1DataUri: TINY_JPG_DATA_URI,
        image2DataUri: TINY_PNG_DATA_URI,
      }).ok,
      false
    );
    // KHG hẹn lại thiếu Ngày hoặc Giờ phải chặn
    assert.equal(
      svc.validateHtTruocBtSauForm({
        shd: 'sg123456',
        cause: 'KHG hẹn lại',
        rescheduleDateIso: '',
        rescheduleTime: '09:30',
        image1DataUri: TINY_JPG_DATA_URI,
        image2DataUri: TINY_PNG_DATA_URI,
      }).ok,
      false
    );
    assert.equal(
      svc.validateHtTruocBtSauForm({
        shd: 'sg123456',
        cause: 'KHG hẹn lại',
        rescheduleDateIso: '2026-12-26',
        rescheduleTime: '',
        image1DataUri: TINY_JPG_DATA_URI,
        image2DataUri: TINY_PNG_DATA_URI,
      }).ok,
      false
    );
    assert.equal(
      svc.validateHtTruocBtSauForm({
        shd: 'sg123456',
        cause: 'KHG hẹn lại',
        rescheduleDateIso: '2026-02-30', // ngày không tồn tại
        rescheduleTime: '09:30',
        image1DataUri: TINY_JPG_DATA_URI,
        image2DataUri: TINY_PNG_DATA_URI,
      }).ok,
      false
    );
    const okRescheduled = svc.validateHtTruocBtSauForm({
      shd: 'sg123456',
      cause: 'KHG hẹn lại',
      rescheduleDateIso: '2026-12-26',
      rescheduleTime: '9:05',
      image1DataUri: TINY_JPG_DATA_URI,
      image2DataUri: TINY_PNG_DATA_URI,
    });
    assert.equal(okRescheduled.ok, true);
    assert.equal(okRescheduled.rescheduleDateVn, '26/12/2026');
    assert.equal(okRescheduled.normalizedRescheduleTime, '09:05');

    assert.equal(
      svc.validateHtTruocBtSauForm({
        shd: 'sg123456',
        cause: 'KH liên hệ không được',
        image1DataUri: '',
        image2DataUri: TINY_PNG_DATA_URI,
      }).ok,
      false
    );
    assert.equal(
      svc.validateHtTruocBtSauForm({
        shd: 'sg123456',
        cause: 'KH liên hệ không được',
        image1DataUri: TINY_JPG_DATA_URI,
        image2DataUri: '',
      }).ok,
      false
    );
    const ok = svc.validateHtTruocBtSauForm({
      shd: 'sgfdl12345',
      cause: 'KH liên hệ không được',
      image1DataUri: TINY_JPG_DATA_URI,
      image2DataUri: TINY_PNG_DATA_URI,
    });
    assert.equal(ok.ok, true);
    assert.equal(ok.normalizedShd, 'SGFDL12345');
    assert.equal(ok.normalizedCause, 'KH liên hệ không được');
    assert.equal(ok.rescheduleDateVn, '');
    assert.equal(ok.normalizedRescheduleTime, '');
  });

  step('6. Phân quyền cardPermissions cho HT_TRUOC_BT_SAU theo đúng nhóm Kỹ thuật & Quản lý', () => {
    assert.equal(perms.canExecuteTaskTab('HT_TRUOC_BT_SAU', { role: 'User', title: 'CB Kỹ thuật TKBT' }), true);
    assert.equal(perms.canExecuteTaskTab('HT_TRUOC_BT_SAU', { role: 'User', title: 'CB Hỗ trợ kỹ thuật tại nhà KH' }), true);
    assert.equal(perms.canExecuteTaskTab('HT_TRUOC_BT_SAU', { role: 'Admin', title: 'Đội trưởng Triển khai bảo trì' }), true);
    assert.equal(perms.canExecuteTaskTab('HT_TRUOC_BT_SAU', { role: 'User', title: 'QL Quản lý đối tác' }), true);
    assert.equal(perms.canExecuteTaskTab('HT_TRUOC_BT_SAU', { role: 'User', title: 'CB Chăm sóc & PT khách hàng' }), false);
    assert.equal(perms.canExecuteTaskTab('HT_TRUOC_BT_SAU', { role: 'Admin', title: '' }), false);
  });

  const sessions = {
    'tech@fpt.net': {
      email: 'tech@fpt.net',
      role: 'User',
      emp: {
        profile: {
          email: 'tech@fpt.net',
          name: 'Nguyễn Văn A',
          code: '00123456',
          inside: 'PNC01.ANV1',
          title: 'CB Kỹ thuật TKBT',
        },
      },
    },
    'cskh@fpt.net': {
      email: 'cskh@fpt.net',
      role: 'User',
      emp: {
        profile: {
          email: 'cskh@fpt.net',
          name: 'Trần Thị B',
          code: '00999999',
          inside: 'CSKH.BTT',
          title: 'CB Chăm sóc & PT khách hàng',
        },
      },
    },
    'empty@fpt.net': {
      email: 'empty@fpt.net',
      role: 'Admin',
      emp: {
        profile: {
          email: 'empty@fpt.net',
          name: 'User Không Chức Danh',
          code: '00888888',
          inside: 'PNC01.TEST',
          title: '',
        },
      },
    },
  };

  const { sandbox, htBtSheet, driveFiles } = makeGasHarness(sessions);

  step('7. Backend Code.gs: chặn phiên hết hạn, CSKH và Chức danh trống', () => {
    const rExpired = JSON.parse(
      sandbox.handleJsonApi_({
        action: 'htTruocBtSauSubmit',
        email: 'unknown@fpt.net',
        shd: 'SGFDL001',
        cause: 'KHG hẹn lại',
        image1: TINY_JPG_DATA_URI,
        image2: TINY_PNG_DATA_URI,
      }).text
    );
    assert.equal(rExpired.ok, false);
    assert.equal(rExpired.expired, true);

    const rCskh = JSON.parse(
      sandbox.handleJsonApi_({
        action: 'htTruocBtSauSubmit',
        email: 'cskh@fpt.net',
        shd: 'SGFDL001',
        cause: 'KHG hẹn lại',
        image1: TINY_JPG_DATA_URI,
        image2: TINY_PNG_DATA_URI,
      }).text
    );
    assert.equal(rCskh.ok, false);
    assert.equal(rCskh.forbidden, true);

    const rEmpty = JSON.parse(
      sandbox.handleJsonApi_({
        action: 'htTruocBtSauSubmit',
        email: 'empty@fpt.net',
        shd: 'SGFDL001',
        cause: 'KHG hẹn lại',
        image1: TINY_JPG_DATA_URI,
        image2: TINY_PNG_DATA_URI,
      }).text
    );
    assert.equal(rEmpty.ok, false);
    assert.equal(rEmpty.forbidden, true);
  });

  step('8. Backend Code.gs: ghi đủ 11 cột (gồm Ngay_Hen_lai & Gio_Hen_lai), ép Tác Vụ cố định, upload 2 ảnh Drive & sinh ID duy nhất', () => {
    const r1 = JSON.parse(
      sandbox.handleJsonApi_({
        action: 'htTruocBtSauSubmit',
        email: 'tech@fpt.net',
        shd: 'sgfdl260721',
        cause: 'KH liên hệ không được',
        image1: TINY_JPG_DATA_URI,
        image2: TINY_PNG_DATA_URI,
      }).text
    );
    assert.equal(r1.ok, true);
    assert.equal(r1.id, '1');
    assert.equal(r1.task, 'Hoàn tất trước Bảo Trì sau');
    assert.equal(r1.shd, 'SGFDL260721');
    assert.equal(r1.cause, 'KH liên hệ không được');
    assert.equal(r1.rescheduleDate, '');
    assert.equal(r1.rescheduleTime, '');
    assert.match(r1.image1Url, /^https:\/\/lh3\.googleusercontent\.com\/d\/DRV_HTBT_/);
    assert.match(r1.image2Url, /^https:\/\/lh3\.googleusercontent\.com\/d\/DRV_HTBT_/);
    assert.equal(driveFiles.length, 2);
    assert.ok(driveFiles[0].name.includes('CuocGoiKH'));
    assert.ok(driveFiles[1].name.includes('TinNhanKH'));

    // Kiểm tra dòng đã ghi vào Sheet (KH liên hệ không được -> Ngay_Hen_lai & Gio_Hen_lai để trống)
    assert.equal(htBtSheet.data.length, 2);
    assert.deepEqual(htBtSheet.data[1], [
      1,
      'Hoàn tất trước Bảo Trì sau',
      'tech@fpt.net',
      '00123456',
      'PNC01.ANV1',
      'SGFDL260721',
      'KH liên hệ không được',
      r1.image1Url,
      r1.image2Url,
      '',
      '',
    ]);

    // KHG hẹn lại mà thiếu ngày/giờ phải bị backend từ chối
    const rMissingDate = JSON.parse(
      sandbox.handleJsonApi_({
        action: 'htTruocBtSauSubmit',
        email: 'tech@fpt.net',
        shd: 'sgh998877',
        cause: 'KHG hẹn lại',
        image1: TINY_JPG_DATA_URI,
        image2: TINY_PNG_DATA_URI,
      }).text
    );
    assert.equal(rMissingDate.ok, false);

    // Lần gửi thứ 2 (KHG hẹn lại đủ ngày & giờ): ID tăng lên 2 và lưu Ngay_Hen_lai / Gio_Hen_lai
    const r2 = JSON.parse(
      sandbox.handleJsonApi_({
        action: 'htTruocBtSauSubmit',
        email: 'tech@fpt.net',
        shd: 'sgh998877',
        cause: 'KHG hẹn lại',
        rescheduleDate: '2026-12-27',
        rescheduleTime: '14:30',
        image1: TINY_JPG_DATA_URI,
        image2: TINY_PNG_DATA_URI,
      }).text
    );
    assert.equal(r2.ok, true);
    assert.equal(r2.id, '2');
    assert.equal(r2.shd, 'SGH998877');
    assert.equal(r2.rescheduleDate, '27/12/2026');
    assert.equal(r2.rescheduleTime, '14:30');
    assert.equal(htBtSheet.data[2][9], '27/12/2026');
    assert.equal(htBtSheet.data[2][10], '14:30');

    // Giả lập dòng #2 bị xóa khỏi Sheet -> lần gửi thứ 3 vẫn sinh ID = 3 (KHÔNG trùng lặp ID cũ)
    htBtSheet.data.pop();
    const r3 = JSON.parse(
      sandbox.handleJsonApi_({
        action: 'htTruocBtSauSubmit',
        email: 'tech@fpt.net',
        shd: 'sgh112233',
        cause: 'KH hẹn lại', // chuẩn hóa thành KHG hẹn lại
        ngayHenLai: '28/12/2026',
        gioHenLai: '9:00',
        image1: TINY_JPG_DATA_URI,
        image2: TINY_PNG_DATA_URI,
      }).text
    );
    assert.equal(r3.ok, true);
    assert.equal(r3.id, '3');
    assert.equal(r3.cause, 'KHG hẹn lại');
    assert.equal(r3.rescheduleDate, '28/12/2026');
    assert.equal(r3.rescheduleTime, '09:00');
    assert.equal(htBtSheet.data[2][9], '28/12/2026');
    assert.equal(htBtSheet.data[2][10], '09:00');

    // Kiểm tra hàm cấp quyền Drive chạy sạch
    const authRes = sandbox.authorizeHtTruocBtSauDrive();
    assert.equal(authRes.ok, true);
    assert.equal(authRes.folderId, 'FOLDER_HTBT_01');
  });

  step('9. Kiểm tra tích hợp UI HomeScreen.tsx & HtTruocBtSauView.tsx (gồm Date/Time Picker hẹn lại)', () => {
    const homeSrc = fs.readFileSync(path.join(ROOT, 'src/components/HomeScreen.tsx'), 'utf8');
    const viewSrc = fs.readFileSync(path.join(ROOT, 'src/components/HtTruocBtSauView.tsx'), 'utf8');
    assert.ok(homeSrc.includes("openTaskTab('HT_TRUOC_BT_SAU')"));
    assert.ok(homeSrc.includes('HT Trước - BT Sau'));
    assert.ok(homeSrc.includes('<HtTruocBtSauView'));
    assert.ok(viewSrc.includes('Ngày hẹn lại'));
    assert.ok(viewSrc.includes('Giờ hẹn lại'));
    assert.ok(viewSrc.includes('Chọn ngày hẹn lại'));
    assert.ok(viewSrc.includes('Chọn giờ hẹn lại'));
    assert.ok(viewSrc.includes('Ảnh cuộc gọi KH'));
    assert.ok(viewSrc.includes('Ảnh tin nhắn cho KH'));
    assert.ok(viewSrc.includes('Tải gợi ý tin nhắn'));
    assert.ok(viewSrc.includes('Gửi yêu cầu'));
  });

  console.log(`\nTỔNG KẾT: ${passed}/${passed} kiểm thử HT Trước - BT Sau ĐẠT.`);
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
