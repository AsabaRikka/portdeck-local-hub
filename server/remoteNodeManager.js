import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_DESKCRAFT_AGENT_CONFIG = 'E:\\cherry project\\project 63\\remote-agent\\agent-config.json';
const DEFAULT_DESKCRAFT_STATE_FILE = 'E:\\cherry project\\project 63\\.deskcraft-data\\state.json';

export function maskToken(token) {
  const s = String(token || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '••••';
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

/**
 * Discover already-paired peer computers from local DeskCraft Remote Agent configs
 * (project 63/remote-agent/agent-config.json & .deskcraft-data/state.json).
 */
export function discoverDeskcraftPeers() {
  const found = [];
  const seen = new Set();

  const tryAdd = (item, source) => {
    const host = String(item?.host || '').trim();
    const token = String(item?.token || '').trim();
    if (!host || !token) return;
    const port = Number(item?.port || 3848);
    const key = `${host.toLowerCase()}:${port}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push({
      name: String(item?.name || item?.nodeName || host).trim(),
      host,
      port,
      token,
      tokenMasked: maskToken(token),
      source,
    });
  };

  try {
    if (fs.existsSync(DEFAULT_DESKCRAFT_AGENT_CONFIG)) {
      const cfg = JSON.parse(fs.readFileSync(DEFAULT_DESKCRAFT_AGENT_CONFIG, 'utf8'));
      for (const peer of cfg.peers || []) {
        tryAdd(peer, 'DeskCraft Remote Agent (已配对节点)');
      }
    }
  } catch {}

  try {
    if (fs.existsSync(DEFAULT_DESKCRAFT_STATE_FILE)) {
      const st = JSON.parse(fs.readFileSync(DEFAULT_DESKCRAFT_STATE_FILE, 'utf8'));
      for (const rh of st.remoteHosts || []) {
        tryAdd(rh, '拾境 DeskCraft (远程主机列表)');
      }
    }
  } catch {}

  return found;
}

/**
 * Direct HTTP JSON request to a DeskCraft Remote Agent using node:http
 * (100% immune to system HTTP_PROXY / Clash env vars).
 */
export function remoteAgentRequest(node, apiPath, options = {}) {
  return new Promise((resolve, reject) => {
    const host = String(node.host || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const port = Number(node.port || 3848);
    const token = String(node.token || '').trim();
    if (!host || !token) return reject(new Error('缺少远程主机地址或访问密钥 Token'));

    const method = options.method || 'GET';
    const payload = options.body ? Buffer.from(JSON.stringify(options.body), 'utf8') : null;
    const timeoutMs = options.timeoutMs || 15000;

    const req = http.request(
      {
        hostname: host,
        port,
        path: apiPath,
        method,
        timeout: timeoutMs,
        headers: {
          'X-Agent-Token': token,
          Accept: 'application/json, application/x-ndjson, text/plain',
          ...(payload
            ? {
                'Content-Type': 'application/json; charset=utf-8',
                'Content-Length': payload.length,
              }
            : {}),
          ...(options.headers || {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode && res.statusCode >= 400) {
            let errMsg = `远程节点响应错误 (${res.statusCode})`;
            try {
              const parsed = JSON.parse(raw);
              if (parsed.error) errMsg = parsed.error;
            } catch {}
            return reject(new Error(errMsg));
          }
          if (options.rawText) return resolve(raw);
          try {
            resolve(JSON.parse(raw));
          } catch {
            resolve({ raw });
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`连接远程电脑 ${host}:${port} 超时，请确认对方已开机、Tailscale 在线且已启动远程节点托盘`));
    });
    req.on('error', (err) => {
      reject(new Error(`无法连接 ${host}:${port}：${err.message}`));
    });

    if (payload) req.write(payload);
    req.end();
  });
}

/**
 * Execute a PowerShell command on the remote DeskCraft Agent via POST /agent/terminal/exec
 * and collect all NDJSON stdout/stderr lines cleanly.
 */
export async function execRemotePowerShell(node, command, { cwd = '', sessionId = 'portdeck-inspect', timeoutMs = 25000 } = {}) {
  const raw = await remoteAgentRequest(node, '/agent/terminal/exec', {
    method: 'POST',
    body: { sessionId, command, cwd },
    rawText: true,
    timeoutMs,
  });

  const stdoutLines = [];
  const stderrLines = [];
  let exitCode = 0;
  let finalCwd = cwd;

  for (const line of String(raw || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const evt = JSON.parse(trimmed);
      if (evt.type === 'stdout' && evt.text !== undefined) stdoutLines.push(evt.text);
      else if (evt.type === 'stderr' && evt.text !== undefined) stderrLines.push(evt.text);
      else if (evt.type === 'cwd' && evt.cwd) finalCwd = evt.cwd;
      else if (evt.type === 'exit' && typeof evt.code === 'number') exitCode = evt.code;
    } catch {
      stdoutLines.push(trimmed);
    }
  }

  return {
    stdout: stdoutLines.join('\n'),
    stderr: stderrLines.join('\n'),
    exitCode,
    cwd: finalCwd,
  };
}

export async function testRemoteNodeConnection(node) {
  const info = await remoteAgentRequest(node, '/agent/info', { timeoutMs: 6000 });
  return info;
}

export async function browseRemoteDirectory(node, targetPath = '') {
  const qs = targetPath ? `?path=${encodeURIComponent(targetPath)}` : '';
  return remoteAgentRequest(node, `/agent/browse${qs}`, { timeoutMs: 10000 });
}

/**
 * Build a self-contained UTF-8 PowerShell script to inspect a remote Windows computer in one shot:
 * 1. System stats (RAM, OS, drives free/total)
 * 2. Live listening Web/Dev processes (node, python, vite, bun, uvicorn, go, etc.)
 * 3. Web projects across configured or auto-discovered Agent project roots
 * 4. AI Agent sessions (Antigravity, Codex, Claude Code, Cherry Studio)
 */
function extractMarkedJson(stdout) {
  const m = String(stdout || '').match(/__PD_S__\s*([\s\S]*?)\s*__PD_E__/);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

function buildSysAndServicesScript() {
  return `$ErrorActionPreference='SilentlyContinue'
$os=Get-CimInstance Win32_OperatingSystem
$dr=@(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3"|% {@{name=$_.DeviceID;label=$_.VolumeName;totalGB=[math]::Round($_.Size/1GB,1);freeGB=[math]::Round($_.FreeSpace/1GB,1)}})
$pm=@{}
foreach($l in (netstat -ano)){
  if($l -notmatch 'LISTENING'){continue}
  $a=($l.Trim() -split '\\s+')
  if($a.Length -lt 5 -or $a[0].ToUpper() -ne 'TCP'){continue}
  $pn=0;if(![int]::TryParse($a[4],[ref]$pn) -or $pn -le 4){continue}
  if($a[1] -match ':(\\d+)$'){$pt=[int]$Matches[1];if($pt -ge 1024 -and $pt -le 65535 -and $pt -ne 3848){if(!$pm.ContainsKey($pn)){$pm[$pn]=New-Object System.Collections.Generic.List[int]};if(!$pm[$pn].Contains($pt)){$pm[$pn].Add($pt)}}}
}
$svcs=@()
if($pm.Count -gt 0){
  foreach($p in @(Get-CimInstance Win32_Process|? {$pm.ContainsKey([int]$_.ProcessId)})){
    if([string]$p.Name -notmatch 'node|python|uvicorn|bun|deno|go|java|caddy|nginx|ruby'){continue}
    $cl=[string]$p.CommandLine
    if($cl -match 'deskcraft-agent|ui_sidecar|larkshell|antigravity|clash|verge-mihomo'){continue}
    $svcs+=@{pid=[int]$p.ProcessId;name=[string]$p.Name;ports=@($pm[[int]$p.ProcessId]|Sort-Object);commandLine=if($cl.Length -gt 220){$cl.Substring(0,220)}else{$cl}}
  }
}
$o=@{hostname=$env:COMPUTERNAME;osCaption=[string]$os.Caption;memTotalGB=[math]::Round($os.TotalVisibleMemorySize/1MB,1);memFreeGB=[math]::Round($os.FreePhysicalMemory/1MB,1);drives=$dr;liveServices=$svcs}
Write-Output '__PD_S__';Write-Output ($o|ConvertTo-Json -Depth 5 -Compress);Write-Output '__PD_E__'`;
}

function buildProjectsScript(scanRoots = []) {
  const b64 = Buffer.from(JSON.stringify(Array.isArray(scanRoots) ? scanRoots.filter(Boolean) : []), 'utf8').toString('base64');
  return `$ErrorActionPreference='SilentlyContinue'
$cr=@();try{$cr=@(([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}'))|ConvertFrom-Json))}catch{}
$rs=New-Object System.Collections.Generic.List[string]
foreach($r in $cr){if($r -and (Test-Path -LiteralPath $r)){$rs.Add($r)}}
if(!$rs.Count){
  foreach($d in @(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3"|% {$_.DeviceID})){
    foreach($n in @('cherry project','codex project','claude project','projects','workspace','code')){$c="$d\\$n";if((Test-Path -LiteralPath $c -PathType Container) -and !$rs.Contains($c)){$rs.Add($c)}}
  }
  foreach($n in @('Projects','workspace')){$c=Join-Path $env:USERPROFILE $n;if((Test-Path -LiteralPath $c -PathType Container) -and !$rs.Contains($c)){$rs.Add($c)}}
}
$ig=@('node_modules','.git','dist','build','.next','.venv','venv','__pycache__')
$ps=@()
foreach($r in $rs){
  foreach($c in @(gci -LiteralPath $r -Directory)){
    if($ig -contains $c.Name -or $c.Name.StartsWith('.')){continue}
    $dp=$c.FullName;$pk="$dp\\package.json";$hp=Test-Path -LiteralPath $pk;$hi=Test-Path -LiteralPath "$dp\\index.html"
    $py=$null;foreach($f in @('hub.py','server.py','app.py','main.py','web.py')){if(Test-Path -LiteralPath "$dp\\$f"){$py=$f;break}}
    if(!($hp -or $py -or $hi)){continue}
    $nm=$c.Name;$ds='';$cat='frontend';$st=@();$cmd='';$pt=$null
    if($hp){try{$j=gc -LiteralPath $pk -Raw -Encoding UTF8|ConvertFrom-Json;if($j.name -and $j.name -notmatch '^project[-_\\s]?\\d+$'){$nm=[string]$j.name};if($j.description){$ds=[string]$j.description};$dp2=@();if($j.dependencies){$dp2+=$j.dependencies.PSObject.Properties.Name};if($j.devDependencies){$dp2+=$j.devDependencies.PSObject.Properties.Name};foreach($k in @('vite','react','vue','next','express')){if($dp2 -contains $k){$st+=$k}};if(!$st.Count){$st=@('Node.js')};if($j.scripts.dev){$cmd='npm run dev'}elseif($j.scripts.start){$cmd='npm start'};if($dp2 -contains 'express' -or (Test-Path -LiteralPath "$dp\\server")){$cat='fullstack'};if($dp2 -contains 'vite'){$pt=5173}}catch{}}
    elseif($py){$st=@('Python');$tx=gc -LiteralPath "$dp\\$py" -Raw -Encoding UTF8;if($tx -notmatch 'fastapi|flask|uvicorn|http\\.server|HTTPServer|bottle' -and !$hi){continue};$cmd="python $py";$ui=$hi -or (Test-Path -LiteralPath "$dp\\static\\index.html") -or (Test-Path -LiteralPath "$dp\\web\\index.html") -or (Test-Path -LiteralPath "$dp\\studio\\dist\\index.html");$cat=if($ui){'integrated'}else{'python-web'};if($tx -match 'port["'']?[^\\r\\n]{0,30}[=:]\\s*(\\d{4,5})'){$pt=[int]$Matches[1]}}
    else{$cat='static';$st=@('HTML')}
    $gb='';if(Test-Path -LiteralPath "$dp\\.git\\HEAD"){$hd=(gc -LiteralPath "$dp\\.git\\HEAD" -Raw).Trim();if($hd -match 'refs/heads/(.+)$'){$gb=$Matches[1].Trim()}}
    $ps+=@{name=$nm;folderName=$c.Name;rootPath=$r;path=$dp;description=if($ds.Length -gt 100){$ds.Substring(0,97)+'...'}else{$ds};category=$cat;stack=@($st);command=$cmd;port=$pt;gitBranch=$gb;updatedAt=$c.LastWriteTimeUtc.ToString('o')}
  }
}
Write-Output '__PD_S__';Write-Output (@{scanRoots=@($rs);projects=@($ps|Sort-Object updatedAt -Descending)}|ConvertTo-Json -Depth 5 -Compress);Write-Output '__PD_E__'`;
}

function buildSessionsScript() {
  return `$ErrorActionPreference='SilentlyContinue'
$ss=@()
$ab=Join-Path $env:USERPROFILE '.gemini\\antigravity\\brain'
if(Test-Path -LiteralPath $ab){
  foreach($d in @(gci -LiteralPath $ab -Directory|Sort-Object LastWriteTimeUtc -Descending|Select -First 20)){
    $t=$d.Name
    $tm=Join-Path $d.FullName 'task.md';if(Test-Path -LiteralPath $tm){$l=(gc -LiteralPath $tm -TotalCount 3 -Encoding UTF8|? {$_ -match '^#\\s+'}|Select -First 1);if($l){$t=($l -replace '^#+\\s*','').Trim()}}
    $ss+=@{id=$d.Name;harness='Antigravity';title=if($t.Length -gt 80){$t.Substring(0,77)+'...'}else{$t};path=$d.FullName;updatedAt=$d.LastWriteTimeUtc.ToString('o')}
  }
}
$cd=Join-Path $env:USERPROFILE '.codex\\sessions'
if(Test-Path -LiteralPath $cd){
  foreach($f in @(gci -LiteralPath $cd -Recurse -Filter '*.jsonl' -File|Sort-Object LastWriteTimeUtc -Descending|Select -First 20)){
    $t=$f.BaseName;$cw=''
    foreach($l in (gc -LiteralPath $f.FullName -TotalCount 5 -Encoding UTF8)){if(!$cw -and $l -match '"cwd"\\s*:\\s*"([^"]+)"'){$cw=$Matches[1] -replace '\\\\\\\\','\\'}}
    $ss+=@{id=$f.BaseName;harness='Codex';title=$t;cwd=$cw;path=$f.FullName;sizeKB=[math]::Round($f.Length/1KB,1);updatedAt=$f.LastWriteTimeUtc.ToString('o')}
  }
}
$cl=Join-Path $env:USERPROFILE '.claude\\projects'
if(Test-Path -LiteralPath $cl){
  foreach($f in @(gci -LiteralPath $cl -Recurse -Filter '*.jsonl' -File|Sort-Object LastWriteTimeUtc -Descending|Select -First 20)){
    $pf=Split-Path -Leaf $f.DirectoryName
    $ss+=@{id=$f.BaseName;harness='Claude Code';title="$pf / $($f.BaseName.Substring(0,[Math]::Min(10,$f.BaseName.Length)))";cwd=$pf;path=$f.FullName;sizeKB=[math]::Round($f.Length/1KB,1);updatedAt=$f.LastWriteTimeUtc.ToString('o')}
  }
}
Write-Output '__PD_S__';Write-Output (@{sessions=@($ss|Sort-Object updatedAt -Descending|Select -First 50)}|ConvertTo-Json -Depth 4 -Compress);Write-Output '__PD_E__'`;
}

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
  // Expose Vite on 0.0.0.0 so the remote Tailscale IP can open it directly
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
