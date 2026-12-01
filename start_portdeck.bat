@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==========================================
echo   Portdeck · 本地 Web 项目控制台启动中...
echo ==========================================
if not exist "dist\index.html" (
  echo [1/2] 首次启动，正在构建前端界面...
  call npm run build
)
echo [2/2] 启动 Portdeck 服务: http://127.0.0.1:4160
start "" http://127.0.0.1:4160
node server/index.js
pause
