@echo off
setlocal EnableExtensions
chcp 65001 >nul
title NESTSU Sheet Bridge Worker (Vercel <-> Inside FPT)

cd /d "%~dp0"

echo ============================================================
echo    NESTSU SHEET BRIDGE WORKER - KET NOI VERCEL ^<--^> INSIDE
echo    Thu muc: %CD%
echo ============================================================
echo.

where python >nul 2>nul
if errorlevel 1 (
  echo [LOI] Khong tim thay Python trong PATH. Vui long cai Python 3.10+.
  pause
  exit /b 1
)

python chatbot_server\nestsu_sheet_worker.py %*
echo.
pause
