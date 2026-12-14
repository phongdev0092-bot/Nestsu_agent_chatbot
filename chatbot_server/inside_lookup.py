# -*- coding: utf-8 -*-
"""
NESTSU - Tra cứu Inside FPT: Quản lý hợp đồng >> Tình trạng.

- Theo Số hợp đồng (SGxxxxxxx): trả về Số HĐ / Ngày HĐ / Loại thuê bao / Tên đầy đủ /
  Mã định danh (CCCD) / Tình trạng / Địa chỉ / Địa chỉ lắp đặt (tab "Chi tiết tình trạng").
- Theo MAC modem (5c:18:dd:27:d2:11): trả về Số hợp đồng / Tên truy nhập / Tình trạng /
  Địa chỉ lắp đặt (tab "Danh sách hợp đồng").

Đăng nhập dùng lại thư viện `core_login` của `D:\\Data Retrieval Tool` (SSO + TOTP theo config.json),
KHÔNG lưu/ghi log mật khẩu. Dùng Chrome profile riêng (`.nestsu/chrome_profile`) để không đụng
phiên/Chrome đang chạy của Data Retrieval Tool.

Chạy thử:  python chatbot_server/inside_lookup.py SGAEH4810 [--show] [--dump]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import threading
import time
import unicodedata
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
NESTSU_DIR = ROOT_DIR / ".nestsu"
PROFILE_DIR = NESTSU_DIR / "chrome_profile"
DEBUG_DIR = NESTSU_DIR / "debug"
DATA_TOOL_DIR = os.environ.get("NESTSU_INSIDE_TOOL_DIR", r"D:\Data Retrieval Tool")
INSIDE_HOME = "http://inside.fpt.net/default.asp"

SHD_FIELDS = [
    "Số HĐ",
    "Ngày HĐ",
    "Loại thuê bao",
    "Tên đầy đủ",
    "Mã định danh (CCCD)",
    "Tình trạng",
    "Địa chỉ",
    "Địa chỉ lắp đặt",
]
MAC_COLUMNS = ["Số hợp đồng", "Tên truy nhập", "Tình trạng", "Địa chỉ lắp đặt"]

SHD_RE = re.compile(r"^SG[A-Z0-9]{5,12}$")
MAC_HEX_RE = re.compile(r"[^0-9a-f]")
NOT_FOUND_HINTS = ("không tìm thấy", "không có dữ liệu", "no records", "no data", "không tồn tại")


class LookupError_(Exception):
    """Lỗi nghiệp vụ hiển thị được cho người dùng."""


class SessionExpired(Exception):
    pass


# ------------------------------------------------------------------ chuẩn hóa đầu vào
def normalize_shd(text: str) -> str | None:
    val = re.sub(r"\s+", "", str(text or "")).upper()
    return val if SHD_RE.match(val) else None


def normalize_mac(text: str) -> str | None:
    raw = str(text or "").strip().lower()
    if not re.fullmatch(r"[0-9a-f:\-\.\s]+", raw):
        return None
    hexes = MAC_HEX_RE.sub("", raw)
    if len(hexes) != 12:
        return None
    return ":".join(hexes[i:i + 2] for i in range(0, 12, 2))


def detect_query(text: str):
    """Trả về ("shd"|"mac", giá trị chuẩn) hoặc (None, None)."""
    shd = normalize_shd(text)
    if shd:
        return "shd", shd
    mac = normalize_mac(text)
    if mac:
        return "mac", mac
    return None, None


def _nfc(s: str) -> str:
    return unicodedata.normalize("NFC", s or "")


# ------------------------------------------------------------------ JS trích xuất
_JS_HELPERS = r"""
function nz(s){return (s||'').normalize('NFC').replace(/\u00a0/g,' ').replace(/\s+/g,' ').replace(/[:*]\s*$/,'').trim().toLowerCase();}
function vis(el){ if(!el) return false; const r=el.getBoundingClientRect(); if(r.width<=0||r.height<=0) return false;
  const st=window.getComputedStyle(el); return st.visibility!=='hidden' && st.display!=='none'; }
