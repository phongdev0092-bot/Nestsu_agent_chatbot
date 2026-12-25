#!/usr/bin/env node
/**
 * scripts/test_home_card_order.js — Kiểm thử tính năng sắp xếp tùy ý Card ở HomeScreen
 * & xác nhận UI HT Trước - BT Sau đã bỏ đúng các câu chú thích thừa theo yêu cầu.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

const memoryStorage = new Map();
const asyncStorageMock = {
  async getItem(k) { return memoryStorage.has(k) ? memoryStorage.get(k) : null; },
  async setItem(k, v) { memoryStorage.set(k, String(v)); },
  async removeItem(k) { memoryStorage.delete(k); },
};
const mockModules = {
  'react-native': { Platform: { OS: 'web' } },
  '@react-native-async-storage/async-storage': {
    __esModule: true,
    default: asyncStorageMock,
    ...asyncStorageMock,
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

async function main() {
  const ord = loadTsModule('src/utils/homeCardOrder.ts');
  let passed = 0;
  async function step(name, fn) {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  }

  console.log('=== Kiểm thử sắp xếp Card HomeScreen & tinh gọn UI HT Trước - BT Sau ===');

  await step('1. mergeCardOrder giữ thứ tự tùy chỉnh, lọc card không có quyền và tự nối card mới', () => {
    const visible = ['BYPASS', 'TKM_XMTT', 'HT_TRUOC_BT_SAU', 'FIRMWARE_MODEM'];
    const saved = ['OSP', 'HT_TRUOC_BT_SAU', 'INVALID_ID', 'BYPASS', 'BYPASS'];
    assert.deepEqual(ord.mergeCardOrder(saved, visible), [
      'HT_TRUOC_BT_SAU',
      'BYPASS',
      'TKM_XMTT',
      'FIRMWARE_MODEM',
    ]);
  });

  await step('2. reorderCardList & moveCardByOffset di chuyển chính xác và an toàn biên', () => {
    const base = ['BYPASS', 'TKM_XMTT', 'MANUAL', 'SPAM'];
    assert.deepEqual(ord.reorderCardList(base, 3, 0), ['SPAM', 'BYPASS', 'TKM_XMTT', 'MANUAL']);
    assert.deepEqual(ord.reorderCardList(base, 0, 2), ['TKM_XMTT', 'MANUAL', 'BYPASS', 'SPAM']);
    assert.deepEqual(ord.moveCardByOffset(base, 0, -1), base);
    assert.deepEqual(ord.moveCardByOffset(base, 3, 1), base);
    assert.deepEqual(ord.moveCardByOffset(base, 1, 1), ['BYPASS', 'MANUAL', 'TKM_XMTT', 'SPAM']);
  });

  await step('3. applyVisibleOrderToFullOrder bảo toàn vị trí các card đang ẩn theo chức danh', () => {
    const full = ['BYPASS', 'BILL_COLLECTION', 'TKM_XMTT', 'OSP', 'HT_TRUOC_BT_SAU'];
    const reorderedTech = ['HT_TRUOC_BT_SAU', 'TKM_XMTT', 'BYPASS'];
    const nextFull = ord.applyVisibleOrderToFullOrder(full, reorderedTech);
    assert.equal(nextFull.indexOf('HT_TRUOC_BT_SAU') < nextFull.indexOf('TKM_XMTT'), true);
    assert.equal(nextFull.indexOf('TKM_XMTT') < nextFull.indexOf('BYPASS'), true);
    assert.equal(nextFull.includes('BILL_COLLECTION'), true);
    assert.equal(nextFull.includes('OSP'), true);
  });

  await step('4. Lưu, đọc và khôi phục mặc định theo từng Email trên AsyncStorage', async () => {
    const emailA = 'UserA@FPT.net';
    const emailB = 'userb@fpt.net';
    const customA = ord.reorderCardList([...ord.DEFAULT_HOME_CARD_ORDER], 12, 0);
    await ord.saveHomeCardOrder(emailA, customA);

    const loadedA = await ord.loadHomeCardOrder('usera@fpt.net');
    const loadedB = await ord.loadHomeCardOrder(emailB);
    assert.equal(loadedA[0], 'HT_TRUOC_BT_SAU');
    assert.equal(loadedB[0], 'BYPASS');

    await ord.resetHomeCardOrder(emailA);
    const resetA = await ord.loadHomeCardOrder(emailA);
    assert.deepEqual(resetA, [...ord.DEFAULT_HOME_CARD_ORDER]);
  });

  await step('5. HomeScreen.tsx tích hợp ReorderableCardGrid (Sắp xếp / Mặc định / Xong)', () => {
    const homeSrc = fs.readFileSync(path.join(ROOT, 'src/components/HomeScreen.tsx'), 'utf8');
    assert.ok(homeSrc.includes('<ReorderableCardGrid'));
    assert.ok(homeSrc.includes('Sắp xếp'));
    assert.ok(homeSrc.includes('Mặc định'));
    assert.ok(homeSrc.includes('Xong'));
  });

  await step('6. HtTruocBtSauView.tsx đã bỏ đúng 4 câu thừa và đổi "Email đăng nhập" thành "Email"', () => {
    const viewSrc = fs.readFileSync(path.join(ROOT, 'src/components/HtTruocBtSauView.tsx'), 'utf8');
    assert.ok(!viewSrc.includes('Mặc định • Không thể sửa'), 'Vẫn còn "Mặc định • Không thể sửa"');
    assert.ok(!viewSrc.includes('Email đăng nhập'), 'Vẫn còn "Email đăng nhập"');
    assert.ok(!viewSrc.includes('Tự động bật nút gợi ý tin nhắn'), 'Vẫn còn câu "Tự động bật nút gợi ý tin nhắn"');
    assert.ok(!viewSrc.includes('Bắt buộc • Lưu vào cột Hinh_anh_1'), 'Vẫn còn câu Hinh_anh_1');
    assert.ok(!viewSrc.includes('Bắt buộc • Lưu vào cột Hinh_anh_2'), 'Vẫn còn câu Hinh_anh_2');
    assert.ok(viewSrc.includes('>Email<'), 'Thiếu nhãn Email');
    assert.ok(viewSrc.includes('Ảnh cuộc gọi KH'), 'Thiếu label Ảnh cuộc gọi KH');
    assert.ok(viewSrc.includes('Ảnh tin nhắn cho KH'), 'Thiếu label Ảnh tin nhắn cho KH');
  });

  console.log(`\nTỔNG KẾT: ${passed}/${passed} kiểm thử sắp xếp Card & UI ĐẠT.`);
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
