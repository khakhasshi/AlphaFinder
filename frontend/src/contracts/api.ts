/**
 * AlphaFinder Frontend-Driven API & Domain Contracts (v0.1)
 *
 * These TypeScript types define the exact request/response payloads that the
 * Python (uv + DuckDB + Polars + FastAPI) backend will implement 1-to-1.
 */

export type NavSection =
  | 'catalog'
  | 'dsl'
  | 'research'
  | 'trading'
  | 'ledger';

export type SortType =
  | 'AdjPrice'
  | 'LogAdjPrice'
  | 'AdjVolume'
  | 'AnchorInvariant'
  | 'Category'
  | 'Bool'
  | 'Scalar';

export type FieldClock = 'PRE_OPEN_T' | 'OPEN_T' | 'CLOSE_T';

export type DslRole =
  | 'entry_alpha'
  | 'exit_signal'
  | 'sizing_feature'
  | 'regime_feature';

export type DirectionMode = 'LONG_SHORT' | 'LONG_ONLY';

export type ExecutionPriceMode = 'NEXT_OPEN' | 'NEXT_SAFE_VWAP' | 'NEXT_CLOSE';

export type SizingMethod =
  | 'EQUAL_WEIGHT'
  | 'RANK_WEIGHT'
  | 'INVERSE_VOL_20D'
  | 'RISK_PARITY'
  | 'HALF_KELLY'
  | 'ATR_RISK'
  | 'ROBUST_RISK_BUDGET';

export type FeeProfile = 'BPS_LINEAR' | 'IBKR_PRO_FIXED';

// ---------------------------------------------------------------------------
// Layer 1: Read-Only Data Catalog & PIT Universe
// ---------------------------------------------------------------------------

export interface DataSourceWatermark {
  rootPath: string;
  duckdbPath: string;
  parquetPath: string;
  accessMode: 'READ_ONLY';
  qaStatus: 'SYNTHETIC' | 'UNVERIFIED';
  dateStart: string;
  dateEnd: string;
  tradingDays: number;
  dailyCleanRows: number;
  quarantinedRows: number;
  entityEpochs: number;
  uniqueTickers: number;
  reusedTickers: number;
  activeEntities: number;
  delistedEntities: number;
  delistedWithUtcPct: number;
  nextScheduledUpdateEt: string;
  invariants: Array<{ label: string; value: string; ok: boolean }>;
}

export interface TableCatalogItem {
  name: string;
  kind: 'VIEW' | 'TABLE' | 'BLOCKED_STATIC';
  category:
    | 'CORE_DAILY'
    | 'ENTITY_PIT'
    | 'CORP_ACTION'
    | 'SHORT_FLOW'
    | 'FUNDAMENTAL_MACRO'
    | 'AUDIT'
    | 'ISOLATED_STATIC';
  columns: number;
  rows: number;
  dateRange: string;
  primaryKey: string;
  pitRule: string;
  allowedInBacktest: boolean;
  notes: string;
}

export interface FieldSpec {
  name: string;
  sourceTable: string;
  dtype: string;
  sortType: SortType;
  clock: FieldClock;
  coverageStart: string;
  coverageEnd: string | null; // null means ongoing through latest trading date
  pitAlignment: string;
  description: string;
  warning?: string;
}

export interface BlockedStaticField {
  name: string;
  sourceTable: string;
  reason: string;
}

export interface UniverseConfig {
  indices: Array<'SP500' | 'NDX100' | 'R2000'>;
  dateStart: string;
  dateEnd: string;
  minRawPrice: number;
  minAdv20Usd: number;
  excludeOtc: boolean;
  excludeZeroVol: boolean;
  excludeVwapOutliersForVwapExec: boolean;
  filterLagDays: 0 | 1;
}

// ---------------------------------------------------------------------------
// Layer 2 & 3: Safe DSL Compiler, DAG Planner & Causality Audits
// ---------------------------------------------------------------------------

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export type DiagnosticGate =
  | 'SYNTAX'
  | 'WHITELIST'
  | 'STATIC_FIREWALL'
  | 'CAUSALITY'
  | 'ANCHOR_INVARIANCE'
  | 'TYPE_SYSTEM'
  | 'COVERAGE';

