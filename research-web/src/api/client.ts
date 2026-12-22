export type ProviderKind = 'STRUCTURED_ENGINE' | 'GEMINI' | 'OPENAI_COMPAT' | 'ANTHROPIC';
export type UniverseTier = 'LARGE_CAP_CORE' | 'TWO_TIER_FAST' | 'BROAD_US';

export interface LlmConfigSafe {
  provider: ProviderKind;
  hasApiKey: boolean;
  baseUrl: string;
  plannerModel: string;
  synthesizerModel: string;
  temperature: number;
  batchSize?: number;
  detectedEnvKeys: {
    GEMINI: boolean;
    OPENAI_COMPAT: boolean;
    ANTHROPIC: boolean;
  };
}

export interface LlmUsageSummary {
  totalCalls: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  costPerAdmittedUsd: number;
  avgLatencyMs: number;
}

export interface LlmTestResult {
  ok: boolean;
  provider: string;
  model: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  replyPreview: string;
  error: string | null;
}

export interface PodSpecAndRuntime {
  workerId: string;
  name: string;
  subtitle: string;
  domainRole: 'ALPHA_POD' | 'COMBINER_POD' | 'RISK_OVERLAY_POD';
  description: string;
  defaultEnabled: boolean;
  defaultBudget: number;
  maxConsecutiveFailures: number;
  allowedFields: string[];
  requiredAnyFields: string[];
  ablationFields: string[];
  preferredOperators: string[];
  minWindowRequired: number | null;
  maxAstOperators: number;
  thresholds: {
    minL1AbsIc: number;
    minL1AbsTstat: number;
    minBreakevenBps: number;
    maxDailyTurnover: number;
    maxSizeCorr: number;
    maxCrossPodCorr: number;
    minEraConsistency: number;
    minCliffRetention: number;
  };
  indices: string[];
  splits: {
    generation_id: string;
    l1_train_start: string;
    l1_train_end: string;
    l2_val_start: string;
    l2_val_end: string;
    l3_holdout_start: string;
    l3_holdout_end: string;
    l4_vault_start: string;
    l4_vault_end: string;
    embargo_days: number;
  };
  runtime: {
    workerId: string;
    enabled: boolean;
    budget: number;
    universeTier?: UniverseTier;
    strictCostGate?: boolean;
    usedBudget: number;
    admittedCount: number;
    consecutiveFailures: number;
    status: string;
    currentAction: string;
    lastEnvelope: Record<string, unknown> | null;
  };
  stats: {
    trials: number;
    admitted: number;
    s0Rejected: number;
    s1Rejected: number;
    s2Rejected: number;
    contrastivePairs?: number;
    playbookRules?: number;
  };
}

export interface OrchestratorEvent {
  id: number;
  workerId: string;
  level: string;
  message: string;
  createdAt: string;
}

export interface StatusSnapshot {
  running: boolean;
  dbWatermark: string;
  globalTrials: number;
  admittedTotal: number;
  llmConfig: LlmConfigSafe;
  llmUsage?: LlmUsageSummary;
  pods: PodSpecAndRuntime[];
  recentEvents: OrchestratorEvent[];
}

export interface BlindTierReport {
  tier: 'L3' | 'L4';
  dateRange: string;
  directionFrozen: number;
  status: 'PASS' | 'FAIL';
  rankIc: number;
  icir: number;
  nwT: number;
  lsAnnRet: number;
  lsSharpe: number;
  turnover: number;
  breakevenBps: number;
  coverage: number;
  eraConsistency: number;
  rowsEvaluated: number;
}

