import type {
  AccountDslCompileResult,
  BlockedStaticField,
  CompileResult,
  DataSourceWatermark,
  DslRole,
  DualAuditReport,
  FactorResearchReport,
  FieldSpec,
  TableCatalogItem,
  TradingBacktestReport,
  TradingSystemConfig,
  UniverseConfig,
} from '../contracts/api';
import type { AlphaFinderProjectFile } from '../project/projectStore';

export interface LiveCatalogResponse {
  watermark: DataSourceWatermark;
  tables: TableCatalogItem[];
  fields: FieldSpec[];
  blockedStaticFields: BlockedStaticField[];
  operators: Record<
    string,
    {
      stage: 'EL' | 'TS' | 'CS' | 'GROUP';
      minArity: number;
      maxArity: number;
      anchorBehavior: string;
      description: string;
    }
  >;
}

export interface DiskProjectSummary {
  fileName: string;
  path: string;
  projectId: string;
  name: string;
  description: string;
  updatedAt: string;
  direction: 'LONG_SHORT' | 'LONG_ONLY';
  universeLabel: string;
  experimentCount: number;
}

export interface HealthResponse {
  status: string;
  mode: string;
  readOnly: boolean;
  duckdbPath: string;
  dateEnd: string;
  dailyCleanRows: number;
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body?.detail === 'string') {
        msg = body.detail;
      } else if (body?.detail?.message) {
        msg = body.detail.message;
      }
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export const apiClient = {
  health: () => apiJson<HealthResponse>('/api/v1/health'),

  getCatalog: () => apiJson<LiveCatalogResponse>('/api/v1/catalog'),

  compileDsl: (source: string, dateStart: string, dateEnd: string) =>
    apiJson<CompileResult>('/api/v1/dsl/compile', {
      method: 'POST',
      body: JSON.stringify({ source, dateStart, dateEnd }),
    }),

  compileAccountDsl: (source: string) =>
    apiJson<AccountDslCompileResult>('/api/v1/dsl/compile-account', {
      method: 'POST',
      body: JSON.stringify({ source }),
    }),

  runDualAudit: (source: string, universe: UniverseConfig) =>
    apiJson<DualAuditReport>('/api/v1/dsl/audit', {
      method: 'POST',
      body: JSON.stringify({ source, universe }),
    }),

  evaluateFactor: (
    factorName: string,
    source: string,
    universe: UniverseConfig,
    trialsCount: number
  ) =>
    apiJson<FactorResearchReport & { telemetry?: { totalMs: number; loadMs: number; cacheHit: boolean; rowsLoaded: number } }>(
      '/api/v1/research/evaluate',
      {
        method: 'POST',
        body: JSON.stringify({ factorName, source, universe, trialsCount }),
      }
    ),

  runTradingBacktest: (
    dslModules: Record<DslRole, string>,
    universe: UniverseConfig,
    config: TradingSystemConfig
  ) =>
    apiJson<TradingBacktestReport & { telemetry?: { totalMs: number; loadMs: number; cacheHit: boolean; rowsLoaded: number } }>(
      '/api/v1/trading/backtest',
      {
        method: 'POST',
        body: JSON.stringify({ dslModules, universe, config }),
      }
    ),

  listDiskProjects: () =>
    apiJson<{ projectsDir: string; projects: DiskProjectSummary[] }>('/api/v1/projects'),

  loadDiskProject: (fileName: string) =>
    apiJson<{ fileName: string; path: string; project: AlphaFinderProjectFile }>(
      `/api/v1/projects/${encodeURIComponent(fileName)}`
    ),

  saveDiskProject: (fileName: string, project: AlphaFinderProjectFile) =>
    apiJson<{ saved: boolean; fileName: string; path: string }>('/api/v1/projects/save', {
      method: 'POST',
      body: JSON.stringify({ fileName, project }),
    }),
};
