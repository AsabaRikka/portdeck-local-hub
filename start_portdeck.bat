@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==========================================
echo   Portdeck · 本地 Web 项目控制台启动中...
echo ==========================================

:: 如果 4160 已被旧的后台 Portdeck 实例占用，先安全释放再由当前桌面接管
for /f "tokens=5" %%a in ('netstat -ano ^| findstr /R ":4160 .*LISTENING"') do (
  if not "%%a"=="0" (
    echo [0/2] 检测到已有 Portdeck 后台实例 ^(PID %%a^)，正在切换至桌面模式...
    taskkill /PID %%a /T /F >nul 2>nul
  )
)

if not exist "dist\index.html" (
  echo [1/2] 首次启动，正在构建前端界面...
  call npm run build
)

echo [2/2] 启动 Portdeck 服务: http://localhost:4160
start "" http://localhost:4160
node server/index.js
pause
