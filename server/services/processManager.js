import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';

const MAX_LOG_LINES = 400;
const ANSI_REGEX = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g;

class ProcessManager extends EventEmitter {
  constructor() {
    super();
    /** @type {Map<string, any>} */
    this.processes = new Map();
    /** @type {Map<string, Array<{ts: string, stream: string, text: string}>>} */
    this.logs = new Map();
  }

  key(projectId, target) {
    return `${projectId}:${target}`;
  }

  appendLog(projectId, target, stream, rawText) {
    const k = this.key(projectId, target);
    if (!this.logs.has(k)) this.logs.set(k, []);
    const list = this.logs.get(k);
    const cleaned = String(rawText).replace(ANSI_REGEX, '');
    const lines = cleaned.split(/\r?\n/).filter((l) => l.length > 0);
    const ts = new Date().toLocaleTimeString('zh-CN', { hour12: false });

    const record = this.processes.get(k);

    for (const line of lines) {
      const entry = { ts, stream, text: line };
      list.push(entry);
      if (list.length > MAX_LOG_LINES) {
        list.splice(0, list.length - MAX_LOG_LINES);
      }

      // Auto-detect listening URL / port from stdout or stderr
      if (record && record.status === 'running') {
        const urlMatch = line.match(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0):(\d{2,5})(?:\/[^\s'"]*)?/i);
        if (urlMatch) {
          const normalizedUrl = urlMatch[0]
            .replace(/\/\/(?:0\.0\.0\.0|127\.0\.0\.1):/i, '//localhost:')
            .replace(/[,;.)]+$/, '');
          const port = Number(urlMatch[1]);
          if (record.detectedUrl !== normalizedUrl || record.detectedPort !== port) {
            record.detectedUrl = normalizedUrl;
            record.detectedPort = port;
            this.emitStatus(projectId);
          }
        } else {
          const portMatch = line.match(/(?:listening on|running on|serving http on[^\d]*|port[:\s]+)\s*(\d{4,5})/i);
          if (portMatch) {
            const port = Number(portMatch[1]);
            if (port >= 1024 && port <= 65535 && record.detectedPort !== port) {
              record.detectedPort = port;
              if (!record.detectedUrl) {
                record.detectedUrl = `http://localhost:${port}`;
              }
              this.emitStatus(projectId);
            }
          }
        }
      }

      this.emit('log', { projectId, target, entry });
    }
  }

  getServiceStatus(projectId, target) {
    const rec = this.processes.get(this.key(projectId, target));
    if (!rec) {
      return {
        status: 'stopped',
        pid: null,
        startedAt: null,
        detectedUrl: null,
        detectedPort: null,
        exitCode: null,
      };
    }
    return {
      status: rec.status,
      pid: rec.pid,
      startedAt: rec.startedAt,
      detectedUrl: rec.detectedUrl,
      detectedPort: rec.detectedPort,
      exitCode: rec.exitCode,
    };
  }

  getManagedPids() {
    const set = new Set();
    for (const rec of this.processes.values()) {
      if (rec.status === 'running' && rec.pid) set.add(rec.pid);
    }
    return set;
  }

  getProjectRuntime(projectId, externalMatch = null) {
    let frontend = this.getServiceStatus(projectId, 'frontend');
    let backend = this.getServiceStatus(projectId, 'backend');
    const combined = this.getServiceStatus(projectId, 'combined');

    if (externalMatch) {
      if (frontend.status !== 'running' && externalMatch.frontend) {
        frontend = externalMatch.frontend;
      }
      if (backend.status !== 'running' && externalMatch.backend) {
        backend = externalMatch.backend;
      }
    }

    const anyRunning =
      frontend.status === 'running' ||
      backend.status === 'running' ||
      combined.status === 'running';
    return { frontend, backend, combined, anyRunning };
  }

  emitStatus(projectId) {
    this.emit('status', {
      projectId,
      runtime: this.getProjectRuntime(projectId),
    });
  }

  getLogs(projectId) {
    return {
      frontend: this.logs.get(this.key(projectId, 'frontend')) || [],
      backend: this.logs.get(this.key(projectId, 'backend')) || [],
      combined: this.logs.get(this.key(projectId, 'combined')) || [],
    };
  }

  clearLogs(projectId, target) {
    if (target && target !== 'all') {
      this.logs.set(this.key(projectId, target), []);
    } else {
      for (const t of ['frontend', 'backend', 'combined']) {
        this.logs.set(this.key(projectId, t), []);
      }
    }
  }

  resolveCommandAndCwd(project, target) {
    let command = '';
    let subCwd = '';
    let fallbackPort = null;

    if (target === 'combined') {
      command = project.combinedCommand || '';
      fallbackPort = project.frontend?.port || project.backend?.port || null;
    } else if (target === 'frontend') {
      command = project.frontend?.command || '';
      subCwd = project.frontend?.cwd || '';
      fallbackPort = project.frontend?.port || null;
    } else if (target === 'backend') {
      command = project.backend?.command || '';
      subCwd = project.backend?.cwd || '';
      fallbackPort = project.backend?.port || null;
    }

    const cwd = subCwd
      ? path.isAbsolute(subCwd)
        ? subCwd
        : path.resolve(project.path, subCwd)
      : project.path;

    let finalCommand = command.trim();

    // Auto-use local .venv / venv Python when running `python ...` inside a project
    if (/^python(?:3)?\s+/i.test(finalCommand)) {
      const venvPy = [
        path.join(cwd, '.venv', 'Scripts', 'python.exe'),
        path.join(cwd, 'venv', 'Scripts', 'python.exe'),
      ].find((p) => fs.existsSync(p));
      if (venvPy) {
        finalCommand = finalCommand.replace(/^python(?:3)?\s+/i, `"${venvPy}" `);
      }
    }

    if (fallbackPort && finalCommand) {
      if (target === 'frontend' && !/--port\b/i.test(finalCommand)) {
        if (/^npm\s+run\s+/i.test(finalCommand)) {
          finalCommand = `${finalCommand} -- --port ${fallbackPort}`;
        } else if (/\bvite\b/i.test(finalCommand)) {
          finalCommand = `${finalCommand} --port ${fallbackPort}`;
        }
      } else if (/--port[=\s]+\d+/i.test(finalCommand)) {
        finalCommand = finalCommand.replace(/--port([=\s]+)\d+/i, `--port$1${fallbackPort}`);
      }
    }

    return { command: finalCommand, cwd, fallbackPort };
  }

  startService(project, target) {
    const k = this.key(project.id, target);
    const existing = this.processes.get(k);
    if (existing && existing.status === 'running') {
      return this.getServiceStatus(project.id, target);
    }

    const { command, cwd, fallbackPort } = this.resolveCommandAndCwd(project, target);
    if (!command) {
      throw new Error(`该项目未配置 ${target} 启动命令`);
    }
    if (!cwd || !fs.existsSync(cwd)) {
      throw new Error(`项目目录不存在: ${cwd}`);
    }

    this.appendLog(project.id, target, 'system', `▶ 启动命令: ${command} (目录: ${cwd})`);

    // Prepend local virtualenv Scripts to PATH if available
    const extraPaths = [
      path.join(cwd, '.venv', 'Scripts'),
      path.join(cwd, 'venv', 'Scripts'),
      path.join(cwd, 'node_modules', '.bin'),
    ].filter((p) => fs.existsSync(p));
    const mergedPath = extraPaths.length
      ? `${extraPaths.join(path.delimiter)}${path.delimiter}${process.env.PATH || ''}`
      : process.env.PATH;

    // For combined fullstack commands (e.g. concurrently "node server/index.mjs" "vite"),
    // NEVER inject frontend.port into PORT, otherwise the backend Express server hijacks the frontend port!
    const envPort =
      target === 'combined'
        ? project.backend?.port || null
        : fallbackPort;

    const child = spawn(command, {
      cwd,
      shell: true,
      windowsHide: true,
      env: {
        ...process.env,
        PATH: mergedPath,
        ...(envPort ? { PORT: String(envPort) } : {}),
        ...(target === 'combined' && project.backend?.port
          ? { API_PORT: String(project.backend.port) }
          : {}),
        FORCE_COLOR: '0',
        PYTHONUNBUFFERED: '1',
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1',
      },
    });

    const record = {
      child,
      pid: child.pid,
      status: 'running',
      startedAt: new Date().toISOString(),
      detectedUrl: fallbackPort ? `http://localhost:${fallbackPort}` : null,
      detectedPort: fallbackPort,
      exitCode: null,
    };

    this.processes.set(k, record);
    this.emitStatus(project.id);

    child.stdout?.on('data', (chunk) => {
      this.appendLog(project.id, target, 'stdout', chunk.toString('utf8'));
    });

    child.stderr?.on('data', (chunk) => {
      this.appendLog(project.id, target, 'stderr', chunk.toString('utf8'));
    });

    child.on('error', (err) => {
      record.status = 'error';
      this.appendLog(project.id, target, 'system', `✖ 启动失败: ${err.message}`);
      this.emitStatus(project.id);
    });

    child.on('exit', (code, signal) => {
      record.exitCode = code;
      if (record.status !== 'stopping') {
        record.status = code === 0 || code === null ? 'stopped' : 'error';
      } else {
        record.status = 'stopped';
      }
      record.pid = null;
      this.appendLog(
        project.id,
        target,
        'system',
        `■ 进程已退出 (code=${code ?? 'null'}${signal ? `, signal=${signal}` : ''})`
      );
      this.emitStatus(project.id);
    });

    return this.getServiceStatus(project.id, target);
  }

  stopService(projectId, target) {
    return new Promise((resolve) => {
      if (target === 'all') {
        Promise.all([
          this.stopService(projectId, 'frontend'),
          this.stopService(projectId, 'backend'),
          this.stopService(projectId, 'combined'),
        ]).then(() => resolve(this.getProjectRuntime(projectId)));
        return;
      }

      const k = this.key(projectId, target);
      const record = this.processes.get(k);
      if (!record || record.status !== 'running' || !record.pid) {
        resolve(this.getServiceStatus(projectId, target));
        return;
      }

      record.status = 'stopping';
      this.appendLog(projectId, target, 'system', `■ 正在停止进程树 (PID ${record.pid})...`);
      this.emitStatus(projectId);

      const pid = record.pid;
      if (process.platform === 'win32') {
        execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => {
          record.status = 'stopped';
          record.pid = null;
          this.emitStatus(projectId);
          resolve(this.getServiceStatus(projectId, target));
        });
      } else {
        try {
          process.kill(-pid, 'SIGTERM');
        } catch {
          try {
            record.child.kill('SIGTERM');
          } catch {}
        }
        setTimeout(() => {
          record.status = 'stopped';
          record.pid = null;
          this.emitStatus(projectId);
          resolve(this.getServiceStatus(projectId, target));
        }, 400);
      }
    });
  }

  async stopAll() {
    const tasks = [];
    for (const [k, rec] of this.processes.entries()) {
      if (rec.status === 'running') {
        const [projectId, target] = k.split(':');
        tasks.push(this.stopService(projectId, target));
      }
    }
    await Promise.all(tasks);
  }
}

export const processManager = new ProcessManager();
