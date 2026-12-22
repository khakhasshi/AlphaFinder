import { useEffect, useRef, useState } from 'react';
import {
  Database,
  Code2,
  BarChart3,
  ShieldAlert,
  History,
  Lock,
  ShieldCheck,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Layers,
  ChevronDown,
  FilePlus2,
  FolderOpen,
  Save,
  FileOutput,
  FolderCog,
  FileCode2,
  Clock,
  Check,
  Trash2,
  HardDrive,
} from 'lucide-react';
import type {
  DataSourceWatermark,
  DirectionMode,
  NavSection,
  UniverseConfig,
} from '../../contracts/api';
import type { DiskProjectSummary } from '../../api/client';
import type { AlphaFinderProjectFile, RecentProjectSummary } from '../../project/projectStore';

interface AppShellProps {
  active: NavSection;
  onSelect: (s: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  universe: UniverseConfig;
  direction: DirectionMode;
  onToggleDirection: (d: DirectionMode) => void;
  dslCompileOk: boolean;
  onOpenCommand: () => void;
  // Live Backend Status
  backendOnline: boolean;
  watermark: DataSourceWatermark | null;
  // Engineering Project File Props
  project: AlphaFinderProjectFile;
  isDirty: boolean;
  hasDiskHandle: boolean;
  recentProjects: RecentProjectSummary[];
  diskProjects: DiskProjectSummary[];
  onNewProject: () => void;
  onOpenProject: () => void;
  onOpenDiskProject: (fileName: string) => void;
  onSaveProject: () => void;
  onSaveAsProject: () => void;
  onOpenProjectProperties: () => void;
  onSwitchRecentProject: (projectId: string) => void;
  onRemoveRecentProject: (projectId: string) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  step: string;
  title: string;
  subtitle: string;
  icon: typeof Database;
}> = [
  {
    id: 'catalog',
    step: '01',
    title: '数据资产与股票池',
    subtitle: 'US_Equity 只读契约 · PIT 掩码',
    icon: Database,
  },
  {
    id: 'dsl',
    step: '02',
    title: 'DSL 因子工作台',
    subtitle: '防泄漏编译 · DAG · 双重审计',
    icon: Code2,
  },
  {
    id: 'research',
    step: '03',
    title: '单因子诊断报告',
    subtitle: 'IC · 十分组 · 衰减 · DSR',
    icon: BarChart3,
  },
  {
    id: 'trading',
    step: '04',
    title: '交易系统回测实验室',
    subtitle: '资金管理 · 账户风控 · 消融归因',
    icon: ShieldAlert,
  },
  {
    id: 'ledger',
    step: '05',
    title: '实验账本与复现对比',
    subtitle: '不可变哈希 · 试错计数 · 契约',
    icon: History,
  },
];

export function AppShell({
  active,
  onSelect,
  collapsed,
  onToggleCollapse,
  universe,
  direction,
  onToggleDirection,
  dslCompileOk,
  onOpenCommand,
  backendOnline,
  watermark,
  project,
  isDirty,
  hasDiskHandle,
  recentProjects,
  diskProjects,
  onNewProject,
  onOpenProject,
  onOpenDiskProject,
  onSaveProject,
  onSaveAsProject,
  onOpenProjectProperties,
  onSwitchRecentProject,
  onRemoveRecentProject,
  children,
}: AppShellProps) {
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setFileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const runMenuAction = (fn: () => void) => {
    setFileMenuOpen(false);
    fn();
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F5F7FA] text-[#1D2129]">
      {/* Big-Tech Enterprise Top Bar */}
      <header className="h-[52px] shrink-0 border-b border-[#E5E8EF] bg-white px-4 flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Brand Logo */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#1664FF] to-[#0E42D2] flex items-center justify-center shadow-xs">
              <Layers className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-[15px] tracking-tight text-[#1D2129]">
              AlphaFinder
            </span>
          </div>

          <div className="h-4 w-[1px] bg-[#E5E8EF] shrink-0" />

          {/* Engineering Software File Menu */}
          <div className="relative shrink-0" ref={menuRef}>
            <button
              onClick={() => setFileMenuOpen((o) => !o)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[12.5px] font-medium border transition-colors ${
                fileMenuOpen
                  ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1664FF]'
                  : 'bg-white hover:bg-[#F7F8FA] border-transparent hover:border-[#E5E8EF] text-[#1D2129]'
              }`}
            >
              <span>文件</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#6B7785]" />
            </button>

            {fileMenuOpen && (
              <div className="absolute left-0 top-[calc(100%+6px)] w-[310px] bg-white border border-[#E5E8EF] rounded-xl shadow-xl py-1.5 z-50">
                <div className="px-3 py-1 text-[10.5px] font-medium text-[#86909C]">
                  工程文件管理 (*.afproj.json)
                </div>

                <button
                  onClick={() => runMenuAction(onNewProject)}
                  className="w-full px-3 py-2 hover:bg-[#F5F8FF] flex items-center justify-between text-[12.5px] text-[#1D2129]"
                >
                  <span className="flex items-center gap-2.5">
                    <FilePlus2 className="w-4 h-4 text-[#1664FF]" />
                    <span>新建工程...</span>
                  </span>
                  <kbd className="text-[11px] font-mono text-[#86909C]">⌥N</kbd>
                </button>

                <button
                  onClick={() => runMenuAction(onOpenProject)}
                  className="w-full px-3 py-2 hover:bg-[#F5F8FF] flex items-center justify-between text-[12.5px] text-[#1D2129]"
                >
                  <span className="flex items-center gap-2.5">
                    <FolderOpen className="w-4 h-4 text-[#1664FF]" />
                    <span>从本机导入工程文件...</span>
                  </span>
                  <kbd className="text-[11px] font-mono text-[#86909C]">⌥O</kbd>
                </button>

                <div className="my-1.5 border-t border-[#EEF0F5]" />

                <button
                  onClick={() => runMenuAction(onSaveProject)}
                  className="w-full px-3 py-2 hover:bg-[#F5F8FF] flex items-center justify-between text-[12.5px] text-[#1D2129]"
                >
                  <span className="flex items-center gap-2.5">
                    <Save className="w-4 h-4 text-[#009A29]" />
                    <span>保存工程{backendOnline ? '（同步写入 projects/）' : ''}</span>
                  </span>
                  <kbd className="text-[11px] font-mono text-[#86909C]">⌘S</kbd>
                </button>

                <button
                  onClick={() => runMenuAction(onSaveAsProject)}
                  className="w-full px-3 py-2 hover:bg-[#F5F8FF] flex items-center justify-between text-[12.5px] text-[#1D2129]"
                >
                  <span className="flex items-center gap-2.5">
                    <FileOutput className="w-4 h-4 text-[#4E5969]" />
                    <span>另存为 .afproj.json...</span>
                  </span>
                  <kbd className="text-[11px] font-mono text-[#86909C]">⇧⌘S</kbd>
                </button>

                <button
                  onClick={() => runMenuAction(onOpenProjectProperties)}
                  className="w-full px-3 py-2 hover:bg-[#F5F8FF] flex items-center justify-between text-[12.5px] text-[#1D2129]"
                >
                  <span className="flex items-center gap-2.5">
                    <FolderCog className="w-4 h-4 text-[#4E5969]" />
                    <span>工程属性与文件结构...</span>
                  </span>
                </button>

                {/* Real Workspace Disk Projects (AlphaFinder/projects/*.afproj.json) */}
                {diskProjects.length > 0 && (
                  <>
                    <div className="my-1.5 border-t border-[#EEF0F5]" />
                    <div className="px-3 py-1 flex items-center gap-1.5 text-[10.5px] font-medium text-[#86909C]">
                      <HardDrive className="w-3 h-3" />
                      <span>工作区磁盘工程 (projects/)</span>
                    </div>
                    <div className="max-h-[140px] overflow-y-auto">
                      {diskProjects.map((dp) => {
                        const isCur = dp.fileName === project.meta.fileName;
                        return (
                          <button
                            key={dp.fileName}
                            onClick={() => runMenuAction(() => onOpenDiskProject(dp.fileName))}
                            className={`w-full px-3 py-1.5 text-left text-[12px] ${
                              isCur ? 'bg-[#EFF6FF]' : 'hover:bg-[#F7F8FA]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`truncate font-medium ${
                                  isCur ? 'text-[#1664FF]' : 'text-[#1D2129]'
                                }`}
                              >
                                {dp.fileName}
                              </span>
                              {isCur && <Check className="w-3 h-3 text-[#1664FF] shrink-0" />}
                            </div>
                            <div className="text-[10.5px] text-[#86909C] truncate">
                              {dp.direction === 'LONG_SHORT' ? '多空中性' : '纯多头'} · {dp.universeLabel}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* Recent Workspace Cache */}
                {recentProjects.length > 0 && (
                  <>
                    <div className="my-1.5 border-t border-[#EEF0F5]" />
                    <div className="px-3 py-1 flex items-center gap-1.5 text-[10.5px] font-medium text-[#86909C]">
                      <Clock className="w-3 h-3" />
                      <span>最近打开 ({recentProjects.length})</span>
                    </div>
                    <div className="max-h-[140px] overflow-y-auto">
                      {recentProjects.map((rp) => {
                        const isCur = rp.projectId === project.projectId;
                        return (
                          <div
                            key={rp.projectId}
                            className={`px-3 py-1.5 flex items-center justify-between gap-2 text-[12px] ${
                              isCur ? 'bg-[#EFF6FF]' : 'hover:bg-[#F7F8FA]'
                            }`}
                          >
                            <button
                              onClick={() => runMenuAction(() => onSwitchRecentProject(rp.projectId))}
                              className="flex-1 min-w-0 text-left"
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`truncate font-medium ${
                                    isCur ? 'text-[#1664FF]' : 'text-[#1D2129]'
                                  }`}
                                >
                                  {rp.name}
                                </span>
                                {isCur && <Check className="w-3 h-3 text-[#1664FF] shrink-0" />}
                              </div>
                              <div className="text-[10.5px] text-[#86909C] truncate">
                                {rp.direction === 'LONG_SHORT' ? '多空中性' : '纯多头'} · {rp.universeLabel} · {rp.experimentCount} 次实验
                              </div>
                            </button>
                            {!isCur && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemoveRecentProject(rp.projectId);
                                }}
                                title="移除"
                                className="p-1 rounded hover:bg-rose-50 text-[#A0AAB8] hover:text-rose-600 shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Active Project File Document Pill */}
          <button
            onClick={onOpenProjectProperties}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#F7F9FC] hover:bg-[#EDF2FA] border border-[#E5E8EF] text-[12px] transition-colors min-w-0 max-w-[290px] xl:max-w-[360px]"
            title="点击查看工程文件属性与实时 .afproj.json 结构"
          >
            <FileCode2 className="w-3.5 h-3.5 text-[#1664FF] shrink-0" />
            <span className="font-mono text-[12px] font-medium text-[#1D2129] truncate">
              {project.meta.fileName}
            </span>
            {isDirty ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-medium shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                未保存
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-medium shrink-0">
                已保存
              </span>
            )}
          </button>

          {/* Direct Save Action Button */}
          <button
            onClick={onSaveProject}
            title="保存工程 (⌘S)"
            className={`hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[12px] font-medium border transition-colors shrink-0 ${
              isDirty
                ? 'bg-[#1664FF] hover:bg-[#0E4FE0] border-[#1664FF] text-white shadow-xs'
                : 'bg-white hover:bg-[#F7F8FA] border-[#E5E8EF] text-[#4E5969]'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>保存</span>
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Live Read-Only DB Watermark */}
          <button
            onClick={() => onSelect('catalog')}
            className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#F7F9FC] hover:bg-[#EDF2FA] border border-[#E5E8EF] text-[12px] text-[#4E5969]"
            title="US_Equity 只读数据状态"
          >
            <Lock className={`w-3.5 h-3.5 ${backendOnline ? 'text-[#009A29]' : 'text-rose-500'}`} />
            <span>US_Equity</span>
            <span className="font-mono text-[11px] text-[#86909C]">
              {watermark ? (watermark.qaStatus === 'SYNTHETIC' ? '合成数据 · ' : '') + watermark.dateEnd : backendOnline ? '加载中...' : '离线'}
            </span>
          </button>

          {/* Direction Segmented Control */}
          <div className="flex items-center rounded-md bg-[#F2F3F5] p-0.5 text-[12px] font-medium">
            <button
              onClick={() => onToggleDirection('LONG_SHORT')}
              className={`px-2.5 py-1 rounded-[5px] transition-all ${
                direction === 'LONG_SHORT'
                  ? 'bg-white text-[#1664FF] shadow-xs'
                  : 'text-[#4E5969] hover:text-[#1D2129]'
              }`}
            >
              多空中性
            </button>
            <button
              onClick={() => onToggleDirection('LONG_ONLY')}
              className={`px-2.5 py-1 rounded-[5px] transition-all ${
                direction === 'LONG_ONLY'
                  ? 'bg-white text-[#009A29] shadow-xs'
                  : 'text-[#4E5969] hover:text-[#1D2129]'
              }`}
            >
              纯多头
            </button>
          </div>

          {/* Anti-Leakage Gate Status */}
          <button
            onClick={() => onSelect('dsl')}
            className={`hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[12px] font-medium transition-colors ${
              dslCompileOk
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100/70'
                : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100/70'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{dslCompileOk ? '防泄漏通过' : '拦截风险'}</span>
          </button>

          {/* Search */}
          <button
            onClick={onOpenCommand}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#F7F8FA] hover:bg-[#EEF1F6] border border-[#E5E8EF] text-[12px] text-[#6B7785]"
          >
            <Search className="w-3.5 h-3.5" />
            <kbd className="text-[11px] font-mono text-[#86909C] px-1 bg-white border border-[#E5E8EF] rounded">
              ⌘K
            </kbd>
          </button>
        </div>
      </header>

      {/* Workspace Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <aside
          className={`shrink-0 border-r border-[#E5E8EF] bg-white flex flex-col justify-between transition-all duration-150 ${
            collapsed ? 'w-[64px]' : 'w-[236px]'
          }`}
        >
          <div className="p-2.5 space-y-3 overflow-y-auto">
            {!collapsed && (
              <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF] space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10.5px] font-medium text-[#86909C]">当前工程</span>
                  <span className="text-[10px] font-mono text-[#1664FF]">
                    {universe.indices.join('+')}
                  </span>
                </div>
                <div
                  className="text-[12.5px] font-semibold text-[#1D2129] truncate"
                  title={project.meta.name}
                >
                  {project.meta.name}
                </div>
                <div className="grid grid-cols-3 gap-1 pt-0.5">
                  <button
                    onClick={onNewProject}
                    className="py-1 rounded bg-white hover:bg-[#EFF6FF] border border-[#E5E8EF] text-[11px] text-[#4E5969] hover:text-[#1664FF] font-medium"
                  >
                    新建
                  </button>
                  <button
                    onClick={onOpenProject}
                    className="py-1 rounded bg-white hover:bg-[#EFF6FF] border border-[#E5E8EF] text-[11px] text-[#4E5969] hover:text-[#1664FF] font-medium"
                  >
                    打开
                  </button>
                  <button
                    onClick={onSaveAsProject}
                    className="py-1 rounded bg-white hover:bg-[#EFF6FF] border border-[#E5E8EF] text-[11px] text-[#4E5969] hover:text-[#1664FF] font-medium"
                  >
                    另存为
                  </button>
                </div>
              </div>
            )}

            <nav className="space-y-1">
              {!collapsed && (
                <div className="px-2.5 pb-1 text-[11px] font-medium text-[#86909C]">
                  工程内部模块
                </div>
              )}
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onSelect(item.id)}
                    title={item.title}
                    className={`w-full flex items-center gap-3 rounded-lg transition-colors text-left ${
                      collapsed ? 'justify-center p-2.5' : 'px-3 py-2.5'
                    } ${
                      isActive
                        ? 'bg-[#EFF6FF] text-[#1664FF]'
                        : 'bg-transparent text-[#4E5969] hover:bg-[#F7F8FA] hover:text-[#1D2129]'
                    }`}
                  >
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${
                        isActive ? 'text-[#1664FF]' : 'text-[#86909C]'
                      }`}
                    />
                    {!collapsed && (
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[11px] font-mono ${
                              isActive ? 'text-[#1664FF]/80 font-semibold' : 'text-[#A0AAB8]'
                            }`}
                          >
                            {item.step}
                          </span>
                          <span
                            className={`text-[13px] truncate ${
                              isActive ? 'font-semibold text-[#1664FF]' : 'font-medium text-[#1D2129]'
                            }`}
                          >
                            {item.title}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#86909C] truncate mt-0.5">
                          {item.subtitle}
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="p-2.5 border-t border-[#EEF0F5]">
            <button
              onClick={onToggleCollapse}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-white hover:bg-[#F7F8FA] border border-[#E5E8EF] text-[12px] text-[#6B7785] transition-colors"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
              {!collapsed && <span>收起导航栏</span>}
            </button>
          </div>
        </aside>

        <main className="flex-1 min-w-0 overflow-y-auto bg-[#F5F7FA]">
          <div className="max-w-[1600px] mx-auto p-5">{children}</div>
        </main>
      </div>

      {/* Live Engine Status Footer */}
      <footer className="h-[28px] shrink-0 border-t border-[#E5E8EF] bg-white px-4 flex items-center justify-between gap-4 text-[11px] text-[#86909C] overflow-hidden">
        <div className="flex items-center gap-4 min-w-0 whitespace-nowrap overflow-hidden">
          <span className="flex items-center gap-1.5 shrink-0 text-[#4E5969] font-medium">
            <span
              className={`w-2 h-2 rounded-full ${
                backendOnline ? 'bg-[#00B42A]' : 'bg-rose-500'
              }`}
            />
            <span>
              {backendOnline
                ? 'DuckDB + Polars 真实引擎在线（只读）'
                : '后端离线 — 请启动 uv run alphafinder serve'}
            </span>
          </span>
          <span className="hidden md:inline shrink-0">
            工程文件：<code className="text-[#1D2129]">{project.meta.fileName}</code>
            {isDirty ? '（未保存）' : hasDiskHandle || backendOnline ? '（已同步磁盘）' : '（已保存）'}
          </span>
        </div>
        <div className="flex items-center gap-4 shrink-0 whitespace-nowrap">
          <span className="hidden lg:inline">Schema: {project.schemaVersion}</span>
          <span>
            数据水位：{watermark ? `${watermark.dateEnd} (${watermark.dailyCleanRows.toLocaleString()} 行)` : '—'}
          </span>
        </div>
      </footer>
    </div>
  );
}
