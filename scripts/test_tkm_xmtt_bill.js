#!/usr/bin/env node
/**
 * scripts/test_tkm_xmtt_bill.js — Kiểm thử:
 * 1. Ma trận phân quyền Card theo Chức danh (src/utils/cardPermissions.ts)
 * 2. Tiện ích GPS (src/services/deviceLocation.ts) & chuẩn hóa ảnh (src/utils/imageUploadHelper.ts)
 * 3. Đồng bộ cột O (Chức danh) trong fetchFullEmployeeProfile (src/services/sheetAuthService.ts)
 * 4. Backend Code.gs: Hoàn Tất TKM/XMTT (GID 1668046687 + Drive upload) & Phối Hợp Thu Bill (GID 0 & 1100152201)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

const memoryStorage = new Map();
const mockPlatform = { OS: 'web' };
const mockModules = {
  'react-native': { Platform: mockPlatform },
  'expo-location': {
    Accuracy: { High: 5, Balanced: 3 },
    hasServicesEnabledAsync: async () => true,
    requestForegroundPermissionsAsync: async () => ({ status: 'granted' }),
    getCurrentPositionAsync: async () => ({
      coords: { latitude: 10.776889, longitude: 106.700806, accuracy: 12 },
    }),
    getLastKnownPositionAsync: async () => null,
  },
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
        getDisplayValues: () => slice().map((r) => r.map((v) => (v instanceof Date ? v.toISOString() : String(v ?? '')))),
        setNumberFormat: () => range,
        setValue: (v) => {
          while (data.length < r1) data.push(new Array(headers.length).fill(''));
          data[r1 - 1][c1 - 1] = v;
          return range;
        },
        createTextFinder: (needle) => {
          let entire = false;
          const finder = {
            matchEntireCell: (flag) => { entire = Boolean(flag); return finder; },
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

function makeGasHarness(sessions) {
  const tkmHeaders = [
    'ID',
    'Ta\u0301c Vu\u0323', // NFD giống sheet thực tế
    'Email',
    'MSNV',
    'Account Inside',
    'SHD',
    'Hình Ảnh 1',
    'Hình Ảnh 2',
    'Ngày Cập Nhật',
    'Kết Quả',
    'Ghi Chú',
    'Location',
    'Address of Location',
    'Địa chỉ KH',
    'Đánh Giá Xác Thực',
  ];
  const tkmSheet = makeSheetMock('Hoàn Tất Ca', tkmHeaders, 1668046687);
  const billClearSheet = makeSheetMock(
    'Clear Tín Hiệu',
    ['ID', 'Họ và Tên', 'Mail', 'SHD', 'MAC', 'Kết quả', 'Ngày cập nhật'],
    0
  );
  const billReissueSheet = makeSheetMock(
    'Cấp Lại Tín Hiệu',
    ['ID', 'Họ và Tên', 'Mail', 'SHD', 'Kết quả', 'Ngày cập nhật'],
    1100152201
  );

  const uploadedFiles = [];
  const propsStore = new Map();
  let fileSeq = 100;
  const driveFolder = {
    getId: () => 'FOLDER_XMTT_01',
    getName: () => 'NextSu_XMTT_Images',
    isTrashed: () => false,
    setSharing: () => {},
    createFile: (blob) => {
      const id = `DRIVE_FILE_${++fileSeq}`;
      const rec = { id, name: blob.name, mime: blob.mime, bytesLen: blob.bytes.length, shared: false };
      uploadedFiles.push(rec);
      return {
        getId: () => id,
        setSharing: () => { rec.shared = true; },
      };
    },
  };

  const code = fs.readFileSync(path.resolve(ROOT, 'backend/Code.gs'), 'utf8');
  const ctx = vm.createContext({
    console: { log: () => {}, warn: () => {}, error: () => {} },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (propsStore.has(k) ? propsStore.get(k) : null),
        setProperty: (k, v) => { propsStore.set(k, String(v)); },
      }),
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
      Permission: { VIEW: 'VIEW' },
      getFolderById: (id) => (id === 'FOLDER_XMTT_01' ? driveFolder : null),
      getFoldersByName: () => ({ hasNext: () => false, next: () => driveFolder }),
      createFolder: () => driveFolder,
    },
    Utilities: {
      base64Decode: (b64) => Buffer.from(b64, 'base64'),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name }),
      formatDate: () => '20261217_120000',
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        getContent: () => txt,
        setMimeType: () => ({ getContent: () => txt }),
      }),
    },
    SpreadsheetApp: {
      flush: () => {},
      openById: (id) => {
        if (id === '1Sw-qSbLzvVdcW4rj7ywEZBEzKI6w5M82EQeYJUpdx7M') {
          return { getSheets: () => [tkmSheet] };
        }
        if (id === '1dXsWnon9myjDlcWM6BRLqDt_pxWBmTYFgb17k7R24vc') {
          return { getSheets: () => [billClearSheet, billReissueSheet] };
        }
        throw new Error('Unexpected sheet id: ' + id);
      },
    },
    Session: { getScriptTimeZone: () => 'Asia/Ho_Chi_Minh' },
    __sessions: sessions,
  });

  const api = vm.runInContext(
    `${code}
     requireSession_ = function(token, emailHint) {
       return __sessions[String(emailHint || token || '').toLowerCase()] || null;
     };
     sessionEmailFast_ = function(token, emailHint) {
       const s = requireSession_(token, emailHint);
       return s ? s.email : null;
     };
     ;({
       handleJsonApi_,
       apiTkmXmttSubmit,
       apiTkmXmttStatus,
       apiBillClearSubmit,
       apiBillReissueSubmit,
       apiBillClearStatus,
       apiBillReissueStatus,
       authorizeTkmXmttDrive,
       billRandomMac_,
     });`,
    ctx
  );

  return { api, tkmSheet, billClearSheet, billReissueSheet, uploadedFiles };
}

(async () => {
  const perms = loadTsModule('src/utils/cardPermissions.ts');
  const loc = loadTsModule('src/services/deviceLocation.ts');
  const img = loadTsModule('src/utils/imageUploadHelper.ts');
  const auth = loadTsModule('src/services/sheetAuthService.ts');

  let passed = 0;
  async function test(name, fn) {
    await fn();
    passed++;
    console.log(`[PASS] ${name}`);
  }

  await test('cardPermissions: CB Kỹ thuật TKBT & Hỗ trợ KT chỉ thấy nhóm Kỹ thuật, KHÔNG thấy Phối Hợp Thu Bill', () => {
    for (const title of ['CB Kỹ thuật TKBT', 'CB Hỗ trợ kỹ thuật tại nhà KH']) {
      const m = perms.getCardVisibility({ role: 'User', title });
      assert.equal(m.canSeeTechCards, true);
      assert.equal(m.canSeeBillCollection, false);
      assert.equal(m.canSeeSos, false);
      assert.equal(m.canSeeOsp, false);
      assert.equal(m.canSeeAssignWork, true);
      assert.equal(m.canSeeSchedule, true);
      assert.equal(m.canSeeRequests, true);
      assert.equal(m.hasAnyCard, true);
      assert.equal(perms.canExecuteTaskTab('TKM_XMTT', { role: 'User', title }), true);
      assert.equal(perms.canExecuteTaskTab('DEPLOY_SUPPORT', { role: 'User', title }), true);
      assert.equal(perms.canExecuteTaskTab('BILL_COLLECTION', { role: 'User', title }), false);
      assert.equal(perms.canExecuteTaskTab('OSP', { role: 'User', title }), false);
    }
  });

  await test('cardPermissions: CB Chăm sóc & PT khách hàng CHỈ thấy mục Phối Hợp Thu Bill (hỗ trợ NFD/khoảng trắng)', () => {
    for (const title of [
      'CB Chăm sóc & PT khách hàng',
      '  cb chăm sóc&pt   khách hàng ',
      'CB Chăm sóc & PT khách hàng'.normalize('NFD'),
    ]) {
      const m = perms.getCardVisibility({ role: 'User', title });
      assert.equal(m.canSeeTechCards, false);
      assert.equal(m.canSeeBillCollection, true);
      assert.equal(m.canSeeSos, false);
      assert.equal(m.canSeeOsp, false);
      assert.equal(m.canSeeAssignWork, false);
      assert.equal(m.canSeeSchedule, false);
      assert.equal(m.canSeeRequests, true);
      assert.equal(m.hasAnyCard, true);
      assert.equal(perms.canExecuteTaskTab('BILL_COLLECTION', { role: 'User', title }), true);
      assert.equal(perms.canExecuteTaskTab('TKM_XMTT', { role: 'User', title }), false);
      assert.equal(perms.canExecuteTaskTab('DEPLOY_SUPPORT', { role: 'User', title }), false);
    }
  });

  await test('cardPermissions: QL Quản lý đối tác & Đội trưởng thấy hết; Chức danh trống không thấy gì (kể cả Admin)', () => {
    for (const title of ['Đội trưởng Triển khai bảo trì', 'QL Quản lý đối tác']) {
      const m = perms.getCardVisibility({ role: 'User', title });
      assert.equal(m.canSeeTechCards, true);
      assert.equal(m.canSeeBillCollection, true);
      assert.equal(m.canSeeSos, true);
      assert.equal(m.canSeeAssignWork, true);
      assert.equal(m.canSeeSchedule, true);
      assert.equal(m.canSeeRequests, true);
      assert.equal(m.canSeeOsp, false);
      assert.equal(m.hasAnyCard, true);
    }
    const adminLead = perms.getCardVisibility({
      role: 'Admin',
      title: 'Đội trưởng Triển khai bảo trì',
    });
    assert.equal(adminLead.canSeeTechCards, true);
    assert.equal(adminLead.canSeeBillCollection, true);
    assert.equal(adminLead.canSeeSos, true);
    assert.equal(adminLead.canSeeOsp, true);
    assert.equal(perms.canExecuteTaskTab('OSP', { role: 'Admin', title: 'Đội trưởng Triển khai bảo trì' }), true);

    // Quy tắc 4: Chức danh trống -> không thấy gì (kể cả role Admin)
    for (const role of ['User', 'Admin']) {
      const empty = perms.getCardVisibility({ role, title: '' });
      assert.equal(empty.hasAnyCard, false);
      assert.equal(empty.canSeeTechCards, false);
      assert.equal(empty.canSeeBillCollection, false);
      assert.equal(empty.canSeeSos, false);
      assert.equal(empty.canSeeOsp, false);
      assert.equal(empty.canSeeAssignWork, false);
      assert.equal(empty.canSeeSchedule, false);
      assert.equal(empty.canSeeRequests, false);
    }

    const other = perms.getCardVisibility({ role: 'User', title: 'Tổ viên' });
    assert.equal(other.hasAnyCard, false);

    // Xác nhận ChatBot NESTSU luôn render không giới hạn chức danh trong App.tsx
    const appSrc = fs.readFileSync(path.resolve(ROOT, 'App.tsx'), 'utf8');
    assert.ok(appSrc.includes('<NestsuChatbot profile={profile} />'), 'NestsuChatbot phải luôn hiển thị khi đã đăng nhập');
  });

  await test('deviceLocation & imageUploadHelper: validate tọa độ, web geolocation mock & chuẩn hóa ảnh Data URI', async () => {
    assert.equal(loc.formatLocationCoords(10.7768891, 106.7008064), '10.776889, 106.700806');
    assert.equal(loc.isValidLocationString('10.776889, 106.700806'), true);
    assert.equal(loc.isValidLocationString('91.0, 106.7'), false);
    assert.equal(loc.isValidLocationString('abc, def'), false);

    const origNav = global.navigator;
    Object.defineProperty(global, 'navigator', {
      configurable: true,
      value: {
        geolocation: {
          getCurrentPosition: (ok) =>
            ok({ coords: { latitude: 10.801234, longitude: 106.654321, accuracy: 15 } }),
        },
      },
    });
    try {
      const r = await loc.getCurrentDeviceLocation();
      assert.equal(r.ok, true);
      assert.equal(r.coords, '10.801234, 106.654321');
    } finally {
      Object.defineProperty(global, 'navigator', { configurable: true, value: origNav });
    }

    assert.equal(
      await img.normalizePickedImageToDataUri({ base64: 'AAAA', mimeType: 'image/png' }),
      'data:image/png;base64,AAAA'
    );
    assert.equal(
      await img.normalizePickedImageToDataUri({ base64: 'data:image/jpg;base64,BBBB' }),
      'data:image/jpeg;base64,BBBB'
    );
    assert.equal(await img.normalizePickedImageToDataUri({}), null);
  });

  await test('sheetAuthService.fetchFullEmployeeProfile đọc đúng cột O (Chức danh)', async () => {
    const row = new Array(31).fill('');
    row[4] = 'Nguyễn Văn B';
    row[5] = '2002';
    row[6] = 'PNC01.B';
    row[10] = 'b@fpt.net';
    row[12] = 'Active';
    row[14] = 'CB Chăm sóc & PT khách hàng';
    const csv = `${new Array(31).fill('H').join(',')}\n${row.join(',')}\n`;
    const origFetch = global.fetch;
    global.fetch = async () => ({ ok: true, status: 200, text: async () => csv });
    try {
      const full = await auth.fetchFullEmployeeProfile('b@fpt.net');
      assert.equal(full.title, 'CB Chăm sóc & PT khách hàng');
      assert.equal(perms.getCardVisibility({ role: 'User', title: full.title }).canSeeBillCollection, true);
    } finally {
      global.fetch = origFetch;
    }
  });

  await test('Code.gs TKM_XMTT: TKM không cần ảnh/GPS, XMTT upload 2 ảnh Drive + GPS, chặn CSKH, khớp NFD header & status', () => {
    const sessions = {
      'ktv@fpt.net': { email: 'ktv@fpt.net', role: 'User', emp: { profile: { name: 'KTV A', code: '1001', inside: 'PNC01.KTVA', title: 'CB Kỹ thuật TKBT' } } },
      'ktv2@fpt.net': { email: 'ktv2@fpt.net', role: 'User', emp: { profile: { name: 'KTV B', code: '1002', inside: 'PNC01.KTVB', title: 'CB Kỹ thuật TKBT' } } },
      'cskh@fpt.net': { email: 'cskh@fpt.net', role: 'User', emp: { profile: { name: 'CSKH', code: '1003', inside: 'PNC01.CSKH', title: 'CB Chăm sóc & PT khách hàng' } } },
    };
    const { api, tkmSheet, uploadedFiles } = makeGasHarness(sessions);

    // CSKH bị chặn TKM/XMTT
    const rCskh = api.apiTkmXmttSubmit('', 'Triển Khai Mới', 'SGH111111', '', '', '', 'cskh@fpt.net');
    assert.equal(rCskh.ok, false);
    assert.equal(rCskh.forbidden, true);

    // Triển Khai Mới (không cần ảnh & GPS)
    const rTkm = api.apiTkmXmttSubmit('', 'Triển Khai Mới', 'SGH111111', '', '', '', 'ktv@fpt.net');
    assert.equal(rTkm.ok, true);
    assert.equal(rTkm.id, '1');
    assert.equal(tkmSheet.data.length, 2);
    assert.equal(tkmSheet.data[1][1], 'Triển Khai Mới');
    assert.equal(tkmSheet.data[1][11], ''); // Location trống cho TKM

    // Gửi trùng SHD + TKM cùng người -> resume
    const rResume = api.apiTkmXmttSubmit('', 'Triển Khai Mới', 'SGH111111', '', '', '', 'ktv@fpt.net');
    assert.equal(rResume.ok, true);
    assert.equal(rResume.resumed, true);
    assert.equal(rResume.id, '1');

    // Người khác gửi trùng SHD đang chờ -> từ chối
    const rConflict = api.apiTkmXmttSubmit('', 'Triển Khai Mới', 'SGH111111', '', '', '', 'ktv2@fpt.net');
    assert.equal(rConflict.ok, false);

    // Xác Minh Thông Tin thiếu ảnh / GPS bị từ chối
    const sampleImg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
    assert.equal(api.apiTkmXmttSubmit('', 'Xác Minh Thông Tin', 'SGH222222', '', sampleImg, '10.77, 106.70', 'ktv@fpt.net').ok, false);
    assert.equal(api.apiTkmXmttSubmit('', 'Xác Minh Thông Tin', 'SGH222222', sampleImg, sampleImg, 'bad-loc', 'ktv@fpt.net').ok, false);

    // Xác Minh Thông Tin hợp lệ -> upload 2 ảnh Drive công khai & lưu tọa độ
    const rXmtt = api.apiTkmXmttSubmit('', 'Xác Minh Thông Tin', 'SGH222222', sampleImg, sampleImg, '10.776889, 106.700806', 'ktv@fpt.net');
    assert.equal(rXmtt.ok, true);
    assert.equal(rXmtt.id, '2');
    assert.match(rXmtt.image1Url, /^https:\/\/lh3\.googleusercontent\.com\/d\/DRIVE_FILE_/);
    assert.match(rXmtt.image2Url, /^https:\/\/lh3\.googleusercontent\.com\/d\/DRIVE_FILE_/);
    assert.equal(uploadedFiles.length, 2);
    assert.equal(uploadedFiles.every((f) => f.shared), true);
    assert.equal(tkmSheet.data[2][11], '10.776889, 106.700806');

    // Kiểm tra trạng thái & ghi chú đánh giá xác thực
    tkmSheet.data[2][9] = 'Hoàn tất';
    tkmSheet.data[2][10] = 'OK';
    tkmSheet.data[2][14] = 'Hợp lệ';
    const st = api.apiTkmXmttStatus('', '2', 'ktv@fpt.net');
    assert.equal(st.ok, true);
    assert.equal(st.pending, false);
    assert.equal(st.status, 'Hoàn tất');
    assert.equal(st.note, 'OK • Đánh giá xác thực: Hợp lệ');
  });

  await test('Code.gs BILL_COLLECTION: RBAC CSKH/Lead/Admin, Clear sinh MAC, Reissue khớp ID Clear & routing handleJsonApi_', () => {
    const sessions = {
      'ktv@fpt.net': { email: 'ktv@fpt.net', role: 'User', emp: { profile: { name: 'KTV', email: 'ktv@fpt.net', title: 'CB Kỹ thuật TKBT' } } },
      'cskh@fpt.net': { email: 'cskh@fpt.net', role: 'User', emp: { profile: { name: 'CSKH', email: 'cskh@fpt.net', title: 'CB Chăm sóc & PT khách hàng' } } },
      'lead@fpt.net': { email: 'lead@fpt.net', role: 'User', emp: { profile: { name: 'Lead', email: 'lead@fpt.net', title: 'Đội trưởng Triển khai bảo trì' } } },
      'empty@fpt.net': { email: 'empty@fpt.net', role: 'Admin', emp: { profile: { name: 'Empty', email: 'empty@fpt.net', title: '' } } },
    };
    const { api, billClearSheet, billReissueSheet } = makeGasHarness(sessions);

    // KTV thường & tài khoản Chức danh trống bị chặn Phối Hợp Thu Bill
    const rKtv = api.apiBillClearSubmit('', 'SGH888888', 'ktv@fpt.net');
    assert.equal(rKtv.ok, false);
    assert.equal(rKtv.forbidden, true);
    const rEmpty = api.apiBillClearSubmit('', 'SGH888888', 'empty@fpt.net');
    assert.equal(rEmpty.ok, false);
    assert.equal(rEmpty.forbidden, true);

    // Chưa Clear mà bấm Cấp lại -> từ chối
    const rReissueEarly = api.apiBillReissueSubmit('', 'SGH888888', 'cskh@fpt.net');
    assert.equal(rReissueEarly.ok, false);
    assert.match(rReissueEarly.msg, /chưa có bên Clear Tín Hiệu/i);

    // CSKH gửi Clear Tín Hiệu -> tạo ID=1 + MAC unicast ngẫu nhiên
    const rClear = JSON.parse(
      api.handleJsonApi_({ action: 'billClearSubmit', token: '', shd: 'sgh888888', email: 'cskh@fpt.net' }).getContent()
    );
    assert.equal(rClear.ok, true);
    assert.equal(rClear.id, '1');
    assert.equal(billClearSheet.data.length, 2);
    assert.match(String(billClearSheet.data[1][4]), /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/);

    // Gửi trùng Clear đang chờ -> resume
    const rClearResume = api.apiBillClearSubmit('', 'SGH888888', 'cskh@fpt.net');
    assert.equal(rClearResume.ok, true);
    assert.equal(rClearResume.resumed, true);
    assert.equal(rClearResume.id, '1');

    // Đội trưởng bấm Cấp lại tín hiệu -> dùng lại đúng ID=1 từ Clear Tín Hiệu
    const rReissue = JSON.parse(
      api.handleJsonApi_({ action: 'billReissueSubmit', token: '', shd: 'SGH888888', email: 'lead@fpt.net' }).getContent()
    );
    assert.equal(rReissue.ok, true);
    assert.equal(rReissue.id, '1');
    assert.equal(billReissueSheet.data.length, 2);

    // Kiểm tra status Clear & Reissue qua handleJsonApi_
    const stClear = JSON.parse(
      api.handleJsonApi_({ action: 'billClearStatus', token: '', id: '1', shd: 'SGH888888', email: 'cskh@fpt.net' }).getContent()
    );
    assert.equal(stClear.ok, true);
    assert.equal(stClear.pending, true);

    billReissueSheet.data[1][4] = 'Đã cấp lại thành công';
    const stReissue = JSON.parse(
      api.handleJsonApi_({ action: 'billReissueStatus', token: '', id: '1', shd: 'SGH888888', email: 'lead@fpt.net' }).getContent()
    );
    assert.equal(stReissue.ok, true);
    assert.equal(stReissue.pending, false);
    assert.equal(stReissue.status, 'Đã cấp lại thành công');
  });

  console.log(`\nTất cả ${passed} bài kiểm thử TKM/XMTT, Phối Hợp Thu Bill và Phân quyền Card đều ĐẠT.`);
})().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
