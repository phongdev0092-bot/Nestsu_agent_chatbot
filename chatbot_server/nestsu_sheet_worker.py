# -*- coding: utf-8 -*-
"""
NESTSU Sheet Bridge Worker — Chạy trên máy tính Windows mở Inside FPT.

Mục đích:
- Kết nối Chatbot NESTSU trên Vercel / MobileApp_v2 với mạng nội bộ Inside FPT thông qua
  Google Sheet hàng đợi trung gian (1rpRloJZkKHCkagAp38eOFrVmk_zwBTNCgfUVuM7IfwU, GID=0).
- Không cần mở port, không cần Cloudflare Tunnel/VPS.
- Tái sử dụng trực tiếp InsideLookupWorker từ chatbot_server/inside_lookup.py.

Chạy:
  run_nestsu_worker.bat
  hoặc: python chatbot_server/nestsu_sheet_worker.py [--show]
"""
from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import re
import signal
import socket
import sys
import time
from typing import Any

import requests

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
sys.path.insert(0, str(SCRIPT_DIR))

from inside_lookup import InsideLookupWorker, LookupError_  # noqa: E402

VN_TZ = timezone(timedelta(hours=7))


def _load_dotenv_file(env_path: Path) -> None:
    """Đọc tệp .env nhẹ không phụ thuộc python-dotenv, không ghi đè biến đã có sẵn."""
    if not env_path.is_file():
        return
    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val
    except Exception as exc:
        print(f"[WARN] Không đọc được {env_path}: {exc}", flush=True)


def _discover_default_gas_url() -> str:
    """Tự đọc WEB_APP_URL từ src/config.ts nếu người dùng chưa đặt NESTSU_GAS_URL trong .env."""
    cfg_path = ROOT_DIR / "src" / "config.ts"
    if not cfg_path.is_file():
        return ""
    try:
        text = cfg_path.read_text(encoding="utf-8")
        m = re.search(r"WEB_APP_URL:\s*[\r\n\s]*['\"](https://script\.google\.com/[^'\"]+)['\"]", text)
        return m.group(1).strip() if m else ""
    except Exception:
        return ""


def _now_vn_str() -> str:
    return datetime.now(VN_TZ).strftime("%H:%M:%S")


def _compute_poll_interval(
    last_job_ts: float,
    active_sec: float,
    idle_sec: float,
    night_sec: float,
) -> float:
    now_mono = time.monotonic()
    if last_job_ts > 0 and (now_mono - last_job_ts) <= 120.0:
        return active_sec
    hour_vn = datetime.now(VN_TZ).hour
    if hour_vn >= 22 or hour_vn < 7:
        return night_sec
    return idle_sec


def _post_gas(
    session: requests.Session,
    gas_url: str,
    payload: dict[str, Any],
    timeout: int = 25,
) -> dict[str, Any]:
    res = session.post(
        gas_url,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "text/plain;charset=utf-8"},
        timeout=timeout,
        allow_redirects=True,
    )
    text = (res.text or "").strip()
    if text.startswith("{"):
        return res.json()
    return {
        "ok": False,
        "msg": f"Phản hồi không phải JSON từ Google Apps Script (HTTP {res.status_code}).",
    }


