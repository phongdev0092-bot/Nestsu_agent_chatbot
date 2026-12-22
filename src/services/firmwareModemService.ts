/**
 * firmwareModemService.ts
 * Dịch vụ đọc danh sách Firmware Modem từ Google Sheet (GID 0) và tải file trực tiếp.
 *
 * - Ưu tiên gọi API `firmwareModemList` trên Apps Script (nếu đã deploy) để tự động
 *   giải mã mọi link rút gọn (`bit.ly`, ...) sang link tải thẳng không mở tab mới.
 * - Tự động fallback đọc trực tiếp `htmlview/sheet?headers=false&gid=0` (giữ nguyên
 *   hyperlink rich-text), kết hợp chuẩn hóa sang link tải trực tiếp Google Drive
 *   (`drive.usercontent.google.com/download?id=...&export=download&confirm=t`).
 * - Fallback tiếp sang CSV công khai và cache cục bộ AsyncStorage khi mất mạng.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import { CONFIG } from '../config';
import { callAppsScriptJsonApi } from './sheetAuthService';

const CACHE_KEY = '@nextsu_firmware_modem_cache_v2';
const FETCH_TIMEOUT_MS = 15000;

/**
 * Bản đồ giải mã dự phòng cho các link rút gọn `bit.ly` hiện có trên Sheet Firmware Modem
 * (chỉ dùng khi Apps Script chưa deploy bản mới hỗ trợ `firmwareModemList` và trình duyệt bị
 * chặn CORS khi tự giải mã `bit.ly`). Mọi link Drive file đều chuyển thẳng sang endpoint
 * tải trực tiếp (`Content-Disposition: attachment`) để bấm là tải ngay không mở tab mới.
 */
const KNOWN_SHORT_LINK_TARGETS: Record<
  string,
  {
    targetUrl: string;
    directDownload: boolean;
    isFolder: boolean;
    fileName?: string;
  }