export interface AdmittedFactor {
  factorId: string;
  trialId: number;
  workerId: string;
  generationId: string;
  name: string;
  hypothesis: string;
  expression: string;
  astHash: string;
  dirHash: string;
  direction: number;
  indices: string[];
  l1RankIc: number;
  l1Icir: number;
  l1NwT: number;
  l1Turnover: number;
  l1BreakevenBps: number;
  l1NetLsSharpe?: number | null;
  l1VolCorr?: number | null;
  l2RankIc: number;
  l2Icir: number;
  cliffRetention: number;
  eraConsistency: number;
  sp500RankIc: number | null;
  r2000RankIc: number | null;
  globalDsr: number;
  maxCrossPodCorr: number;
  ablationCorr: number | null;
  exportedProjectFile: string | null;
  isProduction?: boolean;
  l3Unlocked: boolean;
  l3Report: BlindTierReport | null;
  l4Unlocked: boolean;
  l4Contaminated: boolean;
  l4Report: BlindTierReport | null;
  createdAt: string;
}

export interface TrialRecord {
  trialId: number;
  globalTrialNo: number;
  podTrialNo: number;
  workerId: string;
  generationId: string;
  providerMode: string;
  hypothesis: string;
  expression: string;
  astHash: string;
  dirHash: string;
  stageReached: string;
  status: string;
  rejectCode: string | null;
  rejectReason: string | null;
  l1RankIc: number | null;
  l1Icir: number | null;
  l1NwT: number | null;
  l1Turnover: number | null;
  l1BreakevenBps: number | null;
  l1Coverage: number | null;
  ablationCorr: number | null;
  maxPodCorr: number | null;
  nearestFactorId: string | null;
  l2SignPreserved: boolean | null;
  l2RankIc: number | null;
  cliffRetention: number | null;
  eraConsistency: number | null;
  dualAuditPassed: boolean | null;
  diagnosisEnvelope: Record<string, unknown>;
  parentTrialId?: number | null;
  mutationType?: string;
  operators?: string[];
  fields?: string[];
  elapsedMs: number;
  createdAt: string;
}

export interface WorkerColdMemorySummary {
  workerId: string;
  name: string;
  trials: number;
  admitted: number;
  contrastivePairs: number;
  playbookRules: number;
}

export interface ContrastiveSideMetrics {
  trialId: number;
  podTrialNo: number;
  status: string;
  stage: string;
  rejectCode: string | null;
  l1RankIc: number | null;
  l1NwT: number | null;
  l1Icir: number | null;
  l1Turnover: number | null;
  l1BreakevenBps: number | null;
  l1SizeCorr: number | null;
  eraConsistency: number | null;
  cliffRetention: number | null;
  l2SignPreserved: boolean | null;
}

export interface ContrastivePair {
  id: number;
  workerId: string;
  pairKind: 'EVOLUTION_UPGRADE' | 'EVOLUTION_REGRESSION' | 'POSITIVE_VS_NEGATIVE' | 'GRADIENT_CONTRAST' | string;
  anchorTrialId: number;
  contrastTrialId: number;
  anchorExpr: string;
  contrastExpr: string;
  anchorMetrics: ContrastiveSideMetrics;
  contrastMetrics: ContrastiveSideMetrics;
  deltaSummary: {
    deltaIc: number;
    deltaNwT: number;
    deltaTurnover: number;
    deltaBreakevenBps: number;
    addedOps: string[];
    removedOps: string[];
    addedFields: string[];
    removedFields: string[];
    structuralSimilarity: number;
  };
  attributionLesson: string;
  confidenceScore: number;
  createdAt: string;
}

export interface NearMissItem {
  trialId: number;
  podTrialNo: number;
  stageReached: string;
  rejectCode: string | null;
  expression: string;
  hypothesis: string;
  l1RankIc: number | null;
  l1NwT: number | null;
  l1Turnover: number | null;
  l1BreakevenBps: number | null;
  l1SizeCorr: number | null;
  repairAction: string;
  repairHint: string;
  repairAttempts: number;
}

export interface OperatorScoreItem {
  operator: string;
  trials: number;
  admitted: number;
  winRate: number;
  meanL1Ic: number;
  meanNwT: number;
  topRejectCode: string | null;
}

