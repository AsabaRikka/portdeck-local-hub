import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle,
  DownloadSimple,
  FolderOpen,
  FolderPlus,
  HardDrives,
  Scan,
  Sparkle,
  Stack,
  Trash,
} from '@phosphor-icons/react';
import { api } from '../../api';
import type { ScanResult, ScanRoot, ScannedProject } from '../../types';

interface ScannerPanelProps {
  scanRoots: ScanRoot[];
  initialRootPath?: string;
  scanAllTrigger?: number;
  onOpenAddRoot: () => void;
  onDeleteRoot: (id: string) => void;
  onImported: (count: number) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onRootAdded: () => void;
}

const CAT_BADGE: Record<string, string> = {
  fullstack: '全栈应用',
  integrated: '前后端一体化',
  frontend: '前端工程',
  'python-web': 'Python 服务',
  static: '静态前端',
  tool: '本地工具',
};

export function ScannerPanel({
  scanRoots,
  initialRootPath,
  scanAllTrigger = 0,
  onOpenAddRoot,
  onDeleteRoot,
  onImported,
  onNotify,
  onRootAdded,
}: ScannerPanelProps) {
  const defaultPath = initialRootPath || scanRoots[0]?.path || '';
  const [rootPath, setRootPath] = useState(defaultPath);
  const [maxDepth, setMaxDepth] = useState(2);
  const [scanning, setScanning] = useState(false);
  const [scanMode, setScanMode] = useState<'single' | 'all'>('single');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [filterMode, setFilterMode] = useState<'all' | 'new' | 'with-backend'>('all');

  useEffect(() => {
    if (scanAllTrigger > 0) {
      runScanAll(maxDepth);
      return;
    }
    if (initialRootPath) {
      setRootPath(initialRootPath);
      runScan(initialRootPath, maxDepth);
    } else if (scanRoots.length > 1 && !result) {
      runScanAll(maxDepth);
    } else if (defaultPath && !result) {
      runScan(defaultPath, maxDepth);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRootPath, scanAllTrigger]);

  async function runScan(targetPath = rootPath, depth = maxDepth) {
    if (!targetPath.trim()) {
      onNotify('请先输入或选择一个 Agent 项目目录', 'error');
      return;
    }
    setScanning(true);
    setScanMode('single');
    try {
      const res = await api.scanDirectory(targetPath.trim(), depth);
      setResult(res);
      const autoSelected = new Set(
        res.projects.filter((p) => !p.alreadyImported).map((p) => p.path)
      );
      setSelectedPaths(autoSelected);
      onNotify(`扫描完成：发现 ${res.totalFound} 个 Web 项目（${res.newFound} 个未导入）`, 'success');
    } catch (err: any) {
      onNotify(err.message || '扫描目录失败', 'error');
    } finally {
      setScanning(false);
    }
  }

  async function runScanAll(depth = maxDepth) {
    if (scanRoots.length === 0) {
      onNotify('请先添加至少一个 Agent 监听目录', 'error');
      return;
    }
    setScanning(true);
    setScanMode('all');
    try {
      const res = await api.scanAllDirectories(depth);
      setResult(res);
      const autoSelected = new Set(
        res.projects.filter((p) => !p.alreadyImported).map((p) => p.path)
      );
      setSelectedPaths(autoSelected);
      onNotify(
        `已联合扫描 ${scanRoots.length} 个目录：共发现 ${res.totalFound} 个 Web 项目（${res.newFound} 个未导入）`,
        'success'
      );
    } catch (err: any) {
      onNotify(err.message || '联合扫描失败', 'error');
    } finally {
      setScanning(false);
    }
  }

  async function handlePickFolder() {
    try {
      const { path: picked } = await api.pickFolder();
      if (picked) {
        setRootPath(picked);
        runScan(picked, maxDepth);
      }
    } catch (err: any) {
      onNotify(err.message || '打开系统目录选择器失败', 'error');
    }
  }

  async function handleSaveScanRoot() {
    if (!rootPath.trim()) return;
    try {
      await api.addScanRoot(rootPath.trim());
      onRootAdded();
      onNotify('已加入多目录监听列表', 'success');
    } catch (err: any) {
      onNotify(err.message || '保存监听目录失败', 'error');
    }
  }

  function toggleSelect(item: ScannedProject) {
    if (item.alreadyImported) return;
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(item.path)) next.delete(item.path);
      else next.add(item.path);
      return next;
    });
  }

  function selectAllNew() {
    if (!result) return;
    const allNew = result.projects.filter((p) => !p.alreadyImported).map((p) => p.path);
    setSelectedPaths(new Set(allNew));
  }

  function clearSelection() {
    setSelectedPaths(new Set());
  }

  async function handleImportSelected() {
    if (!result || selectedPaths.size === 0) return;
    const toImport = result.projects.filter((p) => selectedPaths.has(p.path));
    setImporting(true);
    try {
      const res = await api.batchImport(toImport);
      onNotify(`成功导入 ${res.imported.length} 个 Web 项目到控制台`, 'success');
      onImported(res.imported.length);
      const refreshed =
        scanMode === 'all'
          ? await api.scanAllDirectories(maxDepth)
          : await api.scanDirectory(rootPath.trim(), maxDepth);
      setResult(refreshed);
      setSelectedPaths(new Set());
    } catch (err: any) {
      onNotify(err.message || '批量导入失败', 'error');
    } finally {
      setImporting(false);
    }
  }

  const visibleProjects = (result?.projects || []).filter((p) => {
    if (filterMode === 'new') return !p.alreadyImported;
    if (filterMode === 'with-backend') return p.backend.enabled || Boolean(p.combinedCommand);
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Scanner Control Banner */}
      <div className="bg-white rounded-2xl border border-[#E4E7EC] p-6 bg-arch-grid shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[11.5px] font-medium mb-2">
              <Sparkle size={13} weight="fill" />
              多 Agent 工作区智能嗅探器
            </div>
            <h1 className="text-[22px] font-bold tracking-tight text-[#111318]">
              管理多个 Agent 项目目录，一键联合扫描识别
            </h1>
            <p className="text-[13.5px] text-[#525866] mt-1 max-w-2xl">
              可同时添加 Cherry Studio、Antigravity、Codex、Claude Code、Cursor 等多个工作区根目录，一次扫描全部目录并去重导入。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={onOpenAddRoot}
              className="h-10 px-4 rounded-xl bg-white hover:bg-[#F9FAFB] border border-[#D8DCE3] text-[#111318] text-[13px] font-medium inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              <FolderPlus size={16} weight="bold" className="text-[#1D4ED8]" />
              添加 Agent 目录
            </button>
            <button
              onClick={() => runScanAll(maxDepth)}
              disabled={scanning || scanRoots.length === 0}
              className="h-10 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-xs transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              <Scan size={16} weight="bold" className={scanning && scanMode === 'all' ? 'animate-spin' : ''} />
              {scanning && scanMode === 'all'
                ? '联合扫描中...'
                : `一键扫描全部目录 (${scanRoots.length})`}
            </button>
          </div>
        </div>

        {/* Configured Multi-Agent Root Cards */}
        <div className="mb-5">
          <div className="text-[12px] font-medium text-[#64748B] mb-2">
            已配置的 Agent 监听目录（点击任意目录单独扫描）
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {scanRoots.map((r) => {
              const isCurrentSingle =
                scanMode === 'single' && rootPath.toLowerCase() === r.path.toLowerCase();
              const rootSummary = result?.rootSummaries?.find((s) => s.id === r.id);
              return (
                <div
                  key={r.id}
                  onClick={() => {
                    setRootPath(r.path);
                    runScan(r.path, maxDepth);
                  }}
                  className={`group rounded-xl border p-3 bg-white flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
                    isCurrentSingle
                      ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/15'
                      : 'border-[#E4E7EC] hover:border-[#1D4ED8]/40'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#EFF4FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                      <FolderOpen size={16} weight="duotone" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-semibold text-[#111318] truncate">
                          {r.label}
                        </span>
                        {rootSummary && (
                          <span
                            className={`text-[10.5px] font-mono px-1.5 py-0.2 rounded-full ${
                              rootSummary.ok
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {rootSummary.ok ? `${rootSummary.found} 项` : '路径异常'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-[#868C98] truncate" title={r.path}>
                        {r.path}
                      </div>
                    </div>
                  </div>

                  {scanRoots.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteRoot(r.id);
                      }}
                      title="移除此监听目录"
                      className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-[#94A3B8] hover:text-rose-600 hover:bg-rose-50 transition-all shrink-0 cursor-pointer"
                    >
                      <Trash size={14} />
                    </button>
                  )}
                </div>
              );
            })}

            <button
              onClick={onOpenAddRoot}
              className="rounded-xl border border-dashed border-[#CBD5E1] hover:border-[#1D4ED8] hover:bg-[#EFF4FF]/40 p-3 flex items-center justify-center gap-2 text-[12.5px] font-medium text-[#64748B] hover:text-[#1D4ED8] transition-colors cursor-pointer min-h-[60px]"
            >
              <FolderPlus size={16} weight="bold" />
              新增 Agent 根目录
            </button>
          </div>
        </div>

        {/* Ad-hoc Single Path Scan Bar */}
        <div className="flex flex-col md:flex-row gap-2.5 pt-4 border-t border-[#EAECF0]">
          <div className="flex-1 flex items-center bg-white rounded-xl border border-[#D8DCE3] focus-within:border-[#1D4ED8] focus-within:ring-2 focus-within:ring-[#1D4ED8]/15 px-3.5 h-10 transition-all">
            <FolderOpen size={17} className="text-[#64748B] shrink-0 mr-2.5" />
            <input
              type="text"
              value={rootPath}
              onChange={(e) => setRootPath(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runScan()}
              placeholder="临时输入或粘贴任意路径进行单目录扫描..."
              className="flex-1 bg-transparent text-[13px] font-mono text-[#111318] focus:outline-none"
            />
            <button
              onClick={handlePickFolder}
              className="ml-2 px-2.5 py-1 rounded-lg bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[12px] font-medium text-[#374151] transition-colors cursor-pointer whitespace-nowrap"
            >
              浏览
            </button>
          </div>

          <select
            value={maxDepth}
            onChange={(e) => setMaxDepth(Number(e.target.value))}
            className="h-10 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[13px] text-[#111318] focus:outline-none focus:border-[#1D4ED8] cursor-pointer shrink-0 whitespace-nowrap"
          >
            <option value={1}>深度 1 层</option>
            <option value={2}>深度 2 层</option>
            <option value={3}>深度 3 层</option>
          </select>

          <button
            onClick={() => runScan()}
            disabled={scanning}
            className="h-10 px-4 rounded-xl bg-[#111318] hover:bg-[#1F242D] disabled:opacity-60 text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            <Scan size={15} weight="bold" />
            扫描此路径
          </button>

          <button
            onClick={handleSaveScanRoot}
            className="h-10 px-3.5 rounded-xl bg-white hover:bg-[#F9FAFB] border border-[#D8DCE3] text-[#374151] text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            加入监听
          </button>
        </div>
      </div>

      {/* Results Area */}
      {result && (
        <div className="bg-white rounded-2xl border border-[#E4E7EC] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {/* Result Toolbar */}
          <div className="px-5 py-3.5 border-b border-[#EEF0F4] flex flex-wrap items-center justify-between gap-3 bg-[#FAFBFD]">
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-[13.5px] font-semibold text-[#111318]">
                {result.rootPath} · 共识别{' '}
                <span className="font-mono text-[#1D4ED8]">{result.totalFound}</span> 个 Web 项目
              </div>
              <div className="flex items-center bg-[#EEF0F4] p-0.5 rounded-lg">
                {[
                  { id: 'all', label: `全部 (${result.totalFound})` },
                  { id: 'new', label: `未导入 (${result.newFound})` },
                  {
                    id: 'with-backend',
                    label: `含后端 (${result.projects.filter((p) => p.backend.enabled || p.combinedCommand).length})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setFilterMode(tab.id as any)}
                    className={`px-2.5 py-1 rounded-md text-[12px] font-medium transition-all cursor-pointer ${
                      filterMode === tab.id
                        ? 'bg-white text-[#111318] shadow-xs'
                        : 'text-[#64748B] hover:text-[#111318]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={selectAllNew}
                className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-[#4B5563] hover:bg-[#EEF0F4] transition-colors cursor-pointer"
              >
                全选新项目
              </button>
              <button
                onClick={clearSelection}
                className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-[#6B7280] hover:bg-[#EEF0F4] transition-colors cursor-pointer"
              >
                清空选择
              </button>
              <button
                onClick={handleImportSelected}
                disabled={selectedPaths.size === 0 || importing}
                className="h-9 px-4 rounded-xl bg-[#111318] hover:bg-[#1F242D] disabled:opacity-40 text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
              >
                <DownloadSimple size={15} weight="bold" />
                {importing ? '导入中...' : `一键导入选中 (${selectedPaths.size})`}
              </button>
            </div>
          </div>

          {/* Discovered List */}
          {visibleProjects.length === 0 ? (
            <div className="py-16 text-center text-[#868C98] text-[13.5px]">
              当前筛选条件下没有匹配的项目。
            </div>
          ) : (
            <div className="divide-y divide-[#EEF0F4]">
              {visibleProjects.map((item) => {
                const checked = selectedPaths.has(item.path);
                return (
                  <div
                    key={item.path}
                    onClick={() => toggleSelect(item)}
                    className={`px-5 py-4 flex items-start gap-4 transition-colors ${
                      item.alreadyImported
                        ? 'bg-[#FAFBFD] opacity-75'
                        : checked
                        ? 'bg-[#EFF4FF]/45 hover:bg-[#EFF4FF]/70 cursor-pointer'
                        : 'hover:bg-[#F9FAFB] cursor-pointer'
                    }`}
                  >
                    {/* Checkbox */}
                    <div className="pt-0.5 shrink-0">
                      {item.alreadyImported ? (
                        <CheckCircle size={20} weight="fill" className="text-emerald-600" />
                      ) : (
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                            checked
                              ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                              : 'bg-white border-[#CBD5E1]'
                          }`}
                        >
                          {checked && <Check size={13} weight="bold" />}
                        </div>
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-semibold text-[14.5px] text-[#111318]">
                          {item.name}
                        </span>
                        {item.sourceRootLabel && (
                          <span className="px-2 py-0.5 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[11px] font-medium">
                            {item.sourceRootLabel}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#475569] text-[11px] font-medium">
                          {CAT_BADGE[item.category] || item.category}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#64748B] text-[11px] font-mono">
                          v{item.version}
                        </span>
                        {item.isTrashed ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#F4F5F7] border border-[#D8DCE3] text-[#64748B] text-[11px] font-medium">
                            已在隔离箱
                          </span>
                        ) : item.alreadyImported ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-medium">
                            已在面板中
                          </span>
                        ) : null}
                      </div>

                      <div className="text-[12.5px] text-[#525866] mb-2">
                        {item.description}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] font-mono text-[#64748B]">
                        <span className="text-[#111318] bg-[#F4F5F7] px-2 py-0.5 rounded-md">
                          {item.folderName}
                        </span>
                        {item.frontend.command && (
                          <span className="inline-flex items-center gap-1">
                            <Stack size={12} className="text-[#1D4ED8]" />
                            前端: {item.frontend.command}
                            {item.frontend.port ? ` (:${item.frontend.port})` : ''}
                          </span>
                        )}
                        {!item.frontend.command && item.frontend.entryFile && (
                          <span className="inline-flex items-center gap-1">
                            <Stack size={12} className="text-[#1D4ED8]" />
                            静态入口: {item.frontend.entryFile}
                          </span>
                        )}
                        {item.backend.enabled && item.backend.command && (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <HardDrives size={12} />
                            后端: {item.backend.command}
                            {item.backend.port ? ` (:${item.backend.port})` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Stack Chips */}
                    <div className="hidden md:flex flex-wrap justify-end gap-1 max-w-[200px] shrink-0">
                      {item.stack.slice(0, 3).map((s) => (
                        <span
                          key={s}
                          className="px-2 py-0.5 rounded-md bg-white border border-[#E4E7EC] text-[11px] font-mono text-[#475569]"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