export interface CompilerDiagnostic {
  severity: DiagnosticSeverity;
  gate: DiagnosticGate;
  code: string;
  message: string;
  line: number;
  col: number;
  length: number;
  suggestion?: string;
}

export type DagStageKind = 'INPUT' | 'EL' | 'TS' | 'CS' | 'GROUP' | 'OUTPUT';

export interface DagNode {
  id: string;
  label: string;
  op: string;
  stageIndex: number;
  stageKind: DagStageKind;
  sortType: SortType;
  clock: FieldClock;
  warmupDays: number;
  inputs: string[];
  cseReuseCount: number;
  partitionKey: string;
}

export interface DagStage {
  stageIndex: number;
  kind: DagStageKind;
  partitionKey: string;
  universeScoped: boolean;
  nodes: DagNode[];
}

export interface CompileResult {
  ok: boolean;
  source: string;
  canonicalHash: string;
  directionInvariantHash?: string;
  diagnostics: CompilerDiagnostic[];
  gateSummary: {
    whitelist: 'PASS' | 'FAIL';
    causality: 'PASS' | 'FAIL';
    anchorInvariance: 'PASS' | 'FAIL';
    typeAndClock: 'PASS' | 'FAIL';
  };
  outputSort: SortType | null;
  effectiveClock: FieldClock | null;
  earliestExecution: string | null;
  warmupDays: number;
  fieldsUsed: FieldSpec[];
  effectiveCoverageStart: string | null;
  effectiveCoverageEnd: string | null;
  dagNodes: DagNode[];
  dagStages: DagStage[];
  cseSavedNodes: number;
  polarsPlanLines: string[];
}

export interface AccountDslCompileResult {
  ok: boolean;
  diagnostics: CompilerDiagnostic[];
  referencedVars: string[];
  normalizedExpr: string;
}

export interface PrefixCutCheck {
  cutDate: string;
  evaluatedRows: number;
  maxAbsDiff: number;
  nanMismatchCount: number;
  status: 'PASS' | 'FAIL';
  elapsedMs: number;
}

export interface ReAnchorPerturbCheck {
  cutDate: string;
  perturbedEntities: number;
  scaleRange: string;
  maxAbsDiffBeforeCut: number;
  status: 'PASS' | 'FAIL';
  elapsedMs: number;
}

export interface DualAuditReport {
  astHash: string;
  runAt: string;
  dbWatermark: string;
  prefixInvariance: {
    status: 'VERIFIED' | 'FAILED';
    certificateLabel: 'prefix_invariance_verified';
    cuts: PrefixCutCheck[];
  };
  reAnchoring: {
    status: 'VERIFIED' | 'FAILED';
    certificateLabel: 'anchor_invariance_verified';
    checks: ReAnchorPerturbCheck[];
  };
  computeTelemetry: {
    rowsScanned: number;
    entitiesActive: number;
    polarsThreads: number;
    compileMs: number;
    execMs: number;
    peakMemoryMb: number;
    totalApiMs?: number;
    loadMs?: number;
    cacheHit?: boolean;
  };
}

// ---------------------------------------------------------------------------
// Layer 4: Institutional Single-Factor Research Diagnostics
// ---------------------------------------------------------------------------

