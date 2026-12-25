#!/usr/bin/env node
/**
 * scripts/test_home_card_guides.js — Kiểm thử dữ liệu hướng dẫn sử dụng từng Card
 * trên HomeScreen & xác nhận gắn nút icon hướng dẫn + pop-up Modal an toàn.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

const asyncStorageMock = {
  async getItem() { return null; },
  async setItem() {},
  async removeItem() {},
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
  const orderMod = loadTsModule('src/utils/homeCardOrder.ts');
  const guidesMod = loadTsModule('src/utils/homeCardGuides.ts');
  let passed = 0;

  async function step(name, fn) {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  }

  console.log('=== Kiểm thử hướng dẫn sử dụng từng Card HomeScreen ===');

  await step('1. Đầy đủ dữ liệu hướng dẫn cho toàn bộ 13 Card trong DEFAULT_HOME_CARD_ORDER', () => {
    assert.equal(orderMod.DEFAULT_HOME_CARD_ORDER.length, 13);
    for (const id of orderMod.DEFAULT_HOME_CARD_ORDER) {
      const g = guidesMod.getHomeCardGuide(id);
      assert.ok(g, `Thiếu hướng dẫn cho card ${id}`);
      assert.equal(g.cardId, id);
      assert.ok(g.title && g.title.trim().length > 0, `Thiếu title cho card ${id}`);
      assert.ok(Array.isArray(g.items) && g.items.length > 0, `Thiếu danh sách mục cho card ${id}`);
    }
    assert.equal(guidesMod.getHomeCardGuide(null), null);
    assert.equal(guidesMod.getHomeCardGuide(undefined), null);
  });

  await step('2. Card Bypass Công Suất có đủ mục đích bỏ gong và đúng 4 trường hợp', () => {
    const g = guidesMod.getHomeCardGuide('BYPASS');
    assert.equal(g.title, 'Bypass Công Suất');
    assert.ok(g.purpose.includes('bỏ gong hệ thống'));
    assert.equal(g.items.length, 4);
    assert.ok(g.items[0].includes('Hệ thống chưa tìm thấy thông tin Modem'));
    assert.ok(g.items[0].includes('Vui lòng kiểm tra kết nối Modem'));
    assert.ok(g.items[1].includes('Hạ tầng đối tác không hiện suy hao'));
    assert.ok(g.items[2].includes('Lệch -3dBM'));
    assert.ok(g.items[2].includes('tập điểm'));
    assert.ok(g.items[3].includes('rệp quang nhà âm tường'));
  });

  await step('3. Card Tối Ưu Kênh Truyền có đủ 3 trường hợp Spampool / Bypass NAT / Deactive IP 0.0.0.0', () => {
    const g = guidesMod.getHomeCardGuide('SPAM');
    assert.equal(g.title, 'Tối Ưu Kênh Truyền');
    assert.equal(g.items.length, 3);
    assert.ok(/facebook/i.test(g.items[0]) && /youtube/i.test(g.items[0]) && /tiktok/i.test(g.items[0]));
    assert.ok(/spampool/i.test(g.items[0]));
    assert.ok(/vpn/i.test(g.items[1]) && /gov/i.test(g.items[1]) && /ps5/i.test(g.items[1]) && /camera đầu ghi/i.test(g.items[1]));
    assert.ok(/bypass nat/i.test(g.items[1]));
    assert.ok(g.items[2].includes('0.0.0.0') && /deactive ip 0\.0\.0\.0/i.test(g.items[2]));
  });

  await step('4. Card Hoàn Tất TKM/XMTT có đủ 2 trường hợp Check in sai vị trí & Đóng ca XMTT', () => {
    const g = guidesMod.getHomeCardGuide('TKM_XMTT');
    assert.equal(g.title, 'Hoàn Tất TKM/XMTT');
    assert.equal(g.items.length, 2);
    assert.ok(/check in sai vị trí nhà kh/i.test(g.items[0]));
    assert.ok(/đóng ca xác minh thông tin/i.test(g.items[1]) && /xmtt/i.test(g.items[1]) && /đội trưởng đóng/i.test(g.items[1]));
  });

  await step('5. ReorderableCardGrid.tsx gắn nút icon hướng dẫn riêng biệt, ẩn khi kéo sắp xếp và chặn lan truyền sự kiện', () => {
    const gridSrc = fs.readFileSync(path.join(ROOT, 'src/components/ReorderableCardGrid.tsx'), 'utf8');
    assert.ok(gridSrc.includes('onPressGuide'), 'Thiếu prop onPressGuide');
    assert.ok(gridSrc.includes('CircleQuestionMark'), 'Thiếu icon hướng dẫn CircleQuestionMark');
    assert.ok(gridSrc.includes('!isEditMode && onPressGuide'), 'Nút hướng dẫn phải ẩn trong chế độ sắp xếp');
    assert.ok(gridSrc.includes('e?.stopPropagation?.()'), 'Thiếu stopPropagation khi bấm nút hướng dẫn');
    assert.ok(gridSrc.includes('styles.guideIconBtn'), 'Thiếu style guideIconBtn');
    assert.ok(gridSrc.includes('styles.taskCardPressArea'), 'Thiếu tách riêng vùng bấm card và nút hướng dẫn');
  });

  await step('6. CardGuideModal.tsx & HomeScreen.tsx kết nối hoàn chỉnh pop-up hướng dẫn', () => {
    const modalSrc = fs.readFileSync(path.join(ROOT, 'src/components/CardGuideModal.tsx'), 'utf8');
    const homeSrc = fs.readFileSync(path.join(ROOT, 'src/components/HomeScreen.tsx'), 'utf8');
    assert.ok(modalSrc.includes('<Modal'), 'CardGuideModal thiếu Modal');
    assert.ok(modalSrc.includes('HƯỚNG DẪN SỬ DỤNG'), 'CardGuideModal thiếu tiêu đề HƯỚNG DẪN SỬ DỤNG');
    assert.ok(modalSrc.includes('Mở chức năng'), 'CardGuideModal thiếu nút Mở chức năng');
    assert.ok(homeSrc.includes('<CardGuideModal'), 'HomeScreen chưa render CardGuideModal');
    assert.ok(homeSrc.includes('onPressGuide='), 'HomeScreen chưa truyền onPressGuide vào ReorderableCardGrid');
    assert.ok(homeSrc.includes('getHomeCardGuide'), 'HomeScreen chưa dùng getHomeCardGuide');
  });

  console.log(`\nTỔNG KẾT: ${passed}/${passed} kiểm thử hướng dẫn sử dụng Card ĐẠT.`);
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
