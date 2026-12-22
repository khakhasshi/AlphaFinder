import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import {
  ShieldCheck,
  Lock,
  Unlock,
  ExternalLink,
  AlertTriangle,
  RefreshCw,
  Grid3X3,
  Star,
} from 'lucide-react';
import type { AdmittedFactor, CorrelationMatrix } from '../api/client';
import { EChartBox } from './EChartBox';

interface FactorVaultViewProps {
  factors: AdmittedFactor[];
  corrMatrix: CorrelationMatrix | null;
  corrLoading: boolean;
  onRefreshCorr: () => void;
  onUnlockTier: (factorId: string, tier: 'L3' | 'L4') => Promise<void>;
  onPromoteFactor: (factorId: string, promoted: boolean) => Promise<void>;
}

const fmtPct = (v: number, d = 1) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(d)}%`;

export function FactorVaultView({
  factors,
  corrMatrix,
  corrLoading,
  onRefreshCorr,
  onUnlockTier,
  onPromoteFactor,
}: FactorVaultViewProps) {
  const [unlockingKey, setUnlockingKey] = useState<string | null>(null);
  const [vaultFilter, setVaultFilter] = useState<'ALL' | 'PRODUCTION'>('ALL');
  const prodCount = factors.filter((f) => f.isProduction).length;
  const visibleFactors = vaultFilter === 'PRODUCTION' ? factors.filter((f) => f.isProduction) : factors;

  const handleUnlock = async (fid: string, tier: 'L3' | 'L4') => {
    if (tier === 'L4') {
      const ok = window.confirm(
        `确认一次性解锁 ${fid} 的 L4 Final Vault 终审样本外数据？\n解锁后该因子的 L4 区间将永久标记为 contaminated，不可再次作为样本外使用。`
      );
      if (!ok) return;
    }
    setUnlockingKey(`${fid}:${tier}`);
    try {
      await onUnlockTier(fid, tier);
    } finally {
      setUnlockingKey(null);
    }
  };

  const heatmapOption = useMemo<EChartsOption>(() => {
    if (!corrMatrix || corrMatrix.labels.length < 2) return {};
    const data: Array<[number, number, number]> = [];
    for (let i = 0; i < corrMatrix.labels.length; i++) {
      for (let j = 0; j < corrMatrix.labels.length; j++) {
        data.push([j, i, corrMatrix.values[i]?.[j] ?? 0]);
      }
    }
    return {
      tooltip: {
        position: 'top',
        backgroundColor: '#FFFFFF',
        borderColor: '#E2E8F0',
        textStyle: { color: '#1D2129', fontFamily: 'JetBrains Mono', fontSize: 11 },
      },
      grid: { left: 135, right: 30, top: 18, bottom: 96 },
      xAxis: {
        type: 'category',
        data: corrMatrix.labels,
        axisLabel: { rotate: 28, fontSize: 10, fontFamily: 'JetBrains Mono', color: '#4E5969' },
      },
      yAxis: {
        type: 'category',
        data: corrMatrix.labels,
        axisLabel: { fontSize: 10, fontFamily: 'JetBrains Mono', color: '#4E5969' },
      },
      visualMap: {
        min: -1,
        max: 1,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 4,
        inRange: { color: ['#EF4444', '#F8FAFC', '#1664FF'] },
        textStyle: { fontSize: 10, color: '#6B7785' },
      },
      series: [
        {
          name: 'L1+L2 Signal Corr',
          type: 'heatmap',
          data,
          label: { show: true, fontSize: 10, fontFamily: 'JetBrains Mono', color: '#1D2129' },
        },
      ],
    };
  }, [corrMatrix]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-[20px] font-semibold tracking-tight text-[#1D2129]">
              晋级因子库与人工终审门（Human Gate B · L3/L4 盲测解锁）
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              全部已通过 S0/S1/S2 · 双重防泄漏审计 · 参数悬崖 · 跨赛道正交
            </span>
          </div>
          <p className="text-[12px] text-[#6B7785] mt-1">
            每个晋级因子均已自动导出标准 <code className="text-[#1664FF]">projects/pod_*.afproj.json</code> 工程文件，可直接在 5173 回测台打开复核
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-[#EFF2F6] p-0.5 rounded-lg text-[11.5px] font-medium">
            <button
              onClick={() => setVaultFilter('ALL')}
              className={`px-2.5 py-1 rounded-md ${
                vaultFilter === 'ALL' ? 'bg-white text-[#1D2129] shadow-xs' : 'text-[#6B7785]'
              }`}
            >
              全部晋级 ({factors.length})
            </button>
            <button
              onClick={() => setVaultFilter('PRODUCTION')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md ${
                vaultFilter === 'PRODUCTION' ? 'bg-white text-amber-700 shadow-xs' : 'text-[#6B7785]'
              }`}
            >
              <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
              <span>永久生产金库 ({prodCount})</span>
            </button>
          </div>
          <button
            onClick={onRefreshCorr}
            disabled={corrLoading || factors.length < 2}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#F7F9FC] disabled:opacity-45 border border-[#D9DFE8] text-[12px] font-medium text-[#1D2129]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${corrLoading ? 'animate-spin text-[#4F46E5]' : ''}`} />
            <span>重算跨赛道相关性矩阵</span>
          </button>
        </div>
      </div>

      {/* Cross-Pod Signal Correlation Matrix Heatmap */}
      {factors.length >= 2 && corrMatrix && corrMatrix.labels.length >= 2 && (
        <div className="enterprise-card">
          <div className="enterprise-card-header">
            <div className="flex items-center gap-2">
              <Grid3X3 className="w-4 h-4 text-[#4F46E5]" />
              <span className="text-[14px] font-semibold text-[#1D2129]">
                跨专家 Pod 信号相关性矩阵（验证多赛道真分散度）
              </span>
            </div>
            <span className="text-[11px] text-[#86909C]">准入红线：跨因子日均截面 |corr| ≤ 0.70</span>
          </div>
          <div className="p-3">
            <EChartBox option={heatmapOption} height={Math.max(240, 60 + corrMatrix.labels.length * 36)} />
          </div>
        </div>
      )}

      {/* Graduated Factors Cards */}
      {visibleFactors.length === 0 ? (
        <div className="enterprise-card p-12 text-center space-y-2">
          <div className="text-[14px] font-semibold text-[#1D2129]">
            {vaultFilter === 'PRODUCTION' ? '永久生产金库尚无归档因子' : '当前尚无通过全部 3 级漏斗的晋级因子'}
          </div>
          <p className="text-[12px] text-[#6B7785] max-w-[480px] mx-auto">
            {vaultFilter === 'PRODUCTION'
              ? '点击任意 L3 盲测 PASS 因子的「收入永久金库」星标，即可跨试验会话永久留存，不受重置影响。'
              : '前往「01 多专家 Pod 调度室」启动并行研究，任何通过静态闸门、Gate 5 消融、正交门、L2 验证、参数悬崖和双重防泄漏审计的因子将自动出现在此处。'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {visibleFactors.map((f) => (
            <div key={f.factorId} className="enterprise-card overflow-hidden">
              <div className="enterprise-card-header flex-wrap gap-2 bg-[#FAFBFD]">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-semibold text-[13px] text-[#4F46E5]">
                    {f.factorId}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {f.workerId}
                  </span>
                  <span className="text-[13.5px] font-semibold text-[#1D2129]">{f.name}</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <ShieldCheck className="w-3 h-3" /> Prefix + Re-Anchor VERIFIED
                  </span>
                  <span className="font-mono text-[11px] text-[#86909C]">
                    方向 {f.direction > 0 ? '+1 (正向)' : '-1 (反向冻结)'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onPromoteFactor(f.factorId, !f.isProduction)}
                    title={
                      f.isProduction
                        ? '已归档至永久生产金库（重置会话时自动保留），点击可移出'
                        : '收入永久生产金库（重置会话时永不删除，支持跨批次组合与 W7 融合）'
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11.5px] font-medium transition-colors ${
                      f.isProduction
                        ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-800'
                        : 'bg-white hover:bg-amber-50 border-[#D9DFE8] text-[#6B7785] hover:text-amber-700'
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${f.isProduction ? 'fill-amber-400 text-amber-500' : ''}`} />
                    <span>{f.isProduction ? '永久生产金库' : '收入永久金库'}</span>
                  </button>
                  {f.exportedProjectFile && (
                    <a
                      href={`http://127.0.0.1:5173/?openProject=${encodeURIComponent(f.exportedProjectFile)}`}
                      target="_blank"
                      rel="noreferrer"
                      title={`点击直达 5173 回测台并自动加载 projects/${f.exportedProjectFile}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#EFF6FF] hover:bg-[#DCEBFF] border border-[#BFDBFE] text-[11.5px] font-medium text-[#1664FF]"
                    >
                      <span>5173 一键打开</span>
                      <span className="font-mono text-[10.5px] opacity-80">({f.exportedProjectFile})</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              <div className="p-4 space-y-3">
                <div className="text-[12.5px] text-[#1D2129]">
                  <span className="text-[#86909C] mr-1.5">金融假设：</span>
                  {f.hypothesis}
                </div>
                <pre className="p-2.5 m-0 rounded-md bg-[#FAFBFD] border border-[#E5E8EF] font-mono text-[11.5px] text-[#1E293B] overflow-x-auto">
                  {f.expression}
                </pre>

                {/* L1/L2 & Robustness Metrics Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2 font-mono text-[11.5px] tabular-nums">
                  <div className="p-2 rounded bg-[#F7F9FC] border border-[#EEF0F5]">
                    <div className="font-sans text-[10px] text-[#86909C]">L1 Rank IC / NW-t</div>
                    <div className="font-semibold text-[#009A29] mt-0.5">
                      {f.l1RankIc.toFixed(4)} / {f.l1NwT.toFixed(2)}
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[#F7F9FC] border border-[#EEF0F5]">
                    <div className="font-sans text-[10px] text-[#86909C]">L2 Val IC / IR</div>
                    <div className="font-semibold text-[#1664FF] mt-0.5">
                      {f.l2RankIc.toFixed(4)} / {f.l2Icir.toFixed(2)}
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[#F7F9FC] border border-[#EEF0F5]">
                    <div className="font-sans text-[10px] text-[#86909C]">参数悬崖 (±20%)</div>
                    <div className="font-semibold text-[#1D2129] mt-0.5">
                      {(f.cliffRetention * 100).toFixed(0)}% 保留
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[#F7F9FC] border border-[#EEF0F5]">
                    <div className="font-sans text-[10px] text-[#86909C]">Era 一致性</div>
                    <div className="font-semibold text-[#1D2129] mt-0.5">
                      {(f.eraConsistency * 100).toFixed(0)}% 正年
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[#F7F9FC] border border-[#EEF0F5]">
                    <div className="font-sans text-[10px] text-[#86909C]">盈亏平衡 / 换手</div>
                    <div className="font-semibold text-amber-700 mt-0.5">
                      {f.l1BreakevenBps.toFixed(1)}bps / {(f.l1Turnover * 100).toFixed(0)}%
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[#F7F9FC] border border-[#EEF0F5]">
                    <div className="font-sans text-[10px] text-[#86909C]">全局 DSR</div>
                    <div className="font-semibold text-[#4F46E5] mt-0.5">
                      {(f.globalDsr * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[#F7F9FC] border border-[#EEF0F5]">
                    <div className="font-sans text-[10px] text-[#86909C]">SP500 IC / 扣费夏普</div>
                    <div className="font-semibold text-[#1D2129] mt-0.5">
                      {f.sp500RankIc !== null ? f.sp500RankIc.toFixed(4) : '—'} /{' '}
                      {f.l1NetLsSharpe != null ? f.l1NetLsSharpe.toFixed(2) : '—'}
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[#F7F9FC] border border-[#EEF0F5]">
                    <div className="font-sans text-[10px] text-[#86909C]">最大跨 Pod |r| / Vol暴露</div>
                    <div className="font-semibold text-[#1D2129] mt-0.5">
                      {f.maxCrossPodCorr.toFixed(3)} / {f.l1VolCorr != null ? f.l1VolCorr.toFixed(2) : '—'}
                    </div>
                  </div>
                </div>

                {/* Human Gate B: Blind Holdout (L3) & One-Shot Final Vault (L4) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#EEF0F5]">
                  {/* L3 Blind Holdout */}
                  <div className="p-3 rounded-lg border border-[#E5E8EF] bg-[#FAFBFD] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-[#1D2129] flex items-center gap-1.5">
                        {f.l3Unlocked ? <Unlock className="w-3.5 h-3.5 text-[#1664FF]" /> : <Lock className="w-3.5 h-3.5 text-[#86909C]" />}
                        <span>L3 盲测 Holdout（LLM 全程不可见）</span>
                      </span>
                      {!f.l3Unlocked ? (
                        <button
                          onClick={() => void handleUnlock(f.factorId, 'L3')}
                          disabled={unlockingKey === `${f.factorId}:L3`}
                          className="px-2.5 py-1 rounded-md bg-[#1664FF] hover:bg-[#0E4FE0] text-white text-[11px] font-medium"
                        >
                          {unlockingKey === `${f.factorId}:L3` ? '计算中...' : '人工解锁 L3 盲测'}
                        </button>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                            f.l3Report?.status === 'PASS'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          L3 {f.l3Report?.status}
                        </span>
                      )}
                    </div>
                    {f.l3Report ? (
                      <div className="grid grid-cols-4 gap-2 font-mono text-[11px] tabular-nums">
                        <div>
                          <div className="font-sans text-[10px] text-[#86909C]">区间</div>
                          <div className="text-[#4E5969]">{f.l3Report.dateRange.slice(0, 4)}–{f.l3Report.dateRange.slice(-10, -6)}</div>
                        </div>
                        <div>
                          <div className="font-sans text-[10px] text-[#86909C]">Rank IC / NW-t</div>
                          <div className="font-semibold text-[#1D2129]">
                            {f.l3Report.rankIc.toFixed(4)} / {f.l3Report.nwT.toFixed(1)}
                          </div>
                        </div>
                        <div>
                          <div className="font-sans text-[10px] text-[#86909C]">多空年化</div>
                          <div className={f.l3Report.lsAnnRet >= 0 ? 'text-[#009A29] font-semibold' : 'text-[#CB2634] font-semibold'}>
                            {fmtPct(f.l3Report.lsAnnRet)}
                          </div>
                        </div>
                        <div>
                          <div className="font-sans text-[10px] text-[#86909C]">毛夏普</div>
                          <div className="font-semibold text-[#1664FF]">{f.l3Report.lsSharpe.toFixed(2)}</div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#86909C]">
                        处于封印状态；确认因子逻辑合理后再人工点击解锁，结果绝不回流给 LLM。
                      </div>
                    )}
                  </div>

                  {/* L4 Final Vault (One-Shot) */}
                  <div className="p-3 rounded-lg border border-amber-200/80 bg-amber-50/30 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-[#1D2129] flex items-center gap-1.5">
                        {f.l4Unlocked ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-amber-700" />
                        )}
                        <span>L4 终审 Vault（一次性封印）</span>
                      </span>
                      {!f.l4Unlocked ? (
                        <button
                          onClick={() => void handleUnlock(f.factorId, 'L4')}
                          disabled={unlockingKey === `${f.factorId}:L4`}
                          className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-medium"
                        >
                          {unlockingKey === `${f.factorId}:L4` ? '终审中...' : '一次性终审解锁 L4'}
                        </button>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                          {f.l4Report?.status} · CONTAMINATED
                        </span>
                      )}
                    </div>
                    {f.l4Report ? (
                      <div className="grid grid-cols-4 gap-2 font-mono text-[11px] tabular-nums">
                        <div>
                          <div className="font-sans text-[10px] text-[#86909C]">区间</div>
                          <div className="text-[#4E5969]">{f.l4Report.dateRange.slice(0, 4)}–{f.l4Report.dateRange.slice(-10, -6)}</div>
                        </div>
                        <div>
                          <div className="font-sans text-[10px] text-[#86909C]">Rank IC / NW-t</div>
                          <div className="font-semibold text-[#1D2129]">
                            {f.l4Report.rankIc.toFixed(4)} / {f.l4Report.nwT.toFixed(1)}
                          </div>
                        </div>
                        <div>
                          <div className="font-sans text-[10px] text-[#86909C]">多空年化</div>
                          <div className={f.l4Report.lsAnnRet >= 0 ? 'text-[#009A29] font-semibold' : 'text-[#CB2634] font-semibold'}>
                            {fmtPct(f.l4Report.lsAnnRet)}
                          </div>
                        </div>
                        <div>
                          <div className="font-sans text-[10px] text-[#86909C]">毛夏普</div>
                          <div className="font-semibold text-[#1664FF]">{f.l4Report.lsSharpe.toFixed(2)}</div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-amber-800/80">
                        仅在 L3 盲测通过后执行一次性终审验证；曝光后永久标记 contaminated。
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