export interface FactorResearchReport {
  factorName: string;
  expression: string;
  astHash: string;
  universeLabel: string;
  sampleRange: string;
  execContract: string;
  monotonicity?: number;
  purgeEmbargoSessions?: number;
  telemetry?: {
    totalMs: number;
    loadMs: number;
    cacheHit: boolean;
    rowsLoaded: number;
  };
  headline: {
    rankIcMean: number;
    pearsonIcMean: number;
    rankIcIr: number;
    nwTStat: number;
    positiveIcRate: number;
    longShortAnnRet: number;
    longShortSharpe: number;
    longShortMaxDd: number;
    avgDailyCoverage: number;
    avgDailyTurnover: number;
    signalAutoCorr1d: number;
    deflatedSharpeRatio: number;
    trialsCount: number;
    pboEstimate: number;
    costBreakevenBps?: number;
  };
  splitMetrics: Array<{
    split: 'TRAIN' | 'VALIDATION' | 'HOLDOUT';
    range: string;
    rankIc: number;
    icIr: number;
    nwT: number;
    lsSharpe: number;
    annRet: number;
    maxDd: number;
    coverage: number;
  }>;
  icSeries: Array<{
    date: string;
    rankIc: number;
    rolling63dIc: number;
    cumRankIc: number;
  }>;
  quantiles: Array<{
    bucket: string;
    annRet: number;
    annVol: number;
    sharpe: number;
    avgTurnover: number;
    avgDollarVolM: number;
  }>;
  quantileNav: Array<{
    date: string;
    q1: number;
    q3: number;
    q5: number;
    q8: number;
    q10: number;
    lsSpread: number;
  }>;
  alphaDecay: Array<{
    horizonDays: number;
    rankIc: number;
    icIr: number;
    netRetBps: number;
    autoCorr: number;
  }>;
  annualStats: Array<{
    year: number;
    rankIc: number;
    icIr: number;
    lsRet: number;
    lsSharpe: number;
    maxDd: number;
    coverage: number;
    avgNames: number;
  }>;
  sectorAttribution: Array<{
    sicGroup: string;
    avgWeightPct: number;
    rankIc: number;
    lsContribBps: number;
  }>;
  styleCorrelations: Array<{
    factor: string;
    corr: number;
    status: 'LOW' | 'MODERATE' | 'HIGH';
  }>;
}

// ---------------------------------------------------------------------------
// Layer 5: Modular Trading System Backtest Engine
// ---------------------------------------------------------------------------

export interface TradingSystemConfig {
  direction: DirectionMode;
  rebalanceFreq: 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
  // Module B: Entry / Exit Gate & Composable Exit Policy (Step-Event V2)
  topKLong: number;
  topKShort: number;
  dropoutBufferPct: number;
  enableExitDsl: boolean;
  hardStopLossPct: number | null;
  fixedTakeProfitPct?: number | null;
  trailingStopPct: number | null;
  atrStopMultiple?: number | null;
  atrTakeProfitMultiple?: number | null;
  atrTrailingMultiple?: number | null;
  breakEvenActivationPct?: number | null;
  timeStopSessions?: number | null;
  intrabarConflictPolicy?: 'conservative' | 'optimistic';
  minHoldDays: number;
  // Module C: Money Management / Sizing
  enableSizingModule: boolean;
  sizingMethod: SizingMethod;
  maxSingleWeightPct: number;
  riskPerPositionPct?: number;
  // Module D: Account Risk Manager + Stateful Circuit Breaker
  enableRiskModule: boolean;
  enableDrawdownThrottle: boolean;
  ddThrottleStartPct: number;
  ddThrottleScale: number;
  portfolioStopDrawdownPct?: number | null;
  portfolioDailyLossPct?: number | null;
  riskCooldownSessions?: number;
  enableVolTarget: boolean;
  targetAnnVolPct: number;
  enableMacroRegimeOverlay: boolean;
  maxSectorWeightPct: number;
  maxAdvParticipationPct: number;
  maxDailyTurnoverPct: number;
  cashBufferPct?: number;
  accountRiskDsl: string;
  // Module E: Execution, Broker Fee Schedule & Delisting Liquidation
  execPriceMode: ExecutionPriceMode;
  feeProfile?: FeeProfile;
  commissionBps: number;
  fixedSlippageBps: number;
  impactCoeffK: number;
  borrowCostBpsAnn: number;
  useYield3mForCash: boolean;
  delistingHaircutPct: number;
}

export interface AblationStageRow {
  stage: string;
  tag: string;
  annRet: number;
  annVol: number;
  sharpe: number;
  sortino: number;
  calmar: number;
  maxDd: number;
  avgTurnover: number;
  totalCostDragBps: number;
  delistDragBps: number;
  deltaSharpe: number;
  deltaMaxDd: number;
}

export interface RiskTriggerEvent {
  date: string;
  rule:
    | 'DD_THROTTLE'
    | 'VOL_TARGET'
    | 'MACRO_REGIME'
    | 'SECTOR_CAP'
    | 'ADV_CAP'
    | 'TRAILING_STOP'
    | 'TURNOVER_CAP';
  severity: 'INFO' | 'WARN' | 'BRAKE';
  metricSnapshot: string;
  leverageBefore: number;
  leverageAfter: number;
  affectedCount: number;
  actionSummary: string;
}

