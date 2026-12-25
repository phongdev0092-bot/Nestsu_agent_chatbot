#!/usr/bin/env node
/**
 * scripts/test_home_one_screen_mobile.js — Kiểm thử bố cục tối ưu 1 màn hình điện thoại
 * cho HomeScreen (lưới 3 cột tự chuyển 4 cột khi >12 card, thanh Giao/Nhận việc 1 dòng,
 * không cuộn dọc trên màn hình điện thoại chuẩn & không đè nút Chatbot NESTSU).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

function loadTsModule(relPath) {
  const fullPath = path.resolve(ROOT, relPath);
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
  mod._compile(transpiled.outputText, fullPath);
  return mod.exports;
}

async function main() {
  const layout = loadTsModule('src/utils/homeGridLayout.ts');
  let passed = 0;

  async function step(name, fn) {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  }

  console.log('=== Kiểm thử bố cục 1 màn hình Mobile HomeScreen ===');

  await step('1. CB Kỹ thuật (11 card) trên điện thoại dùng lưới 3 cột (4 hàng), trống ô góc dưới-phải', () => {
    const m = layout.computeHomeGridMetrics({
      width: 375,
      height: 667,
      cardCount: 11,
      hasAssignBanner: true,
    });
    assert.equal(m.mode, 'mobile-3col');
    assert.equal(m.isMobileOneScreenTile, true);
    assert.equal(m.columns, 3);
    assert.equal(m.rows, 4);
    assert.equal(m.showDesc, false);
    assert.equal(m.centerAligned, true);
    assert.equal(m.bottomRightOccupied, false);
    // Tổng chiều cao toàn trang phải vừa khít màn 667px không cần kéo
    const totalEstimated = 92 + 44 + 30 + 66 + 8 + m.estimatedGridHeight + m.bodyBottomPadding;
    assert.ok(totalEstimated <= 667, `Tràn chiều cao 667px: ${totalEstimated}px`);
  });

  await step('2. Đội trưởng / QL Đối tác (12 card) dùng lưới 3 cột (4 hàng) và tự chừa khoảng trống trên nút NESTSU', () => {
    for (const vp of [
      { width: 360, height: 620 },
      { width: 375, height: 667 },
      { width: 390, height: 844 },
    ]) {
      const m = layout.computeHomeGridMetrics({
        width: vp.width,
        height: vp.height,
        cardCount: 12,
        hasAssignBanner: true,
      });
      assert.equal(m.mode, 'mobile-3col');
      assert.equal(m.columns, 3);
      assert.equal(m.rows, 4);
      assert.equal(m.bottomRightOccupied, true);
      assert.ok(m.bodyBottomPadding >= 56, 'Thiếu khoảng đệm bảo vệ nút NESTSU');
      const totalEstimated = 92 + 44 + 30 + 66 + 8 + m.estimatedGridHeight + m.bodyBottomPadding;
      assert.ok(
        totalEstimated <= vp.height,
        `12 card tràn màn hình ${vp.width}x${vp.height}: ${totalEstimated}px`
      );
    }
  });

  await step('3. Admin (13 card) trên điện thoại tự động chuyển sang lưới 4 cột (tối đa 4 hàng), vừa khít 1 màn hình', () => {
    for (const vp of [
      { width: 360, height: 620 },
      { width: 375, height: 667 },
      { width: 412, height: 915 },
    ]) {
      const m = layout.computeHomeGridMetrics({
        width: vp.width,
        height: vp.height,
        cardCount: 13,
        hasAssignBanner: true,
      });
      assert.equal(m.mode, 'mobile-4col');
      assert.equal(m.isMobileOneScreenTile, true);
      assert.equal(m.columns, 4);
      assert.equal(m.rows, 4);
      assert.equal(m.bottomRightOccupied, false);
      assert.equal(m.showDesc, false);
      const totalEstimated = 92 + 44 + 30 + 66 + 8 + m.estimatedGridHeight + m.bodyBottomPadding;
      assert.ok(
        totalEstimated <= vp.height,
        `13 card tràn màn hình ${vp.width}x${vp.height}: ${totalEstimated}px`
      );
    }
  });

  await step('4. CSKH (1 card) giữ thẻ rộng 1 cột đầy đủ mô tả; Desktop (>= 768px) giữ thẻ rộng 3 cột thoáng', () => {
    const cskh = layout.computeHomeGridMetrics({
      width: 390,
      height: 844,
      cardCount: 1,
      hasAssignBanner: false,
    });
    assert.equal(cskh.mode, 'mobile-few');
    assert.equal(cskh.isMobileOneScreenTile, false);
    assert.equal(cskh.columns, 1);
    assert.equal(cskh.showDesc, true);

    const desktop = layout.computeHomeGridMetrics({
      width: 1280,
      height: 800,
      cardCount: 13,
      hasAssignBanner: true,
    });
    assert.equal(desktop.mode, 'desktop-3col');
    assert.equal(desktop.isMobileOneScreenTile, false);
    assert.equal(desktop.columns, 3);
    assert.equal(desktop.showDesc, true);
    assert.equal(desktop.centerAligned, false);
  });

  await step('5. computeExactSlotWidth tính chiều rộng chính xác không bị rớt cột ở mọi bề rộng mobile 320-430px', () => {
    for (const containerW of [300, 340, 355, 370, 392, 410]) {
      for (const [cols, gap] of [
        [3, 7],
        [4, 6],
      ]) {
        const slotW = layout.computeExactSlotWidth(containerW, cols, gap);
        assert.ok(slotW && slotW > 55, `slotW không hợp lệ: ${slotW}`);
        const rowTotal = slotW * cols + gap * (cols - 1);
        assert.ok(
          rowTotal <= containerW,
          `Tràn hàng (${cols} cột trong ${containerW}px): ${rowTotal}px`
        );
        assert.ok(
          containerW - rowTotal <= cols + 2,
          `Dư khoảng trống lớn bất thường: ${containerW - rowTotal}px`
        );
      }
    }
  });

  await step('6. HomeScreen.tsx & ReorderableCardGrid.tsx tích hợp hoàn chỉnh chế độ gọn 1 màn hình mobile', () => {
    const homeSrc = fs.readFileSync(path.join(ROOT, 'src/components/HomeScreen.tsx'), 'utf8');
    const gridSrc = fs.readFileSync(path.join(ROOT, 'src/components/ReorderableCardGrid.tsx'), 'utf8');

    assert.ok(homeSrc.includes('computeHomeGridMetrics'), 'HomeScreen chưa dùng computeHomeGridMetrics');
    assert.ok(homeSrc.includes('isMobileHomeGrid'), 'HomeScreen thiếu biến isMobileHomeGrid');
    assert.ok(homeSrc.includes('assignQuickStripMobile'), 'HomeScreen thiếu thanh Giao/Nhận việc gọn 1 dòng');
    assert.ok(homeSrc.includes('headerGradientMobileHome'), 'HomeScreen thiếu Header gọn mobile');
    assert.ok(homeSrc.includes('gridMetrics={homeGridMetrics}'), 'HomeScreen chưa truyền gridMetrics');
    assert.ok(homeSrc.includes('compactBadge'), 'HomeScreen thiếu compactBadge cho SOS/OSP trên mobile');

    assert.ok(gridSrc.includes('computeExactSlotWidth'), 'ReorderableCardGrid chưa dùng computeExactSlotWidth');
    assert.ok(gridSrc.includes('isMobileOneScreenTile'), 'ReorderableCardGrid chưa hỗ trợ isMobileOneScreenTile');
    assert.ok(gridSrc.includes('onLayout={handleGridLayout}'), 'ReorderableCardGrid chưa đo bề rộng container');
    assert.ok(gridSrc.includes('quickMoveRowMobileTile'), 'ReorderableCardGrid thiếu nút ◀ ▶ gọn cho ô mobile');
  });

  console.log(`\nTỔNG KẾT: ${passed}/${passed} kiểm thử tối ưu 1 màn hình Mobile ĐẠT.`);
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