def main() -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    except Exception:
        pass

    parser = argparse.ArgumentParser(description="NESTSU Google Sheet Queue Worker")
    parser.add_argument("--show", action="store_true", help="Hiển thị cửa sổ Chrome khi tra cứu")
    parser.add_argument("--dump", action="store_true", help="Lưu HTML debug vào .nestsu/debug")
    parser.add_argument("--once", action="store_true", help="Chỉ kiểm tra 1 vòng rồi thoát")
    args = parser.parse_args()

    _load_dotenv_file(ROOT_DIR / ".env")

    gas_url = (os.environ.get("NESTSU_GAS_URL") or "").strip() or _discover_default_gas_url()
    worker_secret = (os.environ.get("NESTSU_WORKER_SECRET") or "").strip()
    worker_id = (os.environ.get("NESTSU_WORKER_ID") or socket.gethostname() or "PC-INSIDE").strip()
    headless = (not args.show) and (os.environ.get("NESTSU_SHOW_BROWSER", "0") not in ("1", "true", "yes"))
    idle_close_sec = int(os.environ.get("NESTSU_IDLE_CLOSE_SEC", "900") or "900")
    active_poll_sec = max(1.0, float(os.environ.get("NESTSU_ACTIVE_POLL_SEC", "2.0") or "2.0"))
    idle_poll_sec = max(2.0, float(os.environ.get("NESTSU_IDLE_POLL_SEC", "4.0") or "4.0"))
    night_poll_sec = max(5.0, float(os.environ.get("NESTSU_NIGHT_POLL_SEC", "15.0") or "15.0"))

    if not gas_url:
        print("[LỖI] Không tìm thấy NESTSU_GAS_URL. Hãy cấu hình trong file .env.", flush=True)
        return 1

    if not worker_secret:
        print("=" * 66, flush=True)
        print("[CHƯA CẤU HÌNH] Thiếu biến NESTSU_WORKER_SECRET trong file .env!", flush=True)
        print("Các bước thiết lập 1 lần duy nhất:", flush=True)
        print("  1. Dán backend/Code.gs vào Google Apps Script và Deploy New version.", flush=True)
        print("  2. Trong Apps Script chọn hàm 'setupNestsuWorkerSecret' rồi bấm Run.", flush=True)
        print("  3. Copy dòng 'NESTSU_WORKER_SECRET=...' từ Execution Log dán vào file:", flush=True)
        print(f"     {ROOT_DIR / '.env'}", flush=True)
        print("=" * 66, flush=True)
        return 1

    running = True

    def _handle_stop(_sig, _frame):
        nonlocal running
        if running:
            print(f"\n[{_now_vn_str()}] Đang dừng NESTSU Sheet Worker...", flush=True)
            running = False

    signal.signal(signal.SIGINT, _handle_stop)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _handle_stop)

    worker = InsideLookupWorker(headless=headless, dump=args.dump or os.environ.get("NESTSU_DEBUG_DUMP") == "1")
    session = requests.Session()

    print("=" * 66, flush=True)
    print(f"  NESTSU SHEET BRIDGE WORKER  |  Worker ID: {worker_id}", flush=True)
    print(f"  Sheet trung gian: 1rpRloJZkKHCkagAp38eOFrVmk_zwBTNCgfUVuM7IfwU (GID 0)", flush=True)
    print(f"  Nhịp poll: {active_poll_sec}s (active) / {idle_poll_sec}s (idle) / {night_poll_sec}s (22h-07h)", flush=True)
    print(f"  Chrome headless: {headless}  |  Nhấn Ctrl + C để dừng", flush=True)
    print("=" * 66, flush=True)

    last_job_ts = 0.0
    last_idle_check = time.monotonic()
    consecutive_errors = 0
    heartbeat_announced = False

    try:
        while running:
            try:
                claim_res = _post_gas(
                    session,
                    gas_url,
                    {
                        "action": "nestsuClaim",
                        "workerSecret": worker_secret,
                        "workerId": worker_id,
                    },
                    timeout=20,
                )
            except Exception as exc:
                consecutive_errors += 1
                backoff = min(30.0, 3.0 * consecutive_errors)
                print(f"[{_now_vn_str()}] [LỖI MẠNG] Kết nối GAS thất bại: {exc} (thử lại sau {backoff:.0f}s)", flush=True)
                time.sleep(backoff)
                continue

            if not claim_res.get("ok"):
                msg = str(claim_res.get("msg") or "Lỗi không xác định từ GAS")
                print(f"[{_now_vn_str()}] [CẢNH BÁO] {msg}", flush=True)
                if "Action không hợp lệ" in msg or "Sai NESTSU_WORKER_SECRET" in msg or "Chưa khởi tạo" in msg:
                    time.sleep(10.0)
                else:
                    time.sleep(5.0)
                if args.once:
                    break
                continue

            consecutive_errors = 0
            if not heartbeat_announced:
                print(f"[{_now_vn_str()}] [ONLINE] Đã kết nối Google Sheet Queue thành công — sẵn sàng nhận tra cứu từ Vercel!", flush=True)
                heartbeat_announced = True

            job = claim_res.get("job")
            if job and isinstance(job, dict):
                job_id = str(job.get("jobId") or "").strip()
                kind = str(job.get("kind") or "").strip()
                query = str(job.get("query") or "").strip()
                user_email = str(job.get("userEmail") or "").strip()

                print(
                    f"[{_now_vn_str()}] >> Nhận job {job_id} | {kind.upper()}: {query} (từ {user_email})",
                    flush=True,
                )
                started = time.time()
                status_out = "DONE"
                result_payload: dict[str, Any] | None = None
                err_msg = ""

                try:
                    data = worker.lookup(query)
                    elapsed_ms = int((time.time() - started) * 1000)
                    result_payload = {"ok": True, **data, "elapsed_ms": elapsed_ms}
                    print(
                        f"[{_now_vn_str()}] << Hoàn thành {job_id} ({elapsed_ms / 1000:.1f}s)",
                        flush=True,
                    )
                except LookupError_ as exc:
                    status_out = "ERROR"
                    err_msg = str(exc)
                    print(f"[{_now_vn_str()}] << Không có kết quả {job_id}: {err_msg}", flush=True)
                except Exception as exc:
                    status_out = "ERROR"
                    err_msg = f"Lỗi tra cứu Inside trên PC: {exc}"
                    print(f"[{_now_vn_str()}] << LỖI {job_id}: {exc}", flush=True)

                try:
                    comp_res = _post_gas(
                        session,
                        gas_url,
                        {
                            "action": "nestsuComplete",
                            "workerSecret": worker_secret,
                            "workerId": worker_id,
                            "jobId": job_id,
                            "status": status_out,
                            "resultJson": json.dumps(result_payload, ensure_ascii=False) if result_payload else "",
                            "errorMsg": err_msg,
                        },
                        timeout=25,
                    )
                    if not comp_res.get("ok"):
                        print(f"[{_now_vn_str()}] [WARN] Ghi kết quả {job_id} thất bại: {comp_res.get('msg')}", flush=True)
                except Exception as exc:
                    print(f"[{_now_vn_str()}] [WARN] Lỗi gửi kết quả {job_id} lên GAS: {exc}", flush=True)

                last_job_ts = time.monotonic()
                if args.once:
                    break
                continue

            # Đóng Chrome tự động khi nhàn rỗi lâu để tiết kiệm RAM
            if (time.monotonic() - last_idle_check) >= 60.0:
                last_idle_check = time.monotonic()
                try:
                    worker.close_if_idle(idle_close_sec)
                except Exception:
                    pass

            if args.once:
                break

            sleep_sec = _compute_poll_interval(
                last_job_ts, active_poll_sec, idle_poll_sec, night_poll_sec
            )
            # Ngủ từng đoạn nhỏ 0.5s để phản hồi Ctrl+C tức thì
            slept = 0.0
            while running and slept < sleep_sec:
                step = min(0.5, sleep_sec - slept)
                time.sleep(step)
                slept += step
    finally:
        try:
            worker.close()
        except Exception:
            pass
        session.close()
        print(f"[{_now_vn_str()}] Đã đóng NESTSU Sheet Worker an toàn.", flush=True)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
