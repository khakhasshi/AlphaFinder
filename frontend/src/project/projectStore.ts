import type {
  DslRole,
  ExperimentRunRecord,
  TradingSystemConfig,
  UniverseConfig,
} from '../contracts/api';
import { DEFAULT_TRADING_CONFIG, DSL_PRESETS } from '../config/presets';

const DEFAULT_DUCKDB_PATH =
  'var/US_Equity/clean/us_equity_clean.duckdb';
const DEFAULT_WATERMARK_DATE = '2026-11-25';

export const PROJECT_SCHEMA_VERSION = 'alphafinder.project.v1' as const;
export const PROJECT_FILE_EXTENSION = '.afproj.json';

export interface ProjectMeta {
  name: string;
  fileName: string;
  description: string;
  author: string;
  createdAt: string;
  updatedAt: string;
  tags: string[];
}

export interface AlphaFinderProjectFile {
  schemaVersion: typeof PROJECT_SCHEMA_VERSION;
  projectId: string;
  meta: ProjectMeta;
  dataSourceBinding: {
    duckdbPath: string;
    accessMode: 'READ_ONLY';
    pinnedWatermark: string;
  };
  universe: UniverseConfig;
  dslModules: Record<DslRole, string>;
  activeFactorName: string;
  tradingSystem: TradingSystemConfig;
  experiments: ExperimentRunRecord[];
  checksum: string;
}

export interface RecentProjectSummary {
  projectId: string;
  name: string;
  fileName: string;
  direction: TradingSystemConfig['direction'];
  universeLabel: string;
  updatedAt: string;
  experimentCount: number;
}

export interface ProjectTemplateSpec {
  id: string;
  name: string;
  subtitle: string;
  badge: string;
  direction: TradingSystemConfig['direction'];
  indices: UniverseConfig['indices'];
  create: (customName: string, description: string) => AlphaFinderProjectFile;
}

