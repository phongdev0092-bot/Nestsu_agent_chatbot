@echo off
setlocal EnableExtensions
chcp 65001 >nul
set "EXPO_NO_TELEMETRY=1"
title NextSu AI - FPT Telecom v2.0.0

REM Switch to project root directory
cd /d "%~dp0"

echo ============================================================
echo    NEXTSU AI - CONG NHAN VIEN FPT TELECOM (v2.0.0)
echo    Thu muc: %CD%
echo ============================================================
echo.

REM 1. Check Node.js and npm
where node >nul 2>nul
if errorlevel 1 goto :NO_NODE

where npm >nul 2>nul
if errorlevel 1 goto :NO_NPM

REM 2. Auto-install node_modules if missing
if not exist "node_modules\expo\package.json" goto :INSTALL_DEPS
goto :PARSE_ARGS

:INSTALL_DEPS
echo [!] Chua phat hien thu vien du an (node_modules).
echo [*] Dang tu dong cai dat thu vien bang "npm install"...
echo.
call npm install
if errorlevel 1 goto :INSTALL_FAILED
echo.
echo [OK] Cai dat thu vien thanh cong!
echo.

:PARSE_ARGS
if /I "%~1"=="test" goto :RUN_TEST
if /I "%~1"=="check" goto :RUN_CHECK

