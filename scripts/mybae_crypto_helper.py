#!/usr/bin/env python3
"""
scripts/mybae_crypto_helper.py
Cầu nối xử lý bcrypt ($2a$/$2b$/$2y$, cost >= 12) và gửi OTP qua SMTP STARTTLS
đồng bộ 1:1 với D:\\Tool MYBAE AUTO\\modules\\auth_app.py.
Nhận dữ liệu JSON qua stdin (tuyệt đối không truyền mật khẩu hay khóa qua tham số dòng lệnh).
"""
import json
import smtplib
import sys
from email.message import EmailMessage

import bcrypt


def main() -> None:
    raw = sys.stdin.buffer.read().decode("utf-8")
    req = json.loads(raw) if raw else {}
    op = req.get("op")

    if op == "checkpw":
        candidate = (req.get("candidate") or "").encode("utf-8")
        stored = (req.get("stored") or "").strip().encode("utf-8")
        try:
            ok = bool(bcrypt.checkpw(candidate, stored))
        except Exception:
            ok = False
        sys.stdout.write(json.dumps({"ok": ok}))
        return

    if op == "hashpw":
        candidate = (req.get("candidate") or "").encode("utf-8")
        rounds = max(12, int(req.get("rounds") or 12))
        hashed = bcrypt.hashpw(candidate, bcrypt.gensalt(rounds=rounds)).decode("utf-8")
        sys.stdout.write(json.dumps({"ok": True, "hash": hashed}))
        return

    if op == "send_otp_smtp":
        host = (req.get("host") or "smtp.gmail.com").strip()
        port = int(req.get("port") or 587)
        user = (req.get("user") or "").strip()
        secret = req.get("secret") or ""
        sender = (req.get("sender") or user).strip()
        to_email = (req.get("to") or "").strip()
        code = (req.get("code") or "").strip()

        msg = EmailMessage()
        msg["Subject"] = "Mã xác nhận tạo mật khẩu - Hệ thống Phân Tích Bảo Trì"
        msg["From"] = sender
        msg["To"] = to_email
        msg.set_content(
            f"Mã xác nhận của bạn là: {code}\n"
            "Mã có hiệu lực trong 5 phút và chỉ dùng một lần.\n"
            "Nếu bạn không yêu cầu thao tác này, vui lòng bỏ qua email."
        )

        with smtplib.SMTP(host, port, timeout=15.0) as server:
            server.starttls()
            server.login(user, secret)
            server.send_message(msg)

        sys.stdout.write(json.dumps({"ok": True}))
        return

    sys.stdout.write(json.dumps({"ok": False, "error": "Unsupported op"}))


if __name__ == "__main__":
    main()
