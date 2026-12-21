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
from datetime import datetime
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
BILL_RE = re.compile(r"^BILL:(SG[A-Z0-9]{5,12})$")
MAC_HEX_RE = re.compile(r"[^0-9a-f]")
NOT_FOUND_HINTS = ("không tìm thấy", "không có dữ liệu", "no records", "no data", "không tồn tại")
_VN_DATE_RE = re.compile(r"\b(\d{1,2})/(\d{1,2})/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?\b")
_PERIOD_YM_RE = re.compile(r"\b(20\d{2})[.\-/](0?[1-9]|1[0-2])\b")
_PERIOD_MY_RE = re.compile(r"\b(?:thang\s*)?(0?[1-9]|1[0-2])[.\-/](20\d{2})\b")
_CANCELLED_INVOICE_RE = re.compile(
    r"\b(?:da\s+huy(?:\s+hoa\s+don)?|huy\s+hoa\s+don|hoa\s+don\s+(?:da\s+)?huy|bien\s+ban\s+huy)\b"
)


class LookupError_(Exception):
    """Lỗi nghiệp vụ hiển thị được cho người dùng."""


class SessionExpired(Exception):
    pass


# ------------------------------------------------------------------ chuẩn hóa đầu vào
def normalize_shd(text: str) -> str | None:
    val = re.sub(r"\s+", "", str(text or "")).upper()
    return val if SHD_RE.match(val) else None


def normalize_bill(text: str) -> str | None:
    val = re.sub(r"\s+", "", str(text or "")).upper()
    m = BILL_RE.match(val)
    return f"bill:{m.group(1)}" if m else None


def normalize_mac(text: str) -> str | None:
    raw = str(text or "").strip().lower()
    if not re.fullmatch(r"[0-9a-f:\-\.\s]+", raw):
        return None
    hexes = MAC_HEX_RE.sub("", raw)
    if len(hexes) != 12:
        return None
    return ":".join(hexes[i:i + 2] for i in range(0, 12, 2))


def detect_query(text: str):
    """Trả về ("bill"|"shd"|"mac", giá trị chuẩn) hoặc (None, None)."""
    bill = normalize_bill(text)
    if bill:
        return "bill", bill
    shd = normalize_shd(text)
    if shd:
        return "shd", shd
    mac = normalize_mac(text)
    if mac:
        return "mac", mac
    return None, None


def _nfc(s: str) -> str:
    return unicodedata.normalize("NFC", s or "")


def _fold_vi(s: str) -> str:
    base = _nfc(str(s or "")).lower().replace("đ", "d")
    decomposed = unicodedata.normalize("NFD", base)
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return " ".join(stripped.split())


def _parse_vnd_amount(raw: object) -> tuple[int | None, bool]:
    """Parse số tiền VND (VD '1,134,000', '230.000', '-50,000', '230,000.00').
    Trả về `(giá_trị_int_hoặc_None, có_phải_ô_trống_không)`.
    Chuỗi rác không phải số trả `(None, False)` để không bao giờ bịa thành 0.
    """
    if raw is None:
        return None, True
    if isinstance(raw, bool):
        return None, False
    if isinstance(raw, (int, float)):
        return int(round(raw)), False
    s = _nfc(str(raw)).replace("\u00a0", " ").strip()
    if not s or s in ("-", "—", "–"):
        return None, True
    cleaned = re.sub(r"(?i)\b(?:vnd|vnđ)\b|[₫đ\s]", "", s)
    if not cleaned:
        return None, True
    neg = cleaned.startswith("-")
    if cleaned[0] in ("+", "-"):
        cleaned = cleaned[1:]
    if not cleaned:
        return None, False
    # Trường hợp có phần thập phân dạng 230,000.00 hoặc 230000.50 (1-2 chữ số sau dấu chấm/phẩy cuối)
    m_dec = re.fullmatch(r"\d+(?:[.,]\d{3})*[.,](\d{1,2})", cleaned)
    if m_dec and len(re.findall(r"[.,]", cleaned)) >= 1:
        # Phân biệt '1,000' (3 chữ số) với '1,50' (2 chữ số)
        sep_idx = max(cleaned.rfind("."), cleaned.rfind(","))
        int_part = re.sub(r"[.,]", "", cleaned[:sep_idx])
        if int_part.isdigit():
            val = int(round(float(f"{int_part}.{m_dec.group(1)}")))
            return (-val if neg else val), False
    # Dạng số nguyên có hoặc không có dấu ngăn cách hàng nghìn
    if re.fullmatch(r"\d+(?:[.,]\d{3})*", cleaned):
        val = int(re.sub(r"[.,]", "", cleaned))
        return (-val if neg else val), False
    return None, False


def _parse_vn_datetime(text: object) -> tuple[datetime | None, str]:
    """Trích ngày/giờ mới nhất dạng DD/MM/YYYY [HH:MM[:SS]] từ chuỗi. Trả về `(datetime, 'DD/MM/YYYY')`."""
    s = _nfc(str(text or ""))
    if not s:
        return None, ""
    best: datetime | None = None
    best_str = ""
    for m in _VN_DATE_RE.finditer(s):
        day, month, year = int(m.group(1)), int(m.group(2)), int(m.group(3))
        hh = int(m.group(4)) if m.group(4) is not None else 0
        mm = int(m.group(5)) if m.group(5) is not None else 0
        ss = int(m.group(6)) if m.group(6) is not None else 0
        try:
            dt = datetime(year, month, day, hh, mm, ss)
        except ValueError:
            continue
        if best is None or dt >= best:
            best = dt
            best_str = f"{day:02d}/{month:02d}/{year:04d}"
    return best, best_str


