import {
  Play,
  Square,
  RotateCcw,
  Bot,
  Activity,
  ShieldCheck,
  CheckCircle2,
  PauseCircle,
  AlertCircle,
  Clock,
} from 'lucide-react';
import type { PodSpecAndRuntime, StatusSnapshot, UniverseTier } from '../api/client';

interface PodControlViewProps {
  status: StatusSnapshot | null;
  onStart: () => void;
  onStop: () => void;
  onReset: (preserveColdMemory: boolean) => void;
  onOpenLlmModal: () => void;
  onPatchPod: (
    workerId: string,
    body: {
      enabled?: boolean;
      budget?: number;
      universeTier?: UniverseTier;
      strictCostGate?: boolean;
    }
  ) => void;
  onGoToVault: () => void;
  onInspectWorkerMemory: (workerId: string) => void;
}

function PodStatusPill({ state }: { state: string }) {
  if (state === 'RUNNING') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
        <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-pulse" /> 运行中
      </span>
    );
  }
  if (state === 'WAITING_A1') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-50 text-sky-700 border border-sky-200">
        <Clock className="w-3 h-3" /> Phase A2 待命
      </span>
    );
  }
  if (state === 'DONE') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3 h-3" /> 已完成
      </span>
    );
  }
  if (state === 'COOLDOWN_EXHAUSTED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
        <PauseCircle className="w-3 h-3" /> 连续受阻休眠
      </span>
    );
  }
  if (state === 'ERROR') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
        <AlertCircle className="w-3 h-3" /> 异常
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
      <Clock className="w-3 h-3" /> 待机
    </span>
  );
}