export interface DelistingSettlementRow {
  entityId: string;
  ticker: string;
  companyName: string;
  epochEnd: string;
  delistedUtc: string;
  side: 'LONG' | 'SHORT';
  shares: number;
  lastRawPrice: number;
  haircutPct: number;
  settlementPrice: number;
  realizedPnlUsd: number;
  navImpactBps: number;
}

export interface RoundTripRow {
  entityId: string;
  ticker: string;
  side: 'LONG' | 'SHORT';
  entryDate: string;
  exitDate: string;
  holdingSessions: number;
  netReturnPct: number;
  netPnlUsd: number;
  maePct: number;
  mfePct: number;
  exitReason: string;
}

export interface TradeStatsSummary {
  closedLots: number;
  winRate: number | null;
  profitFactor: number | null;
  avgHoldSessions: number;
  avgMaePct: number;
  avgMfePct: number;
  intrabarAmbiguities: number;
  circuitBreakerTriggers: number;
  circuitBreakerRearms: number;
  riskOffDays: number;
  maxRiskCycleDd: number;
  unallocatedFinancingBps: number;
  disclosure: string;
}

export interface BootstrapQuantiles {
  mean: number;
  p05: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
}

export interface MonteCarloReport {
  protocol: string;
  status: string;
  simulations: number;
  blockSize: number;
  probLoss: number;
  probDdExceed20: number;
  cagr: BootstrapQuantiles;
  sharpe: BootstrapQuantiles;
  maxDd: BootstrapQuantiles;
}

export interface RollingStabilityPoint {
  date: string;
  rolling12mCagr: number;
  rolling12mSharpe: number;
  rolling12mMaxDd: number;
  rolling24mSharpe: number | null;
}

export interface TradingBacktestReport {
  configHash: string;
  direction: DirectionMode;
  telemetry?: {
    totalMs: number;
    loadMs: number;
    cacheHit: boolean;
    rowsLoaded: number;
  };
  summary: {
    annRet: number;
    excessAnnRet: number;
    annVol: number;
    sharpe: number;
    sortino: number;
    calmar: number;
    maxDd: number;
    maxDdDurationDays: number;
    winDayRate: number;
    avgGrossLeverage: number;
    avgNetExposure: number;
    avgDailyTurnover: number;
    costDragAnnBps: number;
    cashInterestAnnBps: number;
    delistingEventsCount: number;
    delistingDragBps: number;
    riskThrottleActiveDaysPct: number;
    finalNav: number;
    benchmarkFinalNav: number;
  };
  tradeStats?: TradeStatsSummary;
  ablation: AblationStageRow[];
  timeSeries: Array<{
    date: string;
    systemNav: number;
    bareAlphaNav: number;
    benchmarkNav: number;
    systemDd: number;
    bareAlphaDd: number;
    grossLeverage: number;
    netExposure: number;
    riskMultiplier: number;
    rollingVol20d: number;
  }>;
  monthlyReturns: Array<{
    year: number;
    months: Array<number | null>;
    ytd: number;
  }>;
  riskLogs: RiskTriggerEvent[];
  delistingLedger: DelistingSettlementRow[];
  roundTripLedger?: RoundTripRow[];
  monteCarlo?: MonteCarloReport;
  rollingStability?: RollingStabilityPoint[];
  e2ePrefixAudit: {
    status: 'VERIFIED' | 'FAILED';
    cutsTested: number;
    maxNavDiff: number;
    maxHoldingWeightDiff: number;
    tradeFillMismatch: number;
    riskEventMismatch: number;
  };
}

// ---------------------------------------------------------------------------
// Layer 6: Experiment Ledger
// ---------------------------------------------------------------------------

export interface ExperimentRunRecord {
  runId: string;
  trialIndex: number;
  createdAt: string;
  name: string;
  direction: DirectionMode;
  universe: string;
  dateRange: string;
  entryDsl: string;
  astHash: string;
  configHash: string;
  dbWatermark: string;
  auditStatus: 'VERIFIED_ALL' | 'PREFIX_ONLY' | 'BLOCKED';
  rankIc: number;
  icIr: number;
  netSharpe: number;
  annRet: number;
  maxDd: number;
  dsr: number;
  avgTurnover: number;
  tags: string[];
  notes: string;
}