def _extract_period_ym(noi_dung: str) -> tuple[str, str]:
    """Trích kỳ cước (VD 'Cuoc Internet 2026.11' -> ('2026-11', '11/2026'))."""
    f = _fold_vi(noi_dung)
    m = _PERIOD_YM_RE.search(f)
    if m:
        y, mo = int(m.group(1)), int(m.group(2))
        return f"{y:04d}-{mo:02d}", f"{mo:02d}/{y:04d}"
    m2 = _PERIOD_MY_RE.search(f)
    if m2:
        mo, y = int(m2.group(1)), int(m2.group(2))
        return f"{y:04d}-{mo:02d}", f"{mo:02d}/{y:04d}"
    return "", ""


def _extract_payment_channel(ghi_chu: str) -> str:
    for line in str(ghi_chu or "").splitlines():
        t = _nfc(line).replace("\u00a0", " ").strip()
        if not t or _VN_DATE_RE.search(t):
            continue
        return t[:80]
    return ""


def _parse_stt(raw: object, fallback: int) -> int:
    s = re.sub(r"[^\d]", "", str(raw or ""))
    return int(s) if s else fallback


def _is_prepaid_content(noi_dung: str) -> bool:
    return "tra truoc" in _fold_vi(noi_dung)


def _is_cancelled_invoice(ghi_chu: str, loai_hd: str = "") -> bool:
    """Nhận diện dòng hóa đơn đã hủy (VD 'Đã Hủy Hóa Đơn', 'Hủy hóa đơn', 'Hóa đơn đã hủy')."""
    combined = f"{_fold_vi(ghi_chu)} {_fold_vi(loai_hd)}".strip()
    return bool(combined and _CANCELLED_INVOICE_RE.search(combined))


def _is_recurring_fee_content(noi_dung: str) -> bool:
    f = _fold_vi(noi_dung)
    if not f or "tra truoc" in f:
        return False
    if any(skip in f for skip in ("phi lap dat", "phi hoa mang", "dat coc", "phi chuyen", "phi doi")):
        return False
    return bool(re.search(r"\bcuoc\b", f))


def _row_sort_date(row: dict) -> datetime:
    """Ưu tiên ngày phát hành khi sắp xếp kỳ (để bill mới chưa đóng không tụt dưới bill cũ đóng trễ)."""
    return row["_issue_dt"] or row["_note_dt"] or datetime.min


def _row_compare_day(row: dict) -> tuple[int, int, int] | None:
    dt = row["_issue_dt"] or row["_note_dt"]
    return (dt.year, dt.month, dt.day) if dt is not None else None


