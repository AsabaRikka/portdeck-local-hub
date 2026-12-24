# AGENTS.md — Portdeck 本地服务台（P60）

## 常用命令

- 开发联调：`npm run dev`（API `:4160` + Vite 前端）
- 类型校验与构建：`npm run build`（`tsc --noEmit && vite build`）
- 生产启动：`npm start`（`node server/index.js`）或双击 `start_portdeck.bat`
- 无窗静默启动：`wscript.exe //nologo scripts\start_portdeck_silent.vbs --open`
- 后端单元测试：`npm test`（`node --test tests/*.test.js`）
- 后端语法检查：`node --check <file>`

## 目录职责

- `server/core/`：存储读写（`store/` + `store.js` 门面）、SSE 总线、运行态聚合
- `server/routes/`：按领域拆分的 Express REST 路由（`/api/*`、`/preview/:id/*`）
- `server/services/`：核心服务（`scanner/`、`remote/`、`liveDetector/`、进程/端口/Git/自启/局域网共享）
- `src/`：React 19 + TS + Tailwind 前端（`api/`、`types/`、`hooks/`、`components/<domain>/`）
- `scripts/`：Windows 静默启动脚本；`tests/`：后端单元测试；`data/`：运行期数据（已忽略）

## 项目禁区

- 不得破坏 `/api/*`、`/preview/:id/*`、SSE `/api/events` 对外契约
- 不得提交 `data/`、`.env`、`.harness/` 或含真实密钥/本地会话导出的文件
- 单文件源码尽量保持 300–400 行以内，新功能按领域目录拆分
