#!/usr/bin/env node
/**
 * scripts/test_firmware_modem.js — Kiểm thử tự động cho tính năng Firmware Modem
 * (src/config.ts, src/services/firmwareModemService.ts, src/utils/cardPermissions.ts,
 *  src/components/HomeScreen.tsx, backend/Code.gs).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

const asyncStorageMap = new Map();
let mockedPlatformOs = 'android';
let openedUrls = [];
let gasMockHandler = async () => ({ ok: false, msg: 'not mocked' });

const mockModules = {
  '@react-native-async-storage/async-storage': {
    default: {
      async getItem(k) {
        return asyncStorageMap.has(k) ? asyncStorageMap.get(k) : null;
      },
      async setItem(k, v) {
        asyncStorageMap.set(k, String(v));
      },
      async removeItem(k) {
        asyncStorageMap.delete(k);
      },
    },
  },
  'react-native': {
    Platform: {
      get OS() {
        return mockedPlatformOs;
      },
    },
    Linking: {
      async openURL(url) {
        openedUrls.push(url);
        return true;
      },
    },
  },
  './sheetAuthService': {
    async callAppsScriptJsonApi(payload) {
      return gasMockHandler(payload);
    },
  },
};

const origResolveFilename = Module._resolveFilename;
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

  const prevRequire = mod.require.bind(mod);
  mod.require = function patchedRequire(req) {
    if (Object.prototype.hasOwnProperty.call(mockModules, req)) {
      return mockModules[req];
    }
    if (req.startsWith('.')) {
      const candidateTs = path.resolve(path.dirname(fullPath), `${req}.ts`);
      if (fs.existsSync(candidateTs)) {
        return loadTsModule(path.relative(ROOT, candidateTs));
      }
    }
    return prevRequire(req);
  };

  mod._compile(transpiled.outputText, fullPath);
  return mod.exports;
}

const { CONFIG } = loadTsModule('src/config.ts');
const fw = loadTsModule('src/services/firmwareModemService.ts');
const perms = loadTsModule('src/utils/cardPermissions.ts');

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

test('CONFIG chứa đúng Sheet ID, GID và URL cho Firmware Modem', () => {
  assert.equal(
    CONFIG.FIRMWARE_MODEM_SHEET_ID,
    '1LG1dlcpIS72cJYYIHvq9CYzqVu9pUCdwV-7nNaYZ9p8'
  );
  assert.equal(CONFIG.FIRMWARE_MODEM_GID, 0);
  assert.ok(
    CONFIG.FIRMWARE_MODEM_HTML_URL.includes(
      '1LG1dlcpIS72cJYYIHvq9CYzqVu9pUCdwV-7nNaYZ9p8/htmlview/sheet?headers=false&gid=0'
    )
  );
  assert.ok(
    CONFIG.FIRMWARE_MODEM_CSV_URL.includes(
      '1LG1dlcpIS72cJYYIHvq9CYzqVu9pUCdwV-7nNaYZ9p8/export?format=csv&gid=0'
    )
  );
});

test('unwrapGoogleRedirectUrl gỡ đúng link gốc từ Google Sheets htmlview', () => {
  const wrapped =
    'https://www.google.com/url?q=https://bit.ly/AX3000S-FW&amp;sa=D&amp;source=editors&amp;ust=123';
  assert.equal(fw.unwrapGoogleRedirectUrl(wrapped), 'https://bit.ly/AX3000S-FW');
  assert.equal(
    fw.unwrapGoogleRedirectUrl('https://bit.ly/AC1000F-FW53NN'),
    'https://bit.ly/AC1000F-FW53NN'
  );
});

test('resolveFirmwareDownloadUrl chuyển thẳng sang endpoint tải trực tiếp không mở trang xem trước', () => {
  const driveFile = fw.resolveFirmwareDownloadUrl(
    'https://drive.google.com/file/d/10PeXMjusxCVBc2lzwnEvc_AEmEzFjxm0/view?usp=sharing'
  );
  assert.equal(driveFile.valid, true);
  assert.equal(driveFile.directDownload, true);
  assert.equal(driveFile.isFolder, false);
  assert.equal(
    driveFile.downloadUrl,
    'https://drive.usercontent.google.com/download?id=10PeXMjusxCVBc2lzwnEvc_AEmEzFjxm0&export=download&confirm=t'
  );

  const driveOpen = fw.resolveFirmwareDownloadUrl(
    'https://drive.google.com/open?id=AbC_123-xy'
  );
  assert.equal(driveOpen.valid, true);
  assert.equal(driveOpen.directDownload, true);
  assert.equal(
    driveOpen.downloadUrl,
    'https://drive.usercontent.google.com/download?id=AbC_123-xy&export=download&confirm=t'
  );

  // Link bit.ly đã xác thực tải trực tiếp
  const ac1000f = fw.resolveFirmwareDownloadUrl('https://bit.ly/AC1000F-FW53NN');
  assert.equal(ac1000f.valid, true);
  assert.equal(ac1000f.directDownload, true);
  assert.equal(ac1000f.isFolder, false);
  assert.equal(ac1000f.fileName, 'tclinux_VT5.3.23920NN.bin');
  assert.equal(
    ac1000f.downloadUrl,
    'https://drive.usercontent.google.com/download?id=10PeXMjusxCVBc2lzwnEvc_AEmEzFjxm0&export=download&confirm=t'
  );

  // Link thư mục (AX3000S, AX3000C, Vigor_All) giữ dạng thư mục
  const ax3000s = fw.resolveFirmwareDownloadUrl('https://bit.ly/AX3000S-FW');
  assert.equal(ax3000s.valid, true);
  assert.equal(ax3000s.isFolder, true);
  assert.equal(ax3000s.directDownload, false);

  const ax3000c = fw.resolveFirmwareDownloadUrl('https://bit.ly/AX3000CV2-FW-New');
  assert.equal(ax3000c.valid, true);
  assert.equal(ax3000c.isFolder, true);
  assert.equal(ax3000c.directDownload, false);

  const dropbox = fw.resolveFirmwareDownloadUrl(
    'https://www.dropbox.com/s/test123/modem.bin?dl=0'
  );
  assert.equal(dropbox.valid, true);
  assert.equal(dropbox.directDownload, true);
  assert.equal(
    dropbox.downloadUrl,
    'https://www.dropbox.com/s/test123/modem.bin?dl=1'
  );

  // Link file nhị phân trực tiếp
  const directBin = fw.resolveFirmwareDownloadUrl('https://cdn.example.com/fw/g97.bin');
  assert.equal(directBin.valid, true);
  assert.equal(directBin.directDownload, true);
  assert.equal(directBin.fileName, 'g97.bin');

  // Chặn link nguy hiểm hoặc văn bản không phải URL
  assert.equal(fw.resolveFirmwareDownloadUrl('javascript:alert(1)').valid, false);
  assert.equal(fw.resolveFirmwareDownloadUrl('data:text/html,hi').valid, false);
  assert.equal(
    fw.resolveFirmwareDownloadUrl('Con này không có link, thí chủ đừng xin').valid,
    false
  );
  assert.equal(fw.resolveFirmwareDownloadUrl('').valid, false);
});

test('parseFirmwareHtmlView đọc đủ hyperlink rich-text, bỏ qua freezebar và nhận diện đúng tải thẳng vs thư mục', () => {
  const sampleHtml = `
    <table><tbody>
      <tr><th><div>1</div></th><td> Vendor</td><td>Model</td><td>Type</td><td>Firmware</td><td>Link</td><td>Cảnh báo!!!</td></tr>
      <tr><th class="freezebar-cell"></th><td class="freezebar-cell"></td><td class="freezebar-cell"></td></tr>
      <tr>
        <th><div>2</div></th>
        <td><span>Skyworth</span></td>
        <td><span>AX3000S</span></td>
        <td><span>Mesh Router</span></td>
        <td>V2.0.4</td>
        <td><a href="https://www.google.com/url?q=https://bit.ly/AX3000S-FW&amp;sa=D">AX3000S - Firmware này mới</a></td>
        <td></td>
      </tr>
      <tr>
        <th><div>3</div></th>
        <td><span>Foxconn</span></td>
        <td><span>AC1000F</span></td>
        <td><span>ONT GPON</span></td>
        <td>VT5.3.23920NN</td>
        <td><a href="https://www.google.com/url?q=https://bit.ly/AC1000F-FW53NN&amp;sa=D">https://bit.ly/AC1000F-FW53NN</a></td>
        <td>Warning: ACS rollback</td>
      </tr>
      <tr>
        <th><div>4</div></th>
        <td>Hisense</td>
        <td>AX3000HV2</td>
        <td>ONT GPON</td>
        <td>FT6.11.037hv</td>
        <td>Con này không có link, thí chủ đừng xin</td>
        <td></td>
      </tr>
      <tr><th><div>5</div></th><td></td><td></td><td></td><td></td><td></td><td></td></tr>
    </tbody></table>
  `;

  const items = fw.parseFirmwareHtmlView(sampleHtml);
  assert.equal(items.length, 3);

  assert.equal(items[0].vendor, 'Skyworth');
  assert.equal(items[0].isFolder, true);
  assert.equal(items[0].directDownload, false);
  assert.equal(items[0].linkUrl, 'https://bit.ly/AX3000S-FW');

  assert.equal(items[1].model, 'AC1000F');
  assert.equal(items[1].directDownload, true);
  assert.equal(items[1].fileName, 'tclinux_VT5.3.23920NN.bin');
  assert.ok(items[1].downloadUrl.includes('drive.usercontent.google.com/download?id=10PeXMjusxCVBc2lzwnEvc_AEmEzFjxm0'));

  assert.equal(items[2].hasLink, false);
  assert.equal(items[2].noLinkNote, 'Con này không có link, thí chủ đừng xin');
});

test('parseFirmwareCsv xử lý đúng dấu phẩy trong ngoặc kép, khoảng trắng header và link Drive', () => {
  const sampleCsv = [
    ' Vendor,Model,Type,Firmware,Link,Cảnh báo!!!',
    'Hisense,AX3000HV2,ONT GPON,FT6.11.037hv,"Con này không có link, thí chủ đừng xin",',
    'CIG,G97RG6W,ONT GPON,R4.2.23.109,https://drive.google.com/file/d/FILE123/view?usp=sharing,"Warning: Chỉ up sau khi báo DHSP/SO, tránh ACS rollback."',
    ',,,,,',
  ].join('\r\n');

  const items = fw.parseFirmwareCsv(sampleCsv);
  assert.equal(items.length, 2);

  assert.equal(items[0].hasLink, false);
  assert.equal(items[0].noLinkNote, 'Con này không có link, thí chủ đừng xin');

  assert.equal(items[1].vendor, 'CIG');
  assert.equal(items[1].directDownload, true);
  assert.equal(
    items[1].downloadUrl,
    'https://drive.usercontent.google.com/download?id=FILE123&export=download&confirm=t'
  );
  assert.ok(items[1].warning.includes('ACS rollback'));
});

test('filterFirmwareItems tìm kiếm không dấu (kể cả tên file) & lọc theo Vendor, Type, Cảnh báo', () => {
  const sampleCsv = [
    ' Vendor,Model,Type,Firmware,Link,Cảnh báo!!!',
    'CIG,G97RG3,ONT GPON,R4.2.43.104 (Chuyển mode làm AP),https://bit.ly/G97RG3-FWAP_104,Firmware chuyển mode làm Access Point.',
    'Foxconn,AC1000F,ONT GPON,VT5.3.23920NN,https://bit.ly/AC1000F-FW53NN,',
    'TP Link,AC1200T,Access Point,Build 220714,https://bit.ly/AC1200T-FW-Rel31844n,',
  ].join('\n');

  const items = fw.parseFirmwareCsv(sampleCsv);
  const opts = fw.extractFirmwareFilterOptions(items);
  assert.deepEqual(opts.vendors, ['CIG', 'Foxconn', 'TP Link']);
  assert.deepEqual(opts.types, ['ONT GPON', 'Access Point']);

  assert.equal(
    fw.filterFirmwareItems(items, { search: 'chuyen mode', vendor: '', type: '' }).length,
    1
  );
  assert.equal(
    fw.filterFirmwareItems(items, { search: 'tclinux', vendor: '', type: '' }).length,
    1
  );
  assert.equal(
    fw.filterFirmwareItems(items, { search: '', vendor: '', type: 'Access Point' }).length,
    1
  );
  assert.equal(
    fw.filterFirmwareItems(items, { search: '', vendor: '', type: '', onlyWarning: true })
      .length,
    1
  );
});

test('triggerFirmwareDownload trên Web tải thẳng KHÔNG mở tab mới cho file trực tiếp, chỉ mở tab mới cho thư mục', async () => {
  const directItem = {
    id: '1',
    rowNumber: 1,
    vendor: 'Foxconn',
    model: 'AC1000F',
    type: 'ONT GPON',
    firmware: 'VT5.3.23920NN',
    linkLabel: 'https://bit.ly/AC1000F-FW53NN',
    linkUrl: 'https://bit.ly/AC1000F-FW53NN',
    downloadUrl:
      'https://drive.usercontent.google.com/download?id=10PeXMjusxCVBc2lzwnEvc_AEmEzFjxm0&export=download&confirm=t',
    directDownload: true,
    fileName: 'tclinux_VT5.3.23920NN.bin',
    isFolder: false,
    hasLink: true,
    noLinkNote: '',
    warning: '',
  };

  const folderItem = {
    id: '2',
    rowNumber: 2,
    vendor: 'Skyworth',
    model: 'AX3000S',
    type: 'Mesh Router',
    firmware: 'V2.0.4',
    linkLabel: 'AX3000S - Firmware này mới',
    linkUrl: 'https://bit.ly/AX3000S-FW',
    downloadUrl:
      'https://drive.google.com/drive/folders/1_w3_c4gBNqM3FqtPPkH0YwPRfBOSuTo0?usp=sharing',
    directDownload: false,
    fileName: '',
    isFolder: true,
    hasLink: true,
    noLinkNote: '',
    warning: '',
  };

  mockedPlatformOs = 'web';
  const clicked = [];
  global.document = {
    createElement(tag) {
      assert.equal(tag, 'a');
      return {
        href: '',
        target: '',
        rel: '',
        attrs: {},
        style: {},
        setAttribute(k, v) {
          this.attrs[k] = v;
        },
        click() {
          clicked.push({
            href: this.href,
            target: this.target,
            rel: this.rel,
            download: this.attrs.download || '',
          });
        },
      };
    },
    body: {
      appendChild() {},
      removeChild() {},
    },
  };
  try {
    // 1. File tải trực tiếp -> KHÔNG mở tab mới (target === '')
    const rDirect = await fw.triggerFirmwareDownload(directItem);
    assert.equal(rDirect.ok, true);
    assert.equal(rDirect.direct, true);
    assert.equal(clicked[0].target, '');
    assert.equal(clicked[0].download, 'tclinux_VT5.3.23920NN.bin');
    assert.ok(clicked[0].href.includes('drive.usercontent.google.com/download'));

    // 2. Thư mục -> mở tab mới (target === '_blank')
    const rFolder = await fw.triggerFirmwareDownload(folderItem);
    assert.equal(rFolder.ok, true);
    assert.equal(rFolder.direct, false);
    assert.equal(clicked[1].target, '_blank');
    assert.equal(clicked[1].download, '');
  } finally {
    delete global.document;
    mockedPlatformOs = 'android';
  }

  // Native mở trực tiếp URL tải thẳng
  openedUrls = [];
  const rNative = await fw.triggerFirmwareDownload(directItem);
  assert.equal(rNative.ok, true);
  assert.equal(rNative.direct, true);
  assert.equal(openedUrls.length, 1);
  assert.ok(openedUrls[0].includes('drive.usercontent.google.com/download'));
});

test('Code.gs firmwareModemList giải mã động bit.ly sang drive.usercontent.google.com/download và giữ đúng cú pháp', () => {
  const codeGs = fs.readFileSync(path.join(ROOT, 'backend/Code.gs'), 'utf8');
  assert.ok(codeGs.includes("case 'firmwareModemList':"));

  // Kiểm tra cú pháp toàn file Code.gs & không trùng tên hàm
  const fnNames = [...codeGs.matchAll(/^function\s+([A-Za-z0-9_$]+)\s*\(/gm)].map((m) => m[1]);
  const seen = new Set();
  const dups = [];
  for (const name of fnNames) {
    if (seen.has(name)) dups.push(name);
    seen.add(name);
  }
  assert.deepEqual(dups, [], `Trùng tên hàm trong Code.gs: ${dups.join(', ')}`);

  const sandbox = {
    console,
    UrlFetchApp: {
      fetch(url) {
        if (url === 'https://bit.ly/NEW-MODEM-FW') {
          return {
            getResponseCode: () => 301,
            getAllHeaders: () => ({
              Location: 'https://drive.google.com/file/d/NEW_DRIVE_ID_999/view?usp=sharing',
            }),
          };
        }
        if (url.includes('NEW_DRIVE_ID_999')) {
          return {
            getResponseCode: () => 206,
            getAllHeaders: () => ({
              'Content-Disposition': 'attachment; filename="new_modem_v3.bin"',
            }),
          };
        }
        return { getResponseCode: () => 404, getAllHeaders: () => ({}) };
      },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(codeGs, sandbox);

  const meta = sandbox.fwResolveDownloadMeta_('https://bit.ly/NEW-MODEM-FW', '');
  assert.equal(meta.directDownload, true);
  assert.equal(meta.isFolder, false);
  assert.equal(meta.fileName, 'new_modem_v3.bin');
  assert.equal(
    meta.downloadUrl,
    'https://drive.usercontent.google.com/download?id=NEW_DRIVE_ID_999&export=download&confirm=t'
  );
});

test('cardPermissions áp dụng đúng phân quyền cho tab FIRMWARE_MODEM', () => {
  assert.equal(
    perms.canExecuteTaskTab('FIRMWARE_MODEM', { title: 'CB Kỹ thuật TKBT', role: 'User' }),
    true
  );
  assert.equal(
    perms.canExecuteTaskTab('FIRMWARE_MODEM', {
      title: 'CB Hỗ trợ kỹ thuật tại nhà KH',
      role: 'User',
    }),
    true
  );
  assert.equal(
    perms.canExecuteTaskTab('FIRMWARE_MODEM', { title: 'QL Quản lý đối tác', role: 'User' }),
    true
  );
  assert.equal(
    perms.canExecuteTaskTab('FIRMWARE_MODEM', {
      title: 'Đội trưởng Triển khai bảo trì',
      role: 'Admin',
    }),
    true
  );
  assert.equal(
    perms.canExecuteTaskTab('FIRMWARE_MODEM', {
      title: 'CB Chăm sóc & PT khách hàng',
      role: 'User',
    }),
    false
  );
  assert.equal(
    perms.canExecuteTaskTab('FIRMWARE_MODEM', { title: '', role: 'Admin' }),
    false
  );
});

test('HomeScreen tích hợp thêm Card Firmware Modem mà vẫn giữ nguyên toàn bộ Card hiện hữu', () => {
  const homeSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/HomeScreen.tsx'),
    'utf8'
  );
  assert.ok(homeSrc.includes("import { FirmwareModemView } from './FirmwareModemView';"));
  assert.ok(homeSrc.includes("| 'FIRMWARE_MODEM'"));
  assert.ok(homeSrc.includes("if (activeTab === 'FIRMWARE_MODEM')"));
  assert.ok(homeSrc.includes("openTaskTab('FIRMWARE_MODEM')"));
  assert.ok(homeSrc.includes('Firmware Modem'));

  for (const label of [
    'Bypass Công Suất',
    'Hoàn Tất TKM/XMTT',
    'Phân Công Tay',
    'Tối Ưu Kênh Truyền',
    'Reset MAC',
    'Thu/Cấp Port',
    'Phối Hợp Thu Bill',
    'Phối Hợp SOS',
    'Kiểm Tra Mạng',
    'Hỗ trợ triển khai',
  ]) {
    assert.ok(homeSrc.includes(label), `Thiếu card hiện hữu: ${label}`);
  }
});

(async () => {
  let passed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      passed += 1;
      console.log(`PASS: ${t.name}`);
    } catch (err) {
      console.error(`FAIL: ${t.name}\n`, err);
      process.exitCode = 1;
    }
  }
  console.log(`\nKết quả test_firmware_modem: ${passed}/${tests.length} PASS`);
  Module._resolveFilename = origResolveFilename;
})();