function PodCard({
  pod,
  runningGlobal,
  onPatch,
  onInspectMemory,
}: {
  pod: PodSpecAndRuntime;
  runningGlobal: boolean;
  onPatch: (body: {
    enabled?: boolean;
    budget?: number;
    universeTier?: UniverseTier;
    strictCostGate?: boolean;
  }) => void;
  onInspectMemory: () => void;
}) {
  const pct = pod.runtime.budget > 0 ? Math.min(100, (pod.runtime.usedBudget / pod.runtime.budget) * 100) : 0;
  return (
    <div
      className={`enterprise-card p-4 flex flex-col justify-between gap-3 transition-all ${
        pod.runtime.enabled ? 'border-[#DCE3F0]' : 'opacity-65 bg-[#FAFBFD]'
      }`}
    >
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[14px] font-semibold text-[#1D2129]">{pod.name}</span>
              <PodStatusPill state={pod.runtime.status} />
            </div>
            <div className="text-[11px] text-[#86909C] mt-0.5">{pod.subtitle}</div>
          </div>

          {/* Toggle Switch */}
          <button
            type="button"
            disabled={runningGlobal}
            onClick={() => onPatch({ enabled: !pod.runtime.enabled })}
            className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full transition-colors ${
              pod.runtime.enabled ? 'bg-[#4F46E5]' : 'bg-[#CBD5E1]'
            } disabled:opacity-50`}
          >
            <span
              className={`inline-block h-[16px] w-[16px] transform rounded-full bg-white shadow-xs transition-transform ${
                pod.runtime.enabled ? 'translate-x-[18px]' : 'translate-x-[2px]'
              }`}
            />
          </button>
        </div>

        <p className="text-[12px] text-[#4E5969] leading-relaxed">{pod.description}</p>

        {/* Dedicated US_Equity Generation & Field Firewall */}
        <div className="p-2.5 rounded-md bg-[#F7F9FC] border border-[#EEF0F5] space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between gap-2 font-mono">
            <span className="text-[#6B7785]">专属时间世代</span>
            <span className="text-[#1664FF] font-medium">
              L1 {pod.splits.l1_train_start.slice(0, 4)}–{pod.splits.l1_train_end.slice(0, 4)} · L2{' '}
              {pod.splits.l2_val_start.slice(0, 4)}–{pod.splits.l2_val_end.slice(0, 4)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 font-mono text-[#86909C]">
            <span>盲测隔离 (LLM 不可见)</span>
            <span>
              L3 {pod.splits.l3_holdout_start.slice(0, 4)}–{pod.splits.l3_holdout_end.slice(0, 4)} · L4{' '}
              {pod.splits.l4_vault_start.slice(0, 4)}–{pod.splits.l4_vault_end.slice(0, 4)}
            </span>
          </div>
          <div className="flex flex-wrap gap-1 pt-1">
            {pod.allowedFields.slice(0, 7).map((f) => (
              <span
                key={f}
                className={`px-1.5 py-0.2 rounded font-mono text-[10px] border ${
                  pod.ablationFields.includes(f)
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-white border-[#E5E8EF] text-[#4E5969]'
                }`}
                title={pod.ablationFields.includes(f) ? 'Gate 5 消融必验核心字段' : '授权白名单字段'}
              >
                {f}
              </span>
            ))}
            {pod.allowedFields.length > 7 && (
              <span className="px-1.5 py-0.2 rounded font-mono text-[10px] bg-white border border-[#E5E8EF] text-[#86909C]">
                +{pod.allowedFields.length - 7}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Budget + Universe Tier + Strict Cost Gate + Live Telemetry */}
      <div className="space-y-2 pt-2 border-t border-[#EEF0F5]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <select
            disabled={runningGlobal}
            value={pod.runtime.universeTier ?? 'BROAD_US'}
            onChange={(e) => onPatch({ universeTier: e.target.value as UniverseTier })}
            className="px-2 py-0.5 enterprise-input font-mono text-[10.5px] disabled:bg-[#F7F8FA]"
            title="切换本赛道股票池容量档位：两级极速 S1 大盘快筛 → S2 全市场深度审计提速 3-4 倍"
          >
            <option value="TWO_TIER_FAST">两级极速 S1大盘→S2全市场 (3-4×)</option>
            <option value="LARGE_CAP_CORE">大盘核心 SP500+NDX100 (4×极速)</option>
            <option value="BROAD_US">全市场 SP500+NDX100+R2000</option>
          </select>

          <label className="inline-flex items-center gap-1.5 text-[#4E5969] cursor-pointer select-none">
            <input
              type="checkbox"
              disabled={runningGlobal}
              checked={Boolean(pod.runtime.strictCostGate)}
              onChange={(e) => onPatch({ strictCostGate: e.target.checked })}
              className="accent-[#4F46E5] w-3 h-3"
            />
            <span title="启用 5bps 单边扣费净夏普 > 0 且盈亏平衡 >= 5bps 严选门槛">严格扣费门(5bps)</span>
          </label>
        </div>

        <div className="flex items-center justify-between text-[11.5px]">
          <div className="flex items-center gap-2">
            <span className="text-[#6B7785]">本轮预算</span>
            <input
              type="number"
              min={1}
              max={40}
              disabled={runningGlobal}
              value={pod.runtime.budget}
              onChange={(e) => onPatch({ budget: Number(e.target.value) || 4 })}
              className="w-14 px-1.5 py-0.5 enterprise-input font-mono text-[11.5px] tabular-nums text-center disabled:bg-[#F7F8FA]"
            />
            <span className="font-mono text-[#86909C] tabular-nums">
              已用 {pod.runtime.usedBudget}/{pod.runtime.budget}
            </span>
          </div>
          <div className="font-mono tabular-nums text-[11px] flex items-center gap-2">
            <button
              type="button"
              onClick={onInspectMemory}
              title="查看本赛道专属冷记忆正反对照档案"
              className="px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-medium transition-colors"
            >
              冷记忆 {pod.stats.contrastivePairs ?? 0} 对照
            </button>
            <span className="text-[#009A29] font-semibold">晋级 {pod.stats.admitted}</span>
            <span className="text-[#86909C]">
              拦截 {pod.stats.s0Rejected + pod.stats.s1Rejected + pod.stats.s2Rejected}
            </span>
          </div>
        </div>

        <div className="h-1.5 bg-[#EEF1F6] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#4F46E5] rounded-full transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="text-[11px] text-[#6B7785] truncate font-mono" title={pod.runtime.currentAction}>
          → {pod.runtime.currentAction}
        </div>
      </div>
    </div>
  );
}

export function PodControlView({
  status,
  onStart,
  onStop,
  onReset,
  onOpenLlmModal,
  onPatchPod,
  onGoToVault,
  onInspectWorkerMemory,
}: PodControlViewProps) {
  const pods = status?.pods ?? [];
  const enabledCount = pods.filter((p) => p.runtime.enabled).length;
  const totalBudget = pods.filter((p) => p.runtime.enabled).reduce((a, p) => a + p.runtime.budget, 0);

  return (
    <div className="space-y-4">
      {/* Header & Global Command Bar */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[20px] font-semibold tracking-tight text-[#1D2129]">
              多专家 Pod 并行因子挖掘调度中心
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" /> 共享只读 US_Equity · 物理隔离 5173 内核
            </span>
          </div>
          <p className="text-[12px] text-[#6B7785] mt-1">
            7 个领域隔离专家 Pod 并发探索 · 三级递增漏斗（S0 静态/Gate5 → S1 极速快筛/消融/正交 → S2 双审计/悬崖/Era/L2）· L3/L4 对 AI 完全盲区
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onOpenLlmModal}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-[#F7F9FC] border border-[#D9DFE8] text-[12px] font-medium text-[#1D2129]"
          >
            <Bot className="w-4 h-4 text-[#4F46E5]" />
            <span>
              推理引擎：{status?.llmConfig.provider === 'STRUCTURED_ENGINE' ? '规则先验 ($0)' : status?.llmConfig.provider}
            </span>
          </button>

          {!status?.running ? (
            <button
              onClick={onStart}
              disabled={enabledCount === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-45 text-white text-[12.5px] font-medium shadow-xs"
            >
              <Play className="w-4 h-4" />
              <span>启动 {enabledCount} 个专家 Pod 并行研发</span>
            </button>
          ) : (
            <button
              onClick={onStop}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[12.5px] font-medium shadow-xs"
            >
              <Square className="w-3.5 h-3.5" />
              <span>优雅停止</span>
            </button>
          )}

          <button
            onClick={() => onReset(true)}
            disabled={status?.running}
            title="开启新一轮试验但保留所有 Worker 积累的冷记忆正反对照经验"
            className="px-2.5 py-2 rounded-lg bg-white hover:bg-indigo-50 disabled:opacity-40 border border-[#D9DFE8] text-[12px] font-medium text-[#4E5969] hover:text-[#4F46E5]"
          >
            留记忆重置
          </button>

          <button
            onClick={() => onReset(false)}
            disabled={status?.running}
            title="彻底清空当前研究账本、入库因子和全部冷记忆"
            className="p-2 rounded-lg bg-white hover:bg-rose-50 disabled:opacity-40 border border-[#D9DFE8] text-[#6B7785] hover:text-rose-600"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Global Governance KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="enterprise-card px-3.5 py-3 min-w-0">
          <div className="text-[11.5px] text-[#6B7785]">全局累计试验 (DSR N)</div>
          <div className="font-mono text-[20px] font-semibold text-[#4F46E5] tabular-nums mt-0.5">
            #{status?.globalTrials ?? 0}
          </div>
          <div className="text-[11px] text-[#86909C]">跨全 Pod 合并防稀释</div>
        </div>
        <div
          onClick={onGoToVault}
          className="enterprise-card px-3.5 py-3 min-w-0 cursor-pointer hover:border-emerald-300 transition-colors"
        >
          <div className="text-[11.5px] text-[#6B7785]">已过关入库因子</div>
          <div className="font-mono text-[20px] font-semibold text-[#009A29] tabular-nums mt-0.5">
            {status?.admittedTotal ?? 0}
          </div>
          <div className="text-[11px] text-[#1664FF]">进入人工 Gate B 终审 →</div>
        </div>
        <div className="enterprise-card px-3.5 py-3 min-w-0">
          <div className="text-[11.5px] text-[#6B7785]">启用 Pod / 预算</div>
          <div className="font-mono text-[20px] font-semibold text-[#1D2129] tabular-nums mt-0.5">
            {enabledCount} / {totalBudget}
          </div>
          <div className="text-[11px] text-[#86909C]">批量提案 {status?.llmConfig.batchSize ?? 3}x / 次</div>
        </div>
        <div className="enterprise-card px-3.5 py-3 min-w-0">
          <div className="text-[11.5px] text-[#6B7785]">LLM 成本 / Token</div>
          <div className="font-mono text-[16px] font-semibold text-[#1D2129] tabular-nums whitespace-nowrap mt-1">
            ${(status?.llmUsage?.estimatedCostUsd ?? 0).toFixed(3)}
          </div>
          <div className="text-[11px] text-[#86909C] truncate mt-0.5">
            {status?.llmUsage && status.llmUsage.totalTokens > 0
              ? `${(status.llmUsage.totalTokens / 1000).toFixed(1)}k tok · $${status.llmUsage.costPerAdmittedUsd.toFixed(3)}/因子`
              : '$0 · 离线规则先验'}
          </div>
        </div>
        <div className="enterprise-card px-3.5 py-3 min-w-0">
          <div className="text-[11.5px] text-[#6B7785]">跨赛道正交红线</div>
          <div className="font-mono text-[15.5px] font-semibold text-[#1D2129] tabular-nums whitespace-nowrap mt-1">
            |r| ≤ 0.70
          </div>
          <div className="text-[11px] text-[#86909C] mt-0.5">重启自动回载防克隆</div>
        </div>
        <div className="enterprise-card px-3.5 py-3 min-w-0">
          <div className="text-[11.5px] text-[#6B7785]">只读实库水位</div>
          <div className="font-mono text-[15px] font-semibold text-[#1D2129] tabular-nums whitespace-nowrap mt-1">
            {status?.dbWatermark ?? '—'}
          </div>
          <div className="text-[11px] text-[#86909C] mt-0.5">L3/L4 物理隔离防火墙</div>
        </div>
      </div>

      {/* 7 Specialist Pod Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {pods.map((pod) => (
          <PodCard
            key={pod.workerId}
            pod={pod}
            runningGlobal={Boolean(status?.running)}
            onPatch={(body) => onPatchPod(pod.workerId, body)}
            onInspectMemory={() => onInspectWorkerMemory(pod.workerId)}
          />
        ))}
      </div>

      {/* Live Execution Event Stream */}
      <div className="enterprise-card overflow-hidden">
        <div className="enterprise-card-header">
          <div className="flex items-center gap-2">
            <Activity className={`w-4 h-4 ${status?.running ? 'text-[#4F46E5] animate-pulse' : 'text-[#86909C]'}`} />
            <span className="text-[14px] font-semibold text-[#1D2129]">
              实时调度与三级漏斗执行流 ({status?.recentEvents.length ?? 0})
            </span>
          </div>
          <span className="text-[11px] text-[#86909C]">
            {status?.running ? '实时轮询刷新中 (1.5s)' : '空闲状态'}
          </span>
        </div>
        <div className="max-h-[260px] overflow-y-auto divide-y divide-[#EEF0F5] font-mono text-[11.5px]">
          {(status?.recentEvents ?? []).length === 0 ? (
            <div className="p-8 text-center font-sans text-[12px] text-[#86909C]">
              尚无运行记录。勾选想要研究的专家 Pod，点击上方「启动并行研发」即可开始真实 US_Equity 因子挖掘。
            </div>
          ) : (
            (status?.recentEvents ?? []).map((ev) => (
              <div key={ev.id} className="px-4 py-2 flex items-start gap-3 hover:bg-[#FAFBFD]">
                <span className="text-[#86909C] shrink-0 tabular-nums">{ev.createdAt.slice(11, 19)}</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[10px] font-semibold shrink-0 ${
                    ev.level === 'SUCCESS'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : ev.level === 'WARN'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : ev.level === 'ERROR'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {ev.workerId}
                </span>
                <span className="text-[#1D2129] font-sans text-[12px] break-all">{ev.message}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
