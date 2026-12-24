import { useState } from 'react';
import { GitBranch, Sparkle } from '@phosphor-icons/react';

interface GitInitCardProps {
  projectName: string;
  busy: boolean;
  onInit: (options: { createGitignore: boolean; initialCommit: boolean }) => void;
}

export function GitInitCard({ projectName, busy, onInit }: GitInitCardProps) {
  const [createGitignore, setCreateGitignore] = useState(true);
  const [initialCommit, setInitialCommit] = useState(true);

  return (
    <div className="rounded-2xl border border-[#E4E7EC] bg-[#FAFBFD] p-6 space-y-5">
      <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[11.5px] font-medium mb-2.5">
          <GitBranch size={13} weight="fill" />
          尚未初始化 Git 仓库
        </div>
        <h3 className="text-[16px] font-bold text-[#111318]">
          为「{projectName}」一键开启 Git 版本托管
        </h3>
        <p className="text-[13px] text-[#525866] mt-1 leading-relaxed">
          初始化后即可直接在 Portdeck 内查看代码改动 Diff、切换分支、一键提交并与远程仓库同步，再也不怕 Agent 改坏代码无法回滚。
        </p>
      </div>

      <div className="space-y-2.5 bg-white rounded-xl border border-[#E4E7EC] p-4">
        <label className="flex items-start gap-2.5 text-[13px] text-[#111318] cursor-pointer">
          <input
            type="checkbox"
            checked={createGitignore}
            onChange={(e) => setCreateGitignore(e.target.checked)}
            className="mt-0.5 accent-[#1D4ED8]"
          />
          <div>
            <div className="font-medium">自动生成通用 .gitignore</div>
            <div className="text-[11.5px] text-[#64748B]">
              自动忽略 node_modules、dist、.venv、__pycache__、.env 等大体积与敏感目录
            </div>
          </div>
        </label>

        <label className="flex items-start gap-2.5 text-[13px] text-[#111318] cursor-pointer">
          <input
            type="checkbox"
            checked={initialCommit}
            onChange={(e) => setInitialCommit(e.target.checked)}
            className="mt-0.5 accent-[#1D4ED8]"
          />
          <div>
            <div className="font-medium">立即创建初始提交 (chore: initial commit)</div>
            <div className="text-[11.5px] text-[#64748B]">
              把当前状态存为基准快照，方便之后随时对比改动
            </div>
          </div>
        </label>
      </div>

      <button
        disabled={busy}
        onClick={() => onInit({ createGitignore, initialCommit })}
        className="h-10 px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-semibold inline-flex items-center gap-2 shadow-xs cursor-pointer"
      >
        <Sparkle size={15} weight="fill" />
        {busy ? '初始化中...' : '一键初始化 Git 仓库'}
      </button>
    </div>
  );
}
