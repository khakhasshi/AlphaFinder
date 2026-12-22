import { useState } from 'react';
import {
  Brain,
  ShieldCheck,
  GitCompare,
  Sparkles,
  Wrench,
  BarChart3,
  FileCode2,
  ChevronDown,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import type { ColdMemoryDossier, WorkerColdMemorySummary } from '../api/client';

interface ColdMemoryViewProps {
  summaries: WorkerColdMemorySummary[];
  selectedWorkerId: string;
  dossier: ColdMemoryDossier | null;
  loading: boolean;
  onSelectWorker: (wid: string) => void;
  onRefresh: () => void;
}

const fmt = (v: number | null | undefined, d = 4) => (v == null ? '—' : v.toFixed(d));

function PairKindBadge({ kind }: { kind: string }) {
  if (kind === 'EVOLUTION_UPGRADE') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        谱系正向进化 (Parent → Child)
      </span>
    );
  }
  if (kind === 'EVOLUTION_REGRESSION') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
        谱系退化警示 (保留父代)
      </span>
    );
  }
  if (kind === 'POSITIVE_VS_NEGATIVE') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
        正反标杆对照 (Winner vs Sibling)
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
      梯度探索对照
    </span>
  );
}

export function ColdMemoryView({
  summaries,
  selectedWorkerId,
  dossier,
  loading,
  onSelectWorker,
  onRefresh,
}: ColdMemoryViewProps) {
  const [showPrompt, setShowPrompt] = useState(false);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[20px] font-semibold tracking-tight text-[#1D2129]">
              单 Worker 专属冷记忆与正反对照台（Cold Memory Contrastive Lab）
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" /> 仅含 L1 诊断 + L2 方向布尔 · 物理零 L3/L4 泄漏
            </span>
          </div>
          <p className="text-[12px] text-[#6B7785] mt-1">
            每个专家 Pod 维护独立持久化的冷记忆正反对照库：自动提炼 AST 结构差分（增删算子/字段）、ΔIC / ΔNW-t 因果归因、Near-Miss 定向修复父节点与算子胜率计分板，并按需压缩回注下一轮迭代。
          </p>
        </div>

        <button
          onClick={onRefresh}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#F7F9FC] border border-[#D9DFE8] text-[12px] font-medium text-[#1D2129]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#4F46E5]' : ''}`} />
          <span>刷新冷记忆档案</span>
        </button>
      </div>

      {/* Per-Worker Selector Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2">
        {summaries.map((w) => {
          const active = w.workerId === selectedWorkerId;
          const shortCode = w.workerId.split('_')[0];
          const shortTitle = w.name.split('·')[1]?.replace('Pod', '').trim() || w.workerId;
          return (
            <button
              key={w.workerId}
              onClick={() => onSelectWorker(w.workerId)}
              className={`p-2.5 rounded-lg border text-left transition-all ${
                active
                  ? 'bg-indigo-50/75 border-indigo-500 ring-2 ring-indigo-500/15'
                  : 'bg-white border-[#E5E8EF] hover:border-[#C2CEDE]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className={`font-mono text-[11.5px] font-semibold ${active ? 'text-[#4F46E5]' : 'text-[#1D2129]'}`}>
                  {shortCode}
                </span>
                <span className="font-mono text-[10.5px] px-1.5 py-0.2 rounded bg-white border border-[#E5E8EF] text-[#4E5969] tabular-nums">
                  {w.contrastivePairs} 对照
                </span>
              </div>
              <div className="text-[11.5px] font-medium text-[#1D2129] truncate mt-0.5">{shortTitle}</div>
              <div className="font-mono text-[10px] text-[#86909C] tabular-nums mt-0.5">
                试验 {w.trials} · 晋级 {w.admitted}
              </div>
            </button>
          );
        })}
      </div>

      {!dossier ? (
        <div className="enterprise-card p-12 text-center text-[12.5px] text-[#86909C]">
          正在加载该 Worker 的冷记忆对照档案...
        </div>
      ) : dossier.totalTrials === 0 && dossier.contrastivePairs.length === 0 ? (
        <div className="enterprise-card p-12 text-center space-y-2">
          <Brain className="w-8 h-8 text-[#AEB8C7] mx-auto" />
          <div className="text-[14px] font-semibold text-[#1D2129]">
            【{dossier.workerName}】尚无冷记忆对照积累
          </div>
          <p className="text-[12px] text-[#6B7785] max-w-[460px] mx-auto">
            前往「01 多专家 Pod 调度室」启用并运行该专家 Pod，每完成一轮 Stage 1 / Stage 2 实库测试后，系统会自动构建正反对照演化对、算子计分板和赛道铁律。
          </p>
        </div>
      ) : (
        <>
          {/* UCB1 Explore vs Exploit Dynamic Bandit Strip */}
          {dossier.ucbStrategy && (
            <div className="enterprise-card p-3.5 flex flex-wrap items-center justify-between gap-3 bg-[#FAFBFD]">
              <div className="space-y-0.5">
                <div className="text-[12px] font-semibold text-[#1D2129] flex items-center gap-2">
                  <span>Explore / Exploit 动态调度（UCB1 Bandit）</span>
                  <span className="px-2 py-0.5 rounded-full font-mono text-[10.5px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                    下轮推荐：{dossier.ucbStrategy.recommendedArm}
                  </span>
                </div>
                <div className="text-[11px] text-[#6B7785]">
                  在「全新探索」、「Near-Miss 定向修复」与「标杆正交进化」三臂间自动平衡收益与不确定性奖励
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                {dossier.ucbStrategy.arms.map((a) => (
                  <div
                    key={a.arm}
                    className={`px-2.5 py-1.5 rounded-md border ${
                      a.arm === dossier.ucbStrategy?.recommendedArm
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                        : a.eligible
                          ? 'bg-white border-[#E5E8EF] text-[#4E5969]'
                          : 'bg-slate-50 border-[#EEF0F5] text-[#AEB8C7]'
                    }`}
                  >
                    <div className="font-semibold text-[10.5px]">{a.arm}</div>
                    <div className="text-[10px]">
                      UCB {a.ucbScore.toFixed(2)} · 均奖 {a.meanReward.toFixed(2)} · n={a.pulls}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Distilled Playbook Rules */}
          {dossier.playbookRules.length > 0 && (
            <div className="enterprise-card overflow-hidden">
              <div className="enterprise-card-header">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#4F46E5]" />
                  <span className="text-[14px] font-semibold text-[#1D2129]">
                    本赛道冷记忆沉淀铁律（Distilled Playbook &amp; LLM 机制反思 · 持久化跨重启）
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#86909C]">
                  {dossier.workerName} · 共 {dossier.playbookRules.length} 条规则
                </span>
              </div>
              <div className="p-3.5 space-y-2">
                {dossier.playbookRules.map((r) => (
                  <div
                    key={r.id}
                    className={`px-3.5 py-2.5 rounded-lg border text-[12px] flex items-start gap-2.5 ${
                      r.ruleKind === 'LLM_REFLECTION'
                        ? 'bg-indigo-50/55 border-indigo-200 text-indigo-950'
                        : r.ruleKind === 'KEEP_PATTERN'
                          ? 'bg-emerald-50/45 border-emerald-200 text-emerald-950'
                          : r.ruleKind === 'AVOID_PATTERN'
                            ? 'bg-rose-50/45 border-rose-200 text-rose-950'
                            : 'bg-amber-50/50 border-amber-200 text-amber-950'
                    }`}
                  >
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold shrink-0 mt-0.5 ${
                        r.ruleKind === 'LLM_REFLECTION'
                          ? 'bg-indigo-100 text-indigo-800'
                          : r.ruleKind === 'KEEP_PATTERN'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.ruleKind === 'AVOID_PATTERN'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {r.ruleKind}
                    </span>
                    <span className="leading-relaxed">{r.ruleText}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Contrastive A vs B Diff Pairs */}
          <div className="enterprise-card overflow-hidden">
            <div className="enterprise-card-header">
              <div className="flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-[#4F46E5]" />
                <span className="text-[14px] font-semibold text-[#1D2129]">
                  核心正反对照演化对（Anchor vs Contrast AST 结构差分与归因 · {dossier.contrastivePairs.length} 组）
                </span>
              </div>
              <span className="text-[11px] text-[#86909C]">按信息增益与结构相似度排序</span>
            </div>

            {dossier.contrastivePairs.length === 0 ? (
              <div className="p-8 text-center text-[12px] text-[#86909C]">
                至少完成 2 轮进入 Stage 1 的实库试验后，将自动构建结构化正反对照演化对。
              </div>
            ) : (
              <div className="divide-y divide-[#EEF0F5]">
                {dossier.contrastivePairs.map((pair) => {
                  const d = pair.deltaSummary;
                  return (
                    <div key={pair.id} className="p-4 space-y-3 hover:bg-[#FAFBFD]/60">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <PairKindBadge kind={pair.pairKind} />
                          <span className="font-mono text-[11px] text-[#6B7785] tabular-nums">
                            结构相似度 {(d.structuralSimilarity * 100).toFixed(0)}% · 置信分 {pair.confidenceScore.toFixed(1)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px] tabular-nums">
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                            ΔL1 IC {d.deltaIc >= 0 ? '+' : ''}
                            {d.deltaIc.toFixed(4)}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold">
                            ΔNW-t {d.deltaNwT >= 0 ? '+' : ''}
                            {d.deltaNwT.toFixed(2)}
                          </span>
                          {Math.abs(d.deltaBreakevenBps) >= 0.2 && (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-[#4E5969]">
                              ΔBE {d.deltaBreakevenBps >= 0 ? '+' : ''}
                              {d.deltaBreakevenBps.toFixed(1)}bps
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Causal Attribution Lesson */}
                      <div className="px-3.5 py-2 rounded-md bg-[#F7F9FC] border border-[#E5E8EF] text-[12.5px] text-[#1D2129] leading-relaxed">
                        {pair.attributionLesson}
                      </div>

                      {/* AST Structural Diff Pills */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                        <span className="font-sans text-[#86909C] mr-1">AST 算子差分：</span>
                        {d.addedOps.map((op) => (
                          <span
                            key={`+${op}`}
                            className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200"
                          >
                            + {op}
                          </span>
                        ))}
                        {d.removedOps.map((op) => (
                          <span
                            key={`-${op}`}
                            className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 line-through"
                          >
                            - {op}
                          </span>
                        ))}
                        {d.addedOps.length === 0 && d.removedOps.length === 0 && (
                          <span className="font-sans text-[#6B7785]">同算子骨架 · 窗口/权重微调</span>
                        )}
                      </div>

                      {/* Side-by-side Anchor vs Contrast */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                        <div className="p-3 rounded-lg border border-emerald-200/85 bg-emerald-50/25 space-y-1.5">
                          <div className="flex items-center justify-between text-[11.5px]">
                            <span className="font-semibold text-emerald-800">
                              胜出 / 标杆锚点 · Trial #{pair.anchorTrialId} (P{pair.anchorMetrics.podTrialNo})
                            </span>
                            <span className="font-mono text-[10.5px] px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800">
                              {pair.anchorMetrics.status}
                            </span>
                          </div>
                          <pre className="p-2 m-0 rounded bg-white border border-emerald-200/70 font-mono text-[11px] text-[#1E293B] overflow-x-auto">
                            {pair.anchorExpr}
                          </pre>
                          <div className="flex flex-wrap gap-3 font-mono text-[11px] text-[#4E5969] tabular-nums">
                            <span>
                              L1 IC: <b className="text-[#009A29]">{fmt(pair.anchorMetrics.l1RankIc, 4)}</b>
                            </span>
                            <span>
                              NW-t: <b className="text-[#1D2129]">{fmt(pair.anchorMetrics.l1NwT, 2)}</b>
                            </span>
                            <span>BE: {fmt(pair.anchorMetrics.l1BreakevenBps, 1)}bps</span>
                            {pair.anchorMetrics.cliffRetention != null && (
                              <span>Cliff: {(pair.anchorMetrics.cliffRetention * 100).toFixed(0)}%</span>
                            )}
                          </div>
                        </div>

                        <div className="p-3 rounded-lg border border-rose-200/75 bg-rose-50/20 space-y-1.5">
                          <div className="flex items-center justify-between text-[11.5px]">
                            <span className="font-semibold text-rose-800">
                              对照 / 基线反例 · Trial #{pair.contrastTrialId} (P{pair.contrastMetrics.podTrialNo})
                            </span>
                            <span className="font-mono text-[10.5px] px-1.5 py-0.2 rounded bg-rose-100 text-rose-800">
                              {pair.contrastMetrics.rejectCode || pair.contrastMetrics.status}
                            </span>
                          </div>
                          <pre className="p-2 m-0 rounded bg-white border border-rose-200/70 font-mono text-[11px] text-[#475569] overflow-x-auto">
                            {pair.contrastExpr}
                          </pre>
                          <div className="flex flex-wrap gap-3 font-mono text-[11px] text-[#6B7785] tabular-nums">
                            <span>L1 IC: {fmt(pair.contrastMetrics.l1RankIc, 4)}</span>
                            <span>NW-t: {fmt(pair.contrastMetrics.l1NwT, 2)}</span>
                            <span>BE: {fmt(pair.contrastMetrics.l1BreakevenBps, 1)}bps</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Near-Miss Repair Queue + Per-Worker Operator Scoreboard */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Near-Miss Queue */}
            <div className="xl:col-span-6 enterprise-card overflow-hidden">
              <div className="enterprise-card-header">
                <div className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-600" />
                  <span className="text-[14px] font-semibold text-[#1D2129]">
                    Near-Miss 潜力修复队列（下一轮优先定向变异父节点）
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#86909C]">{dossier.nearMissQueue.length} 项</span>
              </div>
              <div className="divide-y divide-[#EEF0F5]">
                {dossier.nearMissQueue.length === 0 ? (
                  <div className="p-8 text-center text-[12px] text-[#86909C]">
                    当前无待修复 Near-Miss 潜力父节点（高潜力候选已晋级或尚未触发）。
                  </div>
                ) : (
                  dossier.nearMissQueue.map((nm) => (
                    <div key={nm.trialId} className="p-3.5 space-y-1.5 hover:bg-[#FAFBFD]">
                      <div className="flex items-center justify-between gap-2 text-[11.5px]">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-[#4F46E5]">
                            parent #{nm.trialId} (P{nm.podTrialNo})
                          </span>
                          <span className="px-2 py-0.2 rounded-full text-[10px] font-mono bg-amber-50 text-amber-800 border border-amber-200">
                            {nm.rejectCode}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[#4E5969] tabular-nums">
                          IC {fmt(nm.l1RankIc, 4)} · NW-t {fmt(nm.l1NwT, 2)}
                        </span>
                      </div>
                      <div className="text-[12px] text-amber-900 bg-amber-50/50 border border-amber-200/70 rounded px-2.5 py-1.5">
                        <b>修复处方 [{nm.repairAction}]：</b>
                        {nm.repairHint}
                      </div>
                      <div className="font-mono text-[11px] text-[#6B7785] truncate">{nm.expression}</div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Operator Scoreboard */}
            <div className="xl:col-span-6 enterprise-card overflow-hidden">
              <div className="enterprise-card-header">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#1664FF]" />
                  <span className="text-[14px] font-semibold text-[#1D2129]">
                    本赛道算子实测胜率计分板（确定性统计，零幻觉）
                  </span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12px] font-mono tabular-nums">
                  <thead className="bg-[#F7F8FA] text-[11px] font-sans font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                    <tr>
                      <th className="py-2 px-3">核心算子</th>
                      <th className="py-2 px-2 text-right">试验 / 晋级</th>
                      <th className="py-2 px-2 text-right">胜率</th>
                      <th className="py-2 px-2 text-right">均值 L1 IC</th>
                      <th className="py-2 px-2 text-right">均值 NW-t</th>
                      <th className="py-2 px-3">主要拦截原因</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF0F5]">
                    {dossier.operatorScoreboard.map((op) => (
                      <tr key={op.operator} className="hover:bg-[#FAFBFD]">
                        <td className="py-2 px-3 font-semibold text-[#1664FF]">{op.operator}</td>
                        <td className="py-2 px-2 text-right text-[#4E5969]">
                          {op.trials} / <span className="text-[#009A29] font-semibold">{op.admitted}</span>
                        </td>
                        <td className="py-2 px-2 text-right">
                          <span
                            className={`font-semibold ${
                              op.winRate > 0 ? 'text-[#009A29]' : 'text-[#86909C]'
                            }`}
                          >
                            {(op.winRate * 100).toFixed(0)}%
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right">{op.meanL1Ic.toFixed(4)}</td>
                        <td className="py-2 px-2 text-right">{op.meanNwT.toFixed(2)}</td>
                        <td className="py-2 px-3 text-[11px] text-[#6B7785]">
                          {op.topRejectCode ?? <span className="text-[#009A29]">全部过关</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Auditable Exact Prompt Preview */}
          <div className="enterprise-card overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPrompt((v) => !v)}
              className="w-full enterprise-card-header hover:bg-[#FAFBFD] text-left"
            >
              <div className="flex items-center gap-2">
                {showPrompt ? (
                  <ChevronDown className="w-4 h-4 text-[#4F46E5]" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[#86909C]" />
                )}
                <FileCode2 className="w-4 h-4 text-[#4F46E5]" />
                <span className="text-[13.5px] font-semibold text-[#1D2129]">
                  审计透视：下一轮实际注入该 Worker LLM Prompt 的冷记忆对照上下文原文
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#86909C]">
                {dossier.promptPreview.length} chars · L3={String(dossier.firewallAudit.containsL3)} · L4=
                {String(dossier.firewallAudit.containsL4)}
              </span>
            </button>
            {showPrompt && (
              <div className="p-4 bg-[#FAFBFD]">
                <pre className="p-3.5 m-0 rounded-lg bg-white border border-[#E5E8EF] font-mono text-[11.5px] text-[#1E293B] whitespace-pre-wrap leading-relaxed overflow-x-auto">
                  {dossier.promptPreview}
                </pre>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
