#!/usr/bin/env node
/**
 * scripts/test_task_date_filter.js — Kiểm thử bộ lọc thời gian theo Ngày giao việc
 * trong src/services/taskAssignmentService.ts.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

const mockModules = {
  './sheetAuthService': {
    async callAppsScriptJsonApi() {
      return { ok: true, items: [] };
    },
  },
  '../config': {
    CONFIG: {
      GIAO_VIEC_SHEET_ID: 'TEST_SHEET',
      GIAO_VIEC_GID: 0,
      THONG_BAO_GID: 1,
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

const svc = loadTsModule('src/services/taskAssignmentService.ts');

function makeTask(id, ngayGiao, tinhTrang = 'Đã giao') {
  return {
    maViec: id,
    ngayGiao,
    nguoiGiaoMail: 'boss@fpt.net',
    nguoiGiaoTen: 'Boss',
    nhanSuMail: 'ktv@fpt.net',
    insideAccount: 'PNC01.TEST',
    nhanSuTen: 'KTV',
    noiDungGiao: `Test ${id}`,
    hanXuLy: '',
    tinhTrang,
    thoiGianNhan: '',
    ketQuaXuLy: '',
    thoiGianHoanThanh: '',
  };
}

// 1. Parse các định dạng ngày giao phổ biến
assert.equal(svc.extractTaskAssignedDateKey('22/12/2026 09:15:30'), '2026-12-22');
assert.equal(svc.extractTaskAssignedDateKey('5/1/2026 08:00'), '2026-01-05');
assert.equal(svc.extractTaskAssignedDateKey('08:30 21-12-2026'), '2026-12-21');
assert.equal(svc.extractTaskAssignedDateKey('2026-12-20 14:22:00'), '2026-12-20');
assert.equal(svc.extractTaskAssignedDateKey('2026-12-19T17:00:00+07:00'), '2026-12-19');
assert.equal(svc.extractTaskAssignedDateKey(''), null);
assert.equal(svc.extractTaskAssignedDateKey('không hợp lệ'), null);

// 2. shiftDateKey & formatDateKeyVn (kể cả qua ranh giới tháng/năm)
assert.equal(svc.shiftDateKey('2026-12-22', -1), '2026-12-21');
assert.equal(svc.shiftDateKey('2026-01-01', -1), '2025-12-31');
assert.equal(svc.shiftDateKey('2026-12-31', 1), '2027-01-01');
assert.equal(svc.formatDateKeyVn('2026-12-22'), '22/12/2026');

// 3. Lọc theo từng preset dựa trên ngayGiao (mặc định Today)
const todayKey = '2026-12-22';
const sampleTasks = [
  makeTask('GV-1', '22/12/2026 08:10:00', 'Đã giao'),
  makeTask('GV-2', '22/12/2026 11:45:12', 'Đã xử lý'),
  makeTask('GV-3', '21/12/2026 16:30:00', 'Đã nhận'),
  makeTask('GV-4', '16/12/2026 09:00:00', 'Chưa xử lý xong'),
  makeTask('GV-5', '02/12/2026 10:00:00', 'Đã xử lý'),
  makeTask('GV-6', '28/11/2026 14:00:00', 'Đã xử lý'),
  makeTask('GV-7', '', 'Đã giao'),
];

const todayRes = svc.filterTasksByAssignedDate(sampleTasks, { preset: 'today', todayKey });
assert.deepEqual(todayRes.map((t) => t.maViec), ['GV-1', 'GV-2']);

const yestRes = svc.filterTasksByAssignedDate(sampleTasks, { preset: 'yesterday', todayKey });
assert.deepEqual(yestRes.map((t) => t.maViec), ['GV-3']);

const weekRes = svc.filterTasksByAssignedDate(sampleTasks, { preset: '7days', todayKey });
assert.deepEqual(weekRes.map((t) => t.maViec), ['GV-1', 'GV-2', 'GV-3', 'GV-4']);

const monthRes = svc.filterTasksByAssignedDate(sampleTasks, { preset: 'month', todayKey });
assert.deepEqual(monthRes.map((t) => t.maViec), ['GV-1', 'GV-2', 'GV-3', 'GV-4', 'GV-5']);

const allRes = svc.filterTasksByAssignedDate(sampleTasks, { preset: 'all', todayKey });
assert.equal(allRes.length, 7);

// 4. Chọn 1 ngày bất kỳ & chọn khoảng ngày ngược (tự chuẩn hóa lo..hi)
const singleCustom = svc.filterTasksByAssignedDate(sampleTasks, {
  preset: 'custom',
  fromDate: '2026-12-16',
  toDate: '2026-12-16',
  todayKey,
});
assert.deepEqual(singleCustom.map((t) => t.maViec), ['GV-4']);

const reversedRange = svc.filterTasksByAssignedDate(sampleTasks, {
  preset: 'custom',
  fromDate: '2026-12-21',
  toDate: '2026-12-16',
  todayKey,
});
assert.deepEqual(reversedRange.map((t) => t.maViec), ['GV-3', 'GV-4']);

// 5. Đếm số lượng việc theo từng ngày cho dấu chấm trên lịch
const counts = svc.getTaskDateCounts(sampleTasks);
assert.equal(counts['2026-12-22'], 2);
assert.equal(counts['2026-12-21'], 1);
assert.equal(counts['2026-12-16'], 1);
assert.equal(counts['2026-11-28'], 1);
assert.equal(Object.keys(counts).length, 5);

console.log('PASS test_task_date_filter.js (all assertions passed)');
