# Portdeck · 本地与多机组网 Web 项目控制台

Portdeck 是一套面向本地多 Agent 工程目录与 Tailscale / 局域网多机协同的 Web 项目控制中心，提供项目自动扫描、一键启停、实时日志、端口冲突可视化、局域网/Tailscale 反向代理共享、Git 版本管理、网页图标与标题定制，以及多机组网远程检索与控制能力。

## 快速启动

- **桌面一键启动（推荐）**：双击根目录的 `start_portdeck.bat`
  - 自动安全接管本机 `4160` 端口的旧 Portdeck 实例（仅校验端口 `4160` 且为 Portdeck `node.exe` 进程）
  - 首次运行若缺少 `dist/index.html` 会自动构建前端
  - 启动后自动打开 `http://localhost:4160`
- **开发模式**：
  ```bash
  npm install
  npm run dev      # 同时启动 Express API (:4160) 与 Vite 前端开发服
  ```
- **生产构建与运行**：
  ```bash
  npm run build    # TypeScript 类型校验 + Vite 生产构建
  npm start        # 启动 node server/index.js (:4160)
  ```

## 目录架构

```text
project 60/
├── start_portdeck.bat              # Windows 桌面一键启动脚本（ASCII + CRLF）
├── data/                           # 运行期本地持久化数据（已纳入 .gitignore）
├── public/                         # 静态资源（Favicon 等）
├── server/                         # Node.js + Express 后端服务
│   ├── index.js                    # 极简装配入口：中间件、路由挂载、SSE 推送、后台探测与优雅退出
│   ├── core/                       # 基础设施与运行时上下文
│   │   ├── store.js                # JSON 持久化存储与 CRUD
│   │   ├── eventBus.js             # SSE 客户端管理与事件广播
│   │   └── runtimeContext.js       # 项目运行态聚合、局域网/Tailscale IP 解析与代理恢复
│   ├── routes/                     # 按业务域拆分的 REST 路由层
│   │   ├── systemRoutes.js         # 健康检查、SSE、系统目录/编辑器调用、静态预览代理
│   │   ├── projectsRoutes.js       # 项目 CRUD、磁盘同步、隔离箱/回收站、版本记录
│   │   ├── processRoutes.js        # 启停重启、日志流、外部 PID 清理
│   │   ├── portsRoutes.js          # 端口矩阵、空闲端口推荐、一键消冲突
│   │   ├── gitRoutes.js            # Git 总览、暂存/撤销、Diff、提交、分支与远端同步
│   │   ├── brandingRoutes.js       # 网页标题与 Favicon 定制
│   │   ├── scanRoutes.js           # Agent 监听目录与扫描
│   │   ├── lanShareRoutes.js       # 局域网 & Tailscale 共享反代控制
│   │   └── remoteNodeRoutes.js     # 多机组网远程节点（DeskCraft Remote Agent）管理
│   └── services/                   # 核心领域服务层
│       ├── scanner/                # 目录扫描引擎（constants / metadata / detectors / strategies / index）
│       ├── remote/                 # 远程节点桥接（agentClient / inspectScripts / index）
│       ├── processManager.js       # 子进程托管与输出缓冲
│       ├── liveDetector.js         # OS 实时监听进程识别（自动忽略远程代理等后台守护进程）
│       ├── portProbe.js            # 端口矩阵与冲突检测
│       ├── reconciler.js           # 磁盘目录与本地 Store 自动对账
│       ├── gitManager.js           # Git 命令封装
│       ├── brandingManager.js      # HTML 标题与图标读写
│       └── lanShareManager.js      # 局域网/Tailscale 反向代理网关
└── src/                            # React + TypeScript + Tailwind 前端
    ├── main.tsx                    # 前端挂载入口
    ├── App.tsx                     # 顶层布局与主视图路由装配
    ├── types/                      # 领域类型定义（project / network / git / index）
    ├── api/                        # 领域 API 客户端（client / projects / network / git / index）
    ├── hooks/                      # 业务状态与动作 Hooks（useToast / usePortdeckData / useProjectActions / useRemoteNodes）
    └── components/                 # 按功能域分组的 UI 组件
        ├── layout/                 # Sidebar / TopBar / MachineSwitcherBar / Toast
        ├── projects/               # ProjectLaunchpadView / ProjectCard / ProjectDrawer(+子Tab) / AddProjectModal / BrandingModal / PreviewModal
        ├── scanner/                # ScannerPanel / AddScanRootModal / TrashPanel
        ├── network/                # PortManagerPanel / LanSharePanel
        ├── git/                    # GitCenterPanel / GitTab
        └── remote/                 # RemoteNodeWorkspace(+4个页签) / AddRemoteNodeModal
```

## 工程约定

- **对外契约稳定**：后端所有 `/api/*`、`/preview/:id/*` 与 SSE `/api/events` 接口保持向后兼容。
- **模块化扩展**：新增功能请优先在对应领域目录（`server/routes/`、`server/services/`、`src/components/<domain>/`）新增模块，避免向入口文件堆砌逻辑。
- **数据安全**：`data/` 与本地工具元数据 `.harness/` 均在 `.gitignore` 排除，远程节点访问密钥仅在服务端使用，前端接口统一返回脱敏后的 `tokenMasked`。
