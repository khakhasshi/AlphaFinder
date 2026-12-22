import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import type {
  DirectionMode,
  DslRole,
  DualAuditReport,
  ExperimentRunRecord,
  FactorResearchReport,
  NavSection,
  TradingBacktestReport,
  TradingSystemConfig,
  UniverseConfig,
} from './contracts/api';
import { apiClient, type DiskProjectSummary, type LiveCatalogResponse } from './api/client';
import { DSL_PRESETS } from './config/presets';
import { compileMarketDsl } from './dsl/compiler';
import {
  finalizeProject,
  loadInitialProject,
  openProjectViaNativePicker,
  parseProjectJson,
  removeProjectFromWorkspaceCache,
  saveProjectAsNativeOrDownload,
  saveProjectToWorkspaceCache,
  toRecentSummary,
  writeProjectToHandle,
  type AlphaFinderProjectFile,
  type FsFileHandle,
} from './project/projectStore';
import { AppShell } from './components/layout/AppShell';
import { CommandPalette } from './components/layout/CommandPalette';
import {
  NewProjectModal,
  ProjectPropertiesModal,
  SaveAsModal,
} from './components/project/ProjectModals';
import { DataCatalogView } from './components/views/DataCatalogView';
import { DslStudioView } from './components/views/DslStudioView';
import { FactorResearchView } from './components/views/FactorResearchView';
import { TradingSystemView } from './components/views/TradingSystemView';
import { ExperimentLedgerView } from './components/views/ExperimentLedgerView';

interface ToastState {
  tone: 'success' | 'error';
  message: string;
}

