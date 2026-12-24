import { ArrowSquareOut, Copy, FolderOpen } from '@phosphor-icons/react';
import type { Project } from '../../types';

interface ProjectCardEndpointsProps {
  project: Project;
  frontendUrl: string | null;
  fullFrontendUrl: string | null;
  backendUrl: string | null;
  baseOpenOrigin: string | null;
  isAnyRunning: boolean;
  isFrontendRunning: boolean;
  isBackendRunning: boolean;
  feConflict: boolean;
  beConflict: boolean;
  onCopyText: (text: string, label: string) => void;
}

export function ProjectCardEndpoints({
  project,
  frontendUrl,
  fullFrontendUrl,
  backendUrl,
  baseOpenOrigin,
  isAnyRunning,
  isFrontendRunning,
  isBackendRunning,
  feConflict,
  beConflict,
  onCopyText,
}: ProjectCardEndpointsProps) {
  const sameUrl =
    project.backend.enabled &&
    fullFrontendUrl &&
    backendUrl &&
    fullFrontendUrl
      .replace(/^https?:\/\/(127\.0\.0\.1|localhost)/i, 'localhost')
      .replace(/\/+$/, '') ===
      backendUrl
        .replace(/^https?:\/\/(127\.0\.0\.1|localhost)/i, 'localhost')
        .replace(/\/+$/, '');

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="rounded-xl bg-[#F8FAFC] border border-[#EAECF0] px-2.5 py-2 mb-3 space-y-1.5 text-[11.5px] font-mono"
    >
      {sameUrl ? (
        <div className="flex items-center justify-between gap-1.5 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isAnyRunning
                  ? 'bg-emerald-500 animate-pulse'
                  : feConflict || beConflict
                  ? 'bg-amber-500'
                  : 'bg-[#CBD5E1]'
              }`}
            />
            <span className="text-[10px] font-sans font-semibold px-1.5 py-0.2 rounded bg-white border border-[#E4E7EC] text-[#1D4ED8] shrink-0">
              前后端
            </span>
            <a
              href={frontendUrl || backendUrl || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#334155] hover:text-[#1D4ED8] hover:underline truncate"
              title={fullFrontendUrl || backendUrl || ''}
            >
              {(fullFrontendUrl || backendUrl || '').replace(/^https?:\/\//, '')}
            </a>
          </div>
          <button
            onClick={() => onCopyText(fullFrontendUrl || backendUrl || '', '访问地址')}
            title="复制访问地址"
            className="p-1 rounded text-[#94A3B8] hover:text-[#111318] hover:bg-white shrink-0 cursor-pointer"
          >
            <Copy size={12} />
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isFrontendRunning || project.frontend.type === 'static-html'
                    ? 'bg-emerald-500'
                    : feConflict
                    ? 'bg-amber-500'
                    : 'bg-[#CBD5E1]'
                }`}
              />
              <span className="text-[10px] font-sans font-semibold px-1.5 py-0.2 rounded bg-white border border-[#E4E7EC] text-[#1D4ED8] shrink-0">
                前端
              </span>
              {fullFrontendUrl ? (
                <a
                  href={frontendUrl || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#334155] hover:text-[#1D4ED8] hover:underline truncate"
                  title={fullFrontendUrl}
                >
                  {project.frontend.type === 'static-html'
                    ? `:4160/preview/${project.frontend.entryFile || 'index.html'}`
                    : fullFrontendUrl.replace(/^https?:\/\//, '')}
                </a>
              ) : (
                <span className="text-[#94A3B8]">未配置地址</span>
              )}
            </div>
            {fullFrontendUrl && (
              <button
                onClick={() => onCopyText(fullFrontendUrl, '前端地址')}
                title="复制前端地址"
                className="p-1 rounded text-[#94A3B8] hover:text-[#111318] hover:bg-white shrink-0 cursor-pointer"
              >
                <Copy size={12} />
              </button>
            )}
          </div>

          {project.backend.enabled && (
            <div className="flex items-center justify-between gap-1.5 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isBackendRunning
                      ? 'bg-emerald-500 animate-pulse'
                      : beConflict
                      ? 'bg-amber-500'
                      : 'bg-[#CBD5E1]'
                  }`}
                />
                <span className="text-[10px] font-sans font-semibold px-1.5 py-0.2 rounded bg-white border border-[#E4E7EC] text-emerald-700 shrink-0">
                  后端
                </span>
                {backendUrl ? (
                  <a
                    href={backendUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#334155] hover:text-emerald-700 hover:underline truncate"
                    title={backendUrl}
                  >
                    {backendUrl.replace(/^https?:\/\//, '')}
                  </a>
                ) : (
                  <span className="text-[#94A3B8]">动态端口</span>
                )}
              </div>
              {backendUrl && (
                <button
                  onClick={() => onCopyText(backendUrl, '后端地址')}
                  title="复制后端地址"
                  className="p-1 rounded text-[#94A3B8] hover:text-[#111318] hover:bg-white shrink-0 cursor-pointer"
                >
                  <Copy size={12} />
                </button>
              )}
            </div>
          )}
        </>
      )}

      {project.quickLinks && project.quickLinks.length > 0 && baseOpenOrigin && (
        <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-[#EEF0F4]">
          {project.quickLinks.map((ql) => {
            const href = /^https?:\/\//i.test(ql.path)
              ? ql.path
              : `${baseOpenOrigin}${ql.path.startsWith('/') ? ql.path : `/${ql.path}`}`;
            return (
              <a
                key={ql.label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-[#EFF4FF] border border-[#E4E7EC] hover:border-[#1D4ED8]/40 text-[10.5px] font-sans font-medium text-[#334155] hover:text-[#1D4ED8] transition-colors"
                title={href}
              >
                <ArrowSquareOut size={10} weight="bold" />
                {ql.label}
              </a>
            );
          })}
        </div>
      )}

      {project.lanShare?.active && (project.lanShare.lanUrl || project.lanShare.tailscaleUrl) && (
        <div className="space-y-1.5 pt-1 border-t border-[#EEF0F4]">
          {project.lanShare.lanUrl && (
            <div className="flex items-center justify-between gap-1.5 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span className="text-[10px] font-sans font-semibold px-1.5 py-0.2 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 shrink-0">
                  局域网
                </span>
                <a
                  href={project.lanShare.lanUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-700 hover:text-emerald-900 hover:underline truncate"
                  title={`局域网地址：${project.lanShare.lanUrl}`}
                >
                  {project.lanShare.lanUrl.replace(/^https?:\/\//, '')}
                </a>
              </div>
              <button
                onClick={() => onCopyText(project.lanShare!.lanUrl!, '局域网地址')}
                title="复制局域网地址"
                className="p-1 rounded text-[#94A3B8] hover:text-[#111318] hover:bg-white shrink-0 cursor-pointer"
              >
                <Copy size={12} />
              </button>
            </div>
          )}
          {project.lanShare.tailscaleUrl &&
            project.lanShare.tailscaleUrl !== project.lanShare.lanUrl && (
              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8] shrink-0" />
                  <span className="text-[10px] font-sans font-semibold px-1.5 py-0.2 rounded bg-[#EFF4FF] border border-[#1D4ED8]/25 text-[#1D4ED8] shrink-0">
                    Tailscale
                  </span>
                  <a
                    href={project.lanShare.tailscaleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1D4ED8] hover:text-[#1E40AF] hover:underline truncate"
                    title={`Tailscale 地址：${project.lanShare.tailscaleUrl}`}
                  >
                    {project.lanShare.tailscaleUrl.replace(/^https?:\/\//, '')}
                  </a>
                </div>
                <button
                  onClick={() => onCopyText(project.lanShare!.tailscaleUrl!, 'Tailscale 地址')}
                  title="复制 Tailscale 地址"
                  className="p-1 rounded text-[#94A3B8] hover:text-[#111318] hover:bg-white shrink-0 cursor-pointer"
                >
                  <Copy size={12} />
                </button>
              </div>
            )}
        </div>
      )}

      <div className="flex items-center justify-between gap-1.5 min-w-0 pt-1 border-t border-[#EEF0F4]">
        <div className="flex items-center gap-1.5 min-w-0 text-[#64748B]">
          <FolderOpen size={12} className="shrink-0 text-[#94A3B8]" />
          <span className="truncate text-[11px]" title={project.path}>
            {project.path}
          </span>
        </div>
        <button
          onClick={() => onCopyText(project.path, '本地路径')}
          title="复制项目本地路径"
          className="p-1 rounded text-[#94A3B8] hover:text-[#111318] hover:bg-white shrink-0 cursor-pointer"
        >
          <Copy size={12} />
        </button>
      </div>
    </div>
  );
}