> = {
  'https://bit.ly/ax3000s-fw': {
    targetUrl: 'https://drive.google.com/drive/folders/1_w3_c4gBNqM3FqtPPkH0YwPRfBOSuTo0?usp=sharing',
    directDownload: false,
    isFolder: true,
  },
  'https://bit.ly/ax3000cv2-fw-new': {
    targetUrl: 'https://www.mediafire.com/folder/a1mccuqr05u34/Stable_-_Official',
    directDownload: false,
    isFolder: true,
  },
  'https://bit.ly/g97cm-fwbridge-002': {
    targetUrl: 'https://drive.google.com/file/d/1UyIUJidSo_9Fj-9ML_PZd8BDp7JTssSI/view?usp=drive_link',
    directDownload: true,
    isFolder: false,
    fileName: 'R4.2.83B.002',
  },
  'https://bit.ly/az000-g3v2-fw-090622': {
    targetUrl: 'https://drive.google.com/file/d/1xfjQTV8kPx6mvA37KMAyj85vKWWgBwNn/view?usp=drive_link',
    directDownload: true,
    isFolder: false,
    fileName: 'XZ000-G3v2_UP_090622.bin',
  },
  'https://bit.ly/ax1800c-fw-036': {
    targetUrl: 'https://drive.google.com/file/d/1QSZHWW6IHn5OnSG50ydB0s4IgWAyz8z-/view?usp=share_link',
    directDownload: true,
    isFolder: false,
    fileName: 'ONT-AX1800C_R4.2.45.036',
  },
  'https://bit.ly/ax1800az-fwap-p2': {
    targetUrl: 'https://drive.google.com/file/d/1JIL7RFlf4FneKbY5Oy27FHyvIr6N7lD-/view?usp=drive_link',
    directDownload: true,
    isFolder: false,
    fileName: 'zxhnh3601_hv910_fv910p2_vn2_firmware_ram256.bin',
  },
  'https://bit.ly/g97rg6w-fw-109': {
    targetUrl: 'https://drive.google.com/file/d/1DZ1DvABzJVtYejjE6uKb6Qiq-XbYovNJ/view?usp=drive_link',
    directDownload: true,
    isFolder: false,
    fileName: 'R4.2.23.109',
  },
  'https://bit.ly/g97rg3-fwap_104': {
    targetUrl: 'https://drive.google.com/file/d/1IHwpuepmWzSgmSVAB7V-Ka0GOigYgBdB/view?usp=drive_link',
    directDownload: true,
    isFolder: false,
    fileName: '4.2.43.104',
  },
  'https://bit.ly/g97rg6m_fw_078': {
    targetUrl: 'https://drive.google.com/file/d/1er4AW6okG1UQRou0fJ25IwI-YgH21CWL/view?usp=drive_link',
    directDownload: true,
    isFolder: false,
    fileName: '4.2.98.078',
  },
  'https://bit.ly/ac1000f-fw53nn': {
    targetUrl: 'https://drive.google.com/file/d/10PeXMjusxCVBc2lzwnEvc_AEmEzFjxm0/view?usp=drive_link',
    directDownload: true,
    isFolder: false,
    fileName: 'tclinux_VT5.3.23920NN.bin',
  },
  'https://bit.ly/n300m-fw-0b13': {
    targetUrl: 'https://drive.google.com/file/d/1M8R3q3oSNmM3bDy95fsTpbMtLAt1fwa0/view?usp=drive_link',
    directDownload: true,
    isFolder: false,
    fileName: 'Internet_Hub_N300M_100WVR0b13',
  },
  'https://bit.ly/ac1200t-fw-rel31844n': {
    targetUrl: 'https://drive.google.com/file/d/1mW0X4egoV24KiLeqt0-RpLe-OMPVcLD4/view?usp=drive_link',
    directDownload: true,
    isFolder: false,
    fileName: 'EC220-F5(EU)v1_3.16.0_0.9.1_up_boot(220714)_2022-07-14_16.57.48.bin',
  },
  'https://bit.ly/ac1200z-fwap-p4': {
    targetUrl: 'https://drive.google.com/file/d/1SOrsFgPxhq4YWwXzs4BhajUedrE5sdv2/view?usp=drive_link',
    directDownload: true,
    isFolder: false,
    fileName: 'zxhnh196a_hv900_fv900p4_vn2_firmware.bin',
  },
  'https://bit.ly/g97rg3-fwgpon-115': {
    targetUrl: 'https://drive.google.com/file/d/1a3VMjLsWsaGb6esfS7jkkk1810GcyRPb/view?usp=sharing',
    directDownload: true,
    isFolder: false,
    fileName: '4.2.43.115',
  },
  'https://bit.ly/ax1500c-fwap-019': {
    targetUrl: 'https://drive.google.com/file/d/1r5LlrsgbGh-NIxMu4WI8xIsYdv3enyYj/view?usp=sharing',
    directDownload: true,
    isFolder: false,
    fileName: 'R4.2.A003.019.bin',
  },
  'https://bit.ly/ac1200c-fwmesh-036': {
    targetUrl: 'https://drive.google.com/file/d/1pytiV8kIPS2Oc5t1XJusv0dYb6Rc3Fel/view?usp=drive_link',
    directDownload: true,
    isFolder: false,
    fileName: 'R4.2.A002.036.bin',
  },
  'https://bit.ly/n300c-fwap-097i': {
    targetUrl: 'https://drive.google.com/file/d/157TizABcYNSmBbuUk6OpresH8qudGstm/view?usp=drive_link',
    directDownload: true,
    isFolder: false,
    fileName: 'R4.2.23.097i',
  },
  'https://bit.ly/vigor_all': {
    targetUrl: 'https://drive.google.com/drive/folders/1XDLWZZtYC2QJMDJGS2TjhNNiJb5m5v3_?usp=drive_link',
    directDownload: false,
    isFolder: true,
  },
};

export interface FirmwareModemItem {
  id: string;
  rowNumber: number;
  vendor: string;
  model: string;
  type: string;
  firmware: string;
  linkLabel: string;
  linkUrl: string;
  downloadUrl: string;
  /** True khi có thể tải thẳng file về máy ngay trong app mà không cần mở tab mới */
  directDownload: boolean;
  /** Tên file thực tế nếu xác định được (VD: tclinux_VT5.3.23920NN.bin) */
  fileName: string;
  isFolder: boolean;
  hasLink: boolean;
  noLinkNote: string;
  warning: string;
}

