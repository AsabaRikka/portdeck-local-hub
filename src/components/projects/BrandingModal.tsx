import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FileCode,
  Globe,
  PaintBrush,
  Sparkle,
  UploadSimple,
  X,
} from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { api } from '../../api';
import type { Project, ProjectBrandingInfo } from '../../types';

interface BrandingModalProps {
  project: Project;
  onClose: () => void;
  onUpdated: (project: Project) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const PALETTES = [
  { name: '信号钴蓝', bg: '#1D4ED8', bg2: '#3B82F6', fg: '#FFFFFF' },
  { name: '极黑曜石', bg: '#111318', bg2: '#2B313F', fg: '#FFFFFF' },
  { name: '翡翠森林', bg: '#047857', bg2: '#10B981', fg: '#FFFFFF' },
  { name: '赤陶炽橙', bg: '#C2410C', bg2: '#F97316', fg: '#FFFFFF' },
  { name: '绯红信号', bg: '#BE123C', bg2: '#F43F5E', fg: '#FFFFFF' },
  { name: '深邃靛蓝', bg: '#3730A3', bg2: '#6366F1', fg: '#FFFFFF' },
  { name: '冷冽青玉', bg: '#0F766E', bg2: '#14B8A6', fg: '#FFFFFF' },
  { name: '琥珀暖金', bg: '#B45309', bg2: '#F59E0B', fg: '#FFFFFF' },
];

const SYMBOLS: { id: string; label: string; svgInner: string }[] = [
  { id: 'spark', label: '星芒', svgInner: '<path d="M32 13l4.6 13.4L50 31l-13.4 4.6L32 49l-4.6-13.4L14 31l13.4-4.6L32 13z" fill="currentColor"/>' },
  { id: 'terminal', label: '终端', svgInner: '<path d="M18 22l10 10-10 10M32 42h14" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>' },
  { id: 'code', label: '代码', svgInner: '<path d="M24 22l-10 10 10 10M40 22l10 10-10 10M35 18l-6 28" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>' },
  { id: 'layers', label: '图层', svgInner: '<path d="M32 16l18 9-18 9-18-9 18-9zm-18 17l18 9 18-9m-36 8l18 9 18-9" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>' },
  { id: 'globe', label: '网页', svgInner: '<circle cx="32" cy="32" r="17" fill="none" stroke="currentColor" stroke-width="3.8"/><ellipse cx="32" cy="32" rx="8" ry="17" fill="none" stroke="currentColor" stroke-width="3.5"/><path d="M15 32h34" stroke="currentColor" stroke-width="3.5"/>' },
  { id: 'bolt', label: '闪电', svgInner: '<path d="M35 13L18 35h13l-2 16 17-22H33l2-16z" fill="currentColor"/>' },
  { id: 'bookmark', label: '书签', svgInner: '<path d="M21 16h22a2 2 0 0 1 2 2v30l-13-8-13 8V18a2 2 0 0 1 2-2z" fill="currentColor"/>' },
  { id: 'chart', label: '数据', svgInner: '<path d="M18 46V32M28 46V22M38 46V28M48 46V18" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>' },
  { id: 'play', label: '影音', svgInner: '<path d="M24 18l24 14-24 14V18z" fill="currentColor"/>' },
  { id: 'cube', label: '3D', svgInner: '<path d="M32 14l16 9v18l-16 9-16-9V23l16-9zm0 18l16-9M32 32v18M32 32L16 23" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>' },
  { id: 'compass', label: '导航', svgInner: '<circle cx="32" cy="32" r="17" fill="none" stroke="currentColor" stroke-width="3.8"/><polygon points="27,27 42,22 37,37 22,42" fill="currentColor"/>' },
  { id: 'grid', label: '看板', svgInner: '<rect x="16" y="16" width="13" height="13" rx="3" fill="currentColor"/><rect x="35" y="16" width="13" height="13" rx="3" fill="currentColor"/><rect x="16" y="35" width="13" height="13" rx="3" fill="currentColor"/><rect x="35" y="35" width="13" height="13" rx="3" fill="currentColor"/>' },
  { id: 'shield', label: '安全', svgInner: '<path d="M32 14l15 6v12c0 9.5-6.4 16.2-15 19-8.6-2.8-15-9.5-15-19V20l15-6z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>' },
  { id: 'flame', label: '热点', svgInner: '<path d="M34 14c2 7-4 10-4 15 0 3 2 5 4.5 5 3 0 5.5-2.6 5.5-6.5 4 3.5 6 8 6 12.5 0 7.5-6 13-14 13s-14-5.5-14-13c0-8 5.5-15.5 16-26z" fill="currentColor"/>' },
  { id: 'doc', label: '文档', svgInner: '<path d="M21 15h15l9 9v25a2 2 0 0 1-2 2H21a2 2 0 0 1-2-2V17a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linejoin="round"/><path d="M25 32h14M25 40h10" stroke="currentColor" stroke-width="3.8" stroke-linecap="round"/>' },
  { id: 'signal', label: '信号', svgInner: '<circle cx="32" cy="36" r="4" fill="currentColor"/><path d="M23 28a13 13 0 0 1 18 0M17 22a21 21 0 0 1 30 0" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>' },
];

function firstChar(name: string): string {
  const cleaned = (name || '').replace(/^[《「【(\s]+/, '').trim();
  return Array.from(cleaned)[0]?.toUpperCase() || 'W';
}

function buildPreviewSvgDataUrl(cfg: {
  mode: 'letter' | 'symbol';
  text: string;
  symbol: string;
  bg: string;
  bg2: string;
  fg: string;
  shape: 'squircle' | 'circle' | 'sharp';
}): string {
  const rx = cfg.shape === 'circle' ? 32 : cfg.shape === 'sharp' ? 6 : 16;
  const sym = SYMBOLS.find((s) => s.id === cfg.symbol);
  const label = Array.from((cfg.text || 'W').trim()).slice(0, 2).join('') || 'W';
  const fontSize = label.length > 1 ? 26 : 34;
  const escaped = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const inner =
    cfg.mode === 'symbol' && sym
      ? `<g color="${cfg.fg}">${sym.svgInner}</g>`
      : `<text x="32" y="33" text-anchor="middle" dominant-baseline="central" fill="${cfg.fg}" font-family="'Plus Jakarta Sans','PingFang SC','Microsoft YaHei',sans-serif" font-weight="700" font-size="${fontSize}">${escaped}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${cfg.bg}"/><stop offset="100%" stop-color="${cfg.bg2}"/></linearGradient></defs><rect width="64" height="64" rx="${rx}" fill="url(#g)"/>${inner}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function BrandingModal({
  project,
  onClose,
  onUpdated,
  onNotify,
}: BrandingModalProps) {
  const [info, setInfo] = useState<ProjectBrandingInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState(project.name);
  const [syncProjectName, setSyncProjectName] = useState(true);
  const [tab, setTab] = useState<'letter' | 'symbol' | 'upload'>('letter');

  const [badgeText, setBadgeText] = useState(() => firstChar(project.name));
  const [symbol, setSymbol] = useState('spark');
  const [paletteIdx, setPaletteIdx] = useState(0);
  const [shape, setShape] = useState<'squircle' | 'circle' | 'sharp'>('squircle');
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string>('');
  const [embedMode, setEmbedMode] = useState<'file' | 'inline'>('inline');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getProjectBranding(project.id)
      .then((res) => {
        setInfo(res);
        if (res.title) setTitle(res.title);
        setEmbedMode(res.recommendedEmbed || 'inline');
      })
      .catch((err) => {
        onNotify(err.message || '读取前端页面信息失败', 'error');
      })
      .finally(() => setLoading(false));
  }, [project.id, onNotify]);

  const activePalette = PALETTES[paletteIdx] || PALETTES[0];

  const previewIconUrl = useMemo(() => {
    if (tab === 'upload') {
      return uploadedDataUrl || info?.faviconDataUrl || '';
    }
    return buildPreviewSvgDataUrl({
      mode: tab,
      text: badgeText,
      symbol,
      bg: activePalette.bg,
      bg2: activePalette.bg2,
      fg: activePalette.fg,
      shape,
    });
  }, [tab, uploadedDataUrl, info?.faviconDataUrl, badgeText, symbol, activePalette, shape]);

  function handleFileSelected(file: File | null) {
    if (!file) return;
    if (file.size > 1024 * 1024) {
      onNotify('图标文件请控制在 1MB 以内', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedDataUrl(reader.result);
        setTab('upload');
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSave() {
    if (!title.trim()) {
      onNotify('请输入网页名称', 'error');
      return;
    }
    if (tab === 'upload' && !uploadedDataUrl) {
      onNotify('请先上传一张图标图片，或切换使用内置图标生成器', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await api.applyProjectBranding(project.id, {
        title: title.trim(),
        syncProjectName,
        iconMode: tab === 'upload' ? 'upload' : 'svg-badge',
        badgeConfig: {
          mode: tab === 'symbol' ? 'symbol' : 'letter',
          text: badgeText,
          symbol,
          bg: activePalette.bg,
          bg2: activePalette.bg2,
          fg: activePalette.fg,
          shape,
        },
        uploadedDataUrl: tab === 'upload' ? uploadedDataUrl : undefined,
        embedMode,
      });
      onUpdated(res.project);
      const count = res.result.patchedHtmlFiles?.length || 1;
      onNotify(
        `已同步写入 ${count} 个 HTML 入口（含 dist 产物），刷新目标网页立即生效`,
        'success'
      );
      onClose();
    } catch (err: any) {
      onNotify(err.message || '写入网页图标与标题失败', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-[#111318]/40 backdrop-blur-[2px]"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="relative z-10 w-full max-w-[600px] bg-white rounded-2xl border border-[#E4E7EC] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#EEF0F4] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#EFF4FF] text-[#1D4ED8] flex items-center justify-center">
              <PaintBrush size={17} weight="duotone" />
            </div>
            <div>
              <h2 className="text-[15.5px] font-bold text-[#111318]">
                一键设置前端图标与网页名称
              </h2>
              <p className="text-[12px] text-[#64748B]">
                直接写入项目 HTML 的 <code className="font-mono">&lt;title&gt;</code> 与 Favicon，并同步到面板卡片
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-[#64748B] hover:text-[#111318] hover:bg-[#F4F5F7] cursor-pointer"
          >
            <X size={17} weight="bold" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {loading ? (
            <div className="py-12 text-center text-[13px] text-[#64748B]">
              正在解析前端 HTML 入口文件...
            </div>
          ) : info && !info.supported ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-[13px] text-rose-700">
              {info.reason || '未找到可编辑的 HTML 入口文件'}
            </div>
          ) : (
            <>
              {/* Live Browser Tab Preview */}
              <div className="rounded-2xl border border-[#E4E7EC] bg-[#E8ECF2] p-3 pb-0 overflow-hidden">
                <div className="flex items-end gap-2">
                  {/* Window traffic dots */}
                  <div className="flex items-center gap-1.5 px-2 pb-3 shrink-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
                  </div>

                  {/* Active Browser Tab */}
                  <div className="bg-white rounded-t-xl px-3.5 py-2 flex items-center gap-2.5 min-w-[220px] max-w-[320px] shadow-xs border-t border-x border-[#D8DCE3]">
                    {previewIconUrl ? (
                      <img
                        src={previewIconUrl}
                        alt="Favicon preview"
                        className="w-4 h-4 rounded-[3px] shrink-0 object-contain"
                      />
                    ) : (
                      <Globe size={15} className="text-[#94A3B8] shrink-0" />
                    )}
                    <span className="text-[12.5px] font-medium text-[#111318] truncate flex-1">
                      {title || '未命名网页'}
                    </span>
                    <X size={11} className="text-[#94A3B8] shrink-0" />
                  </div>

                  {/* Inactive Mock Tab */}
                  <div className="hidden sm:flex items-center gap-1.5 px-3 py-2 text-[11.5px] text-[#868C98]">
                    <Globe size={13} />
                    <span>Portdeck</span>
                  </div>
                </div>

                {/* Mock URL Bar */}
                <div className="bg-white -mx-3 px-4 py-2 border-t border-[#E4E7EC] flex items-center justify-between gap-2 text-[11.5px] font-mono text-[#64748B]">
                  <span
                    className="truncate"
                    title={(info?.htmlFiles || [info?.htmlFile || 'index.html']).join(', ')}
                  >
                    同步写入：
                    {info?.htmlFiles && info.htmlFiles.length > 1
                      ? `${info.htmlFiles.length} 个入口 (${info.htmlFiles.slice(0, 3).join(', ')}${info.htmlFiles.length > 3 ? '...' : ''})`
                      : info?.htmlFile || 'index.html'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#1D4ED8] shrink-0">
                    <FileCode size={13} />
                    刷新即生效
                  </span>
                </div>
              </div>

              {/* Webpage Title Input */}
              <div>
                <label className="block text-[12px] font-medium text-[#374151] mb-1.5">
                  网页名称（浏览器标签页 <code className="font-mono">&lt;title&gt;</code>）
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：Curio — 智能书签画廊"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none text-[13.5px] text-[#111318]"
                />
              </div>

              {/* Icon Studio Tabs */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-[#111318]">
                    网页图标 (Favicon) 设计
                  </span>
                  <div className="flex items-center bg-[#F4F5F7] p-0.5 rounded-lg">
                    {[
                      { id: 'letter', label: '字母 / 汉字' },
                      { id: 'symbol', label: '矢量符号' },
                      { id: 'upload', label: '上传图片' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTab(t.id as any)}
                        className={`px-2.5 py-1 rounded-md text-[12px] font-medium transition-all cursor-pointer ${
                          tab === t.id
                            ? 'bg-white text-[#111318] shadow-xs'
                            : 'text-[#64748B] hover:text-[#111318]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tab Content */}
                {tab === 'upload' ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-2xl border-2 border-dashed border-[#CBD5E1] hover:border-[#1D4ED8] hover:bg-[#EFF4FF]/30 p-6 text-center transition-colors cursor-pointer"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/svg+xml,image/png,image/jpeg,image/webp,image/x-icon,.ico"
                      className="hidden"
                      onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
                    />
                    {uploadedDataUrl ? (
                      <div className="flex flex-col items-center gap-2">
                        <img
                          src={uploadedDataUrl}
                          alt="Uploaded icon"
                          className="w-14 h-14 rounded-xl object-contain border border-[#E4E7EC] bg-white p-1"
                        />
                        <span className="text-[12.5px] font-medium text-[#1D4ED8]">
                          点击更换其他图标文件
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-[#64748B]">
                        <UploadSimple size={24} className="text-[#1D4ED8]" />
                        <div className="text-[13px] font-medium text-[#111318]">
                          点击选择本地图片作为网页图标
                        </div>
                        <div className="text-[11.5px] text-[#868C98]">
                          支持 SVG / PNG / ICO / JPG / WebP（1MB 以内）
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-[#E4E7EC] bg-[#FAFBFD] p-4 space-y-4">
                    <div className="flex items-start gap-4">
                      {/* Large 64x64 Live Icon Preview */}
                      <div className="shrink-0 flex flex-col items-center gap-1.5">
                        <img
                          src={previewIconUrl}
                          alt="Icon preview"
                          className="w-16 h-16 shadow-md rounded-2xl"
                        />
                        <span className="text-[10.5px] font-mono text-[#868C98]">64×64 SVG</span>
                      </div>

                      <div className="flex-1 space-y-3 min-w-0">
                        {tab === 'letter' ? (
                          <div>
                            <label className="block text-[11.5px] font-medium text-[#525866] mb-1">
                              徽章文字（1~2 个字母或汉字）
                            </label>
                            <input
                              type="text"
                              maxLength={2}
                              value={badgeText}
                              onChange={(e) => setBadgeText(e.target.value)}
                              className="w-28 h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[14px] font-bold text-center"
                            />
                          </div>
                        ) : (
                          <div>
                            <label className="block text-[11.5px] font-medium text-[#525866] mb-1.5">
                              选择矢量符号
                            </label>
                            <div className="grid grid-cols-8 gap-1.5">
                              {SYMBOLS.map((s) => (
                                <button
                                  key={s.id}
                                  type="button"
                                  title={s.label}
                                  onClick={() => setSymbol(s.id)}
                                  className={`h-8 rounded-lg flex items-center justify-center border transition-all cursor-pointer ${
                                    symbol === s.id
                                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] shadow-xs'
                                      : 'bg-white text-[#475569] border-[#E4E7EC] hover:border-[#1D4ED8]/50'
                                  }`}
                                >
                                  <svg
                                    viewBox="0 0 64 64"
                                    className="w-4 h-4"
                                    dangerouslySetInnerHTML={{ __html: s.svgInner }}
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Colors & Shape */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="flex items-center gap-1.5">
                            {PALETTES.map((p, idx) => (
                              <button
                                key={p.name}
                                type="button"
                                title={p.name}
                                onClick={() => setPaletteIdx(idx)}
                                style={{
                                  background: `linear-gradient(135deg, ${p.bg}, ${p.bg2})`,
                                }}
                                className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                                  paletteIdx === idx
                                    ? 'ring-2 ring-offset-2 ring-[#111318] scale-110'
                                    : 'hover:scale-105'
                                }`}
                              >
                                {paletteIdx === idx && (
                                  <Check size={12} weight="bold" className="text-white" />
                                )}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center bg-white border border-[#E4E7EC] p-0.5 rounded-lg text-[11px]">
                            {[
                              { id: 'squircle', label: '圆角' },
                              { id: 'circle', label: '圆形' },
                              { id: 'sharp', label: '方角' },
                            ].map((sh) => (
                              <button
                                key={sh.id}
                                type="button"
                                onClick={() => setShape(sh.id as any)}
                                className={`px-2 py-0.5 rounded-md cursor-pointer ${
                                  shape === sh.id
                                    ? 'bg-[#111318] text-white font-medium'
                                    : 'text-[#64748B] hover:text-[#111318]'
                                }`}
                              >
                                {sh.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Write Options */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EEF0F4] text-[12px] text-[#475569]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncProjectName}
                    onChange={(e) => setSyncProjectName(e.target.checked)}
                    className="accent-[#1D4ED8]"
                  />
                  同步更新 Portdeck 卡片名称
                </label>

                <div className="flex items-center gap-2">
                  <span className="text-[#868C98]">写入方式：</span>
                  <select
                    value={embedMode}
                    onChange={(e) => setEmbedMode(e.target.value as any)}
                    className="h-7 px-2 rounded-lg border border-[#D8DCE3] bg-white text-[12px] text-[#111318]"
                  >
                    <option value="inline">内联直写 HTML（推荐 · 零缓存兼容聚合/反代）</option>
                    <option value="file">
                      独立文件 ({info?.isViteLike ? 'public/ + dist/favicon.svg' : './favicon.svg'})
                    </option>
                  </select>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#EEF0F4] bg-[#FAFBFD] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-[#D8DCE3] bg-white text-[13px] font-medium text-[#475569] hover:bg-[#F4F5F7] cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            disabled={saving || loading || (info !== null && !info.supported)}
            onClick={handleSave}
            className="h-9 px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-45 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Sparkle size={14} weight="fill" />
            {saving ? '写入中...' : '一键写入前端代码'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
