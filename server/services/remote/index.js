import {
  remoteAgentRequest,
  execRemotePowerShell,
  maskToken,
  discoverDeskcraftPeers,
  testRemoteNodeConnection,
  browseRemoteDirectory,
} from './agentClient.js';
import {
  extractMarkedJson,
  buildSysAndServicesScript,
  buildProjectsScript,
  buildSessionsScript,
} from './inspectScripts.js';

export {
  maskToken,
  discoverDeskcraftPeers,
  remoteAgentRequest,
  execRemotePowerShell,
  testRemoteNodeConnection,
  browseRemoteDirectory,
};

/**
 * Perform a full one-click inspection on a remote DeskCraft Agent node using 3 compact parallel PowerShell queries.
 */
export async function inspectRemoteNode(node, scanRoots = []) {
  const info = await remoteAgentRequest(node, '/agent/info', { timeoutMs: 7000 });
  if (!info.allowTerminal) {
    return {
      online: true,
      info,
      systemStats: null,
      scanRoots: scanRoots || [],
      liveServices: [],
      projects: [],
      sessions: [],
      warning: '该远程节点未开启远程终端权限（allowTerminal=false），仅返回基础节点信息',
      inspectedAt: new Date().toISOString(),
    };
  }

  const [sysRes, projRes, sessRes] = await Promise.all([
    execRemotePowerShell(node, buildSysAndServicesScript(), { sessionId: 'pd-sys', timeoutMs: 20000 }).catch(() => ({ stdout: '' })),
    execRemotePowerShell(node, buildProjectsScript(scanRoots), { sessionId: 'pd-proj', timeoutMs: 25000 }).catch(() => ({ stdout: '' })),
    execRemotePowerShell(node, buildSessionsScript(), { sessionId: 'pd-sess', timeoutMs: 20000 }).catch(() => ({ stdout: '' })),
  ]);

  const sysData = extractMarkedJson(sysRes.stdout) || {};
  const projData = extractMarkedJson(projRes.stdout) || {};
  const sessData = extractMarkedJson(sessRes.stdout) || {};
  const toArr = (v) => (Array.isArray(v) ? v : v ? [v] : []);

  const remoteHostAddr = String(node.host || '').trim();
  const liveServices = toArr(sysData.liveServices).map((s) => {
    const ports = toArr(s.ports).map(Number).filter(Boolean);
    return {
      pid: Number(s.pid),
      name: String(s.name || ''),
      ports,
      commandLine: String(s.commandLine || ''),
      url: ports[0] ? `http://${remoteHostAddr}:${ports[0]}` : '',
    };
  });

  const projects = toArr(projData.projects).map((p) => {
    const normPath = String(p.path || '').replace(/\\/g, '/').toLowerCase();
    const matchedLive = liveServices.find(
      (ls) =>
        (normPath && ls.commandLine.replace(/\\/g, '/').toLowerCase().includes(normPath)) ||
        (p.port && ls.ports.includes(Number(p.port)))
    );
    const activePort = matchedLive?.ports?.[0] || p.port || null;
    return {
      name: String(p.name || p.folderName || '未命名项目'),
      folderName: String(p.folderName || ''),
      rootPath: String(p.rootPath || ''),
      path: String(p.path || ''),
      description: String(p.description || ''),
      category: String(p.category || 'frontend'),
      stack: toArr(p.stack),
      command: String(p.command || ''),
      port: p.port ? Number(p.port) : null,
      livePort: matchedLive?.ports?.[0] || null,
      livePid: matchedLive?.pid || null,
      running: Boolean(matchedLive),
      openUrl: activePort ? `http://${remoteHostAddr}:${activePort}` : '',
      gitBranch: String(p.gitBranch || ''),
      updatedAt: String(p.updatedAt || ''),
    };
  });

  return {
    online: true,
    info,
    systemStats: {
      hostname: sysData.hostname || info.hostname || node.name,
      osCaption: sysData.osCaption || '',
      memTotalGB: Number(sysData.memTotalGB || 0),
      memFreeGB: Number(sysData.memFreeGB || 0),
      drives: toArr(sysData.drives),
    },
    scanRoots: toArr(projData.scanRoots),
    liveServices,
    projects,
    sessions: toArr(sessData.sessions),
    inspectedAt: new Date().toISOString(),
  };
}

/**
 * Remotely launch a Web project in detached background mode on the remote node.
 */
export async function startRemoteProject(node, { projectPath, command, port }) {
  if (!projectPath || !command) {
    throw new Error('缺少项目目录或启动命令');
  }
  const safePath = String(projectPath).replace(/'/g, "''");
  let finalCmd = String(command).trim();
  if (/npm run dev/i.test(finalCmd) && !/--host/i.test(finalCmd)) {
    finalCmd = `${finalCmd} -- --host 0.0.0.0${port ? ` --port ${Number(port)}` : ''}`;
  }
  const safeCmd = finalCmd.replace(/'/g, "''");
  const ps = `
$wd = '${safePath}'
$cmd = '${safeCmd}'
$p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', $cmd -WorkingDirectory $wd -WindowStyle Hidden -PassThru
Write-Output ("STARTED_PID:" + $p.Id)
`;
  const res = await execRemotePowerShell(node, ps, {
    sessionId: 'portdeck-launch',
    timeoutMs: 12000,
  });
  const pidMatch = res.stdout.match(/STARTED_PID:(\d+)/);
  return {
    ok: true,
    pid: pidMatch ? Number(pidMatch[1]) : null,
    command: finalCmd,
    stdout: res.stdout,
    stderr: res.stderr,
  };
}

/**
 * Remotely terminate a process tree by PID on the remote node.
 */
export async function killRemotePid(node, pid) {
  const num = Number(pid);
  if (!num || num <= 4) throw new Error('无效的远程 PID');
  const res = await execRemotePowerShell(node, `taskkill /PID ${num} /T /F`, {
    sessionId: 'portdeck-kill',
    timeoutMs: 10000,
  });
  return { ok: true, stdout: res.stdout, stderr: res.stderr };
}