export interface PlaybookRule {
  id: number;
  workerId: string;
  ruleKind: 'KEEP_PATTERN' | 'AVOID_PATTERN' | 'NEAR_MISS_FIX' | string;
  ruleText: string;
  evidence: Record<string, unknown>;
  winRate: number | null;
  meanIc: number | null;
  updatedAt: string;
}

export interface ColdMemoryDossier {
  workerId: string;
  workerName: string;
  totalTrials: number;
  admittedCount: number;
  firewallAudit: {
    containsL3: boolean;
    containsL4: boolean;
    tierScope: string;
  };
  ucbStrategy?: {
    recommendedArm: string;
    totalPulls: number;
    arms: Array<{
      arm: string;
      pulls: number;
      meanReward: number;
      ucbScore: number;
      eligible: boolean;
    }>;
  };
  hotTrajectory: Array<{
    trialId: number;
    podTrialNo: number;
    parentTrialId: number | null;
    mutationType: string;
    stageReached: string;
    status: string;
    rejectCode: string | null;
    expression: string;
    hypothesis: string;
    l1RankIc: number | null;
    l1NwT: number | null;
    l1Turnover: number | null;
    l1BreakevenBps: number | null;
    l2SignPreserved: boolean | null;
  }>;
  positiveAnchors: Array<{
    trialId: number;
    podTrialNo: number;
    status: string;
    expression: string;
    hypothesis: string;
    l1RankIc: number | null;
    l1NwT: number | null;
    l1Icir: number | null;
    l1Turnover: number | null;
    l1BreakevenBps: number | null;
    cliffRetention: number | null;
    eraConsistency: number | null;
    l2SignPreserved: boolean | null;
  }>;
  nearMissQueue: NearMissItem[];
  contrastivePairs: ContrastivePair[];
  operatorScoreboard: OperatorScoreItem[];
  playbookRules: PlaybookRule[];
  groupedFailureZones: Array<{
    category: string;
    count: number;
    latestLesson: string;
    sampleExpr: string;
  }>;
  promptPreview: string;
}

export interface GraveyardItem {
  id: number;
  workerId: string;
  dirHash: string;
  expression: string;
  category: string;
  lesson: string;
  createdAt: string;
}

export interface CorrelationMatrix {
  labels: string[];
  values: number[][];
}

export interface MultiSleeveResult {
  directionMode: string;
  allocationMethod: string;
  dateRange: string;
  rowsEvaluated: number;
  dropoutBufferPct?: number;
  signalSmoothSpan?: number;
  finalWeights?: number[];
  crossedSummary: {
    annRet: number;
    annVol: number;
    sharpe: number;
    maxDd: number;
    avgTurnover: number;
    finalNav: number;
  };
  uncrossedSummary: {
    annRet: number;
    annVol: number;
    sharpe: number;
    maxDd: number;
    avgTurnover: number;
    finalNav: number;
  };
  compositeSummary?: {
    annRet: number;
    annVol: number;
    sharpe: number;
    maxDd: number;
    avgTurnover: number;
    finalNav: number;
  };
  internalCrossingBenefit: {
    turnoverReductionPct: number;
    costSavedBpsPerYear: number;
    sharpeLift: number;
  };
  sleeves: Array<{
    factorId: string;
    workerId: string;
    name: string;
    capitalWeightPct: number;
    annRet: number;
    annVol: number;
    sharpe: number;
    maxDd: number;
    avgTurnover: number;
    finalNav: number;
  }>;
  correlationMatrix: CorrelationMatrix;
  navSeries: Array<{
    date: string;
    crossedNav: number;
    uncrossedNav: number;
    compositeNav?: number;
  }>;
}

export interface CompositeExportResult {
  fileName: string;
  expression: string;
  factorIds: string[];
  weights: number[];
  openUrl5173: string;
}