export function App() {
  const [section, setSection] = useState<NavSection>('dsl');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [activeRole, setActiveRole] = useState<DslRole>('entry_alpha');

  // Live Backend Catalog & Health State (100% Real DuckDB Metadata!)
  const [catalog, setCatalog] = useState<LiveCatalogResponse | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [backendOnline, setBackendOnline] = useState(false);
  const [diskProjects, setDiskProjects] = useState<DiskProjectSummary[]>([]);

  // Engineering Project Document State
  const initialData = useMemo(() => loadInitialProject(), []);
  const [project, setProject] = useState<AlphaFinderProjectFile>(initialData.active);
  const [recentProjects, setRecentProjects] = useState<AlphaFinderProjectFile[]>(initialData.recent);
  const [savedChecksum, setSavedChecksum] = useState<string>(initialData.active.checksum);

  const diskHandleRef = useRef<FsFileHandle | null>(null);
  const [hasDiskHandle, setHasDiskHandle] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Project Modals
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [saveAsModalOpen, setSaveAsModalOpen] = useState(false);
  const [propsModalOpen, setPropsModalOpen] = useState(false);

  // Real Backend Compute Results (Zero Mock Data!)
  const [auditReport, setAuditReport] = useState<DualAuditReport | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [researchReport, setResearchReport] = useState<FactorResearchReport | null>(null);
  const [researchRunKey, setResearchRunKey] = useState<string>('');
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchError, setResearchError] = useState<string | null>(null);

  const [tradingReport, setTradingReport] = useState<TradingBacktestReport | null>(null);
  const [tradingRunKey, setTradingRunKey] = useState<string>('');
  const [tradingLoading, setTradingLoading] = useState(false);
  const [tradingError, setTradingError] = useState<string | null>(null);

  // Notification Toast
  const [toast, setToast] = useState<ToastState | null>(null);
  const showToast = useCallback((tone: ToastState['tone'], message: string) => {
    setToast({ tone, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const loadCatalogAndDiskProjects = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [catRes, projRes] = await Promise.all([
        apiClient.getCatalog(),
        apiClient.listDiskProjects().catch(() => ({ projectsDir: '', projects: [] })),
      ]);
      setCatalog(catRes);
      setBackendOnline(true);
      setDiskProjects(projRes.projects);
    } catch (err) {
      setBackendOnline(false);
      setCatalogError(err instanceof Error ? err.message : '后端连接失败');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalogAndDiskProjects();
  }, [loadCatalogAndDiskProjects]);

  const isDirty = project.checksum !== savedChecksum;

  const updateProject = useCallback(
    (updater: (prev: AlphaFinderProjectFile) => Omit<AlphaFinderProjectFile, 'checksum'>) => {
      setProject((prev) => {
        const nextDraft = updater(prev);
        return finalizeProject({
          ...nextDraft,
          meta: { ...nextDraft.meta, updatedAt: new Date().toISOString() },
        });
      });
    },
    []
  );

  // Live instant static compilation using REAL fields fetched from DuckDB catalog!
  const liveFields = catalog?.fields ?? [];
  const liveBlockedFields = catalog?.blockedStaticFields ?? [];

  const activeCompileResult = useMemo(
    () =>
      compileMarketDsl(
        project.dslModules[activeRole],
        project.universe.dateStart,
        project.universe.dateEnd,
        liveFields,
        liveBlockedFields
      ),
    [
      project.dslModules,
      activeRole,
      project.universe.dateStart,
      project.universe.dateEnd,
      liveFields,
      liveBlockedFields,
    ]
  );

  const entryCompileResult = useMemo(
    () =>
      compileMarketDsl(
        project.dslModules.entry_alpha,
        project.universe.dateStart,
        project.universe.dateEnd,
        liveFields,
        liveBlockedFields
      ),
    [
      project.dslModules.entry_alpha,
      project.universe.dateStart,
      project.universe.dateEnd,
      liveFields,
      liveBlockedFields,
    ]
  );

  const currentResearchKey = useMemo(
    () => `${entryCompileResult.canonicalHash}:${JSON.stringify(project.universe)}`,
    [entryCompileResult.canonicalHash, project.universe]
  );

  const currentTradingKey = useMemo(
    () =>
      `${JSON.stringify(project.dslModules)}:${JSON.stringify(project.universe)}:${JSON.stringify(project.tradingSystem)}`,
    [project.dslModules, project.universe, project.tradingSystem]
  );

  // Real Backend Compute Runners
  const handleRunAudit = useCallback(async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const res = await apiClient.runDualAudit(project.dslModules[activeRole], project.universe);
      setAuditReport(res);
      showToast(
        res.prefixInvariance.status === 'VERIFIED' && res.reAnchoring.status === 'VERIFIED'
          ? 'success'
          : 'error',
        res.prefixInvariance.status === 'VERIFIED' && res.reAnchoring.status === 'VERIFIED'
          ? `实库双审计通过（${res.computeTelemetry.execMs}ms · 前缀与重锚定零泄漏）`
          : '双审计检测到数值泄漏风险，请查看明细'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '双审计执行失败';
      setAuditError(msg);
      showToast('error', msg);
    } finally {
      setAuditLoading(false);
    }
  }, [project.dslModules, activeRole, project.universe, showToast]);

  const handleRunResearch = useCallback(async () => {
    if (!entryCompileResult.ok) return;
    setResearchLoading(true);
    setResearchError(null);
    try {
      const trialsCount = Math.max(1, project.experiments.length + 1);
      const res = await apiClient.evaluateFactor(
        project.activeFactorName,
        project.dslModules.entry_alpha,
        project.universe,
        trialsCount
      );
      setResearchReport(res);
      setResearchRunKey(currentResearchKey);
      showToast(
        'success',
        `单因子实测完成（Rank IC ${res.headline.rankIcMean.toFixed(4)} · 耗时 ${((res.telemetry?.totalMs ?? 0) / 1000).toFixed(2)}s）`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '单因子诊断执行失败';
      setResearchError(msg);
      showToast('error', msg);
    } finally {
      setResearchLoading(false);
    }
  }, [
    entryCompileResult.ok,
    project.experiments.length,
    project.activeFactorName,
    project.dslModules.entry_alpha,
    project.universe,
    currentResearchKey,
    showToast,
  ]);

  const handleRunTrading = useCallback(
    async (overrideConfig?: TradingSystemConfig) => {
      if (!entryCompileResult.ok) return;
      const cfg = overrideConfig ?? project.tradingSystem;
      setTradingLoading(true);
      setTradingError(null);
      try {
        const res = await apiClient.runTradingBacktest(
          project.dslModules,
          project.universe,
          cfg
        );
        setTradingReport(res);
        setTradingRunKey(
          `${JSON.stringify(project.dslModules)}:${JSON.stringify(project.universe)}:${JSON.stringify(cfg)}`
        );
        showToast(
          'success',
          `交易系统 4 阶段实测完成（净夏普 ${res.summary.sharpe.toFixed(2)} · 耗时 ${((res.telemetry?.totalMs ?? 0) / 1000).toFixed(2)}s）`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '交易回测执行失败';
        setTradingError(msg);
        showToast('error', msg);
      } finally {
        setTradingLoading(false);
      }
    },
    [entryCompileResult.ok, project.dslModules, project.universe, project.tradingSystem, showToast]
  );

  // Auto-run real backend evaluation on first visit to Research / Trading if online & valid
  useEffect(() => {
    if (section === 'research' && backendOnline && entryCompileResult.ok && !researchReport && !researchLoading && !researchError) {
      void handleRunResearch();
    }
  }, [section, backendOnline, entryCompileResult.ok, researchReport, researchLoading, researchError, handleRunResearch]);

  useEffect(() => {
    if (section === 'trading' && backendOnline && entryCompileResult.ok && !tradingReport && !tradingLoading && !tradingError) {
      void handleRunTrading();
    }
  }, [section, backendOnline, entryCompileResult.ok, tradingReport, tradingLoading, tradingError, handleRunTrading]);

  // Clear stale audit when code changes
  useEffect(() => {
    if (auditReport && auditReport.astHash !== activeCompileResult.canonicalHash) {
      setAuditReport(null);
    }
  }, [activeCompileResult.canonicalHash, auditReport]);

  useEffect(() => {
    const mainEl = document.querySelector('main');
    if (mainEl) mainEl.scrollTop = 0;
  }, [section]);

  useEffect(() => {
    document.title = `${isDirty ? '● ' : ''}${project.meta.name} — AlphaFinder`;
  }, [project.meta.name, isDirty]);

  // -------------------------------------------------------------------------
  // Project File Lifecycle Operations: New / Open / Disk Open / Save / Save As
  // -------------------------------------------------------------------------

  const resetComputedViews = () => {
    setAuditReport(null);
    setResearchReport(null);
    setResearchRunKey('');
    setTradingReport(null);
    setTradingRunKey('');
  };

  const handleCreateProject = useCallback(
    (newProj: AlphaFinderProjectFile) => {
      diskHandleRef.current = null;
      setHasDiskHandle(false);
      setProject(newProj);
      setSavedChecksum(newProj.checksum);
      setRecentProjects(saveProjectToWorkspaceCache(newProj));
      resetComputedViews();
      setSection('dsl');
      showToast('success', `已新建工程「${newProj.meta.name}」`);
    },
    [showToast]
  );

  const handleOpenDiskProject = useCallback(
    async (fileName: string) => {
      try {
        const res = await apiClient.loadDiskProject(fileName);
        const loaded = parseProjectJson(JSON.stringify(res.project), res.fileName);
        diskHandleRef.current = null;
        setHasDiskHandle(false);
        setProject(loaded);
        setSavedChecksum(loaded.checksum);
        setRecentProjects(saveProjectToWorkspaceCache(loaded));
        resetComputedViews();
        showToast('success', `已从磁盘打开工程：${res.fileName}`);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : '打开磁盘工程失败');
      }
    },
    [showToast]
  );

  // Deep-link support: `?openProject=<fileName>` from AlphaResearcher (:5174) opens project automatically
  const deepLinkHandledRef = useRef(false);
  useEffect(() => {
    if (deepLinkHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const fileName = params.get('openProject');
    if (fileName && fileName.trim()) {
      deepLinkHandledRef.current = true;
      void handleOpenDiskProject(fileName.trim()).then(() => {
        const url = new URL(window.location.href);
        url.searchParams.delete('openProject');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      });
    }
  }, [handleOpenDiskProject]);

  const handleOpenProject = useCallback(async () => {
    try {
      const nativeResult = await openProjectViaNativePicker();
      if (nativeResult) {
        diskHandleRef.current = nativeResult.handle;
        setHasDiskHandle(Boolean(nativeResult.handle));
        setProject(nativeResult.project);
        setSavedChecksum(nativeResult.project.checksum);
        setRecentProjects(saveProjectToWorkspaceCache(nativeResult.project));
        resetComputedViews();
        showToast('success', `已打开工程文件：${nativeResult.project.meta.fileName}`);
        return;
      }
      fileInputRef.current?.click();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      fileInputRef.current?.click();
    }
  }, [showToast]);

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const loaded = parseProjectJson(text, file.name);
      diskHandleRef.current = null;
      setHasDiskHandle(false);
      setProject(loaded);
      setSavedChecksum(loaded.checksum);
      setRecentProjects(saveProjectToWorkspaceCache(loaded));
      resetComputedViews();
      showToast('success', `已导入工程文件：${loaded.meta.fileName}`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '无法解析工程文件');
    }
  };

  const handleSaveProject = useCallback(async () => {
    const stamped = finalizeProject({
      ...project,
      meta: { ...project.meta, updatedAt: new Date().toISOString() },
    });

    if (diskHandleRef.current) {
      try {
        await writeProjectToHandle(diskHandleRef.current, stamped);
        setProject(stamped);
        setSavedChecksum(stamped.checksum);
        setRecentProjects(saveProjectToWorkspaceCache(stamped));
        showToast('success', `已写入本地磁盘文件：${stamped.meta.fileName}`);
        return;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : '写入磁盘失败');
        return;
      }
    }

    // Persist directly to AlphaFinder/projects/*.afproj.json via FastAPI when online!
    if (backendOnline) {
      try {
        const res = await apiClient.saveDiskProject(stamped.meta.fileName, stamped);
        setProject(stamped);
        setSavedChecksum(stamped.checksum);
        setRecentProjects(saveProjectToWorkspaceCache(stamped));
        const list = await apiClient.listDiskProjects().catch(() => null);
        if (list) setDiskProjects(list.projects);
        showToast('success', `已保存至 projects/${res.fileName}`);
        return;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : '后端落盘失败');
      }
    }

    setProject(stamped);
    setSavedChecksum(stamped.checksum);
    setRecentProjects(saveProjectToWorkspaceCache(stamped));
    showToast('success', `已保存至工作区缓存（${stamped.meta.fileName}）`);
  }, [project, backendOnline, showToast]);

  const handleConfirmSaveAs = useCallback(
    async (opts: { name: string; fileName: string; description: string; tags: string[] }) => {
      const nextProj = finalizeProject({
        ...project,
        meta: {
          ...project.meta,
          name: opts.name,
          fileName: opts.fileName,
          description: opts.description,
          tags: opts.tags,
          updatedAt: new Date().toISOString(),
        },
      });

      // Also save a copy into projects/ via FastAPI if online
      if (backendOnline) {
        await apiClient.saveDiskProject(opts.fileName, nextProj).catch(() => null);
        const list = await apiClient.listDiskProjects().catch(() => null);
        if (list) setDiskProjects(list.projects);
      }

      try {
        const res = await saveProjectAsNativeOrDownload(nextProj);
        const finalProj = finalizeProject({
          ...nextProj,
          meta: { ...nextProj.meta, fileName: res.fileName },
        });
        diskHandleRef.current = res.handle;
        setHasDiskHandle(Boolean(res.handle));
        setProject(finalProj);
        setSavedChecksum(finalProj.checksum);
        setRecentProjects(saveProjectToWorkspaceCache(finalProj));
        showToast('success', `已另存为工程文件：${res.fileName}`);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        showToast('error', err instanceof Error ? err.message : '另存为失败');
      }
    },
    [project, backendOnline, showToast]
  );

  const handleSwitchRecentProject = useCallback(
    (projectId: string) => {
      const target = recentProjects.find((p) => p.projectId === projectId);
      if (!target) return;
      diskHandleRef.current = null;
      setHasDiskHandle(false);
      setProject(target);
      setSavedChecksum(target.checksum);
      setRecentProjects(saveProjectToWorkspaceCache(target));
      resetComputedViews();
      showToast('success', `已切换至工程「${target.meta.name}」`);
    },
    [recentProjects, showToast]
  );

  const handleRemoveRecentProject = useCallback((projectId: string) => {
    setRecentProjects(removeProjectFromWorkspaceCache(projectId));
  }, []);

  // Global Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && key === 's') {
        e.preventDefault();
        setSaveAsModalOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && key === 's') {
        e.preventDefault();
        void handleSaveProject();
      } else if (e.altKey && key === 'n') {
        e.preventDefault();
        setNewModalOpen(true);
      } else if (e.altKey && key === 'o') {
        e.preventDefault();
        void handleOpenProject();
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setNewModalOpen(false);
        setSaveAsModalOpen(false);
        setPropsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveProject, handleOpenProject]);

  // Domain Updaters
  const handleChangeUniverse = (next: UniverseConfig) => {
    updateProject((prev) => ({ ...prev, universe: next }));
  };

  const handleChangeDslCode = (role: DslRole, code: string) => {
    updateProject((prev) => ({
      ...prev,
      dslModules: { ...prev.dslModules, [role]: code },
    }));
  };

  const handleSelectPreset = (presetId: string) => {
    const p = DSL_PRESETS.find((item) => item.id === presetId);
    if (!p) return;
    setActiveRole(p.role);
    updateProject((prev) => ({
      ...prev,
      dslModules: { ...prev.dslModules, [p.role]: p.code },
      activeFactorName: p.role === 'entry_alpha' ? p.name : prev.activeFactorName,
    }));
  };

  const handleToggleDirection = (direction: DirectionMode) => {
    const nextCfg: TradingSystemConfig = {
      ...project.tradingSystem,
      direction,
      topKShort: direction === 'LONG_ONLY' ? 0 : Math.max(20, project.tradingSystem.topKShort || 60),
      borrowCostBpsAnn: direction === 'LONG_ONLY' ? 0 : Math.max(50, project.tradingSystem.borrowCostBpsAnn || 65),
    };
    updateProject((prev) => ({
      ...prev,
      tradingSystem: nextCfg,
    }));
  };

  const handleChangeTradingConfig = (next: TradingSystemConfig) => {
    updateProject((prev) => ({ ...prev, tradingSystem: next }));
  };

  const handleSaveExperimentRun = (summary: {
    netSharpe: number;
    annRet: number;
    maxDd: number;
    avgTurnover: number;
    configHash: string;
  }) => {
    const nextTrial =
      project.experiments.length > 0
        ? Math.max(...project.experiments.map((e) => e.trialIndex)) + 1
        : 1;
    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const newRec: ExperimentRunRecord = {
      runId: `run_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}_${String(nextTrial).padStart(3, '0')}`,
      trialIndex: nextTrial,
      createdAt: nowStr,
      name: `${project.activeFactorName} (${
        project.tradingSystem.direction === 'LONG_SHORT' ? '多空' : '纯多'
      })`,
      direction: project.tradingSystem.direction,
      universe: project.universe.indices.join(' ∪ '),
      dateRange: `${project.universe.dateStart} → ${project.universe.dateEnd}`,
      entryDsl: project.dslModules.entry_alpha.replace(/\s+/g, ' ').slice(0, 120),
      astHash: entryCompileResult.canonicalHash,
      configHash: summary.configHash,
      dbWatermark: catalog?.watermark.dateEnd ?? project.dataSourceBinding.pinnedWatermark,
      auditStatus:
        entryCompileResult.ok && tradingReport?.e2ePrefixAudit.status === 'VERIFIED'
          ? 'VERIFIED_ALL'
          : 'PREFIX_ONLY',
      rankIc: researchReport?.headline.rankIcMean ?? 0,
      icIr: researchReport?.headline.rankIcIr ?? 0,
      netSharpe: summary.netSharpe,
      annRet: summary.annRet,
      maxDd: summary.maxDd,
      dsr: researchReport?.headline.deflatedSharpeRatio ?? 0,
      avgTurnover: summary.avgTurnover,
      tags: [
        project.tradingSystem.direction,
        project.tradingSystem.enableSizingModule
          ? project.tradingSystem.sizingMethod
          : 'NO_SIZING',
        project.tradingSystem.enableRiskModule ? 'RISK_ON' : 'RISK_OFF',
      ],
      notes: `Exec=${project.tradingSystem.execPriceMode} · 退市折价=${project.tradingSystem.delistingHaircutPct}%`,
    };
    updateProject((prev) => ({
      ...prev,
      experiments: [newRec, ...prev.experiments],
    }));
    showToast('success', `已将实测实验 #${nextTrial} 写入工程账本`);
  };

  const recentSummaries = useMemo(() => recentProjects.map(toRecentSummary), [recentProjects]);

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".afproj.json,.json,application/json"
        className="hidden"
        onChange={handleFileInputChange}
      />

      <AppShell
        active={section}
        onSelect={setSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        universe={project.universe}
        direction={project.tradingSystem.direction}
        onToggleDirection={handleToggleDirection}
        dslCompileOk={activeCompileResult.ok}
        onOpenCommand={() => setCmdOpen(true)}
        backendOnline={backendOnline}
        watermark={catalog?.watermark ?? null}
        project={project}
        isDirty={isDirty}
        hasDiskHandle={hasDiskHandle}
        recentProjects={recentSummaries}
        diskProjects={diskProjects}
        onNewProject={() => setNewModalOpen(true)}
        onOpenProject={handleOpenProject}
        onOpenDiskProject={handleOpenDiskProject}
        onSaveProject={handleSaveProject}
        onSaveAsProject={() => setSaveAsModalOpen(true)}
        onOpenProjectProperties={() => setPropsModalOpen(true)}
        onSwitchRecentProject={handleSwitchRecentProject}
        onRemoveRecentProject={handleRemoveRecentProject}
      >
        {section === 'catalog' && (
          <DataCatalogView
            catalog={catalog}
            loading={catalogLoading}
            error={catalogError}
            onReload={loadCatalogAndDiskProjects}
            universe={project.universe}
            onChangeUniverse={handleChangeUniverse}
          />
        )}
        {section === 'dsl' && (
          <DslStudioView
            roleCode={project.dslModules}
            activeRole={activeRole}
            onSelectRole={setActiveRole}
            onChangeCode={handleChangeDslCode}
            compileResult={activeCompileResult}
            universe={project.universe}
            auditReport={auditReport}
            auditLoading={auditLoading}
            auditError={auditError}
            onRunAudit={handleRunAudit}
            onSelectPreset={handleSelectPreset}
            onGoToResearch={() => setSection('research')}
            onGoToTrading={() => setSection('trading')}
          />
        )}
        {section === 'research' && (
          <FactorResearchView
            factorName={project.activeFactorName}
            compileResult={entryCompileResult}
            report={researchReport}
            loading={researchLoading}
            error={researchError}
            isStale={Boolean(researchReport && researchRunKey !== currentResearchKey)}
            onRunEvaluation={handleRunResearch}
            onGoToTrading={() => setSection('trading')}
          />
        )}
        {section === 'trading' && (
          <TradingSystemView
            config={project.tradingSystem}
            onChangeConfig={handleChangeTradingConfig}
            universe={project.universe}
            entryDslHash={entryCompileResult.canonicalHash}
            entryCompileOk={entryCompileResult.ok}
            report={tradingReport}
            loading={tradingLoading}
            error={tradingError}
            isStale={Boolean(tradingReport && tradingRunKey !== currentTradingKey)}
            onRunBacktest={handleRunTrading}
            onSaveRun={handleSaveExperimentRun}
          />
        )}
        {section === 'ledger' && (
          <ExperimentLedgerView
            runs={project.experiments}
            universe={project.universe}
            roleCode={project.dslModules}
            tradingConfig={project.tradingSystem}
            onLoadRunDsl={(dsl) => {
              setActiveRole('entry_alpha');
              handleChangeDslCode('entry_alpha', dsl);
              setSection('dsl');
            }}
          />
        )}
      </AppShell>

      <NewProjectModal
        open={newModalOpen}
        isDirty={isDirty}
        currentProjectName={project.meta.name}
        onClose={() => setNewModalOpen(false)}
        onCreate={handleCreateProject}
      />

      <SaveAsModal
        open={saveAsModalOpen}
        project={project}
        onClose={() => setSaveAsModalOpen(false)}
        onConfirmSaveAs={handleConfirmSaveAs}
      />

      <ProjectPropertiesModal
        open={propsModalOpen}
        project={project}
        hasDiskHandle={hasDiskHandle || backendOnline}
        onClose={() => setPropsModalOpen(false)}
        onUpdateMeta={(patch) =>
          updateProject((prev) => ({ ...prev, meta: { ...prev.meta, ...patch } }))
        }
        onTriggerSaveAs={() => setSaveAsModalOpen(true)}
      />

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onNavigate={setSection}
        onSelectPreset={handleSelectPreset}
        onNewProject={() => setNewModalOpen(true)}
        onOpenProject={handleOpenProject}
        onSaveProject={handleSaveProject}
        onSaveAsProject={() => setSaveAsModalOpen(true)}
        onOpenProjectProperties={() => setPropsModalOpen(true)}
      />

      {toast && (
        <div className="fixed bottom-10 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-[#E5E8EF] shadow-lg text-[12.5px] font-medium text-[#1D2129]">
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#00B42A] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-[#F53F3F] shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}

export default App;
