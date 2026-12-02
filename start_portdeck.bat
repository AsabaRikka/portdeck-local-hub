@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo   Portdeck Local Hub - Starting...
echo ==========================================

rem Release existing listener on port 4160 if any
for /f "tokens=5" %%a in ('netstat -ano ^| findstr /R ":4160 .*LISTENING"') do (
  if not "%%a"=="0" (
    echo [0/2] Stopping existing Portdeck process ^(PID %%a^)...
    taskkill /PID %%a /T /F >nul 2>nul
  )
)

if not exist "dist\index.html" (
  echo [1/2] First launch: building frontend bundle...
  call npm run build
  if errorlevel 1 (
    echo [ERROR] Frontend build failed.
    pause
    exit /b 1
  )
)

echo [2/2] Starting Portdeck server at http://localhost:4160
start "" /b cmd /c "ping -n 2 127.0.0.1 >nul && start http://localhost:4160"
node server/index.js
pause