export interface FirmwareFetchResult {
  items: FirmwareModemItem[];
  source: 'gas' | 'htmlview' | 'csv' | 'cache';
  fetchedAt: string;
  notice?: string;
}

export interface FirmwareFilterState {
  search: string;
  vendor: string;
  type: string;
  onlyWarning?: boolean;
}

export interface ResolvedFirmwareUrl {
  valid: boolean;
  originalUrl: string;
  downloadUrl: string;
  directDownload: boolean;
  isFolder: boolean;
  fileName: string;
}

/** Chuẩn hóa chuỗi tiếng Việt bỏ dấu, chữ thường để so khớp tìm kiếm và tên cột */
export function foldFirmwareText(raw?: string | null): string {
  const s = String(raw || '');
  const nfd = typeof s.normalize === 'function' ? s.normalize('NFD') : s;
  return nfd
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Giải mã HTML entities phổ biến trong Google Sheets htmlview */
export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCharCode(code) : _m;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : _m;
    });
}

/** Gỡ bỏ wrapper chuyển hướng của Google (`https://www.google.com/url?q=...`) */
export function unwrapGoogleRedirectUrl(rawUrl: string): string {
  const trimmed = decodeHtmlEntities(String(rawUrl || '')).trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      (host === 'www.google.com' || host === 'google.com') &&
      parsed.pathname === '/url'
    ) {
      const target = parsed.searchParams.get('q') || parsed.searchParams.get('url');
      if (target) return target.trim();
    }
  } catch {
    // Giữ nguyên nếu không parse được bằng URL
  }
  return trimmed;
}

/** Trích xuất URL http(s) hợp lệ đầu tiên trong một chuỗi văn bản */
export function extractHttpUrl(rawText: string): string {
  const s = String(rawText || '').trim();
  if (!s) return '';
  const match = s.match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0].trim() : '';
}

function isDirectBinaryFilePath(pathname: string): boolean {
  return /\.(bin|img|tar|gz|tgz|zip|rar|7z|fw|rom|chk|trx|pkg|hex|elf|ubifs|squashfs)$/i.test(
    pathname
  );
}

/**
 * Chuẩn hóa link lưu firmware sang URL tải thẳng tương ứng:
 * - Google Drive file (`/file/d/<ID>`, `/open?id=<ID>`, `/uc?id=<ID>`, `drive.usercontent.google.com/download?id=<ID>`)
 *   -> `https://drive.usercontent.google.com/download?id=<ID>&export=download&confirm=t` (`directDownload: true`)
 * - Link rút gọn `bit.ly` nằm trong danh mục đã giải mã -> trỏ thẳng endpoint tải trực tiếp
 * - Google Drive folder / MediaFire folder -> giữ nguyên & đánh dấu `isFolder: true, directDownload: false`
 * - Dropbox share link -> gắn `dl=1`, `directDownload: true`
 * - Link file nhị phân trực tiếp (`.bin`, `.zip`, `.tar`, ...) -> `directDownload: true`
 * - Chặn mọi protocol không phải `http:` / `https:` (ví dụ `javascript:`, `data:`)
 */
