/**
 * Compact UTF-8 PowerShell inspection scripts executed on remote Windows DeskCraft nodes.
 * Split into 3 parallel payloads to stay well within Windows command-line encoding limits.
 */
export function extractMarkedJson(stdout) {
  const m = String(stdout || '').match(/__PD_S__\s*([\s\S]*?)\s*__PD_E__/);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

export function buildSysAndServicesScript() {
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

export function buildProjectsScript(scanRoots = []) {
  const b64 = Buffer.from(
    JSON.stringify(Array.isArray(scanRoots) ? scanRoots.filter(Boolean) : []),
    'utf8'
  ).toString('base64');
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

export function buildSessionsScript() {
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
