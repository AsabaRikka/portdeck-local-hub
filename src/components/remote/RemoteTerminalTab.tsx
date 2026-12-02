import { useState } from 'react';
import { PaperPlaneRight, Terminal } from '@phosphor-icons/react';
import { api } from '../../api';
import type { RemoteNode } from '../../types';

interface RemoteTerminalTabProps {
  node: RemoteNode;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const QUICK_COMMANDS = [
  { label: 'Tailscale 状态', cmd: 'tailscale status' },
  { label: '监听端口', cmd: 'netstat -ano | Select-String LISTENING | Select-Object -First 25' },
  {
    label: 'Node/Python 进程',
    cmd: 'Get-Process node,python -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,CPU,WorkingSet64 | Format-Table -AutoSize',
  },
  { label: '磁盘空间', cmd: 'Get-PSDrive -PSProvider FileSystem | Format-Table -AutoSize' },
];

export function RemoteTerminalTab({ node, onNotify }: RemoteTerminalTabProps) {
  const [termCmd, setTermCmd] = useState('');
  const [termCwd, setTermCwd] = useState('');
  const [termHistory, setTermHistory] = useState<
    { id: number; command: string; cwd: string; stdout: string; stderr: string; exitCode: number }[]
  >([]);
  const [termRunning, setTermRunning] = useState(false);

  async function handleRunTerminal(cmdOverride?: string) {
    const cmd = (cmdOverride ?? termCmd).trim();
    if (!cmd) return;
    setTermRunning(true);
    try {
      const res = await api.execRemoteCommand(node.id, { command: cmd, cwd: termCwd });
      if (res.cwd) setTermCwd(res.cwd);
      setTermHistory((prev) => [
        {
          id: Date.now(),
          command: cmd,
          cwd: res.cwd || termCwd || '~',
          stdout: res.stdout,
          stderr: res.stderr,
          exitCode: res.exitCode,
        },
        ...prev.slice(0, 19),
      ]);
      if (!cmdOverride) setTermCmd('');
    } catch (err: any) {
      onNotify(err.message || '远程命令执行失败', 'error');
    } finally {
      setTermRunning(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-[#E4E7EC] p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[13.5px] font-semibold text-[#111318] flex items-center gap-2">
          <Terminal size={16} className="text-[#1D4ED8]" />
          远程 PowerShell 终端（{node.name} · {termCwd || '默认目录'}）
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_COMMANDS.map((q) => (
            <button
              key={q.label}
              disabled={termRunning}
              onClick={() => handleRunTerminal(q.cmd)}
              className="h-7 px-2.5 rounded-lg bg-[#F4F5F7] hover:bg-[#EFF4FF] text-[#475569] hover:text-[#1D4ED8] text-[11.5px] font-medium cursor-pointer"
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={termCmd}
          onChange={(e) => setTermCmd(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleRunTerminal()}
          placeholder={`在 ${node.name} 上执行 PowerShell 命令，例如：cd E:\\projects; ls`}
          className="flex-1 h-10 px-3.5 rounded-xl bg-[#F8FAFC] border border-[#D8DCE3] focus:border-[#1D4ED8] focus:bg-white focus:outline-none text-[13px] font-mono"
        />
        <button
          disabled={termRunning || !termCmd.trim()}
          onClick={() => handleRunTerminal()}
          className="h-10 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <PaperPlaneRight size={14} weight="fill" />
          {termRunning ? '执行中...' : '执行'}
        </button>
      </div>

      <div className="space-y-3 max-h-[420px] overflow-y-auto">
        {termHistory.length === 0 ? (
          <div className="rounded-xl bg-[#111318] text-slate-400 p-4 font-mono text-[12px]">
            输入命令或点击上方快捷命令，通过 DeskCraft Remote Agent 直接在 {node.name} 上执行。
          </div>
        ) : (
          termHistory.map((item) => (
            <div
              key={item.id}
              className="rounded-xl bg-[#111318] text-slate-100 p-3.5 font-mono text-[12px] space-y-2"
            >
              <div className="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800 pb-1.5">
                <span className="text-sky-400">$ {item.command}</span>
                <span>
                  {item.cwd} · exit {item.exitCode}
                </span>
              </div>
              {item.stdout && (
                <pre className="whitespace-pre-wrap break-all text-slate-100 leading-relaxed">
                  {item.stdout}
                </pre>
              )}
              {item.stderr && (
                <pre className="whitespace-pre-wrap break-all text-rose-400 leading-relaxed">
                  {item.stderr}
                </pre>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
