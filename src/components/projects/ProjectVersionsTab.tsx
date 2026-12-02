import { useEffect, useState } from 'react';
import { Plus, Trash } from '@phosphor-icons/react';
import { api, formatRelativeTime } from '../../api';
import type { Project, VersionLabel } from '../../types';

const VERSION_LABELS: { id: VersionLabel; label: string; style: string }[] = [
  { id: 'release', label: '正式版', style: 'bg-[#EFF4FF] text-[#1D4ED8] border-[#BFDBFE]' },
  { id: 'feat', label: '新功能', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { id: 'ui', label: '界面优化', style: 'bg-amber-50 text-amber-700 border-amber-200' },
  { id: 'fix', label: '缺陷修复', style: 'bg-rose-50 text-rose-700 border-rose-200' },
  { id: 'snapshot', label: '快照归档', style: 'bg-[#F4F5F7] text-[#475569] border-[#E4E7EC]' },
];

function suggestNextVersion(current: string): string {
  const parts = current.replace(/^v/i, '').split('.').map((n) => Number(n));
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    return `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
  }
  return '1.0.1';
}

interface ProjectVersionsTabProps {
  project: Project;
  onProjectUpdated: (project: Project) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function ProjectVersionsTab({
  project,
  onProjectUpdated,
  onNotify,
}: ProjectVersionsTabProps) {
  const [newVersion, setNewVersion] = useState(() => suggestNextVersion(project.version));
  const [newLabel, setNewLabel] = useState<VersionLabel>('feat');
  const [newNotes, setNewNotes] = useState('');
  const [savingVersion, setSavingVersion] = useState(false);

  useEffect(() => {
    setNewVersion(suggestNextVersion(project.version));
  }, [project.version, project.id]);

  async function handleAddVersion(e: React.FormEvent) {
    e.preventDefault();
    if (!newVersion.trim() || !newNotes.trim()) {
      onNotify('请填写版本号和变更说明', 'error');
      return;
    }
    setSavingVersion(true);
    try {
      const updated = await api.addVersion(project.id, {
        version: newVersion.trim().replace(/^v/i, ''),
        label: newLabel,
        notes: newNotes.trim(),
        setAsCurrent: true,
      });
      onProjectUpdated(updated);
      setNewNotes('');
      onNotify(`已记录版本 v${updated.version}`, 'success');
    } catch (err: any) {
      onNotify(err.message || '保存版本失败', 'error');
    } finally {
      setSavingVersion(false);
    }
  }

  async function handleDeleteVersion(versionId: string) {
    try {
      const updated = await api.deleteVersion(project.id, versionId);
      onProjectUpdated(updated);
      onNotify('已删除该条版本记录', 'info');
    } catch (err: any) {
      onNotify(err.message || '删除版本失败', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAddVersion}
        className="rounded-2xl border border-[#E4E7EC] bg-[#FAFBFD] p-4 space-y-3"
      >
        <div className="text-[13.5px] font-semibold text-[#111318]">记录新版本里程碑</div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11.5px] font-medium text-[#525866] mb-1">版本号</label>
            <input
              type="text"
              value={newVersion}
              onChange={(e) => setNewVersion(e.target.value)}
              placeholder="例如 1.1.0"
              className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px] font-mono"
            />
          </div>
          <div>
            <label className="block text-[11.5px] font-medium text-[#525866] mb-1">变更类型</label>
            <select
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value as VersionLabel)}
              className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px]"
            >
              {VERSION_LABELS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="block text-[11.5px] font-medium text-[#525866] mb-1">版本更新说明</label>
          <textarea
            rows={2}
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            placeholder="记录本次 Agent 迭代改了什么，例如：重构仪表盘布局、修复接口跨域..."
            className="w-full px-3 py-2 rounded-xl bg-white border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px] resize-none"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingVersion}
            className="h-9 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={14} weight="bold" />
            {savingVersion ? '保存中...' : '记录版本'}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        <div className="text-[13px] font-semibold text-[#111318]">
          历史版本时间线 ({project.versions?.length || 0})
        </div>
        <div className="relative pl-5 space-y-4 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[#E4E7EC]">
          {(project.versions || []).map((v, idx) => {
            const meta = VERSION_LABELS.find((l) => l.id === v.label) || VERSION_LABELS[0];
            return (
              <div key={v.id} className="relative">
                <span
                  className={`absolute -left-5 top-1.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                    idx === 0 ? 'bg-[#1D4ED8] ring-4 ring-[#EFF4FF]' : 'bg-[#CBD5E1]'
                  }`}
                />
                <div className="rounded-xl border border-[#E4E7EC] bg-white p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[13.5px] text-[#111318]">
                        v{v.version}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full border text-[10.5px] font-medium ${meta.style}`}>
                        {meta.label}
                      </span>
                      {v.gitCommit && (
                        <span className="font-mono text-[11px] text-[#868C98]">#{v.gitCommit}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[#868C98]">{formatRelativeTime(v.createdAt)}</span>
                      {(project.versions?.length || 0) > 1 && (
                        <button
                          onClick={() => handleDeleteVersion(v.id)}
                          className="text-[#94A3B8] hover:text-rose-600 cursor-pointer"
                          title="删除记录"
                        >
                          <Trash size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-[13px] text-[#4B5563] leading-relaxed whitespace-pre-wrap">{v.notes}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