export function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/\.afproj\.json$/i, '')
    .replace(/\.json$/i, '')
    .replace(/[^A-Za-z0-9_\u4e00-\u9fa5-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${cleaned || 'Untitled_Project'}${PROJECT_FILE_EXTENSION}`;
}

export function computeProjectChecksum(
  proj: Omit<AlphaFinderProjectFile, 'checksum'>
): string {
  const payload = JSON.stringify({
    schemaVersion: proj.schemaVersion,
    meta: { name: proj.meta.name, description: proj.meta.description, tags: proj.meta.tags },
    dataSourceBinding: proj.dataSourceBinding,
    universe: proj.universe,
    dslModules: proj.dslModules,
    tradingSystem: proj.tradingSystem,
    experimentsCount: proj.experiments.length,
    latestRunId: proj.experiments[0]?.runId ?? null,
  });
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const c = payload.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `proj_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export function finalizeProject(
  draft: Omit<AlphaFinderProjectFile, 'checksum'>
): AlphaFinderProjectFile {
  return {
    ...draft,
    checksum: computeProjectChecksum(draft),
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

function genProjectId(): string {
  return `afp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const DEFAULT_DSL_MODULES: Record<DslRole, string> = {
  entry_alpha: DSL_PRESETS[0].code,
  exit_signal: DSL_PRESETS.find((p) => p.role === 'exit_signal')!.code,
  sizing_feature: DSL_PRESETS.find((p) => p.role === 'sizing_feature')!.code,
  regime_feature: DSL_PRESETS.find((p) => p.role === 'regime_feature')!.code,
};

export function createDefaultProductionProject(): AlphaFinderProjectFile {
  const ts = nowIso();
  return finalizeProject({
    schemaVersion: PROJECT_SCHEMA_VERSION,
    projectId: 'afp_default_mom_vol_ls',
    meta: {
      name: 'US_Equity_MomVolNeutral_Prod',
      fileName: 'US_Equity_MomVolNeutral_Prod.afproj.json',
      description: '标普500 + 纳指100 + 罗素2000 波动率调整行业中性动量与模块化多空中性交易系统',
      author: 'Quant Research',
      createdAt: ts,
      updatedAt: ts,
      tags: ['多空中性', '动量反转', '全池 PIT'],
    },
    dataSourceBinding: {
      duckdbPath: DEFAULT_DUCKDB_PATH,
      accessMode: 'READ_ONLY',
      pinnedWatermark: DEFAULT_WATERMARK_DATE,
    },
    universe: {
      indices: ['SP500', 'NDX100', 'R2000'],
      dateStart: '2015-01-02',
      dateEnd: DEFAULT_WATERMARK_DATE,
      minRawPrice: 5.0,
      minAdv20Usd: 5_000_000,
      excludeOtc: true,
      excludeZeroVol: true,
      excludeVwapOutliersForVwapExec: true,
      filterLagDays: 1,
    },
    dslModules: { ...DEFAULT_DSL_MODULES },
    activeFactorName: DSL_PRESETS[0].name,
    tradingSystem: { ...DEFAULT_TRADING_CONFIG },
    experiments: [],
  });
}

export const PROJECT_TEMPLATES: ProjectTemplateSpec[] = [
  {
    id: 'ls_momentum',
    name: '多空中性动量交易系统',
    subtitle: 'SP500 ∪ NDX100 ∪ R2000 · 逆波动率定仓 + 回撤保护 + 目标波动率',
    badge: '机构标准模板',
    direction: 'LONG_SHORT',
    indices: ['SP500', 'NDX100', 'R2000'],
    create: (customName, description) => {
      const ts = nowIso();
      const name = customName.trim() || 'US_Equity_LongShort_Momentum';
      return finalizeProject({
        schemaVersion: PROJECT_SCHEMA_VERSION,
        projectId: genProjectId(),
        meta: {
          name,
          fileName: sanitizeFileName(name),
          description: description.trim() || '全市场 PIT 多空中性波动率调整动量研究工程',
          author: 'Quant Research',
          createdAt: ts,
          updatedAt: ts,
          tags: ['多空中性', 'InvVol', 'DD_Throttle'],
        },
        dataSourceBinding: {
          duckdbPath: DEFAULT_DUCKDB_PATH,
          accessMode: 'READ_ONLY',
          pinnedWatermark: DEFAULT_WATERMARK_DATE,
        },
        universe: {
          indices: ['SP500', 'NDX100', 'R2000'],
          dateStart: '2010-01-04',
          dateEnd: '2026-11-25',
          minRawPrice: 5.0,
          minAdv20Usd: 5_000_000,
          excludeOtc: true,
          excludeZeroVol: true,
          excludeVwapOutliersForVwapExec: true,
          filterLagDays: 1,
        },
        dslModules: { ...DEFAULT_DSL_MODULES },
        activeFactorName: DSL_PRESETS[0].name,
        tradingSystem: { ...DEFAULT_TRADING_CONFIG, direction: 'LONG_SHORT' },
        experiments: [],
      });
    },
  },
  {
    id: 'long_only_index_enhance',
    name: '纯多头大盘增强工程',
    subtitle: 'SP500 ∪ NDX100 Top-60 · 行业上限约束 + 宏观利差降杠杆 + 移动止损',
    badge: '纯多头基准增强',
    direction: 'LONG_ONLY',
    indices: ['SP500', 'NDX100'],
    create: (customName, description) => {
      const ts = nowIso();
      const name = customName.trim() || 'US_Equity_LongOnly_SP500_Top60';
      return finalizeProject({
        schemaVersion: PROJECT_SCHEMA_VERSION,
        projectId: genProjectId(),
        meta: {
          name,
          fileName: sanitizeFileName(name),
          description: description.trim() || 'SP500 与 NDX100 纯多头 Top-60 指数增强研究工程',
          author: 'Quant Research',
          createdAt: ts,
          updatedAt: ts,
          tags: ['纯多头', 'SP500+NDX100', 'Top60'],
        },
        dataSourceBinding: {
          duckdbPath: DEFAULT_DUCKDB_PATH,
          accessMode: 'READ_ONLY',
          pinnedWatermark: DEFAULT_WATERMARK_DATE,
        },
        universe: {
          indices: ['SP500', 'NDX100'],
          dateStart: '2010-01-04',
          dateEnd: '2026-11-25',
          minRawPrice: 10.0,
          minAdv20Usd: 10_000_000,
          excludeOtc: true,
          excludeZeroVol: true,
          excludeVwapOutliersForVwapExec: true,
          filterLagDays: 1,
        },
        dslModules: { ...DEFAULT_DSL_MODULES },
        activeFactorName: DSL_PRESETS[0].name,
        tradingSystem: {
          ...DEFAULT_TRADING_CONFIG,
          direction: 'LONG_ONLY',
          topKLong: 60,
          topKShort: 0,
          borrowCostBpsAnn: 0,
          targetAnnVolPct: 14.0,
          accountRiskDsl:
            'if(acct_dd < -0.10, 0.60, 1.0) * clip(0.14 / (acct_vol_20d + 0.0001), 0.45, 1.0) * if(regime_yield_spread < -0.50, 0.85, 1.0)',
        },
        experiments: [],
      });
    },
  },
  {
    id: 'short_interest_flow',
    name: 'FINRA 空头拥挤与反转工程 (2018+)',
    subtitle: '2018-01 起 · 结合双周空头持仓变化、5D 反转与流动性因子',
    badge: '另类资金流模板',
    direction: 'LONG_SHORT',
    indices: ['SP500', 'R2000'],
    create: (customName, description) => {
      const ts = nowIso();
      const name = customName.trim() || 'US_Equity_ShortInterest_Reversal';
      const siPreset = DSL_PRESETS.find((p) => p.id === 'si_rev_liq')!;
      return finalizeProject({
        schemaVersion: PROJECT_SCHEMA_VERSION,
        projectId: genProjectId(),
        meta: {
          name,
          fileName: sanitizeFileName(name),
          description: description.trim() || '基于 FINRA 双周空头持仓（2017-12-29 起）的拥挤度反转工程',
          author: 'Quant Research',
          createdAt: ts,
          updatedAt: ts,
          tags: ['FINRA_SI', '2018+', '反转'],
        },
        dataSourceBinding: {
          duckdbPath: DEFAULT_DUCKDB_PATH,
          accessMode: 'READ_ONLY',
          pinnedWatermark: DEFAULT_WATERMARK_DATE,
        },
        universe: {
          indices: ['SP500', 'R2000'],
          dateStart: '2018-01-02',
          dateEnd: '2026-11-25',
          minRawPrice: 5.0,
          minAdv20Usd: 5_000_000,
          excludeOtc: true,
          excludeZeroVol: true,
          excludeVwapOutliersForVwapExec: true,
          filterLagDays: 1,
        },
        dslModules: {
          ...DEFAULT_DSL_MODULES,
          entry_alpha: siPreset.code,
        },
        activeFactorName: siPreset.name,
        tradingSystem: {
          ...DEFAULT_TRADING_CONFIG,
          direction: 'LONG_SHORT',
          rebalanceFreq: 'WEEKLY',
          dropoutBufferPct: 25,
        },
        experiments: [],
      });
    },
  },
  {
    id: 'blank_project',
    name: '空白工程 (从零开始)',
    subtitle: '最简合法因子骨架，关闭高级风控，适合全新研究假设从零搭建',
    badge: '极简起点',
    direction: 'LONG_SHORT',
    indices: ['SP500'],
    create: (customName, description) => {
      const ts = nowIso();
      const name = customName.trim() || 'Untitled_Alpha_Project';
      return finalizeProject({
        schemaVersion: PROJECT_SCHEMA_VERSION,
        projectId: genProjectId(),
        meta: {
          name,
          fileName: sanitizeFileName(name),
          description: description.trim() || '新建空白量化因子研究工程',
          author: 'Quant Research',
          createdAt: ts,
          updatedAt: ts,
          tags: ['新建工程'],
        },
        dataSourceBinding: {
          duckdbPath: DEFAULT_DUCKDB_PATH,
          accessMode: 'READ_ONLY',
          pinnedWatermark: DEFAULT_WATERMARK_DATE,
        },
        universe: {
          indices: ['SP500'],
          dateStart: '2015-01-02',
          dateEnd: '2026-11-25',
          minRawPrice: 5.0,
          minAdv20Usd: 5_000_000,
          excludeOtc: true,
          excludeZeroVol: true,
          excludeVwapOutliersForVwapExec: true,
          filterLagDays: 1,
        },
        dslModules: {
          entry_alpha: '# 20D Price Momentum (Anchor-Invariant)\ncs_zscore(tr_c / ts_delay(tr_c, 20) - 1)',
          exit_signal: '# Optional external market exit gate\nts_mean(dollar_vol, 5) / (ts_mean(dollar_vol, 60) + 1) < 0.25',
          sizing_feature: '# 20D Realized Volatility\nts_std(log(tr_c / ts_delay(tr_c, 1)), 20) * 15.8745',
          regime_feature: 'yield_10_year - yield_3_month',
        },
        activeFactorName: '自定义初始动量',
        tradingSystem: {
          ...DEFAULT_TRADING_CONFIG,
          enableSizingModule: false,
          sizingMethod: 'EQUAL_WEIGHT',
          enableRiskModule: false,
          enableDrawdownThrottle: false,
          enableVolTarget: false,
          enableMacroRegimeOverlay: false,
          accountRiskDsl: '1.0',
        },
        experiments: [],
      });
    },
  },
];

// ---------------------------------------------------------------------------
// Project Validation & Serialization
// ---------------------------------------------------------------------------

export function parseProjectJson(rawText: string, fallbackFileName?: string): AlphaFinderProjectFile {
  let obj: unknown;
  try {
    obj = JSON.parse(rawText);
  } catch {
    throw new Error('文件不是有效的 JSON 格式，无法解析为 AlphaFinder 工程文件');
  }
  if (!obj || typeof obj !== 'object') {
    throw new Error('工程文件内容结构无效');
  }
  const rec = obj as Record<string, unknown>;
  if (rec.schemaVersion !== PROJECT_SCHEMA_VERSION) {
    throw new Error(
      `不支持的工程文件版本：${String(rec.schemaVersion ?? 'unknown')}（期望 ${PROJECT_SCHEMA_VERSION}）`
    );
  }
  if (!rec.meta || !rec.universe || !rec.dslModules || !rec.tradingSystem) {
    throw new Error('工程文件缺少必要字段（meta / universe / dslModules / tradingSystem）');
  }

  const parsed = obj as AlphaFinderProjectFile;
  if (fallbackFileName) {
    parsed.meta = { ...parsed.meta, fileName: fallbackFileName };
  }
  if (!Array.isArray(parsed.experiments)) {
    parsed.experiments = [];
  }
  return finalizeProject({
    schemaVersion: PROJECT_SCHEMA_VERSION,
    projectId: parsed.projectId || genProjectId(),
    meta: parsed.meta,
    dataSourceBinding: parsed.dataSourceBinding ?? {
      duckdbPath: DEFAULT_DUCKDB_PATH,
      accessMode: 'READ_ONLY',
      pinnedWatermark: DEFAULT_WATERMARK_DATE,
    },
    universe: parsed.universe,
    dslModules: parsed.dslModules,
    activeFactorName: parsed.activeFactorName || parsed.meta.name,
    tradingSystem: parsed.tradingSystem,
    experiments: parsed.experiments,
  });
}

// ---------------------------------------------------------------------------
// Local Recent Projects Workspace Storage (Indexed / localStorage)
// ---------------------------------------------------------------------------

const STORAGE_PROJECTS_KEY = 'alphafinder.recent_projects.live_v2';
const STORAGE_ACTIVE_ID_KEY = 'alphafinder.active_project_id.live_v2';

export function loadStoredProjects(): AlphaFinderProjectFile[] {
  try {
    const raw = localStorage.getItem(STORAGE_PROJECTS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((p) => p && p.schemaVersion === PROJECT_SCHEMA_VERSION);
  } catch {
    return [];
  }
}

export function saveProjectToWorkspaceCache(project: AlphaFinderProjectFile): AlphaFinderProjectFile[] {
  const existing = loadStoredProjects();
  const next = [project, ...existing.filter((p) => p.projectId !== project.projectId)].slice(0, 12);
  try {
    localStorage.setItem(STORAGE_PROJECTS_KEY, JSON.stringify(next));
    localStorage.setItem(STORAGE_ACTIVE_ID_KEY, project.projectId);
  } catch {
    // Ignore storage quota issues gracefully
  }
  return next;
}

export function removeProjectFromWorkspaceCache(projectId: string): AlphaFinderProjectFile[] {
  const next = loadStoredProjects().filter((p) => p.projectId !== projectId);
  try {
    localStorage.setItem(STORAGE_PROJECTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadInitialProject(): {
  active: AlphaFinderProjectFile;
  recent: AlphaFinderProjectFile[];
} {
  const stored = loadStoredProjects();
  if (stored.length > 0) {
    const activeId = localStorage.getItem(STORAGE_ACTIVE_ID_KEY);
    const found = stored.find((p) => p.projectId === activeId) ?? stored[0];
    return { active: found, recent: stored };
  }
  const def = createDefaultProductionProject();
  const recent = saveProjectToWorkspaceCache(def);
  return { active: def, recent };
}

export function toRecentSummary(p: AlphaFinderProjectFile): RecentProjectSummary {
  return {
    projectId: p.projectId,
    name: p.meta.name,
    fileName: p.meta.fileName,
    direction: p.tradingSystem.direction,
    universeLabel: p.universe.indices.join(' + '),
    updatedAt: p.meta.updatedAt,
    experimentCount: p.experiments.length,
  };
}

// ---------------------------------------------------------------------------
// Native File System Access API (with Download / FileInput fallback)
// ---------------------------------------------------------------------------

interface FsWritable {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

export interface FsFileHandle {
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FsWritable>;
}

interface FsWindow extends Window {
  showOpenFilePicker?: (opts: unknown) => Promise<FsFileHandle[]>;
  showSaveFilePicker?: (opts: unknown) => Promise<FsFileHandle>;
}

export function supportsNativeFileSystem(): boolean {
  const w = window as unknown as FsWindow;
  return typeof w.showOpenFilePicker === 'function' && typeof w.showSaveFilePicker === 'function';
}

export async function writeProjectToHandle(
  handle: FsFileHandle,
  project: AlphaFinderProjectFile
): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(project, null, 2));
  await writable.close();
}

export function downloadProjectFile(project: AlphaFinderProjectFile): void {
  const blob = new Blob([JSON.stringify(project, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = sanitizeFileName(project.meta.fileName || project.meta.name);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function saveProjectAsNativeOrDownload(
  project: AlphaFinderProjectFile
): Promise<{ handle: FsFileHandle | null; fileName: string; mode: 'disk' | 'download' }> {
  const suggestedName = sanitizeFileName(project.meta.fileName || project.meta.name);
  const w = window as unknown as FsWindow;

  if (typeof w.showSaveFilePicker === 'function') {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName,
        types: [
          {
            description: 'AlphaFinder 量化研究工程文件 (*.afproj.json)',
            accept: { 'application/json': ['.afproj.json', '.json'] },
          },
        ],
      });
      const updatedProject: AlphaFinderProjectFile = finalizeProject({
        ...project,
        meta: { ...project.meta, fileName: handle.name, updatedAt: nowIso() },
      });
      await writeProjectToHandle(handle, updatedProject);
      return { handle, fileName: handle.name, mode: 'disk' };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      // Fall back to standard download if picker is blocked in sandboxed webview
    }
  }

  downloadProjectFile(project);
  return { handle: null, fileName: suggestedName, mode: 'download' };
}

export async function openProjectViaNativePicker(): Promise<{
  project: AlphaFinderProjectFile;
  handle: FsFileHandle | null;
} | null> {
  const w = window as unknown as FsWindow;
  if (typeof w.showOpenFilePicker !== 'function') {
    return null; // Caller should trigger hidden <input type="file">
  }
  const [handle] = await w.showOpenFilePicker({
    multiple: false,
    types: [
      {
        description: 'AlphaFinder 量化研究工程文件 (*.afproj.json)',
        accept: { 'application/json': ['.afproj.json', '.json'] },
      },
    ],
  });
  const file = await handle.getFile();
  const text = await file.text();
  const project = parseProjectJson(text, file.name);
  return { project, handle };
}