function ownText(el){ let t=''; for(const n of el.childNodes){ if(n.nodeType===3) t+=n.textContent; } return t; }
function labelEls(target){
  const out=[]; const all=document.querySelectorAll('td,th,label,span,div,b,strong,p,a,font,li');
  for(const el of all){
    const own=nz(ownText(el));
    if(own===target || (el.children.length===0 && nz(el.textContent)===target)) out.push(el);
  }
  return out;
}
const CTRL_XP = "following::*[self::input[not(@type='hidden') and not(@type='button') and not(@type='submit') and not(@type='checkbox') and not(@type='radio') and not(@type='image')] or self::select or self::textarea][1]";
function nextCtrl(el){ return document.evaluate(CTRL_XP, el, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue; }
function kendoOf(c){
  if (!c || !window.jQuery) return null;
  const role = (c.getAttribute && c.getAttribute('data-role')) || '';
  if (!/dropdownlist|combobox/i.test(role)) return null;
  const $c = window.jQuery(c);
  return $c.data('kendoDropDownList') || $c.data('kendoComboBox') || null;
}
function ctrlVal(c){ if(!c) return null; const k = kendoOf(c); if (k) return (k.text()||'').trim();
  if(c.tagName==='SELECT'){ const o=c.options[c.selectedIndex]; return o? o.text.trim(): ''; } return (c.value||'').trim(); }
"""

JS_FIND_FILTER_FORM = _JS_HELPERS + r"""
const labs = labelEls('dữ liệu').filter(vis);
const tim = labelEls('tìm theo').filter(vis);
const btn = Array.from(document.querySelectorAll('button,input[type=button],input[type=submit],a,span'))
  .filter(b => vis(b) && (nz(b.textContent)==='xem báo cáo' || nz(b.value)==='xem báo cáo'));
return (labs.length>0 && tim.length>0 && btn.length>0);
"""

JS_FILL_FILTER = _JS_HELPERS + r"""
const mode = arguments[0], value = arguments[1];
const tim = labelEls('tìm theo').filter(vis)[0];
const sel = tim ? nextCtrl(tim) : null;
let picked = null;
const want = mode === 'mac' ? ['mac address','mac'] : ['số hợp đồng','so hop dong','contract'];
function pickIndex(texts){
  for (const w of want) { const i = texts.findIndex(t => t === w); if (i >= 0) return i; }
  return texts.findIndex(t => want.some(w => t.indexOf(w) >= 0));
}
const kw = kendoOf(sel);
if (kw) {
  const texts = Array.from(kw.ul ? kw.ul.children() : []).map(li => nz(li.textContent));
  const idx = pickIndex(texts);
  if (idx >= 0) { kw.select(idx); kw.trigger('change'); picked = (kw.text()||'').trim(); }
} else if (sel && sel.tagName === 'SELECT') {
  const idx = pickIndex(Array.from(sel.options).map(o => nz(o.text)));
  if (idx >= 0) {
    sel.selectedIndex = idx; picked = sel.options[idx].text.trim();
    sel.dispatchEvent(new Event('input',{bubbles:true}));
    sel.dispatchEvent(new Event('change',{bubbles:true}));
  }
}
const lab = labelEls('dữ liệu').filter(vis)[0];
const inp = lab ? nextCtrl(lab) : null;
if (inp && inp.tagName !== 'SELECT') {
  inp.focus();
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  if (setter && setter.set) setter.set.call(inp, value); else inp.value = value;
  inp.dispatchEvent(new Event('input',{bubbles:true}));
  inp.dispatchEvent(new Event('change',{bubbles:true}));
}
return {selectTag: sel ? sel.tagName : null, picked: picked, inputOk: !!(inp && inp.value === value)};
"""

JS_CLICK_VIEW = _JS_HELPERS + r"""
const btn = Array.from(document.querySelectorAll('button,input[type=button],input[type=submit],a,span'))
  .filter(b => vis(b) && (nz(b.textContent)==='xem báo cáo' || nz(b.value)==='xem báo cáo'))[0];
if (!btn) return false;
btn.scrollIntoView({block:'center'}); btn.click(); return true;
"""

JS_READ_DETAIL = _JS_HELPERS + r"""
const labels = arguments[0];
const out = {}; let filled = 0;
for (const lab of labels) {
  const target = nz(lab);
  let val = null;
  for (const el of labelEls(target)) {
    if (!vis(el)) continue;
    const c = nextCtrl(el);
    if (c) { val = ctrlVal(c); break; }
  }
  out[lab] = val;
  if (val) filled++;
}
const heading = Array.from(document.querySelectorAll('h1,h2,h3,h4,div,span,td'))
  .some(e => vis(e) && nz(ownText(e)).indexOf('chi tiết tình trạng hợp đồng')>=0);
return {fields: out, filled: filled, heading: heading};
"""

JS_READ_TABLE = _JS_HELPERS + r"""
const wanted = arguments[0];
function cellsOf(row){ return Array.from(row.querySelectorAll(':scope > td, :scope > th, :scope > [role=gridcell], :scope > [role=columnheader]')); }
let headerRow = null;
const heads = Array.from(document.querySelectorAll('th,[role=columnheader],td,div,span')).filter(e => vis(e) && nz(e.innerText || e.textContent).indexOf('tên truy nhập') === 0);
for (const h of heads) {
  const r = h.closest('tr,[role=row]');
  if (r && cellsOf(r).some(c => nz(c.innerText || c.textContent).indexOf('số hợp đồng') === 0)) { headerRow = r; break; }
}
if (!headerRow) return {found:false, rows:[], text:''};
const headers = cellsOf(headerRow).map(c => nz(c.innerText || c.textContent));
const idx = {};
for (const w of wanted) {
  const t = nz(w);
  let i = headers.indexOf(t);
  if (i < 0) i = headers.findIndex(h => h.indexOf(t) === 0);
  idx[w] = i;
}
let candidates = [];
const tbl = headerRow.closest('table');
if (tbl) candidates = Array.from(tbl.querySelectorAll('tr')).filter(r => r !== headerRow);
if (!candidates.some(r => r.querySelector('td'))) {
  // Lưới tách header/body thành 2 bảng: lấy bảng kế tiếp
  const tables = Array.from(document.querySelectorAll('table'));
  const pos = tbl ? tables.indexOf(tbl) : -1;
  for (let i = pos + 1; i < tables.length && i <= pos + 3; i++) {
    const rows = Array.from(tables[i].querySelectorAll('tr')).filter(r => r.querySelector('td'));
    if (rows.length) { candidates = rows; break; }
  }
}
if (!candidates.length) {
  const grid = headerRow.closest('[role=grid],[role=table]');
  if (grid) candidates = Array.from(grid.querySelectorAll('[role=row]')).filter(r => r !== headerRow);
}
const rows = [];
for (const r of candidates) {
  const cells = cellsOf(r);
  if (cells.length < Math.max(3, headers.length - 2)) continue;
  const obj = {}; let any = false;
  for (const w of wanted) {
    const i = idx[w];
    const v = (i >= 0 && cells[i]) ? (cells[i].innerText || cells[i].textContent || '').replace(/\s+/g,' ').trim() : '';
    obj[w] = v; if (v) any = true;
  }
  if (any) rows.push(obj);
}
const area = (tbl || headerRow.parentElement || document.body);
return {found:true, headers: headers, rows: rows, text: nz((area.closest('div')||area).innerText || '').slice(0, 400)};
"""

JS_PAGE_TEXT = "return (document.body && document.body.innerText || '').slice(0, 4000);"

JS_CLICK_TAB = _JS_HELPERS + r"""
const name = nz(arguments[0]);
const el = Array.from(document.querySelectorAll('a,li,span,div,button')).filter(e => vis(e) && nz(e.textContent)===name)[0];
if (!el) return false; el.click(); return true;
"""


# ------------------------------------------------------------------ worker
class InsideLookupWorker:
    def __init__(self, headless: bool = True, log_cb=None, dump: bool = False):
        self.headless = headless
        self.dump = dump
        self._log_cb = log_cb
        self._lock = threading.Lock()
        self.driver = None
        self.last_used = 0.0
        self._logged_in_at = 0.0

    # -- tiện ích
    def log(self, msg, lvl="info"):
        if self._log_cb:
            try:
                self._log_cb(msg, lvl)
                return
            except Exception:
                pass
        try:
            print(f"[NESTSU][{lvl.upper()}] {msg}", flush=True)
        except Exception:
            pass

    def _core(self):
        if DATA_TOOL_DIR not in sys.path:
            sys.path.insert(0, DATA_TOOL_DIR)
        try:
            import core_login  # type: ignore
        except Exception as exc:  # pragma: no cover
            raise LookupError_(
                f"Không nạp được thư viện đăng nhập Inside tại '{DATA_TOOL_DIR}': {exc}"
            )
        return core_login

    @property
    def busy(self) -> bool:
        return self._lock.locked()

    def close(self):
        drv, self.driver = self.driver, None
        if drv is not None:
            try:
                drv.quit()
            except Exception:
                pass

    def close_if_idle(self, idle_sec: float) -> bool:
        if self.driver is None or self._lock.locked():
            return False
        if time.time() - self.last_used < idle_sec:
            return False
        with self._lock:
            self.log("Đóng Chrome Inside do không sử dụng.", "info")
            self.close()
        return True

    # -- driver & đăng nhập
    def _ensure_driver(self):
        if self.driver is not None:
            try:
                _ = self.driver.current_url
                return self.driver
            except Exception:
                self.close()
        core = self._core()
        PROFILE_DIR.mkdir(parents=True, exist_ok=True)
        self.log("Khởi tạo Chrome cho phiên Inside FPT...", "info")
        self.driver = core.create_driver_with_retry(
            headless=self.headless,
            profile_dir=str(PROFILE_DIR),
            keep_open=False,
            max_retries=2,
            log_cb=self._quiet_log,
        )
        self.driver.set_page_load_timeout(60)
        self._logged_in_at = 0.0
        return self.driver

    def _quiet_log(self, msg, lvl="info"):
        # log của core_login: chỉ in, không bao giờ chứa mật khẩu
        self.log(str(msg), lvl)

    def _menu_ready(self) -> bool:
        d = self.driver
        try:
            d.switch_to.default_content()
            url = (d.current_url or "").lower()
            if "login.fpt.net" in url or "inside.fpt.net" not in url:
                return False
            d.switch_to.frame(0)
            ok = bool(d.execute_script(
                "return Array.from(document.querySelectorAll('a')).some(a => (a.textContent||'').normalize('NFC').toLowerCase().indexOf('quản lý hợp đồng')>=0);"
            ))
            d.switch_to.default_content()
            return ok
        except Exception:
            try:
                d.switch_to.default_content()
            except Exception:
                pass
            return False

    def _login(self, force: bool = False):
        d = self._ensure_driver()
        if not force:
            try:
                d.get(INSIDE_HOME)
                time.sleep(2)
                if self._menu_ready():
                    return
            except Exception:
                pass
        core = self._core()
        self.log("Đăng nhập Inside FPT (SSO + OTP)...", "info")
        result = core.run_fpt_login(driver=d, log_callback=self._quiet_log)
        if isinstance(result, tuple) and result and result[0] is False:
            raise LookupError_("Đăng nhập Inside FPT thất bại. Kiểm tra tài khoản trong Data Retrieval Tool.")
        d.get(INSIDE_HOME)
        for _ in range(20):
            if self._menu_ready():
                self._logged_in_at = time.time()
                self.log("Phiên Inside FPT đã sẵn sàng.", "success")
                return
            time.sleep(1)
        raise LookupError_("Đăng nhập xong nhưng không tải được menu Inside FPT.")

    # -- khung (frame)
    def _walk(self, fn, depth=0):
        d = self.driver
        try:
            if fn(d):
                return True
        except Exception:
            pass
        if depth >= 4:
            return False
        try:
            count = len(d.find_elements("css selector", "frame, iframe"))
        except Exception:
            count = 0
        for i in range(count):
            try:
                d.switch_to.frame(i)
            except Exception:
                continue
            if self._walk(fn, depth + 1):
                return True
            try:
                d.switch_to.parent_frame()
            except Exception:
                return False
        return False

    def _find_frame(self, fn) -> bool:
        """Tìm (DFS) khung thỏa `fn`, để driver đứng trong khung đó."""
        self.driver.switch_to.default_content()
        return self._walk(fn)

    def _any_frame_url(self, needle: str) -> bool:
        hit = {"v": False}

        def fn(d):
            try:
                u = (d.execute_script("return location.href") or "").lower()
                if needle in u:
                    hit["v"] = True
                    return True
            except Exception:
                pass
            return False

        self._find_frame(fn)
        self.driver.switch_to.default_content()
        return hit["v"]

    # -- điều hướng
    def _open_status_page(self):
        d = self.driver
        d.switch_to.default_content()
        try:
            d.switch_to.frame(0)
        except Exception:
            d.get(INSIDE_HOME)
            time.sleep(2)
            d.switch_to.default_content()
            d.switch_to.frame(0)
        clicked = d.execute_script(r"""
function nz(s){return (s||'').normalize('NFC').replace(/\s+/g,' ').trim().toLowerCase();}
function vis(el){const r=el.getBoundingClientRect(); return r.width>0&&r.height>0;}
const links = Array.from(document.querySelectorAll('a'));
const group = links.find(a => nz(a.textContent)==='quản lý hợp đồng') || links.find(a => nz(a.textContent).indexOf('quản lý hợp đồng')>=0);
function findTarget(){
  const all = Array.from(document.querySelectorAll('a')).filter(a => nz(a.textContent)==='tình trạng');
  if (!all.length) return null;
  if (group) {
    const after = all.filter(a => group.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING);
    const v = after.filter(vis); if (v.length) return v[0];
    if (after.length) return after[0];
  }
  return all.filter(vis)[0] || all[0];
}
let t = findTarget();
if ((!t || !vis(t)) && group) {
  const scope = group.parentElement || group;
  const img = Array.from(scope.querySelectorAll('img')).find(i => (i.src||'').toLowerCase().indexOf('plus')>=0);
  (img || group).click();
  return 'expand';
}
if (!t) return 'missing';
t.scrollIntoView({block:'center'}); t.click(); return 'ok';
""")
        if clicked == "expand":
            time.sleep(1.2)
            d.switch_to.default_content()
            d.switch_to.frame(0)
            clicked = d.execute_script(r"""
function nz(s){return (s||'').normalize('NFC').replace(/\s+/g,' ').trim().toLowerCase();}
function vis(el){const r=el.getBoundingClientRect(); return r.width>0&&r.height>0;}
const links = Array.from(document.querySelectorAll('a'));
const group = links.find(a => nz(a.textContent)==='quản lý hợp đồng') || links.find(a => nz(a.textContent).indexOf('quản lý hợp đồng')>=0);
const all = links.filter(a => nz(a.textContent)==='tình trạng');
let after = group ? all.filter(a => group.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING) : all;
const t = after.filter(vis)[0] || after[0] || all[0];
if (!t) return 'missing';
t.scrollIntoView({block:'center'}); t.click(); return 'ok';
""")
        d.switch_to.default_content()
        if clicked != "ok":
            raise LookupError_("Không tìm thấy menu 'Quản lý hợp đồng > Tình trạng' trên Inside.")

        deadline = time.time() + 30
        while time.time() < deadline:
            if self._find_frame(lambda drv: drv.execute_script(JS_FIND_FILTER_FORM)):
                return
            time.sleep(1)
        self._dump("open_status_timeout")
        if self._any_frame_url("login.fpt.net"):
            raise SessionExpired()
        raise LookupError_("Trang 'Tình trạng hợp đồng' không tải được form lọc (quá 30 giây).")

    def _submit(self, mode: str, value: str):
        d = self.driver
        res = d.execute_script(JS_FILL_FILTER, mode, value) or {}
        if mode == "mac" and not res.get("picked"):
            raise LookupError_("Không chọn được 'Tìm theo: MAC Address' trên trang Tình trạng.")
        if not res.get("inputOk"):
            raise LookupError_("Không nhập được ô 'Dữ liệu' trên trang Tình trạng.")
        self.log(f"Tìm theo: {res.get('picked') or 'mặc định'} | Dữ liệu: {value}", "info")
        time.sleep(0.4)
        if not d.execute_script(JS_CLICK_VIEW):
            raise LookupError_("Không thấy nút 'Xem báo cáo'.")

    def _page_says_not_found(self) -> bool:
        try:
            text = _nfc(self.driver.execute_script(JS_PAGE_TEXT) or "").lower()
        except Exception:
            return False
        return any(h in text for h in NOT_FOUND_HINTS)

    def _accept_alert(self):
        try:
            alert = self.driver.switch_to.alert
            text = alert.text
            alert.accept()
            return text or ""
        except Exception:
            return None

    # -- tra cứu
    def _lookup_shd(self, shd: str) -> dict:
        self._submit("shd", shd)
        deadline = time.time() + 45
        clicked_list = False
        last_detail = None
        while time.time() < deadline:
            time.sleep(1.2)
            alert = self._accept_alert()
            if alert is not None:
                raise LookupError_(f"Inside báo: {alert.strip() or 'không có dữ liệu'}")
            holder = {}

            def has_detail(drv):
                r = drv.execute_script(JS_READ_DETAIL, SHD_FIELDS)
                if r and (r.get("filled", 0) >= 3):
                    holder["r"] = r
                    return True
                return False

            if self._find_frame(has_detail):
                r = holder["r"]
                # chờ thêm 1 nhịp để các ô còn lại kịp đổ dữ liệu
                if last_detail and last_detail.get("filled") == r.get("filled"):
                    return self._finish_shd(shd, r)
                last_detail = r
                continue

            # Có thể Inside trả về danh sách -> bấm vào đúng Số HĐ để mở chi tiết
            if not clicked_list:
                def open_from_list(drv):
                    return drv.execute_script(r"""
const shd = arguments[0];
const a = Array.from(document.querySelectorAll('a,td,span')).find(e => (e.textContent||'').trim().toUpperCase()===shd && e.getBoundingClientRect().width>0);
if (!a) return false; (a.querySelector('a')||a).click(); return true;""", shd)

                if self._find_frame(open_from_list):
                    clicked_list = True
                    continue
            self.driver.switch_to.default_content()
            if time.time() > deadline - 30 and self._find_frame(lambda drv: self._page_says_not_found()):
                raise LookupError_(f"Không tìm thấy hợp đồng {shd} trên Inside.")
        if last_detail:
            return self._finish_shd(shd, last_detail)
        self._dump(f"shd_timeout_{shd}")
        raise LookupError_(f"Không lấy được chi tiết hợp đồng {shd} (quá thời gian chờ).")

    def _finish_shd(self, shd: str, r: dict) -> dict:
        fields = {k: (r.get("fields", {}).get(k) or "") for k in SHD_FIELDS}
        if self.dump:
            self._dump(f"shd_ok_{shd}")
        got = (fields.get("Số HĐ") or "").upper()
        if got and got != shd:
            self.log(f"Lưu ý: Số HĐ trả về {got} khác yêu cầu {shd}", "warning")
        return {"type": "shd", "query": shd, "fields": fields}

    def _lookup_mac(self, mac: str) -> dict:
        self._submit("mac", mac)
        deadline = time.time() + 45
        empty_seen = 0
        while time.time() < deadline:
            time.sleep(1.2)
            alert = self._accept_alert()
            if alert is not None:
                raise LookupError_(f"Inside báo: {alert.strip() or 'không có dữ liệu'}")
            holder = {}

            def has_table(drv):
                r = drv.execute_script(JS_READ_TABLE, MAC_COLUMNS)
                if r and r.get("found"):
                    holder["r"] = r
                    return True
                return False

            if not self._find_frame(has_table):
                # Bảng nằm ở tab "Danh sách hợp đồng" nhưng có thể chưa tự chuyển tab
                self._find_frame(lambda drv: drv.execute_script(JS_CLICK_TAB, "Danh sách hợp đồng") and False)
                continue
            r = holder["r"]
            rows = r.get("rows") or []
            if rows:
                if self.dump:
                    self._dump(f"mac_ok_{mac.replace(':', '')}")
                return {"type": "mac", "query": mac, "rows": rows}
            empty_seen += 1
            if empty_seen >= 4 or any(h in (r.get("text") or "") for h in NOT_FOUND_HINTS):
                raise LookupError_(f"Không tìm thấy hợp đồng nào có MAC {mac}.")
        self._dump(f"mac_timeout_{mac.replace(':', '')}")
        raise LookupError_(f"Không đọc được danh sách hợp đồng cho MAC {mac} (quá thời gian chờ).")

    def lookup(self, text: str, wait_lock_sec: float = 150) -> dict:
        kind, value = detect_query(text)
        if not kind:
            raise LookupError_(
                "Định dạng không hợp lệ. Gửi Số HĐ dạng SGxxxxxxx hoặc MAC modem dạng 5c:18:dd:27:d2:11."
            )
        if not self._lock.acquire(timeout=wait_lock_sec):
            raise LookupError_("NESTSU đang bận xử lý tra cứu khác, vui lòng thử lại sau ít phút.")
        started = time.time()
        try:
            for attempt in (1, 2):
                try:
                    self._login(force=(attempt == 2))
                    self._open_status_page()
                    data = self._lookup_shd(value) if kind == "shd" else self._lookup_mac(value)
                    data["elapsed_ms"] = int((time.time() - started) * 1000)
                    return data
                except SessionExpired:
                    if attempt == 2:
                        raise LookupError_("Phiên Inside hết hạn và đăng nhập lại không thành công.")
                    self.log("Phiên Inside hết hạn -> đăng nhập lại.", "warning")
                except LookupError_:
                    raise
                except Exception as exc:
                    self.log(f"Lỗi trình duyệt: {str(exc)[:160]}", "error")
                    self._dump("exception")
                    self.close()
                    if attempt == 2:
                        raise LookupError_("Lỗi trình duyệt khi tra cứu Inside, vui lòng thử lại.")
            raise LookupError_("Tra cứu thất bại.")
        finally:
            self.last_used = time.time()
            try:
                if self.driver is not None:
                    self.driver.switch_to.default_content()
            except Exception:
                pass
            self._lock.release()

    # -- gỡ lỗi
    def _dump(self, tag: str):
        """Lưu HTML từng khung vào .nestsu/debug (chỉ khi bật dump) để dò selector."""
        if not self.dump or self.driver is None:
            return
        try:
            DEBUG_DIR.mkdir(parents=True, exist_ok=True)
            stamp = time.strftime("%H%M%S")
            idx = {"n": 0}

            def save(drv):
                idx["n"] += 1
                try:
                    url = drv.execute_script("return location.href")
                    html = drv.page_source
                    (DEBUG_DIR / f"{stamp}_{tag}_f{idx['n']}.html").write_text(
                        f"<!-- {url} -->\n{html}", encoding="utf-8"
                    )
                except Exception:
                    pass
                return False

            self._find_frame(save)
            self.driver.switch_to.default_content()
            try:
                self.driver.save_screenshot(str(DEBUG_DIR / f"{stamp}_{tag}.png"))
            except Exception:
                pass
            self.log(f"Đã lưu debug {tag} ({idx['n']} khung) vào {DEBUG_DIR}", "info")
        except Exception:
            pass


def _main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    except Exception:
        pass
    ap = argparse.ArgumentParser(description="NESTSU – tra cứu Inside FPT theo SHD/MAC")
    ap.add_argument("query", nargs="+", help="Số HĐ (SGxxxxxxx) hoặc MAC modem")
    ap.add_argument("--show", action="store_true", help="Hiện cửa sổ Chrome")
    ap.add_argument("--dump", action="store_true", help="Lưu HTML các khung vào .nestsu/debug")
    args = ap.parse_args()
    worker = InsideLookupWorker(headless=not args.show, dump=args.dump)
    code = 0
    try:
        for q in args.query:
            try:
                print(json.dumps({"ok": True, **worker.lookup(q)}, ensure_ascii=False, indent=2))
            except LookupError_ as exc:
                code = 1
                print(json.dumps({"ok": False, "query": q, "error": str(exc)}, ensure_ascii=False))
    finally:
        worker.close()
    sys.exit(code)


if __name__ == "__main__":
    _main()