def analyze_billing_rows(
    raw_rows: list[dict],
    *,
    meta: dict | None = None,
    pager: dict | None = None,
    shd: str = "",
) -> dict:
    """Phân tích bảng 'Liệt kê cước' hoàn toàn deterministic (TUYỆT ĐỐI KHÔNG BỊA).

    Quy tắc đã chốt:
    1. Lấy 3 dòng giao dịch mới nhất sau khi sắp xếp giảm dần (KHÔNG cắt cứng 90 ngày vì HĐ trả trước
       6T/12T không xuất bill giữa kỳ).
    2. Ngày hiển thị ưu tiên cột `Ghi chú` -> fallback `Ngày Phát Hành` (khi bill chưa thanh toán).
    3. Nếu 3 dòng gần nhất có `Trả trước` VÀ không có `Cước` định kỳ nào mới hơn -> `prepaid`;
       nếu có `Cước` định kỳ mới hơn -> `postpaid` kèm ghi chú `previous_prepaid`.
    4. Quét nợ (`Số tiền > 0` và `Đã TT < Số tiền`) trên TOÀN BỘ các dòng đọc được ở bảng (kèm `pager.has_more`
       nếu bảng có > 1 trang). `Đã TT > Số tiền` ghi nhận riêng là nộp dư, không báo nhầm là nợ.
    """
    meta = meta if isinstance(meta, dict) else {}
    pager = pager if isinstance(pager, dict) else {}
    shd_clean = str(shd or "").strip().upper()

    parsed: list[dict] = []
    for idx, r in enumerate(raw_rows or []):
        if not isinstance(r, dict):
            continue
        noi_dung = _nfc(str(r.get("Nội dung") or r.get("noi_dung") or "")).replace("\u00a0", " ")
        noi_dung = " ".join(noi_dung.split()).strip()
        if not noi_dung:
            continue
        ghi_chu = _nfc(str(r.get("Ghi chú") or r.get("ghi_chu") or "")).strip()
        ngay_ph_raw = _nfc(str(r.get("Ngày Phát Hành") or r.get("ngay_phat_hanh") or "")).strip()
        hoa_don = _nfc(str(r.get("Hóa đơn") or r.get("hoa_don") or "")).strip()[:40]
        loai_hd = _nfc(str(r.get("Loại hóa đơn") or r.get("loai_hoa_don") or "")).strip()[:60]
        is_cancelled = _is_cancelled_invoice(ghi_chu, loai_hd)

        so_tien, so_tien_blank = _parse_vnd_amount(r.get("Số tiền") if "Số tiền" in r else r.get("so_tien"))
        da_tt_raw_val = r.get("Đã TT") if "Đã TT" in r else r.get("da_tt")
        da_tt_parsed, da_tt_blank = _parse_vnd_amount(da_tt_raw_val)

        if so_tien_blank and da_tt_blank and not ngay_ph_raw and not ghi_chu:
            continue

        da_tt_eff = da_tt_parsed
        da_tt_assumed_zero = False
        if da_tt_eff is None and da_tt_blank and so_tien is not None and so_tien > 0:
            da_tt_eff = 0
            da_tt_assumed_zero = True

        unparseable = (not is_cancelled) and (
            (not so_tien_blank and so_tien is None) or (not da_tt_blank and da_tt_parsed is None)
        )
        note_dt, note_date_str = _parse_vn_datetime(ghi_chu)
        issue_dt, issue_date_str = _parse_vn_datetime(ngay_ph_raw)
        display_date = note_date_str or issue_date_str
        date_source = "note" if note_date_str else ("issue" if issue_date_str else "none")
        period_ym, period_display = _extract_period_ym(noi_dung)
        channel = "" if is_cancelled else _extract_payment_channel(ghi_chu)

        # Hóa đơn đã hủy (Đã Hủy Hóa Đơn) tuyệt đối KHÔNG tính vào nợ cước / nộp dư
        is_unpaid = bool(
            (not is_cancelled)
            and so_tien is not None
            and so_tien > 0
            and da_tt_eff is not None
            and da_tt_eff < so_tien
        )
        unpaid_amount = (so_tien - da_tt_eff) if is_unpaid else 0
        is_overpaid = bool(
            (not is_cancelled)
            and so_tien is not None
            and so_tien > 0
            and da_tt_eff is not None
            and da_tt_eff > so_tien
        )
        overpaid_amount = (da_tt_eff - so_tien) if is_overpaid else 0

        parsed.append({
            "stt": _parse_stt(r.get("STT") if "STT" in r else r.get("stt"), idx + 1),
            "noi_dung": noi_dung[:140],
            "hoa_don": hoa_don,
            "so_tien": so_tien,
            "da_tt": da_tt_eff,
            "da_tt_assumed_zero": da_tt_assumed_zero,
            "date": display_date,
            "date_source": date_source,
            "note_date": note_date_str,
            "issue_date": issue_date_str,
            "channel": channel,
            "period_ym": period_ym,
            "period_display": period_display,
            "is_prepaid": _is_prepaid_content(noi_dung),
            "is_recurring": _is_recurring_fee_content(noi_dung),
            "is_cancelled": is_cancelled,
            "is_unpaid": is_unpaid,
            "unpaid_amount": unpaid_amount,
            "is_overpaid": is_overpaid,
            "overpaid_amount": overpaid_amount,
            "unparseable_amount": unparseable,
            "_note_dt": note_dt,
            "_issue_dt": issue_dt,
            "_idx": idx,
        })

    def _public_row(row: dict) -> dict:
        return {k: v for k, v in row.items() if not k.startswith("_")}

    current_page = max(1, int(pager.get("current_page") or 1))
    total_pages = max(current_page, int(pager.get("total_pages") or 1))
    has_more = bool(pager.get("has_more")) or (total_pages > current_page)
    pager_out = {
        "current_page": current_page,
        "total_pages": total_pages,
        "has_more": has_more,
        "info_text": _nfc(str(pager.get("info_text") or ""))[:100],
        "scanned_rows": len(parsed),
    }

    base_out = {
        "type": "bill",
        "query": shd_clean,
        "subscriber_code": _nfc(str(meta.get("subscriber_code") or ""))[:60],
        "httt": _nfc(str(meta.get("httt") or ""))[:160],
        "warning": _nfc(str(meta.get("warning") or ""))[:180],
        "phi_thu": _nfc(str(meta.get("phi_thu") or ""))[:60],
        "so_du_gtbb": _nfc(str(meta.get("so_du_gtbb") or ""))[:40],
        "pager": pager_out,
    }

    if not parsed:
        return {
            **base_out,
            "status": "NO_DATA",
            "payment_mode": None,
            "prepaid_primary": None,
            "prepaid_items": [],
            "previous_prepaid": None,
            "monthly_fee": None,
            "unpaid": {"bill_count": 0, "total_amount": 0, "rows": [], "truncated": False},
            "cancelled": {"bill_count": 0, "total_amount": 0, "rows": [], "truncated": False},
            "overpaid_count": 0,
            "unparseable_count": 0,
            "recent_rows": [],
            "message": f"Không tìm thấy dữ liệu cước cho hợp đồng {shd_clean}.",
        }

    # Sắp xếp giảm dần: ưu tiên ngày phát hành / kỳ cước, sau đó giờ ghi chú, rồi STT
    parsed.sort(
        key=lambda r: (
            1 if (r["_issue_dt"] or r["_note_dt"]) is not None else 0,
            _row_sort_date(r),
            r["period_ym"] or "",
            r["_note_dt"] or datetime.min,
            r["stt"],
            r["_idx"],
        ),
        reverse=True,
    )

    active_rows = [r for r in parsed if not r["is_cancelled"]]
    cancelled_all = [r for r in parsed if r["is_cancelled"]]

    recent_3 = active_rows[:3] if active_rows else parsed[:3]
    recent_prepaid = [r for r in recent_3 if r["is_prepaid"] and not r["is_cancelled"]]
    recent_recurring = [r for r in recent_3 if r["is_recurring"] and not r["is_cancelled"]]

    def _is_recurring_strictly_newer(rec: dict, prep: dict) -> bool:
        rec_day = _row_compare_day(rec)
        prep_day = _row_compare_day(prep)
        if rec_day is not None and prep_day is not None and rec_day > prep_day:
            return True
        if rec["period_ym"] and prep_day is not None:
            prep_ym = f"{prep_day[0]:04d}-{prep_day[1]:02d}"
            if rec["period_ym"] > prep_ym:
                return True
        return False

    payment_mode = "postpaid"
    prepaid_primary = None
    prepaid_items: list[dict] = []
    previous_prepaid = None

    if recent_prepaid:
        # Ưu tiên sắp các dòng trả trước theo giờ ghi chú mới nhất (để chọn mốc gần nhất chuẩn như ảnh 1)
        prepaid_by_note = sorted(
            recent_prepaid,
            key=lambda r: (r["_note_dt"] or r["_issue_dt"] or datetime.min, r["stt"], r["_idx"]),
            reverse=True,
        )
        latest_prepaid = prepaid_by_note[0]
        has_newer_recurring = any(_is_recurring_strictly_newer(rec, latest_prepaid) for rec in recent_recurring)
        if has_newer_recurring:
            payment_mode = "postpaid"
            previous_prepaid = {
                "noi_dung": latest_prepaid["noi_dung"],
                "date": latest_prepaid["date"],
                "date_source": latest_prepaid["date_source"],
                "so_tien": latest_prepaid["so_tien"],
            }
        else:
            payment_mode = "prepaid"
            inet_hits = [r for r in prepaid_by_note if "internet" in _fold_vi(r["noi_dung"])]
            primary = inet_hits[0] if inet_hits else latest_prepaid
            prepaid_primary = {
                "noi_dung": primary["noi_dung"],
                "date": primary["date"],
                "date_source": primary["date_source"],
                "so_tien": primary["so_tien"],
                "da_tt": primary["da_tt"],
                "channel": primary["channel"],
            }
            for r in prepaid_by_note[:5]:
                prepaid_items.append({
                    "noi_dung": r["noi_dung"],
                    "date": r["date"],
                    "date_source": r["date_source"],
                    "so_tien": r["so_tien"],
                    "da_tt": r["da_tt"],
                    "channel": r["channel"],
                })

    monthly_fee = None
    if payment_mode == "postpaid":
        all_recurring = [r for r in active_rows if r["is_recurring"]]
        if all_recurring:
            latest_rec = all_recurring[0]
            if latest_rec["period_ym"]:
                same_period = [r for r in all_recurring if r["period_ym"] == latest_rec["period_ym"]]
            else:
                same_period = [latest_rec]
            valid_amounts = [r["so_tien"] for r in same_period if r["so_tien"] is not None]
            valid_paid = [r["da_tt"] for r in same_period if r["da_tt"] is not None]
            monthly_fee = {
                "period_ym": latest_rec["period_ym"],
                "period_display": latest_rec["period_display"] or latest_rec["date"],
                "total_amount": sum(valid_amounts) if valid_amounts else None,
                "total_paid": sum(valid_paid) if valid_paid else None,
                "items": [
                    {
                        "noi_dung": r["noi_dung"],
                        "so_tien": r["so_tien"],
                        "da_tt": r["da_tt"],
                        "date": r["date"],
                    }
                    for r in same_period[:6]
                ],
            }

    # Quét nợ toàn bộ các dòng hiệu lực (đã loại bỏ hóa đơn Đã Hủy Hóa Đơn)
    unpaid_all = [r for r in active_rows if r["is_unpaid"]]
    overpaid_all = [r for r in active_rows if r["is_overpaid"]]
    unparseable_count = sum(1 for r in active_rows if r["unparseable_amount"])
    total_unpaid_bills = len(unpaid_all)
    total_unpaid_amount = sum(r["unpaid_amount"] for r in unpaid_all)

    if payment_mode == "prepaid":
        status = "PREPAID_UNPAID" if total_unpaid_bills > 0 else "PREPAID_PAID"
    else:
        status = "POSTPAID_UNPAID" if total_unpaid_bills > 0 else "POSTPAID_PAID"

    return {
        **base_out,
        "status": status,
        "payment_mode": payment_mode,
        "prepaid_primary": prepaid_primary,
        "prepaid_items": prepaid_items,
        "previous_prepaid": previous_prepaid,
        "monthly_fee": monthly_fee,
        "unpaid": {
            "bill_count": total_unpaid_bills,
            "total_amount": total_unpaid_amount,
            "rows": [_public_row(r) for r in unpaid_all[:25]],
            "truncated": total_unpaid_bills > 25,
        },
        "cancelled": {
            "bill_count": len(cancelled_all),
            "total_amount": sum(r["so_tien"] or 0 for r in cancelled_all),
            "rows": [_public_row(r) for r in cancelled_all[:10]],
            "truncated": len(cancelled_all) > 10,
        },
        "overpaid_count": len(overpaid_all),
        "unparseable_count": unparseable_count,
        "recent_rows": [_public_row(r) for r in recent_3],
    }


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

