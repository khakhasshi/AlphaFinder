import { useEffect, useState } from 'react';
import {
  FilePlus2,
  Save,
  FolderCog,
  X,
  AlertTriangle,
  Copy,
  Check,
  Download,
  FileCode2,
} from 'lucide-react';
import type { AlphaFinderProjectFile } from '../../project/projectStore';
import {
  PROJECT_TEMPLATES,
  sanitizeFileName,
} from '../../project/projectStore';
import { StatusBadge } from '../common/StatusBadge';

// ---------------------------------------------------------------------------
// 1. New Project Modal
// ---------------------------------------------------------------------------

interface NewProjectModalProps {
  open: boolean;
  isDirty: boolean;
  currentProjectName: string;
  onClose: () => void;
  onCreate: (project: AlphaFinderProjectFile) => void;
}

export function NewProjectModal({
  open,
  isDirty,
  currentProjectName,
  onClose,
  onCreate,
}: NewProjectModalProps) {
  const [templateId, setTemplateId] = useState(PROJECT_TEMPLATES[0].id);
  const [name, setName] = useState('US_Equity_Alpha_Strategy_01');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (open) {
      setTemplateId(PROJECT_TEMPLATES[0].id);
      setName('US_Equity_Alpha_Strategy_01');
      setDescription('');
    }
  }, [open]);

  if (!open) return null;

  const selectedTemplate =
    PROJECT_TEMPLATES.find((t) => t.id === templateId) ?? PROJECT_TEMPLATES[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const project = selectedTemplate.create(name, description);
    onCreate(project);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-[660px] max-w-full bg-white rounded-xl border border-[#E5E8EF] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#EEF0F5] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1664FF] flex items-center justify-center">
              <FilePlus2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-[#1D2129]">新建量化研究工程</h2>
              <p className="text-[11.5px] text-[#86909C]">
                创建独立的 <code className="text-[#4E5969]">.afproj.json</code> 工程文件，完整封装股票池、DSL、风控与实验账本
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[#F2F3F5] text-[#6B7785]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {isDirty && (
            <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[12px] text-amber-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                当前工程 <strong>{currentProjectName}</strong> 有未保存修改；创建新工程前建议先保存，或稍后可在「最近工程」切换回旧工程。
              </span>
            </div>
          )}

          {/* Template Picker */}
          <div className="space-y-2">
            <label className="text-[12px] font-semibold text-[#1D2129]">选择工程起点模板</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PROJECT_TEMPLATES.map((tpl) => {
                const active = tpl.id === templateId;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setTemplateId(tpl.id);
                      if (tpl.id === 'long_only_index_enhance') {
                        setName('US_Equity_LongOnly_SP500_Top60');
                      } else if (tpl.id === 'short_interest_flow') {
                        setName('US_Equity_ShortInterest_Reversal');
                      } else if (tpl.id === 'blank_project') {
                        setName('Untitled_Alpha_Project');
                      } else {
                        setName('US_Equity_LongShort_Momentum');
                      }
                    }}
                    className={`text-left p-3 rounded-lg border transition-all ${
                      active
                        ? 'border-[#1664FF] bg-[#F2F7FF] ring-2 ring-[#1664FF]/15'
                        : 'border-[#E5E8EF] bg-white hover:border-[#C2CEDE]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#1D2129]">{tpl.name}</span>
                      <StatusBadge tone={tpl.direction === 'LONG_SHORT' ? 'cyan' : 'emerald'}>
                        {tpl.badge}
                      </StatusBadge>
                    </div>
                    <p className="text-[11.5px] text-[#6B7785] mt-1 leading-snug">{tpl.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Project Name & Description */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1.5">
              <span className="text-[12px] font-medium text-[#4E5969]">工程名称 *</span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：US_Momentum_LS_v1"
                className="w-full px-3 py-2 enterprise-input text-[12.5px]"
              />
              <div className="text-[11px] font-mono text-[#86909C]">
                目标文件名：{sanitizeFileName(name)}
              </div>
            </label>
            <label className="space-y-1.5">
              <span className="text-[12px] font-medium text-[#4E5969]">工程备注（可选）</span>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="研究假设、目标市场或风控约束说明"
                className="w-full px-3 py-2 enterprise-input text-[12.5px]"
              />
            </label>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#EEF0F5] bg-[#FAFBFD] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-white hover:bg-[#F2F3F5] border border-[#D9DFE8] text-[12.5px] font-medium text-[#4E5969]"
          >
            取消
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-lg bg-[#1664FF] hover:bg-[#0E4FE0] text-white text-[12.5px] font-medium shadow-xs"
          >
            创建并打开工程
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Save As Modal
// ---------------------------------------------------------------------------

interface SaveAsModalProps {
  open: boolean;
  project: AlphaFinderProjectFile;
  onClose: () => void;
  onConfirmSaveAs: (opts: { name: string; fileName: string; description: string; tags: string[] }) => Promise<void>;
}

export function SaveAsModal({
  open,
  project,
  onClose,
  onConfirmSaveAs,
}: SaveAsModalProps) {
  const [name, setName] = useState(project.meta.name);
  const [description, setDescription] = useState(project.meta.description);
  const [tagsInput, setTagsInput] = useState(project.meta.tags.join(', '));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(project.meta.name);
      setDescription(project.meta.description);
      setTagsInput(project.meta.tags.join(', '));
    }
  }, [open, project]);

  if (!open) return null;

  const computedFileName = sanitizeFileName(name);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const tags = tagsInput
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean);
      await onConfirmSaveAs({
        name: name.trim() || project.meta.name,
        fileName: computedFileName,
        description: description.trim(),
        tags,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-[540px] max-w-full bg-white rounded-xl border border-[#E5E8EF] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#EEF0F5] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1664FF] flex items-center justify-center">
              <Save className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-[#1D2129]">工程另存为</h2>
              <p className="text-[11.5px] text-[#86909C]">
                导出独立的 <code className="text-[#4E5969]">.afproj.json</code> 工程文件至本地磁盘
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[#F2F3F5] text-[#6B7785]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-[12px]">
          <label className="block space-y-1.5">
            <span className="font-medium text-[#4E5969]">工程名称 *</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 enterprise-input text-[12.5px]"
            />
            <div className="text-[11px] font-mono text-[#86909C]">
              导出文件：{computedFileName}
            </div>
          </label>

          <label className="block space-y-1.5">
            <span className="font-medium text-[#4E5969]">工程说明</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 enterprise-input text-[12.5px] resize-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="font-medium text-[#4E5969]">标签（逗号分隔）</span>
            <input
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="例如：多空中性, 动量, SP500"
              className="w-full px-3 py-2 enterprise-input text-[12.5px]"
            />
          </label>
        </div>

        <div className="px-5 py-3.5 border-t border-[#EEF0F5] bg-[#FAFBFD] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-white hover:bg-[#F2F3F5] border border-[#D9DFE8] text-[12.5px] font-medium text-[#4E5969]"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#1664FF] hover:bg-[#0E4FE0] disabled:opacity-50 text-white text-[12.5px] font-medium shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{saving ? '保存中...' : '保存为 .afproj.json'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Project Properties & File Structure Inspector Modal
// ---------------------------------------------------------------------------

interface ProjectPropertiesModalProps {
  open: boolean;
  project: AlphaFinderProjectFile;
  hasDiskHandle: boolean;
  onClose: () => void;
  onUpdateMeta: (patch: Partial<AlphaFinderProjectFile['meta']>) => void;
  onTriggerSaveAs: () => void;
}

export function ProjectPropertiesModal({
  open,
  project,
  hasDiskHandle,
  onClose,
  onUpdateMeta,
  onTriggerSaveAs,
}: ProjectPropertiesModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const jsonStr = JSON.stringify(project, null, 2);

  const handleCopy = () => {
    navigator.clipboard?.writeText(jsonStr);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[740px] max-w-full bg-white rounded-xl border border-[#E5E8EF] shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
      >
        <div className="px-5 py-4 border-b border-[#EEF0F5] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1664FF] flex items-center justify-center">
              <FolderCog className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-semibold text-[#1D2129]">工程文件属性与结构</h2>
                <StatusBadge tone="cyan">{project.schemaVersion}</StatusBadge>
              </div>
              <p className="text-[11.5px] font-mono text-[#86909C]">
                {project.meta.fileName} · Checksum {project.checksum}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[#F2F3F5] text-[#6B7785]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Editable Meta */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
            <label className="space-y-1">
              <span className="font-medium text-[#4E5969]">工程名称</span>
              <input
                value={project.meta.name}
                onChange={(e) =>
                  onUpdateMeta({
                    name: e.target.value,
                    fileName: sanitizeFileName(e.target.value),
                  })
                }
                className="w-full px-3 py-1.5 enterprise-input"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-[#4E5969]">磁盘绑定状态</span>
              <div className="px-3 py-1.5 rounded-md bg-[#F7F9FC] border border-[#E5E8EF] text-[#4E5969] flex items-center justify-between">
                <span>{hasDiskHandle ? '已直连本地磁盘文件（支持原地保存）' : '工作区缓存（点击另存为落盘）'}</span>
                <StatusBadge tone={hasDiskHandle ? 'emerald' : 'amber'}>
                  {hasDiskHandle ? '已绑定磁盘' : '未落盘'}
                </StatusBadge>
              </div>
            </label>
            <label className="sm:col-span-2 space-y-1">
              <span className="font-medium text-[#4E5969]">工程说明</span>
              <input
                value={project.meta.description}
                onChange={(e) => onUpdateMeta({ description: e.target.value })}
                className="w-full px-3 py-1.5 enterprise-input"
              />
            </label>
          </div>

          {/* Packaged Project Contents Overview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
            <div className="p-3 rounded-lg bg-[#FAFBFD] border border-[#E5E8EF]">
              <div className="text-[11px] text-[#86909C]">绑定数据源水位</div>
              <div className="font-mono font-semibold text-[#1D2129] mt-1">
                {project.dataSourceBinding.pinnedWatermark}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#FAFBFD] border border-[#E5E8EF]">
              <div className="text-[11px] text-[#86909C]">PIT 股票池</div>
              <div className="font-medium text-[#1664FF] mt-1">
                {project.universe.indices.join(' + ')}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#FAFBFD] border border-[#E5E8EF]">
              <div className="text-[11px] text-[#86909C]">内嵌 DSL 模块</div>
              <div className="font-mono font-semibold text-[#1D2129] mt-1">4 Roles + Account DSL</div>
            </div>
            <div className="p-3 rounded-lg bg-[#FAFBFD] border border-[#E5E8EF]">
              <div className="text-[11px] text-[#86909C]">工程内实验账本</div>
              <div className="font-mono font-semibold text-[#009A29] mt-1">
                {project.experiments.length} 条记录
              </div>
            </div>
          </div>

          {/* Live Raw .afproj.json Viewer */}
          <div className="border border-[#E5E8EF] rounded-lg overflow-hidden">
            <div className="px-3.5 py-2 bg-[#F7F8FA] border-b border-[#E5E8EF] flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[12px] font-medium text-[#4E5969]">
                <FileCode2 className="w-3.5 h-3.5 text-[#1664FF]" />
                <span>工程文件实时内容预览 ({project.meta.fileName})</span>
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-[#D9DFE8] text-[11px] text-[#4E5969] hover:bg-[#F2F3F5]"
              >
                {copied ? <Check className="w-3 h-3 text-[#00B42A]" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? '已复制' : '复制 JSON'}</span>
              </button>
            </div>
            <pre className="p-3.5 m-0 text-[11px] font-mono text-[#334155] bg-[#FAFBFD] overflow-auto max-h-[240px] leading-relaxed">
              {jsonStr}
            </pre>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#EEF0F5] bg-[#FAFBFD] flex items-center justify-between gap-4 shrink-0">
          <span className="text-[11px] text-[#86909C] truncate min-w-0">
            CLI 复跑：<code className="text-[#4E5969]">uv run alphafinder run {project.meta.fileName}</code>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onTriggerSaveAs();
              }}
              className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-[#F2F3F5] border border-[#D9DFE8] text-[12px] font-medium text-[#1D2129] whitespace-nowrap"
            >
              另存为磁盘文件...
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-[#1664FF] hover:bg-[#0E4FE0] text-white text-[12px] font-medium whitespace-nowrap"
            >
              完成
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