async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const b = await res.json();
      if (typeof b?.detail === 'string') msg = b.detail;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export const researchApi = {
  getStatus: () => reqJson<StatusSnapshot>('/api/v1/status'),

  patchPod: (
    workerId: string,
    body: {
      enabled?: boolean;
      budget?: number;
      universeTier?: UniverseTier;
      strictCostGate?: boolean;
    }
  ) =>
    reqJson(`/api/v1/pods/${encodeURIComponent(workerId)}/config`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateLlmConfig: (body: {
    provider: ProviderKind;
    apiKey?: string;
    baseUrl?: string;
    plannerModel?: string;
    synthesizerModel?: string;
    temperature?: number;
    batchSize?: number;
  }) =>
    reqJson<LlmConfigSafe>('/api/v1/llm/config', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  testLlm: (body: {
    provider?: ProviderKind;
    apiKey?: string;
    baseUrl?: string;
    plannerModel?: string;
    synthesizerModel?: string;
  }) =>
    reqJson<LlmTestResult>('/api/v1/llm/test', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  startOrchestrator: (workerIds?: string[]) =>
    reqJson('/api/v1/orchestrator/start', {
      method: 'POST',
      body: JSON.stringify({ workerIds: workerIds ?? null }),
    }),

  stopOrchestrator: () => reqJson('/api/v1/orchestrator/stop', { method: 'POST' }),

  resetOrchestrator: (preserveColdMemory = false) =>
    reqJson('/api/v1/orchestrator/reset', {
      method: 'POST',
      body: JSON.stringify({ preserveColdMemory }),
    }),

  getMemorySummaries: () => reqJson<{ workers: WorkerColdMemorySummary[] }>('/api/v1/memory'),

  getWorkerMemory: (workerId: string) =>
    reqJson<ColdMemoryDossier>(`/api/v1/memory/${encodeURIComponent(workerId)}`),

  getTrials: (workerId?: string) =>
    reqJson<{ counts: { globalTrials: number }; trials: TrialRecord[]; graveyard: GraveyardItem[] }>(
      workerId ? `/api/v1/trials?worker_id=${encodeURIComponent(workerId)}` : '/api/v1/trials'
    ),

  getLibrary: () => reqJson<{ factors: AdmittedFactor[] }>('/api/v1/library'),

  getLibraryCorrelation: () => reqJson<CorrelationMatrix>('/api/v1/library/correlation'),

  unlockBlindTier: (factorId: string, tier: 'L3' | 'L4') =>
    reqJson<BlindTierReport>(`/api/v1/library/${encodeURIComponent(factorId)}/unlock`, {
      method: 'POST',
      body: JSON.stringify({ tier }),
    }),

  promoteFactor: (factorId: string, promoted: boolean) =>
    reqJson<AdmittedFactor>(`/api/v1/library/${encodeURIComponent(factorId)}/promote`, {
      method: 'POST',
      body: JSON.stringify({ promoted }),
    }),

  runMultiSleeve: (body: {
    factorIds: string[];
    directionMode: 'LONG_SHORT' | 'LONG_ONLY';
    allocationMethod: 'ROBUST_RISK_BUDGET' | 'EQUAL_WEIGHT';
    sizingMode?: 'INVERSE_VOL_20D' | 'EQUAL_WEIGHT';
    maxSectorWeightPct?: number;
    dateStart: string;
    dateEnd: string;
    topK: number;
    rebalanceEvery: number;
    oneWayCostBps: number;
    dropoutBufferPct: number;
    signalSmoothSpan: number;
  }) =>
    reqJson<MultiSleeveResult>('/api/v1/combiner/run', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  exportComposite: (body: {
    factorIds: string[];
    weights?: number[];
    directionMode: 'LONG_SHORT' | 'LONG_ONLY';
    dateStart: string;
    dateEnd: string;
    topK: number;
    dropoutBufferPct: number;
    signalSmoothSpan: number;
  }) =>
    reqJson<CompositeExportResult>('/api/v1/combiner/export', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};