JS_FIND_BILL_FORM = _JS_HELPERS + r"""
const txt = document.getElementById('txtData');
const viewBtn = document.getElementById('btnLS_ViewReport');
if (txt && viewBtn && vis(txt) && vis(viewBtn)) {
  const br = document.getElementById('ddlBranch');
  if (br) {
    const kw = kendoOf(br);
    const hasVal = !!(br.value || (kw && ((kw.value && kw.value()) || (kw.dataSource && kw.dataSource.data && kw.dataSource.data().length > 0))));
    if (!hasVal) return false;
  }
  return true;
}
const bang = labelEls('bảng').concat(labelEls('bằng')).filter(vis);
const tim = labelEls('tìm theo').filter(vis);
const btn = Array.from(document.querySelectorAll('button,input[type=button],input[type=submit],a,span'))
  .filter(b => vis(b) && (nz(b.textContent)==='xem báo cáo' || nz(b.value)==='xem báo cáo'));
return (bang.length>0 && tim.length>0 && btn.length>0);
"""

JS_FILL_BILL_FORM = _JS_HELPERS + r"""
const shd = arguments[0];
function pickDropdown(ctrl, wantList, fallbackValue){
  if (!ctrl) return null;
  function pickIndex(texts){
    for (const w of wantList){ const i = texts.findIndex(t => t === w); if (i >= 0) return i; }
    return texts.findIndex(t => wantList.some(w => t.indexOf(w) >= 0));
  }
  const kw = kendoOf(ctrl);
  if (kw){
    const texts = Array.from(kw.ul ? kw.ul.children() : []).map(li => nz(li.textContent));
    const idx = pickIndex(texts);
    if (idx >= 0){ kw.select(idx); kw.trigger('change'); return (kw.text()||'').trim(); }
    if (fallbackValue !== undefined && fallbackValue !== null){
      kw.value(String(fallbackValue));
      kw.trigger('change');
    }
    return (kw.text()||'').trim();
  }
  if (ctrl.tagName === 'SELECT'){
    const idx = pickIndex(Array.from(ctrl.options).map(o => nz(o.text)));
    if (idx >= 0){
      ctrl.selectedIndex = idx;
      ctrl.dispatchEvent(new Event('input',{bubbles:true}));
      ctrl.dispatchEvent(new Event('change',{bubbles:true}));
      return ctrl.options[idx].text.trim();
    }
  }
  return null;
}
function nextTextInput(el){
  const xp = "following::input[not(@type='hidden') and not(@type='button') and not(@type='submit') and not(@type='checkbox') and not(@type='radio') and not(@type='image')][1]";
  return document.evaluate(xp, el, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
}
function nextDropdown(el){
  const xp = "following::*[self::select or (self::input and (@data-role='dropdownlist' or @data-role='combobox'))][1]";
  return document.evaluate(xp, el, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
}

const timCtrl = document.getElementById('ddlField') || (labelEls('tìm theo').filter(vis)[0] ? nextCtrl(labelEls('tìm theo').filter(vis)[0]) : null);
const pickedTim = pickDropdown(timCtrl, ['số hợp đồng','so hop dong','contract'], '4');

const bangEl = labelEls('bảng').concat(labelEls('bằng')).filter(vis)[0];
const inp = (document.getElementById('txtData') && vis(document.getElementById('txtData')))
  ? document.getElementById('txtData')
  : (bangEl ? nextTextInput(bangEl) : null);
if (inp){
  inp.focus();
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  if (setter && setter.set) setter.set.call(inp, shd); else inp.value = shd;
  inp.dispatchEvent(new Event('input',{bubbles:true}));
  inp.dispatchEvent(new Event('change',{bubbles:true}));
}
const matchCtrl = document.getElementById('ddlSearch') || (inp ? nextDropdown(inp) : null);
const pickedMatch = pickDropdown(matchCtrl, ['chính xác','chinh xac'], '1');

const loaiHdCtrl = document.getElementById('ddlCServ') || (labelEls('loại hợp đồng').filter(vis)[0] ? nextCtrl(labelEls('loại hợp đồng').filter(vis)[0]) : null);
if (loaiHdCtrl) pickDropdown(loaiHdCtrl, ['tất cả','tat ca'], '');

const loaiCtrl = document.getElementById('ddlQCrit') || (labelEls('loại').filter(vis)[0] ? nextCtrl(labelEls('loại').filter(vis)[0]) : null);
if (loaiCtrl) pickDropdown(loaiCtrl, ['tất cả','tat ca'], '9');

const montCtrl = document.getElementById('ddlQMont');
const yearCtrl = document.getElementById('ddlQYear');
if (montCtrl || yearCtrl){
  if (montCtrl) pickDropdown(montCtrl, ['tất cả','tat ca','toan bo'], '');
  if (yearCtrl) pickDropdown(yearCtrl, ['tất cả','tat ca','toan bo'], '');
} else {
  const thangNam = (labelEls('tháng/ năm').filter(vis)[0] || labelEls('tháng/năm').filter(vis)[0]);
  if (thangNam){
    const d1 = nextDropdown(thangNam);
    if (d1){
      pickDropdown(d1, ['tất cả','tat ca','toan bo'], '');
      const d2 = nextDropdown(d1);
      if (d2) pickDropdown(d2, ['tất cả','tat ca','toan bo'], '');
    }
  }
}
const branchCtrl = document.getElementById('ddlBranch') || (labelEls('vùng miền').filter(vis)[0] ? nextCtrl(labelEls('vùng miền').filter(vis)[0]) : null);
let branchVal = '';
if (branchCtrl){
  const cur = (ctrlVal(branchCtrl) || '').trim();
  if (!cur) pickDropdown(branchCtrl, ['hcm - hồ chí minh','hồ chí minh','hcm']);
  branchVal = (branchCtrl.value || ctrlVal(branchCtrl) || '').trim();
}
return {pickedTim: pickedTim, pickedMatch: pickedMatch, branchVal: branchVal, inputOk: !!(inp && inp.value === shd)};
"""