export function resolveFirmwareDownloadUrl(rawLink?: string | null): ResolvedFirmwareUrl {
  const unwrapped = unwrapGoogleRedirectUrl(String(rawLink || ''));
  if (!unwrapped) {
    return {
      valid: false,
      originalUrl: '',
      downloadUrl: '',
      directDownload: false,
      isFolder: false,
      fileName: '',
    };
  }

  // Kiểm tra ánh xạ link rút gọn dự phòng (không phân biệt hoa/thường cho bit.ly)
  const shortKey = unwrapped.replace(/\/+$/, '').toLowerCase();
  const knownShort = KNOWN_SHORT_LINK_TARGETS[shortKey];
  if (knownShort) {
    const resolvedTarget = resolveFirmwareDownloadUrl(knownShort.targetUrl);
    if (resolvedTarget.valid) {
      return {
        valid: true,
        originalUrl: unwrapped,
        downloadUrl: resolvedTarget.downloadUrl,
        directDownload: knownShort.directDownload && !knownShort.isFolder,
        isFolder: knownShort.isFolder || resolvedTarget.isFolder,
        fileName: knownShort.fileName || resolvedTarget.fileName,
      };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(unwrapped);
  } catch {
    return {
      valid: false,
      originalUrl: unwrapped,
      downloadUrl: '',
      directDownload: false,
      isFolder: false,
      fileName: '',
    };
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== 'http:' && protocol !== 'https:') {
    return {
      valid: false,
      originalUrl: unwrapped,
      downloadUrl: '',
      directDownload: false,
      isFolder: false,
      fileName: '',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  // Google Drive UserContent direct download URL
  if (host === 'drive.usercontent.google.com') {
    const id = parsed.searchParams.get('id');
    if (id && /^[a-zA-Z0-9_-]+$/.test(id)) {
      return {
        valid: true,
        originalUrl: unwrapped,
        downloadUrl: `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`,
        directDownload: true,
        isFolder: false,
        fileName: '',
      };
    }
  }

  // Google Drive file / folder
  if (host === 'drive.google.com' || host === 'docs.google.com') {
    if (/\/drive(?:\/u\/\d+)?\/folders\//i.test(path) || /\/folderview/i.test(path)) {
      return {
        valid: true,
        originalUrl: unwrapped,
        downloadUrl: unwrapped,
        directDownload: false,
        isFolder: true,
        fileName: '',
      };
    }

    const fileMatch = path.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    const idFromQuery = parsed.searchParams.get('id');
    const fileId =
      (fileMatch && fileMatch[1]) ||
      (idFromQuery && /^[a-zA-Z0-9_-]+$/.test(idFromQuery) ? idFromQuery : '');

    if (fileId) {
      return {
        valid: true,
        originalUrl: unwrapped,
        downloadUrl: `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t`,
        directDownload: true,
        isFolder: false,
        fileName: '',
      };
    }
  }

  // MediaFire folder
  if (host.endsWith('mediafire.com') && /\/folder\//i.test(path)) {
    return {
      valid: true,
      originalUrl: unwrapped,
      downloadUrl: unwrapped,
      directDownload: false,
      isFolder: true,
      fileName: '',
    };
  }

  // Dropbox share link -> ép tải trực tiếp dl=1
  if (host === 'www.dropbox.com' || host === 'dropbox.com') {
    const dlUrl = new URL(parsed.toString());
    dlUrl.searchParams.set('dl', '1');
    const baseName = decodeURIComponent((path.split('/').pop() || '').trim());
    return {
      valid: true,
      originalUrl: unwrapped,
      downloadUrl: dlUrl.toString(),
      directDownload: true,
      isFolder: false,
      fileName: baseName,
    };
  }

  // Link file nhị phân trực tiếp (.bin, .img, .zip, ...)
  if (isDirectBinaryFilePath(path)) {
    const baseName = decodeURIComponent((path.split('/').pop() || '').trim());
    return {
      valid: true,
      originalUrl: unwrapped,
      downloadUrl: unwrapped,
      directDownload: true,
      isFolder: false,
      fileName: baseName,
    };
  }

  // Link rút gọn hoặc trang web ngoài chưa giải mã được -> mở trang tải an toàn
  return {
    valid: true,
    originalUrl: unwrapped,
    downloadUrl: unwrapped,
    directDownload: false,
    isFolder: false,
    fileName: '',
  };
}

interface ColumnMap {
  vendor: number;
  model: number;
  type: number;
  firmware: number;
  link: number;
  warning: number;
}

const DEFAULT_COL_MAP: ColumnMap = {
  vendor: 0,
  model: 1,
  type: 2,
  firmware: 3,
  link: 4,
  warning: 5,
};

function detectColumnMap(headerCells: string[]): ColumnMap | null {
  const normalized = headerCells.map((h) => foldFirmwareText(h));
  const findIdx = (patterns: string[]): number =>
    normalized.findIndex((cell) => patterns.some((p) => cell === p || cell.includes(p)));

  const vendor = findIdx(['vendor', 'hang']);
  const model = findIdx(['model', 'thiet bi', 'modem']);
  const firmware = findIdx(['firmware', 'fw']);
  const link = findIdx(['link', 'url', 'tai']);

  const matchedCount = [vendor, model, firmware, link].filter((i) => i >= 0).length;
  if (matchedCount < 3) return null;

  const type = findIdx(['type', 'loai']);
  const warning = findIdx(['canh bao', 'warning', 'luu y', 'ghi chu']);

  return {
    vendor: vendor >= 0 ? vendor : DEFAULT_COL_MAP.vendor,
    model: model >= 0 ? model : DEFAULT_COL_MAP.model,
    type: type >= 0 ? type : DEFAULT_COL_MAP.type,
    firmware: firmware >= 0 ? firmware : DEFAULT_COL_MAP.firmware,
    link: link >= 0 ? link : DEFAULT_COL_MAP.link,
    warning: warning >= 0 ? warning : DEFAULT_COL_MAP.warning,
  };
}

function buildFirmwareItem(params: {
  rowNumber: number;
  vendor: string;
  model: string;
  type: string;
  firmware: string;
  linkText: string;
  linkHref: string;
  warning: string;
  resolvedDownloadUrl?: string;
  directDownloadOverride?: boolean;
  isFolderOverride?: boolean;
  fileNameOverride?: string;
}): FirmwareModemItem | null {
  const vendor = params.vendor.trim();
  const model = params.model.trim();
  const type = params.type.trim();
  const firmware = params.firmware.trim();
  const linkText = params.linkText.trim();
  const warning = params.warning.trim();

  if (!vendor && !model && !firmware && !linkText) {
    return null;
  }

  const candidateUrl = params.linkHref.trim() || extractHttpUrl(linkText);
  const resolved = resolveFirmwareDownloadUrl(
    params.resolvedDownloadUrl || candidateUrl
  );
  const originalResolved = resolveFirmwareDownloadUrl(candidateUrl);

  const isFolderByWarning = /thư mục|thu muc|\bfolder\b/i.test(warning);
  const isFolder =
    typeof params.isFolderOverride === 'boolean'
      ? params.isFolderOverride
      : resolved.isFolder || (resolved.valid && isFolderByWarning);

  const directDownload =
    !isFolder &&
    resolved.valid &&
    (typeof params.directDownloadOverride === 'boolean'
      ? params.directDownloadOverride
      : resolved.directDownload);

  const idKey = `${params.rowNumber}_${vendor}_${model}_${firmware}`
    .replace(/\s+/g, '_')
    .slice(0, 80);

  return {
    id: idKey,
    rowNumber: params.rowNumber,
    vendor: vendor || 'Khác',
    model: model || 'Chưa rõ model',
    type: type || 'Khác',
    firmware: firmware || '-',
    linkLabel: linkText,
    linkUrl: originalResolved.valid
      ? originalResolved.originalUrl
      : resolved.valid
        ? resolved.originalUrl
        : '',
    downloadUrl: resolved.valid ? resolved.downloadUrl : '',
    directDownload,
    fileName: (params.fileNameOverride || resolved.fileName || '').trim(),
    isFolder,
    hasLink: resolved.valid,
    noLinkNote: !resolved.valid && linkText ? linkText : '',
    warning,
  };
}

function stripHtmlToText(cellHtml: string): string {
  const withNewlines = cellHtml.replace(/<br\s*\/?>/gi, '\n');
  const withoutTags = withNewlines.replace(/<[^>]*>/g, '');
  return decodeHtmlEntities(withoutTags)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

function extractAnchorHref(cellHtml: string): string {
  const m = cellHtml.match(/<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  if (!m) return '';
  return unwrapGoogleRedirectUrl(m[1] || m[2] || '');
}

/**
 * Parse bảng HTML từ Google Sheets `htmlview/sheet?headers=false&gid=0`.
 * Giữ nguyên toàn bộ hyperlink rich-text trong cột Link.
 */
export function parseFirmwareHtmlView(html: string): FirmwareModemItem[] {
  if (!html) return [];

  const tbodyMatch = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  const section = tbodyMatch ? tbodyMatch[1] : html;
  const rowMatches = section.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];

  let colMap: ColumnMap | null = null;
  const items: FirmwareModemItem[] = [];
  let dataRowIndex = 0;

  for (const rowHtml of rowMatches) {
    if (/freezebar-cell/i.test(rowHtml)) continue;

    const tdMatches = rowHtml.match(/<td\b[^>]*>[\s\S]*?<\/td>/gi);
    if (!tdMatches || tdMatches.length === 0) continue;

    const cells = tdMatches.map((td) => ({
      text: stripHtmlToText(td),
      href: extractAnchorHref(td),
    }));

    if (cells.every((c) => !c.text && !c.href)) continue;

    if (!colMap) {
      const detected = detectColumnMap(cells.map((c) => c.text));
      if (detected) {
        colMap = detected;
        continue;
      }
      colMap = DEFAULT_COL_MAP;
    }

    dataRowIndex += 1;
    const getCell = (idx: number) => cells[idx] || { text: '', href: '' };
    const linkCell = getCell(colMap.link);

    const item = buildFirmwareItem({
      rowNumber: dataRowIndex,
      vendor: getCell(colMap.vendor).text,
      model: getCell(colMap.model).text,
      type: getCell(colMap.type).text,
      firmware: getCell(colMap.firmware).text,
      linkText: linkCell.text,
      linkHref: linkCell.href,
      warning: getCell(colMap.warning).text,
    });

    if (item) {
      items.push(item);
    }
  }

  return items;
}

/** Parse CSV chuẩn RFC-4180 (hỗ trợ dấu phẩy & xuống dòng trong dấu ngoặc kép) */
export function parseCsvMatrix(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const text = String(csvText || '').replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

/** Parse fallback từ `export?format=csv&gid=0` */
export function parseFirmwareCsv(csvText: string): FirmwareModemItem[] {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) return [];

  let colMap: ColumnMap | null = null;
  let startIdx = 0;

  for (let i = 0; i < Math.min(matrix.length, 5); i += 1) {
    const detected = detectColumnMap(matrix[i]);
    if (detected) {
      colMap = detected;
      startIdx = i + 1;
      break;
    }
  }

  if (!colMap) {
    colMap = DEFAULT_COL_MAP;
    startIdx = 1;
  }

  const items: FirmwareModemItem[] = [];
  let dataRowIndex = 0;

  for (let i = startIdx; i < matrix.length; i += 1) {
    const r = matrix[i];
    if (!r || r.every((c) => !String(c || '').trim())) continue;

    dataRowIndex += 1;
    const item = buildFirmwareItem({
      rowNumber: dataRowIndex,
      vendor: String(r[colMap.vendor] || ''),
      model: String(r[colMap.model] || ''),
      type: String(r[colMap.type] || ''),
      firmware: String(r[colMap.firmware] || ''),
      linkText: String(r[colMap.link] || ''),
      linkHref: '',
      warning: String(r[colMap.warning] || ''),
    });

    if (item) {
      items.push(item);
    }
  }

  return items;
}

/** Chuẩn hóa danh sách trả về từ Apps Script `firmwareModemList` */
export function parseFirmwareGasRows(rawRows: any[]): FirmwareModemItem[] {
  if (!Array.isArray(rawRows)) return [];
  const items: FirmwareModemItem[] = [];
  rawRows.forEach((row, idx) => {
    if (!row || typeof row !== 'object') return;
    const item = buildFirmwareItem({
      rowNumber: Number(row.rowNumber) || idx + 1,
      vendor: String(row.vendor || ''),
      model: String(row.model || ''),
      type: String(row.type || ''),
      firmware: String(row.firmware || ''),
      linkText: String(row.linkLabel || row.link || ''),
      linkHref: String(row.linkUrl || row.link || ''),
      warning: String(row.warning || ''),
      resolvedDownloadUrl: String(row.downloadUrl || ''),
      directDownloadOverride:
        typeof row.directDownload === 'boolean' ? row.directDownload : undefined,
      isFolderOverride:
        typeof row.isFolder === 'boolean' ? row.isFolder : undefined,
      fileNameOverride: String(row.fileName || ''),
    });
    if (item) items.push(item);
  });
  return items;
}

/** Tạo danh sách Vendor và Type duy nhất theo thứ tự xuất hiện để hiển thị chip lọc */
export function extractFirmwareFilterOptions(items: FirmwareModemItem[]): {
  vendors: string[];
  types: string[];
} {
  const vendorSet = new Set<string>();
  const typeSet = new Set<string>();
  for (const item of items) {
    if (item.vendor) vendorSet.add(item.vendor);
    if (item.type) typeSet.add(item.type);
  }
  return {
    vendors: Array.from(vendorSet),
    types: Array.from(typeSet),
  };
}

/** Lọc danh sách Firmware theo từ khóa, hãng, loại thiết bị và cảnh báo */
export function filterFirmwareItems(
  items: FirmwareModemItem[],
  filters: FirmwareFilterState
): FirmwareModemItem[] {
  const q = foldFirmwareText(filters.search);
  const vendorFilter = filters.vendor.trim();
  const typeFilter = filters.type.trim();
  const onlyWarning = Boolean(filters.onlyWarning);

  return items.filter((item) => {
    if (vendorFilter && item.vendor !== vendorFilter) return false;
    if (typeFilter && item.type !== typeFilter) return false;
    if (onlyWarning && !item.warning) return false;

    if (q) {
      const haystack = foldFirmwareText(
        `${item.vendor} ${item.model} ${item.type} ${item.firmware} ${item.fileName} ${item.linkLabel} ${item.warning}`
      );
      const tokens = q.split(' ').filter(Boolean);
      for (const token of tokens) {
        if (!haystack.includes(token)) return false;
      }
    }
    return true;
  });
}

async function fetchTextWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<string> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller ? controller.signal : undefined,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function appendCacheBuster(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_ts=${Date.now()}`;
}

async function saveCache(items: FirmwareModemItem[], fetchedAt: string): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ items, fetchedAt }));
  } catch {
    // Bỏ qua lỗi lưu cache cục bộ
  }
}

async function loadCache(): Promise<{ items: FirmwareModemItem[]; fetchedAt: string } | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
      return {
        items: parsed.items as FirmwareModemItem[],
        fetchedAt: String(parsed.fetchedAt || ''),
      };
    }
  } catch {
    // Bỏ qua cache hỏng
  }
  return null;
}

/**
 * Tải danh sách Firmware Modem trực tiếp từ Google Sheet.
 * 1. Thử Apps Script `firmwareModemList` (tự động giải mã cả các link `bit.ly` mới thêm sau này).
 * 2. Fallback `htmlview` (giữ nguyên hyperlink rich-text + ánh xạ tải thẳng trực tiếp).
 * 3. Fallback CSV công khai & cache cục bộ khi mất mạng.
 */
export async function fetchFirmwareModemList(options?: {
  token?: string;
  email?: string;
  forceRefresh?: boolean;
}): Promise<FirmwareFetchResult> {
  const nowIso = new Date().toISOString();

  // 1. Thử lấy từ Apps Script (nếu đã deploy bản có firmwareModemList)
  if (options?.token || options?.email) {
    try {
      const gasRes = await callAppsScriptJsonApi({
        action: 'firmwareModemList',
        token: options.token || '',
        email: options.email || '',
        forceRefresh: options.forceRefresh ? '1' : '0',
      });
      if (gasRes && gasRes.ok && Array.isArray(gasRes.rows) && gasRes.rows.length > 0) {
        const items = parseFirmwareGasRows(gasRes.rows);
        if (items.length > 0) {
          await saveCache(items, nowIso);
          return { items, source: 'gas', fetchedAt: nowIso };
        }
      }
    } catch {
      // Bỏ qua nếu GAS chưa deploy action này -> dùng htmlview trực tiếp ngay
    }
  }

  // 2. Đọc trực tiếp htmlview để lấy trọn vẹn cả hyperlink ẩn trong ô
  try {
    const html = await fetchTextWithTimeout(appendCacheBuster(CONFIG.FIRMWARE_MODEM_HTML_URL));
    const items = parseFirmwareHtmlView(html);
    if (items.length > 0) {
      await saveCache(items, nowIso);
      return { items, source: 'htmlview', fetchedAt: nowIso };
    }
  } catch {
    // Chuyển sang fallback CSV
  }

  // 3. Fallback CSV công khai
  try {
    const csv = await fetchTextWithTimeout(appendCacheBuster(CONFIG.FIRMWARE_MODEM_CSV_URL));
    const items = parseFirmwareCsv(csv);
    if (items.length > 0) {
      await saveCache(items, nowIso);
      return {
        items,
        source: 'csv',
        fetchedAt: nowIso,
        notice: 'Đang hiển thị từ nguồn CSV dự phòng.',
      };
    }
  } catch {
    // Chuyển sang cache offline
  }

  // 4. Fallback cache cục bộ khi mất mạng
  const cached = await loadCache();
  if (cached) {
    return {
      items: cached.items,
      source: 'cache',
      fetchedAt: cached.fetchedAt || nowIso,
      notice: 'Không kết nối được Google Sheet — đang hiển thị bản lưu gần nhất.',
    };
  }

  throw new Error(
    'Không thể tải danh sách Firmware Modem từ Google Sheet. Vui lòng kiểm tra kết nối mạng và thử lại.'
  );
}

/** Tạo tên file gợi ý an toàn cho thuộc tính download trên trình duyệt */
export function buildSuggestedFilename(item: FirmwareModemItem): string {
  if (item.fileName && item.fileName.trim()) {
    return item.fileName.trim();
  }
  const base = `${item.vendor}_${item.model}_${item.firmware}`
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return base || 'firmware_modem';
}

/**
 * Kích hoạt tải file firmware tương ứng khi nhân sự bấm vào:
 * - Với file hỗ trợ tải thẳng (`directDownload === true`):
 *   - Trên Web: kích hoạt tải trực tiếp NGAY TRONG TAB HIỆN TẠI (không đặt `target="_blank"`,
 *     vì phản hồi có `Content-Disposition: attachment` nên trình duyệt tải thẳng file về máy
 *     mà KHÔNG mở tab mới và KHÔNG rời khỏi ứng dụng).
 *   - Trên Mobile Native: gọi `Linking.openURL` tới link tải thẳng để hệ điều hành tải file ngay.
 * - Với thư mục (chứa nhiều file để chọn) hoặc link cần đăng nhập Drive / mở trang ngoài:
 *   - Mở sang tab mới an toàn để người dùng chọn file hoặc đăng nhập mà không mất màn hình hiện tại.
 */
export async function triggerFirmwareDownload(item: FirmwareModemItem): Promise<{
  ok: boolean;
  direct: boolean;
  url?: string;
  error?: string;
}> {
  if (!item.hasLink || !item.downloadUrl) {
    return {
      ok: false,
      direct: false,
      error: item.noLinkNote || 'Thiết bị này chưa có đường dẫn tải firmware.',
    };
  }

  const verified = resolveFirmwareDownloadUrl(item.downloadUrl);
  if (!verified.valid) {
    return { ok: false, direct: false, error: 'Đường dẫn tải firmware không hợp lệ.' };
  }

  const targetUrl = verified.downloadUrl;
  const shouldDirectDownload = Boolean(item.directDownload && !item.isFolder);

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    try {
      const a = document.createElement('a');
      a.href = targetUrl;
      a.rel = 'noopener noreferrer';
      if (shouldDirectDownload) {
        // Không gắn target="_blank": trình duyệt nhận Content-Disposition: attachment sẽ tải thẳng
        // vào thư mục Downloads mà KHÔNG bật tab mới và KHÔNG thoát khỏi ứng dụng.
        a.setAttribute('download', buildSuggestedFilename(item));
      } else {
        a.target = '_blank';
      }
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return { ok: true, direct: shouldDirectDownload, url: targetUrl };
    } catch {
      if (typeof window !== 'undefined' && typeof window.open === 'function') {
        window.open(targetUrl, shouldDirectDownload ? '_self' : '_blank', 'noopener,noreferrer');
        return { ok: true, direct: shouldDirectDownload, url: targetUrl };
      }
      return { ok: false, direct: false, error: 'Trình duyệt chặn mở đường dẫn tải.' };
    }
  }

  try {
    await Linking.openURL(targetUrl);
    return { ok: true, direct: shouldDirectDownload, url: targetUrl };
  } catch (err: any) {
    return {
      ok: false,
      direct: false,
      error: err?.message || 'Không thể mở đường dẫn tải trên thiết bị.',
    };
  }
}
