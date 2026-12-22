import { Fragment, useState } from 'react';
import { History, Skull, ChevronDown, ChevronRight } from 'lucide-react';
import type { GraveyardItem, TrialRecord } from '../api/client';

interface TrialLedgerViewProps {
  trials: TrialRecord[];
  graveyard: GraveyardItem[];
  globalTrials: number;
  selectedWorker: string;
  onChangeWorker: (w: string) => void;
}

export function TrialLedgerView({
  trials,
  graveyard,
  globalTrials,
  selectedWorker,
  onChangeWorker,
}: TrialLedgerViewProps) {
  const [tab, setTab] = useState<'trials' | 'graveyard'>('trials');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#1D2129]">
            全局不可变试验账本与失败墓碑库
          </h1>
          <p className="text-[12px] text-[#6B7785] mt-1">
            所有进入 Stage 1 实库测试的候选均永久记入全局试错总数（当前 N_global = #{globalTrials}），用于严格计算 DSR 防数据窥探
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedWorker}
            onChange={(e) => onChangeWorker(e.target.value)}
            className="px-3 py-1.5 enterprise-input text-[12px]"
          >
            <option value="">全部专家 Pod</option>
            <option value="W1_MOMENTUM">W1 · 动量与趋势</option>
            <option value="W2_REVERSAL">W2 · 均值回归与反转</option>
            <option value="W3_VOL_MICRO">W3 · 波动与量价微结构</option>
            <option value="W4_GAP_INTRADAY">W4 · 隔夜跳空与日内</option>
            <option value="W5_SHORT_FLOW">W5 · 卖空拥挤与资金流</option>
            <option value="W6_FUNDAMENTAL">W6 · 基本面估值与质量</option>
            <option value="W7_CROSS_COMBINER">W7 · 跨赛道融合</option>
          </select>

          <div className="flex items-center bg-[#EFF2F6] p-1 rounded-lg text-[12px] font-medium">
            <button
              onClick={() => setTab('trials')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md ${
                tab === 'trials' ? 'bg-white text-[#4F46E5] shadow-xs' : 'text-[#4E5969]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>试验记录 ({trials.length})</span>
            </button>
            <button
              onClick={() => setTab('graveyard')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md ${
                tab === 'graveyard' ? 'bg-white text-rose-700 shadow-xs' : 'text-[#4E5969]'
              }`}
            >
              <Skull className="w-3.5 h-3.5" />
              <span>失败墓碑库 ({graveyard.length})</span>
            </button>
          </div>
        </div>
      </div>

      {tab === 'trials' && (
        <div className="enterprise-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-[#F7F8FA] text-[11px] font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                <tr>
                  <th className="py-2.5 px-3">全局 / Pod #</th>
                  <th className="py-2.5 px-2">Pod</th>
                  <th className="py-2.5 px-2">漏斗阶段</th>
                  <th className="py-2.5 px-2">状态 / 拦截原因</th>
                  <th className="py-2.5 px-2">表达式与假设</th>
                  <th className="py-2.5 px-2 text-right">L1 IC / NW-t</th>
                  <th className="py-2.5 px-2 text-right">盈亏平衡 / 换手</th>
                  <th className="py-2.5 px-2 text-right">正交 |r|</th>
                  <th className="py-2.5 px-2 text-right">悬崖 / Era</th>
                  <th className="py-2.5 px-3 text-right">耗时</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F5]">
                {trials.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-[#86909C]">
                      暂无试验记录
                    </td>
                  </tr>
                ) : (
                  trials.map((t) => {
                    const expanded = expandedId === t.trialId;
                    return (
                      <Fragment key={t.trialId}>
                        <tr
                          onClick={() => setExpandedId(expanded ? null : t.trialId)}
                          className={`cursor-pointer ${
                            t.status === 'ADMITTED'
                              ? 'bg-emerald-50/45 hover:bg-emerald-50/80'
                              : 'hover:bg-[#F7F9FC]'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 text-[#1D2129] font-semibold">
                              {expanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-[#86909C]" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-[#86909C]" />
                              )}
                              #{t.globalTrialNo} / P{t.podTrialNo}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 font-mono text-[11px] font-medium text-[#4F46E5] whitespace-nowrap">
                            {t.workerId.split('_')[0]}
                          </td>
                          <td className="py-2.5 px-2 font-mono text-[11px] text-[#4E5969]">
                            {t.stageReached}
                          </td>
                          <td className="py-2.5 px-2">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-medium border ${
                                t.status === 'ADMITTED'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {t.status === 'ADMITTED' ? '晋级入库' : t.rejectCode ?? 'REJECTED'}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 max-w-[320px]">
                            <div className="flex items-center gap-1.5 mb-0.5">
                              {t.mutationType && t.mutationType !== 'EXPLORE' && (
                                <span className="px-1.5 py-0.2 rounded font-mono text-[9.5px] bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                                  {t.mutationType}
                                  {t.parentTrialId ? ` ← #${t.parentTrialId}` : ''}
                                </span>
                              )}
                              <div className="font-mono text-[11px] text-[#1664FF] truncate">{t.expression}</div>
                            </div>
                            <div className="text-[11px] text-[#6B7785] truncate">
                              {t.rejectReason || t.hypothesis}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 font-mono tabular-nums text-right whitespace-nowrap">
                            {t.l1RankIc !== null
                              ? `${t.l1RankIc.toFixed(4)} / ${(t.l1NwT ?? 0).toFixed(1)}`
                              : '—'}
                          </td>
                          <td className="py-2.5 px-2 font-mono tabular-nums text-right whitespace-nowrap">
                            {t.l1BreakevenBps !== null
                              ? `${t.l1BreakevenBps.toFixed(1)}bps / ${((t.l1Turnover ?? 0) * 100).toFixed(0)}%`
                              : '—'}
                          </td>
                          <td className="py-2.5 px-2 font-mono tabular-nums text-right">
                            {t.maxPodCorr !== null ? t.maxPodCorr.toFixed(2) : '—'}
                          </td>
                          <td className="py-2.5 px-2 font-mono tabular-nums text-right whitespace-nowrap">
                            {t.cliffRetention !== null
                              ? `${(t.cliffRetention * 100).toFixed(0)}% / ${((t.eraConsistency ?? 0) * 100).toFixed(0)}%`
                              : '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-right text-[#86909C]">
                            {(t.elapsedMs / 1000).toFixed(2)}s
                          </td>
                        </tr>
                        {expanded && (
                          <tr key={`${t.trialId}-detail`} className="bg-[#FAFBFD]">
                            <td colSpan={10} className="px-5 py-3">
                              <div className="text-[11px] font-medium text-[#4E5969] mb-1.5">
                                回传给 LLM Worker 的脱敏诊断信封（Diagnosis Envelope — 严禁含 L3/L4 信息）：
                              </div>
                              <pre className="p-2.5 m-0 rounded border border-[#E5E8EF] bg-white font-mono text-[11px] text-[#334155] overflow-x-auto">
                                {JSON.stringify(t.diagnosisEnvelope, null, 2)}
                              </pre>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'graveyard' && (
        <div className="enterprise-card overflow-hidden">
          <div className="enterprise-card-header">
            <span className="text-[14px] font-semibold text-[#1D2129]">
              负面失败墓碑库（Failure Graveyard — 自动注入各 Pod Planner 防重复撞墙）
            </span>
          </div>
          <div className="divide-y divide-[#EEF0F5]">
            {graveyard.length === 0 ? (
              <div className="p-10 text-center text-[12px] text-[#86909C]">暂无失败墓碑记录</div>
            ) : (
              graveyard.map((g) => (
                <div key={g.id} className="px-4 py-3 hover:bg-[#FAFBFD] space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[#4F46E5]">{g.workerId}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10.5px] bg-rose-50 text-rose-700 border border-rose-200 font-mono">
                        {g.category}
                      </span>
                    </div>
                    <span className="font-mono text-[10.5px] text-[#86909C]">{g.createdAt}</span>
                  </div>
                  <div className="text-[12px] text-[#1D2129]">{g.lesson}</div>
                  <div className="font-mono text-[11px] text-[#6B7785] truncate">{g.expression}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
