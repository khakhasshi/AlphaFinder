import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Database,
  Code2,
  BarChart3,
  ShieldAlert,
  History,
  Zap,
  FilePlus2,
  FolderOpen,
  Save,
  FileOutput,
  FolderCog,
} from 'lucide-react';
import type { NavSection } from '../../contracts/api';
import { DSL_PRESETS } from '../../config/presets';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (section: NavSection) => void;
  onSelectPreset: (presetId: string) => void;
  onNewProject: () => void;
  onOpenProject: () => void;
  onSaveProject: () => void;
  onSaveAsProject: () => void;
  onOpenProjectProperties: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  onSelectPreset,
  onNewProject,
  onOpenProject,
  onSaveProject,
  onSaveAsProject,
  onOpenProjectProperties,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const items = useMemo(() => {
    const fileItems = [
      { id: 'file-new', group: '工程文件', label: '新建工程 (.afproj.json)...', sub: '从机构模板或空白工程新建独立研究文件', icon: FilePlus2, action: onNewProject },
      { id: 'file-open', group: '工程文件', label: '打开工程文件 (.afproj.json)...', sub: '从本地磁盘读取已有 AlphaFinder 工程', icon: FolderOpen, action: onOpenProject },
      { id: 'file-save', group: '工程文件', label: '保存当前工程 (⌘S)', sub: '保存全部股票池、DSL、风控参数与实验账本', icon: Save, action: onSaveProject },
      { id: 'file-saveas', group: '工程文件', label: '工程另存为 (⇧⌘S)...', sub: '重命名并导出新的 .afproj.json 磁盘文件', icon: FileOutput, action: onSaveAsProject },
      { id: 'file-props', group: '工程文件', label: '查看工程属性与 JSON 文件结构', sub: '检查 schemaVersion、校验和与 CLI 执行命令', icon: FolderCog, action: onOpenProjectProperties },
    ];

    const navItems = [
      { id: 'nav-catalog', group: '工作区', label: '01 · 数据资产与股票池', sub: 'US_Equity 只读数据契约 · 25 张表 · 静态快照防火墙', icon: Database, action: () => onNavigate('catalog') },
      { id: 'nav-dsl', group: '工作区', label: '02 · DSL 因子工作台', sub: '安全强类型编译器 · DAG 执行图 · 前缀与重锚定双审计', icon: Code2, action: () => onNavigate('dsl') },
      { id: 'nav-research', group: '工作区', label: '03 · 单因子诊断报告', sub: 'IC / Rank IC / NW-t / 十分组 / 衰减 / DSR 防过拟合', icon: BarChart3, action: () => onNavigate('research') },
      { id: 'nav-trading', group: '工作区', label: '04 · 交易系统回测实验室', sub: '多空中性 & 纯多头 · 资金管理 · 账户风控 · 消融归因', icon: ShieldAlert, action: () => onNavigate('trading') },
      { id: 'nav-ledger', group: '工作区', label: '05 · 实验账本与复现对比', sub: '不可变哈希账本 · 试错计数 · 并排对比与契约导出', icon: History, action: () => onNavigate('ledger') },
    ];

    const presetItems = DSL_PRESETS.map((p) => ({
      id: `preset-${p.id}`,
      group: p.isLeakDemo ? '防泄漏演练' : '因子模板',
      label: p.name,
      sub: `${p.role} · ${p.description}`,
      icon: Zap,
      action: () => {
        onSelectPreset(p.id);
        onNavigate('dsl');
      },
    }));

    const all = [...fileItems, ...navItems, ...presetItems];
    if (!query.trim()) return all;
    const q = query.toLowerCase();
    return all.filter(
      (i) => i.label.toLowerCase().includes(q) || i.sub.toLowerCase().includes(q)
    );
  }, [
    query,
    onNavigate,
    onSelectPreset,
    onNewProject,
    onOpenProject,
    onSaveProject,
    onSaveAsProject,
    onOpenProjectProperties,
  ]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-start justify-center pt-[12vh]"
      onClick={onClose}
    >
      <div
        className="w-[620px] max-w-[92vw] bg-white border border-[#E5E8EF] rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#EEF0F5]">
          <Search className="w-4 h-4 text-[#1664FF] shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="新建/打开/保存工程、跳转模块或测试防泄漏拦截..."
            className="w-full bg-transparent text-[13px] text-[#1D2129] placeholder-[#86909C] outline-none"
          />
          <span className="text-[11px] font-mono text-[#86909C] px-1.5 py-0.5 bg-[#F7F8FA] border border-[#E5E8EF] rounded">
            ESC
          </span>
        </div>
        <div className="max-h-[420px] overflow-y-auto divide-y divide-[#F2F4F8]">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => {
                  item.action();
                  onClose();
                }}
                className="w-full text-left px-4 py-2.5 hover:bg-[#F5F8FF] flex items-center gap-3 transition-colors"
              >
                <Icon className="w-4 h-4 text-[#6B7785] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium text-[#1D2129] truncate">
                    {item.label}
                  </div>
                  <div className="text-[11px] text-[#86909C] truncate">{item.sub}</div>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#F2F3F5] text-[#6B7785] shrink-0">
                  {item.group}
                </span>
              </button>
            );
          })}
          {items.length === 0 && (
            <div className="px-4 py-10 text-center text-[#86909C] text-[13px]">无匹配项</div>
          )}
        </div>
      </div>
    </div>
  );
}
