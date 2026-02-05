@echo off
chcp 65001 >nul
title MineReal Server Setup

echo.
echo ╔══════════════════════════════════════════════════════════╗
echo ║             MineReal Server - Auto Setup                 ║
echo ║         dungviet224.pikamc.vn:26209                      ║
echo ╚══════════════════════════════════════════════════════════╝
echo.

:: Check Node.js
echo [1/5] Kiểm tra Node.js...
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js chưa được cài đặt!
    echo Vui lòng cài đặt Node.js từ: https://nodejs.org/
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('node -v') do set NODE_VERSION=%%i
echo        Node.js version: %NODE_VERSION%

:: Check npm
echo [2/5] Kiểm tra npm...
where npm >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] npm không tìm thấy!
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('npm -v') do set NPM_VERSION=%%i
echo        npm version: %NPM_VERSION%

:: Install backend dependencies
echo [3/5] Cài đặt Backend dependencies...
cd /d "%~dp0backend"
if not exist "node_modules" (
    echo        Đang cài đặt...
    call npm install --silent
    if %ERRORLEVEL% NEQ 0 (
        echo [ERROR] Lỗi cài đặt backend dependencies!
        pause
        exit /b 1
    )
) else (
    echo        Dependencies đã có sẵn.
)

:: Install frontend dependencies
echo [4/5] Cài đặt Frontend dependencies...
cd /d "%~dp0frontend"
if not exist "node_modules" (
    echo        Đang cài đặt...
    call npm install --silent
    if %ERRORLEVEL% NEQ 0 (
        echo [ERROR] Lỗi cài đặt frontend dependencies!
        pause
        exit /b 1
    )
) else (
    echo        Dependencies đã có sẵn.
)

:: Create storage directory
echo [5/5] Kiểm tra thư mục storage...
cd /d "%~dp0backend"
if not exist "storage" (
    mkdir storage
    echo        Đã tạo thư mục storage.
) else (
    echo        Thư mục storage đã tồn tại.
)

echo.
echo ══════════════════════════════════════════════════════════
echo    Setup hoàn tất! Đang khởi động server...
echo ══════════════════════════════════════════════════════════
echo.

:: Start backend
cd /d "%~dp0backend"
echo [Backend] Khởi động trên 0.0.0.0:26209...
start "MineReal Backend" cmd /k "node src/index.js"

:: Wait a bit for backend to start
timeout /t 3 /nobreak >nul

:: Start frontend dev server (optional - for development)
:: cd /d "%~dp0frontend"
:: start "MineReal Frontend" cmd /k "npm run dev"

echo.
echo ╔══════════════════════════════════════════════════════════╗
echo ║   Server đang chạy!                                      ║
echo ║   API: http://dungviet224.pikamc.vn:26209                ║
echo ╚══════════════════════════════════════════════════════════╝
echo.
echo Nhấn phím bất kỳ để đóng cửa sổ này (server vẫn chạy)...
pause >nul