JS_READ_BILL_REPORT = _JS_HELPERS + r"""
const isLoading = Array.from(document.querySelectorAll('#ViewLoader,.ViewLoader,.k-loading-mask,.k-loading-image,.k-loading-color'))
  .some(vis);
function cellsOf(row){
  return Array.from(row.querySelectorAll(':scope > td, :scope > th, :scope > [role=gridcell], :scope > [role=columnheader]'));
}
function headerTextOf(cell){
  const dt = cell.getAttribute && cell.getAttribute('data-title');
  if (dt) return nz(dt);
  const link = cell.querySelector && cell.querySelector('a.k-link');
  if (link) return nz(link.innerText || link.textContent);
  return nz(cell.innerText || cell.textContent);
}
let headerRow = null;
const heads = Array.from(document.querySelectorAll('th,[role=columnheader],td'))
  .filter(e => vis(e) && headerTextOf(e).indexOf('nội dung') === 0);
for (const h of heads){
  const r = h.closest('tr,[role=row]');
  if (!r) continue;
  const txts = cellsOf(r).map(headerTextOf);
  if (txts.some(t => t.indexOf('số tiền') === 0) && (txts.some(t => t.indexOf('đã tt') === 0) || txts.some(t => t.indexOf('ghi chú') === 0))){
    headerRow = r;
    break;
  }
}
if (!headerRow) return {found:false, isLoading:isLoading, rows:[], meta:{}, pager:{}, signature:'', text:''};

const headers = cellsOf(headerRow).map(headerTextOf);
function findIdx(aliases){
  for (const a of aliases){ const i = headers.indexOf(a); if (i >= 0) return i; }
  for (const a of aliases){ const i = headers.findIndex(h => h.indexOf(a) === 0); if (i >= 0) return i; }
  return -1;
}
const col = {
  stt: findIdx(['stt']),
  noiDung: findIdx(['nội dung','noi dung']),
  hoaDon: findIdx(['hóa đơn','hoa don']),
  ngayPh: findIdx(['ngày phát hành','ngay phat hanh']),
  loaiHd: findIdx(['loại hóa đơn','loai hoa don']),
  soTien: findIdx(['số tiền','so tien']),
  daTt: findIdx(['đã tt','da tt','đã thanh toán']),
  ghiChu: findIdx(['ghi chú','ghi chu'])
};

const tbl = headerRow.closest('table');
const gridRoot = headerRow.closest('.k-grid,[role=grid]') || (tbl ? tbl.parentElement : null);
let candidates = [];
if (gridRoot){
  const bodyTbl = gridRoot.querySelector('.k-grid-content table, tbody');
  if (bodyTbl){
    candidates = Array.from(bodyTbl.querySelectorAll('tr')).filter(r => r !== headerRow && r.querySelector('td'));
  }
}
if (!candidates.length && tbl){
  candidates = Array.from(tbl.querySelectorAll('tr')).filter(r => r !== headerRow && r.querySelector('td'));
  if (!candidates.length){
    const tables = Array.from(document.querySelectorAll('table'));
    const pos = tables.indexOf(tbl);
    for (let i = pos + 1; i < tables.length && i <= pos + 3; i++){
      const rs = Array.from(tables[i].querySelectorAll('tr')).filter(r => r.querySelector('td'));
      if (rs.length){ candidates = rs; break; }
    }
  }
}

function readCell(cells, i, keepNewlines){
  if (i < 0 || !cells[i]) return '';
  const raw = cells[i].innerText || cells[i].textContent || '';
  if (keepNewlines) return raw.replace(/\u00a0/g,' ').replace(/\r/g,'').trim();
  return raw.replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim();
}
const rows = [];
for (const r of candidates){
  if (!vis(r)) continue;
  const cells = cellsOf(r);
  if (cells.length < 4) continue;
  const nd = readCell(cells, col.noiDung, false);
  const st = readCell(cells, col.soTien, false);
  const dt = readCell(cells, col.daTt, false);
  if (!nd && !st && !dt) continue;
  rows.push({
    'STT': readCell(cells, col.stt, false),
    'Nội dung': nd,
    'Hóa đơn': readCell(cells, col.hoaDon, false),
    'Ngày Phát Hành': readCell(cells, col.ngayPh, false),
    'Loại hóa đơn': readCell(cells, col.loaiHd, false),
    'Số tiền': st,
    'Đã TT': dt,
    'Ghi chú': readCell(cells, col.ghiChu, true)
  });
}

const pager = {current_page: 1, total_pages: 1, has_more: false, info_text: ''};
const pWrap = (gridRoot && gridRoot.querySelector('.k-pager-wrap')) || document.querySelector('.k-pager-wrap');
if (pWrap && vis(pWrap)){
  const sel = pWrap.querySelector('.k-state-selected');
  if (sel){ const n = parseInt((sel.textContent||'').trim(), 10); if (n > 0) pager.current_page = n; }
  const nums = Array.from(pWrap.querySelectorAll('a,span')).map(e => parseInt((e.textContent||'').trim(), 10)).filter(n => n > 0 && n < 10000);
  if (nums.length) pager.total_pages = Math.max(pager.current_page, Math.max.apply(null, nums));
  const nextBtn = pWrap.querySelector('a.k-pager-nav[title*="next" i], a.k-pager-nav[aria-label*="next" i], a.k-pager-nav .k-i-arrow-e, a.k-pager-nav .k-i-arrow-60-right');
  const nextA = nextBtn ? (nextBtn.tagName === 'A' ? nextBtn : nextBtn.closest('a')) : null;
  if (nextA && !nextA.classList.contains('k-state-disabled')) pager.has_more = true;
  const infoEl = pWrap.querySelector('.k-pager-info');
  if (infoEl) pager.info_text = (infoEl.textContent||'').replace(/\s+/g,' ').trim();
  const mOf = pager.info_text.match(/(\d+)\s*-\s*(\d+)\s*(?:of|của|\/)\s*(\d+)/i);
  if (mOf && parseInt(mOf[2], 10) < parseInt(mOf[3], 10)) pager.has_more = true;
}

const bodyTxt = ((document.body && document.body.innerText) || '').replace(/\u00a0/g,' ');
const headSlice = bodyTxt.slice(0, 2500);
const meta = {subscriber_code:'', httt:'', warning:'', phi_thu:'', so_du_gtbb:''};
const detailTitleEl = document.getElementById('lblReportDetailTitle');
const detailTitleTxt = detailTitleEl ? (detailTitleEl.innerText || detailTitleEl.textContent || '').replace(/\u00a0/g,' ').trim() : '';
const mSubTitle = detailTitleTxt.match(/thu[eê]\s+bao[ \t]+([A-Z0-9][A-Z0-9\-._]*\d[A-Z0-9\-._]*)/i);
if (mSubTitle) {
  meta.subscriber_code = mSubTitle[1].trim().toUpperCase();
} else {
  const mSub = headSlice.match(/LI[EỆ]T[ \t]+K[EÊ][ \t]+C[UƯ][OƠỚ]C[ \t]+C[UỦ]A[ \t]+THU[EÊ][ \t]+BAO[ \t]+([A-Z0-9][A-Z0-9\-._]*\d[A-Z0-9\-._]*)/i);
  if (mSub) meta.subscriber_code = mSub[1].trim().toUpperCase();
}
const payEl = document.querySelector('.trHidePayment');
if (payEl && vis(payEl)) {
  meta.httt = (payEl.innerText || payEl.textContent || '').replace(/\u00a0/g,' ').replace(/^\s*HTTT\s*:\s*/i, '').replace(/\s+/g,' ').trim();
} else {
  const mHttt = headSlice.match(/HTTT\s*:\s*([^\n|]+?)(?=\s+(?:Cảnh\s*báo|Ph[ií]\s*thu|Lịch\s*sử\s*CSKH)|$)/i);
  if (mHttt) meta.httt = mHttt[1].trim();
}
const warnEl = document.querySelector('.trHideReason');
if (warnEl && vis(warnEl)) {
  meta.warning = (warnEl.innerText || warnEl.textContent || '').replace(/\u00a0/g,' ').replace(/^\s*Cảnh\s*báo\s*:\s*/i, '').replace(/\s+/g,' ').trim();
} else {
  const mWarn = headSlice.match(/Cảnh\s*báo\s*:\s*([^\n|]+?)(?=\s+(?:Ph[ií]\s*thu|Lịch\s*sử\s*CSKH)|$)/i);
  if (mWarn) meta.warning = mWarn[1].trim();
}
const phiEl = document.querySelector('.trHidePaymentAmount');
if (phiEl && vis(phiEl)) {
  meta.phi_thu = (phiEl.innerText || phiEl.textContent || '').replace(/\u00a0/g,' ').replace(/^\s*Ph[ií]\s*thu\s*=\s*/i, '').replace(/\s+/g,' ').trim();
} else {
  const mPhi = headSlice.match(/Ph[ií]\s*thu\s*=\s*([^\n|]+?)(?=\s+Lịch\s*sử\s*CSKH|$)/i);
  if (mPhi) meta.phi_thu = mPhi[1].trim();
}
const gtbbEl = document.getElementById('fSoduGTBB');
if (gtbbEl) {
  meta.so_du_gtbb = (ctrlVal(gtbbEl) || '').trim();
} else {
  const gtbbLab = labelEls('số dư ưu đãi gtbb').filter(vis)[0];
  if (gtbbLab){ const vc = nextCtrl(gtbbLab); if (vc) meta.so_du_gtbb = ctrlVal(vc) || ''; }
}

const firstSig = rows.length ? (rows[0]['Nội dung'] + '|' + rows[0]['Số tiền'] + '|' + rows[0]['Ghi chú'].slice(0,30)) : '';
const lastSig = rows.length ? (rows[rows.length-1]['Nội dung'] + '|' + rows[rows.length-1]['Số tiền']) : '';
const signature = [meta.subscriber_code, rows.length, firstSig, lastSig, pager.current_page].join('##');
return {found:true, isLoading:isLoading, headers:headers, rows:rows, meta:meta, pager:pager, signature:signature, text: nz(bodyTxt).slice(0, 500)};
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
    def _open_menu_item(self, group_label: str, item_label: str, form_js: str, page_title: str):
        d = self.driver
        d.switch_to.default_content()
        try:
            d.switch_to.frame(0)
        except Exception:
            d.get(INSIDE_HOME)
            time.sleep(2)
            d.switch_to.default_content()
            d.switch_to.frame(0)
        grp_norm = _nfc(group_label).strip().lower()
        itm_norm = _nfc(item_label).strip().lower()
        js_open = r"""
