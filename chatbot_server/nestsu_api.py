# -*- coding: utf-8 -*-
"""
NESTSU API (FastAPI) - dịch vụ tra cứu Inside FPT cho chatbot NESTSU.

Chạy:  python chatbot_server/nestsu_api.py        (mặc định 127.0.0.1:8090)

- Chỉ lắng nghe 127.0.0.1. App (Metro / scripts/local_auth_server.js) kiểm tra phiên đăng nhập
  `mybae_session` rồi mới chuyển tiếp kèm header `X-Nestsu-Token` (đọc từ .nestsu/internal_token).
- POST /api/nestsu/lookup  {"query": "SGAEH4810" | "5c:18:dd:27:d2:11"}
- GET  /api/nestsu/health
"""
from __future__ import annotations

import asyncio
import hmac
import os
import secrets
import sys
import time
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

sys.path.insert(0, str(Path(__file__).resolve().parent))
from inside_lookup import (  # noqa: E402
    NESTSU_DIR,
    InsideLookupWorker,
    LookupError_,
    detect_query,
)

HOST = os.environ.get("NESTSU_HOST", "127.0.0.1")
PORT = int(os.environ.get("NESTSU_PORT", "8090"))
HEADLESS = os.environ.get("NESTSU_SHOW_BROWSER", "0") not in ("1", "true", "yes")
IDLE_CLOSE_SEC = int(os.environ.get("NESTSU_IDLE_CLOSE_SEC", "900"))
TOKEN_FILE = NESTSU_DIR / "internal_token"


def _load_or_create_token() -> str:
    env_tok = os.environ.get("NESTSU_INTERNAL_TOKEN", "").strip()
    if env_tok:
        return env_tok
    NESTSU_DIR.mkdir(parents=True, exist_ok=True)
    if TOKEN_FILE.exists():
        tok = TOKEN_FILE.read_text(encoding="utf-8").strip()
        if len(tok) >= 32:
            return tok
    tok = secrets.token_urlsafe(32)
    TOKEN_FILE.write_text(tok, encoding="utf-8")
    return tok


INTERNAL_TOKEN = _load_or_create_token()
worker = InsideLookupWorker(headless=HEADLESS, dump=os.environ.get("NESTSU_DEBUG_DUMP") == "1")
app = FastAPI(title="NESTSU API", version="1.0.0", docs_url=None, redoc_url=None)


class LookupBody(BaseModel):
    query: str


def _check_token(token: str | None):
    if not token or not hmac.compare_digest(token, INTERNAL_TOKEN):
        raise HTTPException(status_code=401, detail="Unauthorized")


@app.get("/api/nestsu/health")
async def health():
    return {"ok": True, "busy": worker.busy, "browser_open": worker.driver is not None}


@app.post("/api/nestsu/lookup")
async def lookup(body: LookupBody, x_nestsu_token: str | None = Header(default=None)):
    _check_token(x_nestsu_token)
    q = (body.query or "").strip()[:64]
    kind, value = detect_query(q)
    if not kind:
        return JSONResponse(
            status_code=400,
            content={
                "ok": False,
                "error": "Định dạng không hợp lệ. Gửi Số HĐ dạng SGxxxxxxx, MAC modem dạng 5c:18:dd:27:d2:11 hoặc bill:SGxxxxxxx.",
            },
        )
    started = time.time()
    try:
        data = await run_in_threadpool(worker.lookup, value)
        return {"ok": True, **data}
    except LookupError_ as exc:
        if kind == "bill":
            shd_only = value.split(":", 1)[1].upper() if ":" in value else value.upper()
            return JSONResponse(
                status_code=200,
                content={
                    "ok": True,
                    "type": "bill",
                    "status": "UNAVAILABLE",
                    "query": shd_only,
                    "message": "NestSu tạm thời chưa tra được cước lúc này. Bạn vui lòng thử lại sau ít phút nhé!",
                    "elapsed_ms": int((time.time() - started) * 1000),
                },
            )
        return JSONResponse(
            status_code=200,
            content={"ok": False, "type": kind, "query": value, "error": str(exc),
                     "elapsed_ms": int((time.time() - started) * 1000)},
        )
    except Exception:
        return JSONResponse(status_code=500, content={"ok": False, "error": "Lỗi máy chủ NESTSU."})


@app.on_event("startup")
async def _start_idle_watcher():
    async def watch():
        while True:
            await asyncio.sleep(60)
            try:
                await run_in_threadpool(worker.close_if_idle, IDLE_CLOSE_SEC)
            except Exception:
                pass

    asyncio.create_task(watch())


@app.on_event("shutdown")
async def _shutdown():
    worker.close()


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    except Exception:
        pass
    import uvicorn

    print(f"[NESTSU] API dang chay tai http://{HOST}:{PORT} (headless={HEADLESS})", flush=True)
    uvicorn.run(app, host=HOST, port=PORT, log_level="warning")