echo [OK] May chu xac thuc Local (/api/auth/*) da duoc tich hop san!
echo      - Dang nhap bang Email cong ty (@fpt.net / @fpt.com).
echo      - Neu bam "Tao mat khau lan dau / Quen mat khau", ma OTP 6 so
echo        se hien thi truc tiep ngay tren cua so dong lenh nay.
echo.

if /I "%~1"=="web" goto :RUN_WEB
if /I "%~1"=="mobile" goto :RUN_MOBILE
if /I "%~1"=="go" goto :RUN_MOBILE
if /I "%~1"=="lan" goto :RUN_MOBILE
if /I "%~1"=="tunnel" goto :RUN_TUNNEL
if /I "%~1"=="android" goto :RUN_ANDROID
if /I "%~1"=="clear" goto :RUN_CLEAR
if /I "%~1"=="clean" goto :RUN_CLEAR

echo Chon che do khoi chay ung dung:
echo   [1] Chay tren Trinh duyet Web + Local Server (Mac dinh - tu chay sau 3s)
echo   [2] Chay cho Dien thoai qua Expo Go (Quet ma QR cung Wi-Fi)
echo   [3] Chay che do Tunnel (Quet ma QR khac mang Wi-Fi)
echo   [4] Chay tren May ao / Thiet bi Android (USB Debugging)
echo   [5] Xoa bo nho dem (Clear Cache) va khoi chay Web
echo.

where choice >nul 2>nul
if errorlevel 1 goto :RUN_WEB

choice /C 12345 /N /T 3 /D 1 /M ">> Nhap phim [1-5] (tu dong chon [1] sau 3s): "
if errorlevel 255 goto :RUN_WEB
if errorlevel 5 goto :RUN_CLEAR
if errorlevel 4 goto :RUN_ANDROID
if errorlevel 3 goto :RUN_TUNNEL
if errorlevel 2 goto :RUN_MOBILE
if errorlevel 1 goto :RUN_WEB
goto :END

:FREE_PORT_8081
for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr ":8081 " ^| findstr "LISTENING"') do call :KILL_PID %%p
call :START_NESTSU
exit /b 0

:START_NESTSU
if "%NEXTSU_DRY_RUN%"=="1" exit /b 0
where python >nul 2>nul
if errorlevel 1 goto :NESTSU_NO_PY
netstat -ano 2>nul | findstr ":8090 " | findstr "LISTENING" >nul
if not errorlevel 1 goto :NESTSU_RUNNING
echo [*] Khoi chay dich vu tra cuu NESTSU - Inside FPT - cong 8090...
start "NESTSU API" /min cmd /c "python "%~dp0chatbot_server\nestsu_api.py""
exit /b 0

:NESTSU_RUNNING
echo [*] Dich vu NESTSU da chay san tren cong 8090.
exit /b 0

:NESTSU_NO_PY
echo [!] Khong tim thay Python - chatbot NESTSU se khong tra cuu duoc Inside.
exit /b 0

:KILL_PID
if "%~1"=="" exit /b 0
if "%~1"=="0" exit /b 0
echo [*] Dang dong phien chay cu tren cong 8081 - PID %~1...
taskkill /F /PID %~1 >nul 2>nul
exit /b 0

:RUN_WEB
call :FREE_PORT_8081
echo.
echo [*] Dang khoi chay NextSu AI tren Trinh duyet Web + Local Auth Server...
echo     Nhan Ctrl + C de dung ung dung.
echo.
if "%NEXTSU_DRY_RUN%"=="1" goto :END
call npx expo start --web
goto :AFTER_RUN

:RUN_MOBILE
call :FREE_PORT_8081
echo.
echo [*] Dang khoi chay Expo Go + Local Auth Server (Quet ma QR tren dien thoai)...
echo     Nhan Ctrl + C de dung ung dung.
echo.
if "%NEXTSU_DRY_RUN%"=="1" goto :END
call npx expo start --go
goto :AFTER_RUN

:RUN_TUNNEL
call :FREE_PORT_8081
echo.
echo [*] Dang khoi chay Expo che do Tunnel + Local Auth Server...
echo     Nhan Ctrl + C de dung ung dung.
echo.
if "%NEXTSU_DRY_RUN%"=="1" goto :END
call npx expo start --tunnel
goto :AFTER_RUN

:RUN_ANDROID
call :FREE_PORT_8081
echo.
echo [*] Dang khoi chay NextSu AI tren thiet bi / may ao Android...
echo     Nhan Ctrl + C de dung ung dung.
echo.
if "%NEXTSU_DRY_RUN%"=="1" goto :END
call npx expo start --android
goto :AFTER_RUN

:RUN_CLEAR
call :FREE_PORT_8081
echo.
echo [*] Dang xoa cache Metro Bundler va khoi chay lai tren Web...
echo     Nhan Ctrl + C de dung ung dung.
echo.
if "%NEXTSU_DRY_RUN%"=="1" goto :END
call npx expo start --web --clear
goto :AFTER_RUN

:RUN_TEST
echo.
echo [*] Dang kiem tra bao mat va chay bo test tu dong...
echo.
call npm run check:secrets
if errorlevel 1 goto :AFTER_RUN
call npm test
if errorlevel 1 goto :AFTER_RUN
echo.
echo [OK] Tat ca kiem thu deu dat!
pause
goto :END

:RUN_CHECK
for /f "delims=" %%v in ('node -v') do set "NODE_VER=%%v"
for /f "delims=" %%v in ('call npm -v') do set "NPM_VER=%%v"
echo [OK] Node.js : %NODE_VER%
echo [OK] npm     : %NPM_VER%
echo [OK] Thu vien: Da san sang (node_modules\expo)
echo [OK] Auth    : Local Auth Server (scripts\local_auth_server.js)
goto :END

:NO_NODE
echo [LOI] May tinh chua cai dat Node.js hoac chua them vao PATH!
echo       Vui long tai va cai dat Node.js LTS tai: https://nodejs.org/
echo.
pause
exit /b 1

:NO_NPM
echo [LOI] Khong tim thay cong cu npm tren he thong!
echo       Vui long cai dat lai Node.js LTS tai: https://nodejs.org/
echo.
pause
exit /b 1

:INSTALL_FAILED
echo.
echo [LOI] Cai dat thu vien (npm install) that bai. Vui long kiem tra ket noi mang!
echo.
pause
exit /b 1

:AFTER_RUN
set "EXIT_CODE=%ERRORLEVEL%"
if "%EXIT_CODE%"=="0" goto :END
echo.
echo [!] Ung dung da dung - Ma thoat: %EXIT_CODE%.
pause
endlocal & exit /b %EXIT_CODE%

:END
endlocal
exit /b 0