const grpNorm = arguments[0], itmNorm = arguments[1], allowExpand = arguments[2];
function nz(s){return (s||'').normalize('NFC').replace(/\s+/g,' ').trim().toLowerCase();}
function vis(el){const r=el.getBoundingClientRect(); return r.width>0&&r.height>0;}
const links = Array.from(document.querySelectorAll('a'));
const group = links.find(a => nz(a.textContent)===grpNorm) || links.find(a => nz(a.textContent).indexOf(grpNorm)>=0);
function findTarget(){
  const all = links.filter(a => nz(a.textContent)===itmNorm);
  if (!all.length) return null;
  if (group) {
    const after = all.filter(a => group.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING);
    const v = after.filter(vis); if (v.length) return v[0];
    if (after.length) return after[0];
  }
  return all.filter(vis)[0] || all[0];
}
let t = findTarget();
if (allowExpand && (!t || !vis(t)) && group) {
  const scope = group.closest('tr,li,div') || group.parentElement || group;
  const img = Array.from(scope.querySelectorAll('img')).find(i => (i.src||'').toLowerCase().indexOf('plus')>=0);
  (img || group).click();
  return 'expand';
}
if (!t) return 'missing';
t.scrollIntoView({block:'center'}); t.click(); return 'ok';
"""
        clicked = d.execute_script(js_open, grp_norm, itm_norm, True)
        if clicked == "expand":
            time.sleep(1.2)
            d.switch_to.default_content()
            d.switch_to.frame(0)
            clicked = d.execute_script(js_open, grp_norm, itm_norm, False)
        d.switch_to.default_content()
        if clicked != "ok":
            raise LookupError_(f"Không tìm thấy menu '{group_label} > {item_label}'.")

        deadline = time.time() + 30
        while time.time() < deadline:
            if self._find_frame(lambda drv: drv.execute_script(form_js)):
                return
            time.sleep(1)
        self._dump(f"open_{itm_norm.replace(' ', '_')}_timeout")
        if self._any_frame_url("login.fpt.net"):
            raise SessionExpired()
        raise LookupError_(f"Trang '{page_title}' không tải được form lọc (quá 30 giây).")

    def _open_status_page(self):
        self._open_menu_item("Quản lý hợp đồng", "Tình trạng", JS_FIND_FILTER_FORM, "Tình trạng hợp đồng")

    def _open_billing_page(self):
        self._open_menu_item("Quản lý Kế toán", "Liệt kê cước", JS_FIND_BILL_FORM, "Liệt kê cước")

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

    def _lookup_bill(self, bill_value: str) -> dict:
        shd = bill_value.split(":", 1)[1].strip().upper() if ":" in bill_value else bill_value.strip().upper()
        d = self.driver
        # Chụp fingerprint cũ (nếu có) để tránh đọc nhầm bảng của hợp đồng tra trước đó
        prev_sig = ""
        try:
            prev_holder: dict = {}

            def _snap(drv):
                r = drv.execute_script(JS_READ_BILL_REPORT)
                if r and r.get("found"):
                    prev_holder["sig"] = r.get("signature") or ""
                    return True
                return False

            self._find_frame(_snap)
            prev_sig = prev_holder.get("sig", "")
        except Exception:
            prev_sig = ""

        # Quay lại frame chứa form lọc (mở tab Điều kiện lọc nếu cần)
        if not self._find_frame(lambda drv: drv.execute_script(JS_FIND_BILL_FORM)):
            self._find_frame(lambda drv: drv.execute_script(JS_CLICK_TAB, "Điều kiện lọc") and False)
            time.sleep(0.8)
            if not self._find_frame(lambda drv: drv.execute_script(JS_FIND_BILL_FORM)):
                self._dump(f"bill_noform_{shd}")
                raise LookupError_("Không tìm thấy form lọc Liệt kê cước.")

        res = d.execute_script(JS_FILL_BILL_FORM, shd) or {}
        if not res.get("inputOk"):
            self._dump(f"bill_fillfail_{shd}")
            raise LookupError_("Không nhập được ô Số hợp đồng trên form Liệt kê cước.")
        self.log(
            f"[BILL] Tìm theo: {res.get('pickedTim') or 'mặc định'} | "
            f"So khớp: {res.get('pickedMatch') or 'mặc định'} | SHD: {shd}",
            "info",
        )
        time.sleep(0.4)
        if not d.execute_script(JS_CLICK_VIEW):
            raise LookupError_("Không thấy nút 'Xem báo cáo' trên form Liệt kê cước.")

        submitted_at = time.time()
        deadline = submitted_at + 50
        clicked_list = False
        clicked_summary_tab = False
        last_sig = None
        last_report = None
        empty_seen = 0

        while time.time() < deadline:
            time.sleep(1.2)
            alert = self._accept_alert()
            if alert is not None:
                a_txt = alert.strip()
                self.log(f"[BILL] Alert từ hệ thống: {a_txt}", "info")
                if any(h in _nfc(a_txt).lower() for h in NOT_FOUND_HINTS):
                    return analyze_billing_rows([], shd=shd)
                raise LookupError_(f"Hệ thống báo: {a_txt or 'không có dữ liệu'}")

            holder: dict = {}

            def has_bill_report(drv):
                r = drv.execute_script(JS_READ_BILL_REPORT)
                if r and r.get("found"):
                    holder["r"] = r
                    return True
                return False

            if self._find_frame(has_bill_report):
                r = holder["r"]
                if r.get("isLoading"):
                    continue
                sig = r.get("signature") or ""
                if prev_sig and sig == prev_sig and (time.time() - submitted_at) < 4.5:
                    continue
                rows = r.get("rows") or []
                if rows:
                    if last_sig is not None and sig == last_sig and last_report is not None:
                        if self.dump:
                            self._dump(f"bill_ok_{shd}")
                        return analyze_billing_rows(
                            rows,
                            meta=r.get("meta") or {},
                            pager=r.get("pager") or {},
                            shd=shd,
                        )
                    last_sig = sig
                    last_report = r
                    continue
                empty_seen += 1
                if empty_seen >= 4 or any(h in (r.get("text") or "") for h in NOT_FOUND_HINTS):
                    if self.dump:
                        self._dump(f"bill_empty_{shd}")
                    return analyze_billing_rows([], meta=r.get("meta") or {}, pager=r.get("pager") or {}, shd=shd)
                continue

            # Nếu Inside dừng ở tab Danh sách hợp đồng -> bấm vào link onViewDetail trên dòng khớp SHD
            if not clicked_list:
                def open_from_list(drv):
                    return drv.execute_script(r"""
