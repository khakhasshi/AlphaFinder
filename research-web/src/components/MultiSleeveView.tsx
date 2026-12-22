import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { Layers, Play, RefreshCw, Sparkles, Download, ExternalLink, CheckCircle2 } from 'lucide-react';
import type { AdmittedFactor, CompositeExportResult, MultiSleeveResult } from '../api/client';
import { researchApi } from '../api/client';
import { EChartBox } from './EChartBox';

interface MultiSleeveViewProps {
  factors: AdmittedFactor[];
}

const fmtPct = (v: number, d = 2) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(d)}%`;

export function MultiSleeveView({ factors }: MultiSleeveViewProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [directionMode, setDirectionMode] = useState<'LONG_SHORT' | 'LONG_ONLY'>('LONG_SHORT');
  const [allocationMethod, setAllocationMethod] = useState<'ROBUST_RISK_BUDGET' | 'EQUAL_WEIGHT'>('ROBUST_RISK_BUDGET');
  const [sizingMode, setSizingMode] = useState<'INVERSE_VOL_20D' | 'EQUAL_WEIGHT'>('INVERSE_VOL_20D');
  const [maxSectorWeightPct, setMaxSectorWeightPct] = useState(20);
  const [dateStart, setDateStart] = useState('2018-02-01');
  const [dateEnd, setDateEnd] = useState('2026-11-25');
  const [topK, setTopK] = useState(80);
  const [rebalanceEvery, setRebalanceEvery] = useState(5);
  const [oneWayCostBps, setOneWayCostBps] = useState(6.0);
  const [dropoutBufferPct, setDropoutBufferPct] = useState(100);
  const [signalSmoothSpan, setSignalSmoothSpan] = useState(3);

  const [result, setResult] = useState<MultiSleeveResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState<CompositeExportResult | null>(null);

  const effectiveSelected = useMemo(() => {
    const valid = selectedIds.filter((id) => factors.some((f) => f.factorId === id));
    if (valid.length > 0) return valid;
    return factors
      .filter((f) => f.workerId !== 'W6_FUNDAMENTAL')
      .slice(0, 4)
      .map((f) => f.factorId);
  }, [selectedIds, factors]);

  const toggleId = (id: string) => {
    const base = selectedIds.length > 0 ? selectedIds : effectiveSelected;
    if (base.includes(id)) {
      setSelectedIds(base.filter((x) => x !== id));
    } else {
      setSelectedIds([...base, id]);
    }
  };

  const handleRun = async () => {
    if (effectiveSelected.length < 2) return;
    setLoading(true);
    setError(null);
    setExported(null);
    try {
      const res = await researchApi.runMultiSleeve({
        factorIds: effectiveSelected,
        directionMode,
        allocationMethod,
        sizingMode,
        maxSectorWeightPct,
        dateStart,
        dateEnd,
        topK,
        rebalanceEvery,
        oneWayCostBps,
        dropoutBufferPct,
        signalSmoothSpan,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '多袖套回测失败');
    } finally {
      setLoading(false);
    }
  };

  const handleExportComposite = async () => {
    if (effectiveSelected.length < 2) return;
    setExporting(true);
    setError(null);
    try {
      const res = await researchApi.exportComposite({
        factorIds: effectiveSelected,
        weights: result?.finalWeights,
        directionMode,
        dateStart,
        dateEnd,
        topK,
        dropoutBufferPct,
        signalSmoothSpan,
      });
      setExported(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '导出 Composite Alpha 工程失败');
    } finally {
      setExporting(false);
    }
  };

  const navOption = useMemo<EChartsOption>(() => {
    if (!result) return {};
    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#FFFFFF',
        borderColor: '#E2E8F0',
        textStyle: { color: '#1D2129', fontFamily: 'JetBrains Mono', fontSize: 11 },
      },
      legend: { top: 0, left: 48, textStyle: { color: '#6B7785', fontSize: 11 } },
      grid: { left: 48, right: 16, top: 38, bottom: 26 },
      xAxis: {
        type: 'category',
        data: result.navSeries.map((p) => p.date),
        axisLine: { lineStyle: { color: '#DDE2EA' } },
        axisLabel: { color: '#6B7785', fontSize: 10, fontFamily: 'JetBrains Mono' },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: '#6B7785', fontSize: 10, fontFamily: 'JetBrains Mono' },
        splitLine: { lineStyle: { color: '#EEF1F6' } },
      },
      series: [
        {
          name: '信号级合成 Composite Alpha',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: '#009A29' },
          lineStyle: { color: '#009A29', width: 2.3 },
          data: result.navSeries.map((p) => p.compositeNav ?? p.crossedNav),
        },
        {
          name: '内部多空轧差 (Internal Crossing)',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: '#4F46E5' },
          lineStyle: { color: '#4F46E5', width: 2.0 },
          areaStyle: { color: 'rgba(79,70,229,0.06)' },
          data: result.navSeries.map((p) => p.crossedNav),
        },
        {
          name: '独立袖套未轧差 (Uncrossed)',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: '#FF7D00' },
          lineStyle: { color: '#FF7D00', width: 1.5, type: 'dashed' },
          data: result.navSeries.map((p) => p.uncrossedNav),
        },
      ],
    };
  }, [result]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#1D2129]">
            多袖套内部轧差 &amp; 信号级 Composite Alpha 合成实验室
          </h1>
          <p className="text-[12px] text-[#6B7785] mt-1">
            支持 Top-K 换手缓冲带（Dropout Buffer）+ 因果信号平滑，同屏实测「信号级合成 Composite Alpha」vs「多袖套内部轧差」vs「独立未轧差」，并一键导出标准 <code>.afproj.json</code> 直跳 5173 回测台
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => void handleExportComposite()}
            disabled={exporting || effectiveSelected.length < 2}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#EFF6FF] disabled:opacity-45 border border-[#BFDBFE] text-[#1664FF] text-[12px] font-medium"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? '编译导出中...' : '导出 Composite Alpha 到 5173'}</span>
          </button>

          <button
            onClick={() => void handleRun()}
            disabled={loading || effectiveSelected.length < 2}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-45 text-white text-[12.5px] font-medium shadow-xs"
          >
            {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>{loading ? '正在运行实库合成与轧差...' : `运行多袖套实测 (${effectiveSelected.length} 袖套)`}</span>
          </button>
        </div>
      </div>

      {/* Exported Composite Banner with One-Click 5173 Deep Link */}
      {exported && (
        <div className="enterprise-card p-3.5 bg-emerald-50/50 border-emerald-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#009A29] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold text-emerald-950">
                Composite Alpha 工程已通过编译校验并落盘：<code className="font-mono">{exported.fileName}</code>
              </div>
              <div className="text-[11px] text-emerald-800/90 mt-0.5">
                包含 {exported.factorIds.join(' + ')}（变量自动命名空间隔离，零冲突）
              </div>
            </div>
          </div>
          <a
            href={exported.openUrl5173}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1664FF] hover:bg-[#0E4FE0] text-white text-[12px] font-medium shrink-0"
          >
            <span>在 5173 回测台一键打开</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Config & Sleeve Picker */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 enterprise-card overflow-hidden">
          <div className="enterprise-card-header">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#4F46E5]" />
              <span className="text-[14px] font-semibold text-[#1D2129]">
                选择参与组合的晋级因子（至少 2 个）
              </span>
            </div>
            <span className="text-[11px] text-[#86909C]">已选 {effectiveSelected.length} / {factors.length}</span>
          </div>
          <div className="max-h-[270px] overflow-y-auto divide-y divide-[#EEF0F5]">
            {factors.length < 2 ? (
              <div className="p-8 text-center text-[12px] text-[#86909C]">
                当前已入库因子不足 2 个，请先在「01 多专家 Pod 调度室」运行并行挖掘产出多个正交赛道因子。
              </div>
            ) : (
              factors.map((f) => {
                const checked = effectiveSelected.includes(f.factorId);
                return (
                  <label
                    key={f.factorId}
                    className={`px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer ${
                      checked ? 'bg-indigo-50/45' : 'hover:bg-[#FAFBFD]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleId(f.factorId)}
                        className="accent-[#4F46E5] w-3.5 h-3.5"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[12px]">
                          <span className="font-mono font-semibold text-[#4F46E5]">{f.factorId}</span>
                          <span className="px-1.5 py-0.2 rounded text-[10px] bg-slate-100 text-[#4E5969] font-mono">
                            {f.workerId}
                          </span>
                          <span className="font-medium text-[#1D2129] truncate">{f.name}</span>
                        </div>
                        <div className="font-mono text-[10.5px] text-[#86909C] truncate">{f.expression}</div>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-[#009A29] shrink-0">
                      L2 IC {f.l2RankIc.toFixed(4)}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>

        <div className="xl:col-span-5 enterprise-card p-4 space-y-3 text-[12px]">
          <div className="font-semibold text-[13.5px] text-[#1D2129]">组合、缓冲降换手与轧差参数</div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[#4E5969] font-medium">方向模式</span>
              <select
                value={directionMode}
                onChange={(e) => setDirectionMode(e.target.value as 'LONG_SHORT' | 'LONG_ONLY')}
                className="w-full px-2.5 py-1.5 enterprise-input"
              >
                <option value="LONG_SHORT">多空中性 (Long-Short)</option>
                <option value="LONG_ONLY">纯多头 (Long-Only)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[#4E5969] font-medium">袖套资金配权</span>
              <select
                value={allocationMethod}
                onChange={(e) => setAllocationMethod(e.target.value as 'ROBUST_RISK_BUDGET' | 'EQUAL_WEIGHT')}
                className="w-full px-2.5 py-1.5 enterprise-input"
              >
                <option value="ROBUST_RISK_BUDGET">稳健风险预算 (月度滚动 ERC)</option>
                <option value="EQUAL_WEIGHT">等权分配 (1/K)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[#4E5969] font-medium">起始日期</span>
              <input
                type="date"
                value={dateStart}
                onChange={(e) => setDateStart(e.target.value)}
                className="w-full px-2.5 py-1.5 enterprise-input font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#4E5969] font-medium">结束日期</span>
              <input
                type="date"
                value={dateEnd}
                onChange={(e) => setDateEnd(e.target.value)}
                className="w-full px-2.5 py-1.5 enterprise-input font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#4E5969] font-medium">个股定标 / 行业上限(%)</span>
              <div className="grid grid-cols-3 gap-1.5">
                <select
                  value={sizingMode}
                  onChange={(e) => setSizingMode(e.target.value as 'INVERSE_VOL_20D' | 'EQUAL_WEIGHT')}
                  className="col-span-2 w-full px-2 py-1.5 enterprise-input"
                >
                  <option value="INVERSE_VOL_20D">波动倒数 (1/Vol20)</option>
                  <option value="EQUAL_WEIGHT">等权 (1/K)</option>
                </select>
                <input
                  type="number"
                  min={5}
                  max={100}
                  step={5}
                  value={maxSectorWeightPct}
                  onChange={(e) => setMaxSectorWeightPct(Number(e.target.value) || 20)}
                  title="单 SIC 行业最大权重上限 (%)"
                  className="w-full px-2 py-1.5 enterprise-input font-mono tabular-nums"
                />
              </div>
            </label>
            <label className="space-y-1">
              <span className="text-[#4E5969] font-medium">单袖套 Top-K / 调仓(天)</span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={10}
                  max={250}
                  value={topK}
                  onChange={(e) => setTopK(Number(e.target.value) || 80)}
                  className="w-full px-2 py-1.5 enterprise-input font-mono tabular-nums"
                />
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={rebalanceEvery}
                  onChange={(e) => setRebalanceEvery(Number(e.target.value) || 5)}
                  className="w-full px-2 py-1.5 enterprise-input font-mono tabular-nums"
                />
              </div>
            </label>
            <label className="col-span-2 space-y-1">
              <span className="text-[#4E5969] font-medium">换手缓冲带 (%) / EWM 平滑核 (天) / 单边成本 (bps)</span>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={0}
                  max={300}
                  step={25}
                  value={dropoutBufferPct}
                  onChange={(e) => setDropoutBufferPct(Number(e.target.value) || 0)}
                  title="Dropout Buffer %：例如 100 表示 Top-K 买入、跌出 Top-2K 才卖出"
                  className="w-full px-2 py-1.5 enterprise-input font-mono tabular-nums"
                />
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={signalSmoothSpan}
                  onChange={(e) => setSignalSmoothSpan(Number(e.target.value) || 1)}
                  title="因果 EWM 信号平滑窗口（1 = 不平滑）"
                  className="w-full px-2 py-1.5 enterprise-input font-mono tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={oneWayCostBps}
                  onChange={(e) => setOneWayCostBps(Number(e.target.value) || 6)}
                  title="单边交易成本 (bps)"
                  className="w-full px-2 py-1.5 enterprise-input font-mono tabular-nums"
                />
              </div>
            </label>
          </div>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[12px]">
          {error}
        </div>
      )}

      {result && (
        <>
          {/* 6-Card KPI Strip including Signal-Level Composite Alpha */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            <div className="enterprise-card px-3.5 py-3 bg-emerald-50/45 border-emerald-200">
              <div className="text-[11px] text-emerald-800 font-medium">Composite 信号合成净年化</div>
              <div className="font-mono text-[20px] font-semibold text-[#009A29] tabular-nums mt-0.5">
                {fmtPct(result.compositeSummary?.annRet ?? result.crossedSummary.annRet)}
              </div>
              <div className="text-[10.5px] text-emerald-700/85">
                夏普 {(result.compositeSummary?.sharpe ?? result.crossedSummary.sharpe).toFixed(2)} · 换手{' '}
                {((result.compositeSummary?.avgTurnover ?? 0) * 100).toFixed(2)}%
              </div>
            </div>
            <div className="enterprise-card px-3.5 py-3 bg-indigo-50/45 border-indigo-200">
              <div className="text-[11px] text-indigo-700 font-medium flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> 内部轧差换手降幅
              </div>
              <div className="font-mono text-[20px] font-semibold text-indigo-700 tabular-nums mt-0.5">
                -{result.internalCrossingBenefit.turnoverReductionPct.toFixed(1)}%
              </div>
              <div className="text-[10.5px] text-indigo-600/80">
                {(result.uncrossedSummary.avgTurnover * 100).toFixed(2)}% →{' '}
                {(result.crossedSummary.avgTurnover * 100).toFixed(2)}%
              </div>
            </div>
            <div className="enterprise-card px-3.5 py-3">
              <div className="text-[11px] text-[#6B7785]">轧差年化省成本</div>
              <div className="font-mono text-[20px] font-semibold text-[#009A29] tabular-nums mt-0.5">
                +{result.internalCrossingBenefit.costSavedBpsPerYear.toFixed(1)}bps
              </div>
              <div className="text-[10.5px] text-[#86909C]">
                净夏普提升 {result.internalCrossingBenefit.sharpeLift >= 0 ? '+' : ''}
                {result.internalCrossingBenefit.sharpeLift.toFixed(2)}
              </div>
            </div>
            <div className="enterprise-card px-3.5 py-3">
              <div className="text-[11px] text-[#6B7785]">轧差后净年化收益</div>
              <div className="font-mono text-[20px] font-semibold text-[#1D2129] tabular-nums mt-0.5">
                {fmtPct(result.crossedSummary.annRet)}
              </div>
              <div className="text-[10.5px] text-[#86909C]">期末净值 {result.crossedSummary.finalNav.toFixed(2)}x</div>
            </div>
            <div className="enterprise-card px-3.5 py-3">
              <div className="text-[11px] text-[#6B7785]">轧差后净夏普</div>
              <div className="font-mono text-[20px] font-semibold text-[#1664FF] tabular-nums mt-0.5">
                {result.crossedSummary.sharpe.toFixed(2)}
              </div>
              <div className="text-[10.5px] text-[#86909C]">年化波动 {(result.crossedSummary.annVol * 100).toFixed(1)}%</div>
            </div>
            <div className="enterprise-card px-3.5 py-3">
              <div className="text-[11px] text-[#6B7785]">组合最大回撤</div>
              <div className="font-mono text-[20px] font-semibold text-[#CB2634] tabular-nums mt-0.5">
                {fmtPct(result.crossedSummary.maxDd)}
              </div>
              <div className="text-[10.5px] text-[#86909C]">Buffer {result.dropoutBufferPct ?? 0}%</div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7 enterprise-card">
              <div className="enterprise-card-header">
                <span className="text-[14px] font-semibold text-[#1D2129]">
                  三模式净值实测：信号级 Composite Alpha vs 内部多空轧差 vs 独立未轧差
                </span>
              </div>
              <div className="p-3">
                <EChartBox option={navOption} height={295} />
              </div>
            </div>

            <div className="xl:col-span-5 enterprise-card overflow-hidden">
              <div className="enterprise-card-header">
                <span className="text-[14px] font-semibold text-[#1D2129]">各资金袖套独立表现与配权</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12px] font-mono tabular-nums">
                  <thead className="bg-[#F7F8FA] text-[11px] font-sans font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                    <tr>
                      <th className="py-2 px-3">袖套因子</th>
                      <th className="py-2 px-2 text-right">权重</th>
                      <th className="py-2 px-2 text-right">年化</th>
                      <th className="py-2 px-2 text-right">夏普</th>
                      <th className="py-2 px-3 text-right">最大回撤</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF0F5]">
                    {result.sleeves.map((s) => (
                      <tr key={s.factorId} className="hover:bg-[#FAFBFD]">
                        <td className="py-2 px-3">
                          <div className="font-semibold text-[#4F46E5]">{s.factorId}</div>
                          <div className="font-sans text-[10.5px] text-[#86909C]">{s.workerId}</div>
                        </td>
                        <td className="py-2 px-2 text-right font-semibold text-[#1D2129]">
                          {s.capitalWeightPct.toFixed(1)}%
                        </td>
                        <td className={`py-2 px-2 text-right ${s.annRet >= 0 ? 'text-[#009A29]' : 'text-[#CB2634]'}`}>
                          {fmtPct(s.annRet, 1)}
                        </td>
                        <td className="py-2 px-2 text-right text-[#1664FF]">{s.sharpe.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right text-[#CB2634]">{fmtPct(s.maxDd, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
