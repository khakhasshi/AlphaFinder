import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { ShieldCheck, Layers, Activity, AlertCircle, ArrowRight, Play, RefreshCw } from 'lucide-react';
import type { CompileResult, FactorResearchReport } from '../../contracts/api';
import { CHART_THEME, EChartBox } from '../charts/EChartBox';
import { MetricCard } from '../common/MetricCard';
import { StatusBadge } from '../common/StatusBadge';

interface FactorResearchViewProps {
  factorName: string;
  compileResult: CompileResult;
  report: FactorResearchReport | null;
  loading: boolean;
  error: string | null;
  isStale: boolean;
  onRunEvaluation: () => void;
  onGoToTrading: () => void;
}

const fmtPct = (v: number, digits = 2) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(digits)}%`;

export function FactorResearchView({
  factorName,
  compileResult,
  report,
  loading,
  error,
  isStale,
  onRunEvaluation,
  onGoToTrading,
}: FactorResearchViewProps) {
  const [navScale, setNavScale] = useState<'linear' | 'log'>('linear');

  const icOption = useMemo<EChartsOption>(() => {
    if (!report) return {};
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: CHART_THEME.tooltipBg,
        borderColor: CHART_THEME.tooltipBorder,
        textStyle: { color: CHART_THEME.tooltipText, fontFamily: 'JetBrains Mono', fontSize: 11 },
        extraCssText: 'box-shadow: 0 4px 14px rgba(15,23,42,0.08); border-radius: 6px;',
      },
      legend: {
        top: 0,
        left: 48,
        textStyle: { color: CHART_THEME.textColor, fontSize: 11 },
      },
      grid: { left: 48, right: 54, top: 38, bottom: 26 },
      xAxis: {
        type: 'category',
        data: report.icSeries.map((d) => d.date.slice(0, 7)),
        axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
        axisLabel: { color: CHART_THEME.textColor, fontSize: 10, fontFamily: 'JetBrains Mono' },
      },
      yAxis: [
        {
          type: 'value',
          name: 'IC',
          nameGap: 10,
          nameTextStyle: { color: CHART_THEME.textColor, fontSize: 10 },
          axisLabel: { color: CHART_THEME.textColor, fontSize: 10, fontFamily: 'JetBrains Mono' },
          splitLine: { lineStyle: { color: CHART_THEME.splitLine } },
        },
        {
          type: 'value',
          name: '累计 IC',
          nameGap: 10,
          nameTextStyle: { color: CHART_THEME.cyan, fontSize: 10 },
          axisLabel: { color: CHART_THEME.cyan, fontSize: 10, fontFamily: 'JetBrains Mono' },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: '月均 Rank IC',
          type: 'bar',
          itemStyle: { color: 'rgba(0, 180, 42, 0.55)' },
          data: report.icSeries.map((d) => ({
            value: d.rankIc,
            itemStyle: {
              color: d.rankIc >= 0 ? 'rgba(0, 180, 42, 0.52)' : 'rgba(245, 63, 63, 0.52)',
            },
          })),
          barMaxWidth: 5,
        },
        {
          name: '6M 滚动均值',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: CHART_THEME.amber },
          lineStyle: { color: CHART_THEME.amber, width: 1.6 },
          data: report.icSeries.map((d) => d.rolling63dIc),
        },
        {
          name: '累计日度 Rank IC',
          type: 'line',
          yAxisIndex: 1,
          symbol: 'none',
          itemStyle: { color: CHART_THEME.cyan },
          lineStyle: { color: CHART_THEME.cyan, width: 2.2 },
          areaStyle: { color: 'rgba(22, 100, 255, 0.08)' },
          data: report.icSeries.map((d) => d.cumRankIc),
        },
      ],
    };
  }, [report]);

  const quantileNavOption = useMemo<EChartsOption>(() => {
    if (!report) return {};
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: CHART_THEME.tooltipBg,
        borderColor: CHART_THEME.tooltipBorder,
        textStyle: { color: CHART_THEME.tooltipText, fontFamily: 'JetBrains Mono', fontSize: 11 },
        extraCssText: 'box-shadow: 0 4px 14px rgba(15,23,42,0.08); border-radius: 6px;',
      },
      legend: {
        top: 0,
        left: 48,
        textStyle: { color: CHART_THEME.textColor, fontSize: 11 },
      },
      grid: { left: 48, right: 16, top: 36, bottom: 26 },
      xAxis: {
        type: 'category',
        data: report.quantileNav.map((d) => d.date.slice(0, 7)),
        axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
        axisLabel: { color: CHART_THEME.textColor, fontSize: 10, fontFamily: 'JetBrains Mono' },
      },
      yAxis: {
        type: navScale === 'log' ? 'log' : 'value',
        axisLabel: { color: CHART_THEME.textColor, fontSize: 10, fontFamily: 'JetBrains Mono' },
        splitLine: { lineStyle: { color: CHART_THEME.splitLine } },
      },
      series: [
        {
          name: 'Q10 (多头组)',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: CHART_THEME.emerald },
          lineStyle: { color: CHART_THEME.emerald, width: 1.9 },
          data: report.quantileNav.map((d) => d.q10),
        },
        {
          name: 'Q8',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: '#34D399' },
          lineStyle: { color: '#34D399', width: 1.2, type: 'dashed' },
          data: report.quantileNav.map((d) => d.q8),
        },
        {
          name: 'Q5 (中位组)',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: '#94A3B8' },
          lineStyle: { color: '#94A3B8', width: 1.2 },
          data: report.quantileNav.map((d) => d.q5),
        },
        {
          name: 'Q1 (空头组)',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: CHART_THEME.crimson },
          lineStyle: { color: CHART_THEME.crimson, width: 1.6 },
          data: report.quantileNav.map((d) => d.q1),
        },
        {
          name: 'Q10-Q1 单位敞口净值',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: CHART_THEME.cyan },
          lineStyle: { color: CHART_THEME.cyan, width: 2.3 },
          data: report.quantileNav.map((d) => d.lsSpread),
        },
      ],
    };
  }, [report, navScale]);

  const quantileBarOption = useMemo<EChartsOption>(() => {
    if (!report) return {};
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: CHART_THEME.tooltipBg,
        borderColor: CHART_THEME.tooltipBorder,
        textStyle: { color: CHART_THEME.tooltipText, fontFamily: 'JetBrains Mono', fontSize: 11 },
        extraCssText: 'box-shadow: 0 4px 14px rgba(15,23,42,0.08); border-radius: 6px;',
      },
      grid: { left: 46, right: 16, top: 20, bottom: 26 },
      xAxis: {
        type: 'category',
        data: report.quantiles.map((q) => q.bucket),
        axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
        axisLabel: { color: CHART_THEME.textColor, fontSize: 10, fontFamily: 'JetBrains Mono' },
      },
      yAxis: {
        type: 'value',
        axisLabel: {
          color: CHART_THEME.textColor,
          fontSize: 10,
          fontFamily: 'JetBrains Mono',
          formatter: (v: number) => `${(v * 100).toFixed(0)}%`,
        },
        splitLine: { lineStyle: { color: CHART_THEME.splitLine } },
      },
      series: [
        {
          name: '年化收益率',
          type: 'bar',
          itemStyle: { borderRadius: [3, 3, 0, 0] },
          data: report.quantiles.map((q, idx) => ({
            value: q.annRet,
            itemStyle: {
              color:
                idx >= 8
                  ? CHART_THEME.emerald
                  : idx <= 1
                    ? CHART_THEME.crimson
                    : '#93C5FD',
            },
          })),
          barWidth: '55%',
        },
      ],
    };
  }, [report]);

  const decayOption = useMemo<EChartsOption>(() => {
    if (!report) return {};
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: CHART_THEME.tooltipBg,
        borderColor: CHART_THEME.tooltipBorder,
        textStyle: { color: CHART_THEME.tooltipText, fontFamily: 'JetBrains Mono', fontSize: 11 },
        extraCssText: 'box-shadow: 0 4px 14px rgba(15,23,42,0.08); border-radius: 6px;',
      },
      legend: {
        top: 0,
        left: 'center',
        textStyle: { color: CHART_THEME.textColor, fontSize: 11 },
      },
      grid: { left: 46, right: 44, top: 42, bottom: 26 },
      xAxis: {
        type: 'category',
        data: report.alphaDecay.map((d) => `${d.horizonDays}d`),
        axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
        axisLabel: { color: CHART_THEME.textColor, fontSize: 10, fontFamily: 'JetBrains Mono' },
      },
      yAxis: [
        {
          type: 'value',
          name: 'IC',
          nameGap: 10,
          nameTextStyle: { color: CHART_THEME.cyan, fontSize: 10 },
          axisLabel: { color: CHART_THEME.textColor, fontSize: 10, fontFamily: 'JetBrains Mono' },
          splitLine: { lineStyle: { color: CHART_THEME.splitLine } },
        },
        {
          type: 'value',
          name: '自相关',
          nameGap: 10,
          min: 0,
          max: 1,
          nameTextStyle: { color: CHART_THEME.amber, fontSize: 10 },
          axisLabel: { color: CHART_THEME.amber, fontSize: 10, fontFamily: 'JetBrains Mono' },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'Rank IC',
          type: 'bar',
          barWidth: '40%',
          itemStyle: { color: 'rgba(22, 100, 255, 0.75)', borderRadius: [3, 3, 0, 0] },
          data: report.alphaDecay.map((d) => d.rankIc),
        },
        {
          name: '信号自相关',
          type: 'line',
          yAxisIndex: 1,
          symbol: 'circle',
          symbolSize: 5,
          itemStyle: { color: CHART_THEME.amber },
          lineStyle: { color: CHART_THEME.amber, width: 2 },
          data: report.alphaDecay.map((d) => d.autoCorr),
        },
      ],
    };
  }, [report]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[20px] font-semibold tracking-tight text-[#1D2129]">
              单因子统计诊断报告（US_Equity 实库计算）
            </h1>
            <StatusBadge tone="emerald">
              <ShieldCheck className="w-3 h-3" /> 剥离风控干扰 · 零未来函数前瞻收益
            </StatusBadge>
            {report?.telemetry && (
              <StatusBadge tone="cyan">
                Polars 实测 {(report.telemetry.totalMs / 1000).toFixed(2)}s
                {report.telemetry.cacheHit ? ' (内存缓存命中)' : ''}
              </StatusBadge>
            )}
          </div>
          <div className="text-[12px] text-[#6B7785] mt-1 flex flex-wrap gap-3">
            <span>
              当前因子：<strong className="text-[#1D2129]">{report?.factorName ?? factorName}</strong>
            </span>
            {report && (
              <>
                <span>
                  股票池：<strong className="text-[#1664FF]">{report.universeLabel}</strong>
                </span>
                <span>
                  契约：<strong className="font-mono text-[#009A29]">{report.execContract}</strong>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onRunEvaluation}
            disabled={loading || !compileResult.ok}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[12px] font-medium shadow-xs transition-colors disabled:opacity-45 ${
              isStale || !report
                ? 'bg-[#1664FF] hover:bg-[#0E4FE0] text-white'
                : 'bg-white hover:bg-[#F7F9FC] border border-[#D9DFE8] text-[#1D2129]'
            }`}
          >
            {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            <span>{loading ? '正在运行 DuckDB + Polars 诊断...' : '运行实库单因子诊断'}</span>
          </button>
          <button
            onClick={onGoToTrading}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#F7F9FC] border border-[#D9DFE8] text-[#1D2129] text-[12px] font-medium transition-colors"
          >
            <span>进入交易系统回测</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#6B7785]" />
          </button>
        </div>
      </div>

      {!compileResult.ok && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[12px] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#CB2634] shrink-0" />
          <span>当前开仓因子 entry_alpha 未通过编译期防泄漏闸门，请先返回「02 DSL 因子工作台」修复后再执行实库诊断。</span>
        </div>
      )}

      {error && (
        <div className="px-4 py-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[12px]">
          实库计算报错：{error}
        </div>
      )}

      {isStale && report && !loading && (
        <div className="px-4 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[12px] flex items-center justify-between gap-2">
          <span>股票池或 DSL 表达式已修改，下方为上一次实库诊断结果，点击「运行实库单因子诊断」立即更新。</span>
          <button
            onClick={onRunEvaluation}
            className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-medium"
          >
            立即刷新实测
          </button>
        </div>
      )}

      {loading && !report && (
        <div className="enterprise-card p-14 flex flex-col items-center justify-center gap-3 text-[#4E5969]">
          <RefreshCw className="w-6 h-6 text-[#1664FF] animate-spin" />
          <div className="text-[13.5px] font-medium text-[#1D2129]">
            正在从 US_Equity 只读库加载面板并计算全量 Rank IC、十分组、Alpha 衰减与风格暴露...
          </div>
          <div className="text-[12px] text-[#86909C]">
            首次冷查询约需 3–6 秒，后续将自动命中内存面板缓存（&lt;1 秒）
          </div>
        </div>
      )}

      {!loading && !report && !error && (
        <div className="enterprise-card p-12 text-center space-y-3">
          <div className="text-[14px] font-semibold text-[#1D2129]">准备就绪，等待运行真实单因子诊断</div>
          <p className="text-[12px] text-[#6B7785] max-w-[520px] mx-auto">
            所有模拟数据已彻底移除。点击「运行实库单因子诊断」将在本机真实 US_Equity 数据上执行完整无未来函数单因子检验。
          </p>
          <button
            onClick={onRunEvaluation}
            disabled={!compileResult.ok}
            className="px-4 py-2 rounded-lg bg-[#1664FF] hover:bg-[#0E4FE0] disabled:opacity-40 text-white text-[12.5px] font-medium"
          >
            立即运行实库诊断
          </button>
        </div>
      )}

      {report && (
        <>
          {/* 8-Card Institutional KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
            <MetricCard
              compact
              label="Rank IC 均值"
              value={report.headline.rankIcMean.toFixed(4)}
              sub={`Pearson ${report.headline.pearsonIcMean.toFixed(4)}`}
              tone={report.headline.rankIcMean >= 0 ? 'positive' : 'negative'}
            />
            <MetricCard
              compact
              label="年化 ICIR"
              value={report.headline.rankIcIr.toFixed(2)}
              sub={`NW t-stat ${report.headline.nwTStat.toFixed(2)}`}
              tone="cyan"
            />
            <MetricCard
              compact
              label="IC 胜率"
              value={`${(report.headline.positiveIcRate * 100).toFixed(1)}%`}
              sub="日度 Rank IC > 0"
            />
            <MetricCard
              compact
              label="多空年化收益"
              value={fmtPct(report.headline.longShortAnnRet)}
              sub={`毛夏普 ${report.headline.longShortSharpe.toFixed(2)}`}
              tone={report.headline.longShortAnnRet >= 0 ? 'positive' : 'negative'}
            />
            <MetricCard
              compact
              label="多空最大回撤"
              value={fmtPct(report.headline.longShortMaxDd)}
              sub="50%L/50%S 单位敞口"
              tone="negative"
            />
            <MetricCard
              compact
              label="日均覆盖率"
              value={`${(report.headline.avgDailyCoverage * 100).toFixed(1)}%`}
              sub={`1D 自相关 ${report.headline.signalAutoCorr1d.toFixed(2)}`}
            />
            <MetricCard
              compact
              label="日均单边换手"
              value={`${(report.headline.avgDailyTurnover * 100).toFixed(1)}%`}
              sub={
                report.headline.costBreakevenBps !== undefined
                  ? `盈亏平衡 ${report.headline.costBreakevenBps.toFixed(1)} bps`
                  : 'Q10 + Q1 真实换手'
              }
              tone="amber"
            />
            <MetricCard
              compact
              label="DSR 置信度"
              value={`${(report.headline.deflatedSharpeRatio * 100).toFixed(1)}%`}
              sub={`试错 #${report.headline.trialsCount} · PBO ${(report.headline.pboEstimate * 100).toFixed(1)}%`}
              tone={report.headline.deflatedSharpeRatio >= 0.9 ? 'positive' : 'amber'}
            />
          </div>

          {/* Train / Validation / Holdout */}
          <div className="enterprise-card overflow-hidden">
            <div className="enterprise-card-header">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#1664FF]" />
                <span className="text-[14px] font-semibold text-[#1D2129]">
                  严格三段时序样本切分（Train / Validation / Holdout）
                </span>
                {report.purgeEmbargoSessions ? (
                  <StatusBadge tone="cyan">
                    Purge &amp; Embargo {report.purgeEmbargoSessions} 交易日隔离
                  </StatusBadge>
                ) : null}
              </div>
              <span className="text-[11px] font-mono text-[#6B7785]">
                AST: {report.astHash} · 多重检验计数 #{report.headline.trialsCount}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#EEF0F5]">
              {report.splitMetrics.map((s) => (
                <div key={s.split} className="p-4 space-y-2.5 bg-white">
                  <div className="flex items-center justify-between">
                    <StatusBadge
                      tone={s.split === 'HOLDOUT' ? 'emerald' : s.split === 'VALIDATION' ? 'amber' : 'cyan'}
                    >
                      {s.split === 'TRAIN'
                        ? '训练集 TRAIN'
                        : s.split === 'VALIDATION'
                          ? '验证集 VALIDATION'
                          : '样本外 HOLDOUT'}
                    </StatusBadge>
                    <span className="text-[11.5px] font-mono text-[#6B7785] tabular-nums">{s.range}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono text-[12px] tabular-nums">
                    <div>
                      <div className="font-sans text-[11px] text-[#86909C]">Rank IC / IR</div>
                      <div className="text-[#1D2129] font-semibold mt-0.5">
                        {s.rankIc.toFixed(4)} / {s.icIr.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[11px] text-[#86909C]">多空夏普</div>
                      <div
                        className={`font-semibold mt-0.5 ${
                          s.lsSharpe >= 0 ? 'text-[#009A29]' : 'text-[#CB2634]'
                        }`}
                      >
                        {s.lsSharpe.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[11px] text-[#86909C]">年化 / 回撤</div>
                      <div className="text-[#1D2129] mt-0.5">
                        {fmtPct(s.annRet, 1)} /{' '}
                        <span className="text-[#CB2634]">{fmtPct(s.maxDd, 1)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Primary Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="enterprise-card">
              <div className="enterprise-card-header">
                <span className="text-[14px] font-semibold text-[#1D2129]">
                  横截面 Rank IC 与累计 IC 走势
                </span>
                <span className="text-[11px] text-[#86909C]">Spearman Rank · 日度 PIT 实测</span>
              </div>
              <div className="p-3">
                <EChartBox option={icOption} height={270} />
              </div>
            </div>

            <div className="enterprise-card">
              <div className="enterprise-card-header">
                <span className="text-[14px] font-semibold text-[#1D2129]">
                  十分组净值曲线 (Q1–Q10) 与多空净值
                </span>
                <div className="flex items-center gap-1 bg-[#F2F3F5] p-0.5 rounded-md text-[11px] font-medium">
                  <button
                    onClick={() => setNavScale('linear')}
                    className={`px-2 py-0.5 rounded transition-all ${
                      navScale === 'linear' ? 'bg-white text-[#1664FF] shadow-xs' : 'text-[#6B7785]'
                    }`}
                  >
                    线性坐标
                  </button>
                  <button
                    onClick={() => setNavScale('log')}
                    className={`px-2 py-0.5 rounded transition-all ${
                      navScale === 'log' ? 'bg-white text-[#1664FF] shadow-xs' : 'text-[#6B7785]'
                    }`}
                  >
                    对数坐标
                  </button>
                </div>
              </div>
              <div className="p-3">
                <EChartBox option={quantileNavOption} height={270} />
              </div>
            </div>
          </div>

          {/* Secondary Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 enterprise-card">
              <div className="enterprise-card-header">
                <span className="text-[14px] font-semibold text-[#1D2129]">十分组收益单调性检验</span>
                <StatusBadge
                  tone={Math.abs(report.monotonicity ?? 0) >= 0.7 ? 'emerald' : 'amber'}
                >
                  单调性 {(report.monotonicity ?? 0).toFixed(2)}
                </StatusBadge>
              </div>
              <div className="p-3">
                <EChartBox option={quantileBarOption} height={230} />
              </div>
            </div>

            <div className="lg:col-span-4 enterprise-card">
              <div className="enterprise-card-header">
                <span className="text-[14px] font-semibold text-[#1D2129]">Alpha 衰减与信号持续性</span>
                <span className="text-[11px] text-[#86909C]">1d 至 60d 持有期实测</span>
              </div>
              <div className="p-3">
                <EChartBox option={decayOption} height={230} />
              </div>
            </div>

            <div className="lg:col-span-4 enterprise-card flex flex-col">
              <div className="enterprise-card-header">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#722ED1]" />
                  <span className="text-[14px] font-semibold text-[#1D2129]">风格暴露与正交性诊断</span>
                </div>
                <span className="text-[11px] text-[#86909C]">实测日均截面相关</span>
              </div>
              <div className="p-4 space-y-3 flex-1">
                {report.styleCorrelations.map((st) => {
                  const absPct = Math.min(100, Math.abs(st.corr) * 180);
                  return (
                    <div key={st.factor} className="space-y-1">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="text-[#4E5969] font-medium">{st.factor}</span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono tabular-nums font-semibold ${
                              Math.abs(st.corr) > 0.3 ? 'text-amber-600' : 'text-[#009A29]'
                            }`}
                          >
                            {st.corr >= 0 ? '+' : ''}
                            {st.corr.toFixed(3)}
                          </span>
                          <StatusBadge
                            tone={
                              st.status === 'LOW'
                                ? 'emerald'
                                : st.status === 'MODERATE'
                                  ? 'amber'
                                  : 'crimson'
                            }
                          >
                            {st.status === 'LOW' ? '低暴露' : st.status === 'MODERATE' ? '中等' : '高暴露'}
                          </StatusBadge>
                        </div>
                      </div>
                      <div className="h-1.5 bg-[#EFF2F6] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${st.corr >= 0 ? 'bg-[#1664FF]' : 'bg-[#F53F3F]'}`}
                          style={{ width: `${absPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Tables */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7 enterprise-card overflow-hidden">
              <div className="enterprise-card-header">
                <span className="text-[14px] font-semibold text-[#1D2129]">分年度绩效明细</span>
                <span className="text-[11px] text-[#86909C]">纯裸因子实测 · 无风控干预</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12px] font-mono tabular-nums">
                  <thead className="bg-[#F7F8FA] text-[11px] font-sans font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                    <tr>
                      <th className="py-2.5 px-4">年份</th>
                      <th className="py-2.5 px-2 text-right">Rank IC</th>
                      <th className="py-2.5 px-2 text-right">ICIR</th>
                      <th className="py-2.5 px-2 text-right">Q10-Q1 收益</th>
                      <th className="py-2.5 px-2 text-right">夏普</th>
                      <th className="py-2.5 px-2 text-right">最大回撤</th>
                      <th className="py-2.5 px-2 text-right">覆盖率</th>
                      <th className="py-2.5 px-4 text-right">日均标的</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF0F5]">
                    {report.annualStats.map((a) => (
                      <tr key={a.year} className="hover:bg-[#F7F9FC]">
                        <td className="py-2 px-4 font-semibold text-[#1D2129]">{a.year}</td>
                        <td className={`py-2 px-2 text-right ${a.rankIc >= 0 ? 'text-[#009A29]' : 'text-[#CB2634]'}`}>
                          {a.rankIc.toFixed(4)}
                        </td>
                        <td className="py-2 px-2 text-right text-[#4E5969]">{a.icIr.toFixed(2)}</td>
                        <td className={`py-2 px-2 text-right font-semibold ${a.lsRet >= 0 ? 'text-[#009A29]' : 'text-[#CB2634]'}`}>
                          {fmtPct(a.lsRet)}
                        </td>
                        <td className="py-2 px-2 text-right text-[#1664FF] font-medium">{a.lsSharpe.toFixed(2)}</td>
                        <td className="py-2 px-2 text-right text-[#CB2634]">{fmtPct(a.maxDd)}</td>
                        <td className="py-2 px-2 text-right text-[#4E5969]">{(a.coverage * 100).toFixed(1)}%</td>
                        <td className="py-2 px-4 text-right text-[#6B7785]">{a.avgNames.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="xl:col-span-5 enterprise-card overflow-hidden">
              <div className="enterprise-card-header">
                <span className="text-[14px] font-semibold text-[#1D2129]">SIC 行业分组归因</span>
                <span className="text-[11px] text-[#86909C]">分纪元 sic_code 实测</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12px] font-mono tabular-nums">
                  <thead className="bg-[#F7F8FA] text-[11px] font-sans font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                    <tr>
                      <th className="py-2.5 px-4">SIC 行业大类</th>
                      <th className="py-2.5 px-2 text-right">样本占比</th>
                      <th className="py-2.5 px-2 text-right">行业内 IC</th>
                      <th className="py-2.5 px-4 text-right">年化多空贡献</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF0F5]">
                    {report.sectorAttribution.map((s) => (
                      <tr key={s.sicGroup} className="hover:bg-[#F7F9FC]">
                        <td className="py-2 px-4 font-sans text-[#1D2129] font-medium">{s.sicGroup}</td>
                        <td className="py-2 px-2 text-right text-[#6B7785]">{s.avgWeightPct.toFixed(1)}%</td>
                        <td
                          className={`py-2 px-2 text-right font-medium ${
                            s.rankIc >= 0 ? 'text-[#009A29]' : 'text-[#CB2634]'
                          }`}
                        >
                          {s.rankIc.toFixed(4)}
                        </td>
                        <td
                          className={`py-2 px-4 text-right font-semibold ${
                            s.lsContribBps >= 0 ? 'text-[#1664FF]' : 'text-[#CB2634]'
                          }`}
                        >
                          {s.lsContribBps >= 0 ? '+' : ''}
                          {s.lsContribBps} bps
                        </td>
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