const shd = arguments[0];
const cell = Array.from(document.querySelectorAll('td,a,span')).find(e => (e.textContent||'').trim().toUpperCase()===shd && e.getBoundingClientRect().width>0);
if (!cell) return false;
const row = cell.closest('tr');
const target = (row && (row.querySelector('a[onclick*="onViewDetail"]') || row.querySelector('a'))) || cell.querySelector('a') || cell;
target.click();
return true;""", shd)

                if self._find_frame(open_from_list):
                    clicked_list = True
                    continue

            if not clicked_summary_tab and (time.time() - submitted_at) > 5.0:
                if self._find_frame(lambda drv: drv.execute_script(JS_CLICK_TAB, "Báo cáo tổng hợp")):
                    clicked_summary_tab = True
                    continue

            self.driver.switch_to.default_content()
            if (time.time() - submitted_at) > 8.0 and self._find_frame(lambda drv: self._page_says_not_found()):
                if self.dump:
                    self._dump(f"bill_notfound_{shd}")
                return analyze_billing_rows([], shd=shd)

        if last_report is not None:
            return analyze_billing_rows(
                last_report.get("rows") or [],
                meta=last_report.get("meta") or {},
                pager=last_report.get("pager") or {},
                shd=shd,
            )
        self._dump(f"bill_timeout_{shd}")
        if self._any_frame_url("login.fpt.net"):
            raise SessionExpired()
        raise LookupError_("Quá thời gian chờ khi đọc báo cáo cước.")

    def lookup(self, text: str, wait_lock_sec: float = 150) -> dict:
        kind, value = detect_query(text)
        if not kind:
            raise LookupError_(
                "Định dạng không hợp lệ. Gửi Số HĐ dạng SGxxxxxxx, MAC modem dạng 5c:18:dd:27:d2:11 hoặc bill:SGxxxxxxx."
            )
        if not self._lock.acquire(timeout=wait_lock_sec):
            raise LookupError_("NESTSU đang bận xử lý tra cứu khác, vui lòng thử lại sau ít phút.")
        started = time.time()
        try:
            for attempt in (1, 2):
                try:
                    self._login(force=(attempt == 2))
                    if kind == "bill":
                        self._open_billing_page()
                        data = self._lookup_bill(value)
                    else:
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
