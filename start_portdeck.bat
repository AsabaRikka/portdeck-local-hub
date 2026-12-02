@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo   Portdeck Local Hub - Starting...
echo ==========================================

rem Safely stop ONLY an existing Portdeck node.exe process listening on port 4160
powershell -NoProfile -Command "$ids = @(Get-NetTCPConnection -LocalPort 4160 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique); foreach ($id in $ids) { $p = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $id) -ErrorAction SilentlyContinue; if ($p -and $p.Name -eq 'node.exe' -and $p.CommandLine -match 'server[/\\]index\.js') { Write-Host ('[0/2] Stopping existing Portdeck (PID ' + $id + ')...'); Stop-Process -Id $id -Force -ErrorAction SilentlyContinue } }; exit 0"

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
