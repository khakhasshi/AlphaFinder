import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import {
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Wallet,
  Scale,
  Zap,
  Save,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Play,
  RefreshCw,
} from 'lucide-react';
import type {
  ExecutionPriceMode,
  SizingMethod,
  TradingBacktestReport,
  TradingSystemConfig,
  UniverseConfig,
} from '../../contracts/api';
import { DEFAULT_TRADING_CONFIG } from '../../config/presets';
import { ACCOUNT_RISK_VARS, compileAccountRiskDsl } from '../../dsl/compiler';
import { CHART_THEME, EChartBox } from '../charts/EChartBox';
import { MetricCard } from '../common/MetricCard';
import { StatusBadge } from '../common/StatusBadge';
import { ToggleSwitch } from '../common/ToggleSwitch';

interface TradingSystemViewProps {
  config: TradingSystemConfig;
  onChangeConfig: (next: TradingSystemConfig) => void;
  universe: UniverseConfig;
  entryDslHash: string;
  entryCompileOk: boolean;
  report: TradingBacktestReport | null;
  loading: boolean;
  error: string | null;
  isStale: boolean;
  onRunBacktest: (overrideConfig?: TradingSystemConfig) => void;
  onSaveRun: (summary: {
    netSharpe: number;
    annRet: number;
    maxDd: number;
    avgTurnover: number;
    configHash: string;
  }) => void;
}

const fmtPct = (v: number, digits = 2) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(digits)}%`;
const MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];

export function TradingSystemView({
  config,
  onChangeConfig,
  universe,
  entryDslHash,
  entryCompileOk,
  report,
  loading,
  error,
  isStale,
  onRunBacktest,
  onSaveRun,
}: TradingSystemViewProps) {
  const [activeConfigTab, setActiveConfigTab] = useState<'entry' | 'sizing' | 'risk' | 'exec'>('risk');
  const [bottomTab, setBottomTab] = useState<
    'monthly' | 'risklog' | 'delist' | 'roundtrips' | 'montecarlo' | 'audit'
  >('risklog');
  const [savedToast, setSavedToast] = useState(false);

  const accountDslResult = useMemo(
    () => compileAccountRiskDsl(config.accountRiskDsl),
    [config.accountRiskDsl]
  );

  const patch = (partial: Partial<TradingSystemConfig>) =>
    onChangeConfig({ ...config, ...partial });

  const applyScenario = (scenario: 'default' | 'bare' | 'defensive' | 'stress') => {
    let nextCfg: TradingSystemConfig;
    if (scenario === 'default') {
      nextCfg = { ...DEFAULT_TRADING_CONFIG, direction: config.direction };
    } else if (scenario === 'bare') {
      nextCfg = {
        ...config,
        enableExitDsl: false,
        hardStopLossPct: null,
        trailingStopPct: null,
        enableSizingModule: false,
        sizingMethod: 'EQUAL_WEIGHT',
        enableRiskModule: false,
        enableDrawdownThrottle: false,
        enableVolTarget: false,
        enableMacroRegimeOverlay: false,
      };
    } else if (scenario === 'defensive') {
      nextCfg = {
        ...config,
        enableExitDsl: true,
        hardStopLossPct: -0.07,
        trailingStopPct: -0.09,
        enableSizingModule: true,
        sizingMethod: 'RISK_PARITY',
        enableRiskModule: true,
        enableDrawdownThrottle: true,
        ddThrottleStartPct: -0.06,
        ddThrottleScale: 0.45,
        enableVolTarget: true,
        targetAnnVolPct: 9.0,
        enableMacroRegimeOverlay: true,
      };
    } else {
      nextCfg = {
        ...config,
        delistingHaircutPct: -30,
        fixedSlippageBps: 6.0,
        impactCoeffK: 0.3,
      };
    }
    onChangeConfig(nextCfg);
    onRunBacktest(nextCfg);
  };

  const equityDdOption = useMemo<EChartsOption>(() => {
    if (!report) return {};
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        backgroundColor: CHART_THEME.tooltipBg,
        borderColor: CHART_THEME.tooltipBorder,
        textStyle: { color: CHART_THEME.tooltipText, fontFamily: 'JetBrains Mono', fontSize: 11 },
        extraCssText: 'box-shadow: 0 4px 14px rgba(15,23,42,0.08); border-radius: 6px;',
      },
      legend: {
        top: 0,
        left: 50,
        textStyle: { color: CHART_THEME.textColor, fontSize: 11 },
      },
      axisPointer: { link: [{ xAxisIndex: 'all' }] },
      grid: [
        { left: 50, right: 16, top: 36, height: '52%' },
        { left: 50, right: 16, top: '73%', height: '19%' },
      ],
      xAxis: [
        {
          type: 'category',
          data: report.timeSeries.map((d) => d.date),
          axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
          axisLabel: { show: false },
        },
        {
          type: 'category',
          gridIndex: 1,
          data: report.timeSeries.map((d) => d.date),
          axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
          axisLabel: { color: CHART_THEME.textColor, fontSize: 10, fontFamily: 'JetBrains Mono' },
        },
      ],
      yAxis: [
        {
          type: 'value',
          name: '净值',
          nameGap: 10,
          nameTextStyle: { color: CHART_THEME.textColor, fontSize: 10 },
          axisLabel: { color: CHART_THEME.textColor, fontSize: 10, fontFamily: 'JetBrains Mono' },
          splitLine: { lineStyle: { color: CHART_THEME.splitLine } },
        },
        {
          type: 'value',
          gridIndex: 1,
          name: '回撤',
          nameGap: 8,
          nameTextStyle: { color: CHART_THEME.crimson, fontSize: 10 },
          axisLabel: {
            color: CHART_THEME.textColor,
            fontSize: 9,
            fontFamily: 'JetBrains Mono',
            formatter: (v: number) => `${(v * 100).toFixed(0)}%`,
          },
          splitLine: { lineStyle: { color: CHART_THEME.splitLine } },
        },
      ],
      series: [
        {
          name: '完整交易系统 (净值)',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: CHART_THEME.cyan },
          lineStyle: { color: CHART_THEME.cyan, width: 2.3 },
          areaStyle: { color: 'rgba(22, 100, 255, 0.08)' },
          data: report.timeSeries.map((d) => d.systemNav),
        },
        {
          name: '裸因子基准 (无风控)',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: CHART_THEME.amber },
          lineStyle: { color: CHART_THEME.amber, width: 1.5, type: 'dashed' },
          data: report.timeSeries.map((d) => d.bareAlphaNav),
        },
        {
          name: 'SP500 PIT 总回报基准',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: '#94A3B8' },
          lineStyle: { color: '#94A3B8', width: 1.3 },
          data: report.timeSeries.map((d) => d.benchmarkNav),
        },
        {
          name: '系统动态回撤',
          type: 'line',
          xAxisIndex: 1,
          yAxisIndex: 1,
          symbol: 'none',
          itemStyle: { color: CHART_THEME.cyan },
          lineStyle: { color: CHART_THEME.cyan, width: 1.5 },
          areaStyle: { color: 'rgba(22, 100, 255, 0.14)' },
          data: report.timeSeries.map((d) => d.systemDd),
        },
        {
          name: '裸因子回撤',
          type: 'line',
          xAxisIndex: 1,
          yAxisIndex: 1,
          symbol: 'none',
          itemStyle: { color: CHART_THEME.crimson },
          lineStyle: { color: CHART_THEME.crimson, width: 1.2, type: 'dotted' },
          data: report.timeSeries.map((d) => d.bareAlphaDd),
        },
      ],
    };
  }, [report]);

  const exposureOption = useMemo<EChartsOption>(() => {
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
        left: 46,
        textStyle: { color: CHART_THEME.textColor, fontSize: 11 },
      },
      grid: { left: 46, right: 46, top: 38, bottom: 26 },
      xAxis: {
        type: 'category',
        data: report.timeSeries.map((d) => d.date),
        axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
        axisLabel: { color: CHART_THEME.textColor, fontSize: 10, fontFamily: 'JetBrains Mono' },
      },
      yAxis: [
        {
          type: 'value',
          name: '杠杆',
          nameGap: 10,
          nameTextStyle: { color: CHART_THEME.textColor, fontSize: 10 },
          axisLabel: {
            color: CHART_THEME.textColor,
            fontSize: 10,
            fontFamily: 'JetBrains Mono',
            formatter: (v: number) => `${v.toFixed(1)}x`,
          },
          splitLine: { lineStyle: { color: CHART_THEME.splitLine } },
        },
        {
          type: 'value',
          name: '风控系数',
          nameGap: 10,
          min: 0,
          max: 1.35,
          nameTextStyle: { color: CHART_THEME.emerald, fontSize: 10 },
          axisLabel: { color: CHART_THEME.emerald, fontSize: 10, fontFamily: 'JetBrains Mono' },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: '总杠杆 (Gross)',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: CHART_THEME.violet },
          lineStyle: { color: CHART_THEME.violet, width: 1.7 },
          areaStyle: { color: 'rgba(114, 46, 209, 0.08)' },
          data: report.timeSeries.map((d) => d.grossLeverage),
        },
        {
          name: '净敞口 (Net)',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: CHART_THEME.amber },
          lineStyle: { color: CHART_THEME.amber, width: 1.5 },
          data: report.timeSeries.map((d) => d.netExposure),
        },
        {
          name: '账户风控缩放系数',
          type: 'line',
          yAxisIndex: 1,
          step: 'end',
          symbol: 'none',
          itemStyle: { color: CHART_THEME.emerald },
          lineStyle: { color: CHART_THEME.emerald, width: 1.9 },
          data: report.timeSeries.map((d) => d.riskMultiplier),
        },
      ],
    };
  }, [report]);

  const rollingStabilityOption = useMemo<EChartsOption>(() => {
    const rows = report?.rollingStability ?? [];
    if (rows.length === 0) return {};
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
        textStyle: { color: CHART_THEME.textColor, fontSize: 10.5 },
      },
      grid: { left: 44, right: 48, top: 44, bottom: 26 },
      xAxis: {
        type: 'category',
        data: rows.map((r) => r.date.slice(0, 7)),
        axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
        axisLabel: { color: CHART_THEME.textColor, fontSize: 10, fontFamily: 'JetBrains Mono' },
      },
      yAxis: [
        {
          type: 'value',
          name: 'Sharpe',
          nameTextStyle: { color: CHART_THEME.cyan, fontSize: 10 },
          axisLabel: { color: CHART_THEME.textColor, fontSize: 10, fontFamily: 'JetBrains Mono' },
          splitLine: { lineStyle: { color: CHART_THEME.splitLine } },
        },
        {
          type: 'value',
          name: '12M CAGR',
          nameTextStyle: { color: CHART_THEME.emerald, fontSize: 10 },
          axisLabel: {
            color: CHART_THEME.emerald,
            fontSize: 10,
            fontFamily: 'JetBrains Mono',
            formatter: (v: number) => `${(v * 100).toFixed(0)}%`,
          },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: '滚动 12M Sharpe',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: CHART_THEME.cyan },
          lineStyle: { color: CHART_THEME.cyan, width: 2 },
          data: rows.map((r) => r.rolling12mSharpe),
        },
        {
          name: '滚动 24M Sharpe',
          type: 'line',
          symbol: 'none',
          itemStyle: { color: CHART_THEME.violet },
          lineStyle: { color: CHART_THEME.violet, width: 1.6, type: 'dashed' },
          data: rows.map((r) => r.rolling24mSharpe),
        },
        {
          name: '滚动 12M CAGR',
          type: 'bar',
          yAxisIndex: 1,
          barMaxWidth: 6,
          itemStyle: { color: 'rgba(0, 180, 42, 0.35)' },
          data: rows.map((r) => ({
            value: r.rolling12mCagr,
            itemStyle: {
              color: r.rolling12mCagr >= 0 ? 'rgba(0, 180, 42, 0.35)' : 'rgba(245, 63, 63, 0.35)',
            },
          })),
        },
      ],
    };
  }, [report?.rollingStability]);

  const handleSave = () => {
    if (!report) return;
    onSaveRun({
      netSharpe: report.summary.sharpe,
      annRet: report.summary.annRet,
      maxDd: report.summary.maxDd,
      avgTurnover: report.summary.avgDailyTurnover,
      configHash: report.configHash,
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const canRun = entryCompileOk && accountDslResult.ok && !loading;

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[20px] font-semibold tracking-tight text-[#1D2129]">
              模块化交易系统回测实验室（US_Equity 实库引擎）
            </h1>
            <StatusBadge tone={config.direction === 'LONG_SHORT' ? 'cyan' : 'emerald'}>
              {config.direction === 'LONG_SHORT' ? '多空中性模式' : '纯多头 Top-K 模式'}
            </StatusBadge>
            {report?.telemetry && (
              <StatusBadge tone="cyan">
                实测耗时 {(report.telemetry.totalMs / 1000).toFixed(2)}s (4 阶段消融 + 端到端审计)
              </StatusBadge>
            )}
          </div>
          <p className="text-[12px] text-[#6B7785] mt-1">
            解耦流水线：开仓 DSL → 进出场门控 → 资金管理 → 账户风控与 Account DSL → T+1 双价格撮合与真实 entity_epochs 退市清算 ·{' '}
            <code className="text-[#1664FF]">AST {entryDslHash}</code> · {universe.indices.join(' + ')} ({universe.dateStart}..{universe.dateEnd})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-[#E5E8EF]">
            <button
              onClick={() => applyScenario('default')}
              className="px-2.5 py-1 rounded-md hover:bg-[#F2F5FA] text-[12px] text-[#4E5969] font-medium"
            >
              标准机构配置
            </button>
            <button
              onClick={() => applyScenario('bare')}
              className="px-2.5 py-1 rounded-md hover:bg-amber-50 text-[12px] text-amber-700 font-medium"
            >
              关闭风控 (裸因子)
            </button>
            <button
              onClick={() => applyScenario('defensive')}
              className="px-2.5 py-1 rounded-md hover:bg-emerald-50 text-[12px] text-emerald-700 font-medium"
            >
              强防御风控
            </button>
            <button
              onClick={() => applyScenario('stress')}
              className="px-2.5 py-1 rounded-md hover:bg-rose-50 text-[12px] text-rose-700 font-medium"
            >
              退市 -30% 压测
            </button>
          </div>

          <button
            onClick={() => onRunBacktest()}
            disabled={!canRun}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1664FF] hover:bg-[#0E4FE0] disabled:opacity-45 text-white text-[12px] font-medium shadow-xs transition-colors"
          >
            {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            <span>{loading ? '正在运行 4 阶段实测回测...' : '运行实库交易回测'}</span>
          </button>

          <button
            onClick={handleSave}
            disabled={!report}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-[#F7F9FC] disabled:opacity-40 border border-[#D9DFE8] text-[#1D2129] text-[12px] font-medium transition-colors"
          >
            <Save className="w-3.5 h-3.5 text-[#1664FF]" />
            <span>{savedToast ? '已写入账本 ✓' : '保存实验快照'}</span>
          </button>
        </div>
      </div>

      {/* Decoupled 4-Module Configurator */}
      <div className="enterprise-card overflow-hidden">
        <div className="enterprise-card-header flex-wrap gap-2 bg-[#FAFBFD]">
          <div className="flex flex-wrap items-center gap-1.5 bg-[#EFF2F6] p-1 rounded-lg">
            {[
              { id: 'entry', label: '进出场门控', icon: Zap, active: true },
              { id: 'sizing', label: '资金管理与定仓', icon: Wallet, active: config.enableSizingModule },
              { id: 'risk', label: '账户风控与 DSL', icon: ShieldAlert, active: config.enableRiskModule },
              { id: 'exec', label: '撮合成本与退市', icon: Scale, active: true },
            ].map((m) => {
              const Icon = m.icon;
              const isSelected = activeConfigTab === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setActiveConfigTab(m.id as typeof activeConfigTab)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium transition-all ${
                    isSelected
                      ? 'bg-white text-[#1664FF] shadow-xs'
                      : 'text-[#4E5969] hover:text-[#1D2129]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{m.label}</span>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      m.active ? 'bg-[#00B42A]' : 'bg-[#CBD5E1]'
                    }`}
                  />
                </button>
              );
            })}
          </div>
          <span className="text-[11.5px] text-[#86909C] flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5" /> 调整任意模块参数后点击「运行实库交易回测」查看真实消融归因
          </span>
        </div>

        <div className="p-4">
          {activeConfigTab === 'entry' && (
            <div className="space-y-3 text-[12px]">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
                <label className="space-y-1.5">
                  <span className="text-[#4E5969] font-medium">交易方向</span>
                  <select
                    value={config.direction}
                    onChange={(e) => patch({ direction: e.target.value as TradingSystemConfig['direction'] })}
                    className="w-full px-2.5 py-1.5 enterprise-input text-[12px]"
                  >
                    <option value="LONG_SHORT">多空中性 (Long-Short)</option>
                    <option value="LONG_ONLY">纯多头 (Long-Only)</option>
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-[#4E5969] font-medium">调仓周期</span>
                  <select
                    value={config.rebalanceFreq}
                    onChange={(e) =>
                      patch({ rebalanceFreq: e.target.value as TradingSystemConfig['rebalanceFreq'] })
                    }
                    className="w-full px-2.5 py-1.5 enterprise-input text-[12px]"
                  >
                    <option value="DAILY">每日调仓</option>
                    <option value="WEEKLY">每周调仓</option>
                    <option value="BIWEEKLY">双周调仓</option>
                    <option value="MONTHLY">月度调仓</option>
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-[#4E5969] font-medium">多头持仓数</span>
                  <input
                    type="number"
                    min={10}
                    max={300}
                    value={config.topKLong}
                    onChange={(e) => patch({ topKLong: Number(e.target.value) || 50 })}
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono tabular-nums text-[12px]"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-[#4E5969] font-medium">空头持仓数</span>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    disabled={config.direction === 'LONG_ONLY'}
                    value={config.direction === 'LONG_ONLY' ? 0 : config.topKShort}
                    onChange={(e) => patch({ topKShort: Number(e.target.value) || 0 })}
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono tabular-nums text-[12px] disabled:bg-[#F7F8FA] disabled:text-[#A0AAB8]"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-[#4E5969] font-medium">换仓缓冲区 (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={config.dropoutBufferPct}
                    onChange={(e) => patch({ dropoutBufferPct: Number(e.target.value) || 0 })}
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono tabular-nums text-[12px]"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-[#4E5969] font-medium">移动止损阈值</span>
                  <select
                    value={config.trailingStopPct === null ? 'OFF' : String(config.trailingStopPct)}
                    onChange={(e) =>
                      patch({
                        trailingStopPct: e.target.value === 'OFF' ? null : Number(e.target.value),
                      })
                    }
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono text-[12px]"
                  >
                    <option value="OFF">关闭</option>
                    <option value="-0.08">-8.0%</option>
                    <option value="-0.12">-12.0%</option>
                    <option value="-0.15">-15.0%</option>
                  </select>
                </label>
                <div className="flex items-end pb-1">
                  <ToggleSwitch
                    checked={config.enableExitDsl}
                    onChange={(v) => patch({ enableExitDsl: v })}
                    label="外部离场 DSL"
                  />
                </div>
              </div>

              {/* Composable Step-Event V2 Exit Policy */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-3 border-t border-[#EEF0F5]">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#4E5969] font-medium">固定止盈 (%)</span>
                  <select
                    value={config.fixedTakeProfitPct == null ? 'OFF' : String(config.fixedTakeProfitPct)}
                    onChange={(e) =>
                      patch({ fixedTakeProfitPct: e.target.value === 'OFF' ? null : Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono text-[12px]"
                  >
                    <option value="OFF">关闭</option>
                    <option value="0.15">+15%</option>
                    <option value="0.25">+25%</option>
                    <option value="0.40">+40%</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#4E5969] font-medium">初始 ATR 止损倍数</span>
                  <select
                    value={config.atrStopMultiple == null ? 'OFF' : String(config.atrStopMultiple)}
                    onChange={(e) =>
                      patch({ atrStopMultiple: e.target.value === 'OFF' ? null : Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono text-[12px]"
                  >
                    <option value="OFF">关闭</option>
                    <option value="2">2.0× ATR(14)</option>
                    <option value="2.5">2.5× ATR(14)</option>
                    <option value="3">3.0× ATR(14)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#4E5969] font-medium">ATR 移动止损倍数</span>
                  <select
                    value={config.atrTrailingMultiple == null ? 'OFF' : String(config.atrTrailingMultiple)}
                    onChange={(e) =>
                      patch({ atrTrailingMultiple: e.target.value === 'OFF' ? null : Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono text-[12px]"
                  >
                    <option value="OFF">关闭</option>
                    <option value="2.5">2.5× ATR</option>
                    <option value="3">3.0× ATR</option>
                    <option value="4">4.0× ATR</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#4E5969] font-medium">保本止损激活阈值</span>
                  <select
                    value={config.breakEvenActivationPct == null ? 'OFF' : String(config.breakEvenActivationPct)}
                    onChange={(e) =>
                      patch({ breakEvenActivationPct: e.target.value === 'OFF' ? null : Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono text-[12px]"
                  >
                    <option value="OFF">关闭</option>
                    <option value="0.06">浮盈 +6% 移至成本</option>
                    <option value="0.10">浮盈 +10% 移至成本</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#4E5969] font-medium">最长持有期 (时间止损)</span>
                  <select
                    value={config.timeStopSessions == null ? 'OFF' : String(config.timeStopSessions)}
                    onChange={(e) =>
                      patch({ timeStopSessions: e.target.value === 'OFF' ? null : Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono text-[12px]"
                  >
                    <option value="OFF">不限</option>
                    <option value="20">20 交易日</option>
                    <option value="40">40 交易日</option>
                    <option value="60">60 交易日</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[#4E5969] font-medium">同日止损/止盈冲突顺序</span>
                  <select
                    value={config.intrabarConflictPolicy ?? 'conservative'}
                    onChange={(e) =>
                      patch({ intrabarConflictPolicy: e.target.value as 'conservative' | 'optimistic' })
                    }
                    className="w-full px-2.5 py-1.5 enterprise-input text-[12px]"
                  >
                    <option value="conservative">保守优先（先止损）</option>
                    <option value="optimistic">乐观优先（先止盈）</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {activeConfigTab === 'sizing' && (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 text-[12px] items-center">
              <div className="p-3 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                <ToggleSwitch
                  checked={config.enableSizingModule}
                  onChange={(v) => patch({ enableSizingModule: v })}
                  label="启用资金管理模块"
                  description="关闭后自动退化为等权"
                />
              </div>
              <label className="md:col-span-2 space-y-1.5">
                <span className="text-[#4E5969] font-medium">仓位分配插件</span>
                <select
                  disabled={!config.enableSizingModule}
                  value={config.sizingMethod}
                  onChange={(e) => patch({ sizingMethod: e.target.value as SizingMethod })}
                  className="w-full px-2.5 py-1.5 enterprise-input text-[12px] disabled:bg-[#F7F8FA]"
                >
                  <option value="INVERSE_VOL_20D">逆波动率加权（消费 20D sizing_feature）</option>
                  <option value="ROBUST_RISK_BUDGET">稳健风险预算（EW 收缩协方差 + 坐标下降 ERC）</option>
                  <option value="ATR_RISK">ATR 风险定仓（Turtle 风险预算 / ATR×Stop）</option>
                  <option value="RISK_PARITY">反方差风险平价（快速简化版）</option>
                  <option value="RANK_WEIGHT">信号排名线性加权</option>
                  <option value="HALF_KELLY">半凯利动态仓位缩放</option>
                  <option value="EQUAL_WEIGHT">等权分配 (1/N)</option>
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-[#4E5969] font-medium">单票最高权重 (%)</span>
                <input
                  type="number"
                  min={0.5}
                  max={25}
                  step={0.5}
                  disabled={!config.enableSizingModule}
                  value={config.maxSingleWeightPct}
                  onChange={(e) => patch({ maxSingleWeightPct: Number(e.target.value) || 3.0 })}
                  className="w-full px-2.5 py-1.5 enterprise-input font-mono tabular-nums text-[12px] disabled:bg-[#F7F8FA]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[#4E5969] font-medium">ATR 单笔风险占比 (%)</span>
                <input
                  type="number"
                  min={0.2}
                  max={5}
                  step={0.2}
                  disabled={!config.enableSizingModule || config.sizingMethod !== 'ATR_RISK'}
                  value={config.riskPerPositionPct ?? 1.0}
                  onChange={(e) => patch({ riskPerPositionPct: Number(e.target.value) || 1.0 })}
                  className="w-full px-2.5 py-1.5 enterprise-input font-mono tabular-nums text-[12px] disabled:bg-[#F7F8FA]"
                />
              </label>
            </div>
          )}

          {activeConfigTab === 'risk' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-[12px] items-center">
                <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                  <ToggleSwitch
                    checked={config.enableRiskModule}
                    onChange={(v) => patch({ enableRiskModule: v })}
                    label="总账户风控开关"
                  />
                </div>
                <div className="p-2.5 rounded-lg bg-[#FAFBFD] border border-[#EEF0F5]">
                  <ToggleSwitch
                    checked={config.enableDrawdownThrottle}
                    disabled={!config.enableRiskModule}
                    onChange={(v) => patch({ enableDrawdownThrottle: v })}
                    label={`回撤降仓 (${(config.ddThrottleStartPct * 100).toFixed(0)}%)`}
                  />
                </div>
                <div className="p-2.5 rounded-lg bg-[#FAFBFD] border border-[#EEF0F5]">
                  <ToggleSwitch
                    checked={config.enableVolTarget}
                    disabled={!config.enableRiskModule}
                    onChange={(v) => patch({ enableVolTarget: v })}
                    label={`目标波动率 (${config.targetAnnVolPct}%)`}
                  />
                </div>
                <div className="p-2.5 rounded-lg bg-[#FAFBFD] border border-[#EEF0F5]">
                  <ToggleSwitch
                    checked={config.enableMacroRegimeOverlay}
                    disabled={!config.enableRiskModule}
                    onChange={(v) => patch({ enableMacroRegimeOverlay: v })}
                    label="宏观利差降杠杆"
                  />
                </div>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#4E5969]">单 SIC 行业上限 (%)</span>
                  <input
                    type="number"
                    min={5}
                    max={50}
                    disabled={!config.enableRiskModule}
                    value={config.maxSectorWeightPct}
                    onChange={(e) => patch({ maxSectorWeightPct: Number(e.target.value) || 20 })}
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono tabular-nums text-[12px] disabled:bg-[#F7F8FA]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#4E5969]">日均额容量占比 (%)</span>
                  <input
                    type="number"
                    min={0.5}
                    max={10}
                    step={0.5}
                    disabled={!config.enableRiskModule}
                    value={config.maxAdvParticipationPct}
                    onChange={(e) => patch({ maxAdvParticipationPct: Number(e.target.value) || 2 })}
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono tabular-nums text-[12px] disabled:bg-[#F7F8FA]"
                  />
                </label>
              </div>

              {/* Stateful Portfolio Circuit Breaker + Cash Buffer */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2.5 border-t border-[#EEF0F5] text-[12px]">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#4E5969]">组合熔断清仓回撤 (Circuit Breaker)</span>
                  <select
                    disabled={!config.enableRiskModule}
                    value={config.portfolioStopDrawdownPct == null ? 'OFF' : String(config.portfolioStopDrawdownPct)}
                    onChange={(e) =>
                      patch({ portfolioStopDrawdownPct: e.target.value === 'OFF' ? null : Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono text-[12px] disabled:bg-[#F7F8FA]"
                  >
                    <option value="OFF">关闭（仅用平滑降仓）</option>
                    <option value="0.10">周期回撤 -10% 清仓熔断</option>
                    <option value="0.15">周期回撤 -15% 清仓熔断</option>
                    <option value="0.20">周期回撤 -20% 清仓熔断</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#4E5969]">单日极端亏损熔断</span>
                  <select
                    disabled={!config.enableRiskModule}
                    value={config.portfolioDailyLossPct == null ? 'OFF' : String(config.portfolioDailyLossPct)}
                    onChange={(e) =>
                      patch({ portfolioDailyLossPct: e.target.value === 'OFF' ? null : Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono text-[12px] disabled:bg-[#F7F8FA]"
                  >
                    <option value="OFF">关闭</option>
                    <option value="0.03">单日亏 -3% 熔断</option>
                    <option value="0.05">单日亏 -5% 熔断</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#4E5969]">熔断冷却期（重置高水位）</span>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    disabled={!config.enableRiskModule}
                    value={config.riskCooldownSessions ?? 10}
                    onChange={(e) => patch({ riskCooldownSessions: Number(e.target.value) || 0 })}
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono tabular-nums text-[12px] disabled:bg-[#F7F8FA]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#4E5969]">杠杆安全现金缓冲 (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step={1}
                    disabled={!config.enableRiskModule}
                    value={config.cashBufferPct ?? 0}
                    onChange={(e) => patch({ cashBufferPct: Number(e.target.value) || 0 })}
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono tabular-nums text-[12px] disabled:bg-[#F7F8FA]"
                  />
                </label>
              </div>

              <div className="p-3.5 rounded-lg bg-[#FAFBFD] border border-[#E5E8EF] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[12px]">
                    <span className="font-semibold text-[#1D2129]">
                      账户级受限风控 DSL（在实测循环中逐日 AST 解释执行）
                    </span>
                    <span className="text-[#86909C]">仅允许读取 t 日盘后冻结的 AccountState + Regime</span>
                  </div>
                  {accountDslResult.ok ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#009A29] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      <CheckCircle2 className="w-3.5 h-3.5" /> 校验通过 · 引用 {accountDslResult.referencedVars.length} 个状态变量
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#CB2634] bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                      <XCircle className="w-3.5 h-3.5" /> 表达式被拦截
                    </span>
                  )}
                </div>
                <input
                  value={config.accountRiskDsl}
                  onChange={(e) => patch({ accountRiskDsl: e.target.value })}
                  spellCheck={false}
                  className="w-full px-3 py-2 enterprise-input font-mono text-[12px]"
                />
                {!accountDslResult.ok && (
                  <div className="text-[12px] text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
                    {accountDslResult.diagnostics[0]?.message}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#6B7785]">
                  <span>白名单状态变量：</span>
                  {Object.keys(ACCOUNT_RISK_VARS).map((v) => (
                    <span
                      key={v}
                      title={ACCOUNT_RISK_VARS[v]}
                      className="px-2 py-0.5 rounded bg-white border border-[#E5E8EF] font-mono text-[10.5px] text-[#4E5969]"
                    >
                      {v}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeConfigTab === 'exec' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-[12px]">
              <label className="space-y-1.5">
                <span className="text-[#4E5969] font-medium">成交价格坐标</span>
                <select
                  value={config.execPriceMode}
                  onChange={(e) => patch({ execPriceMode: e.target.value as ExecutionPriceMode })}
                  className="w-full px-2.5 py-1.5 enterprise-input text-[12px]"
                >
                  <option value="NEXT_OPEN">T+1 开盘价 (tr_o)</option>
                  <option value="NEXT_SAFE_VWAP">T+1 安全 VWAP</option>
                  <option value="NEXT_CLOSE">T+1 收盘价 (tr_c)</option>
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-[#4E5969] font-medium">券商佣金方案</span>
                <select
                  value={config.feeProfile ?? 'BPS_LINEAR'}
                  onChange={(e) =>
                    patch({ feeProfile: e.target.value as 'BPS_LINEAR' | 'IBKR_PRO_FIXED' })
                  }
                  className="w-full px-2.5 py-1.5 enterprise-input text-[12px]"
                >
                  <option value="BPS_LINEAR">比例佣金 (bps)</option>
                  <option value="IBKR_PRO_FIXED">IBKR Pro Fixed ($0.005/股)</option>
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-[#4E5969] font-medium">比例佣金 (bps)</span>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  disabled={(config.feeProfile ?? 'BPS_LINEAR') === 'IBKR_PRO_FIXED'}
                  value={config.commissionBps}
                  onChange={(e) => patch({ commissionBps: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-1.5 enterprise-input font-mono tabular-nums text-[12px] disabled:bg-[#F7F8FA]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[#4E5969] font-medium">固定滑点 (bps)</span>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={config.fixedSlippageBps}
                  onChange={(e) => patch({ fixedSlippageBps: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-1.5 enterprise-input font-mono tabular-nums text-[12px]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[#4E5969] font-medium">平方根冲击系数 k</span>
                <input
                  type="number"
                  min={0}
                  max={1}
                  step={0.02}
                  value={config.impactCoeffK}
                  onChange={(e) => patch({ impactCoeffK: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-1.5 enterprise-input font-mono tabular-nums text-[12px]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[#4E5969] font-medium">年化融券费 (bps)</span>
                <input
                  type="number"
                  min={0}
                  step={10}
                  disabled={config.direction === 'LONG_ONLY'}
                  value={config.borrowCostBpsAnn}
                  onChange={(e) => patch({ borrowCostBpsAnn: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-1.5 enterprise-input font-mono tabular-nums text-[12px] disabled:bg-[#F7F8FA]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-amber-700 font-medium">退市残值折价压测</span>
                <select
                  value={String(config.delistingHaircutPct)}
                  onChange={(e) => patch({ delistingHaircutPct: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 enterprise-input border-amber-300 text-amber-800 font-medium text-[12px]"
                >
                  <option value="0">0%（按末日收盘）</option>
                  <option value="-15">-15%（基准折价）</option>
                  <option value="-30">-30%（极端压测）</option>
                </select>
              </label>
              <div className="flex items-end pb-1">
                <ToggleSwitch
                  checked={config.useYield3mForCash}
                  onChange={(v) => patch({ useYield3mForCash: v })}
                  label="现金按 3M 美债计息"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[12px]">
          实库交易回测报错：{error}
        </div>
      )}

      {isStale && report && !loading && (
        <div className="px-4 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[12px] flex items-center justify-between gap-2">
          <span>交易系统配置、股票池或 DSL 已修改，下方展示为上一次实测结果。</span>
          <button
            onClick={() => onRunBacktest()}
            disabled={!canRun}
            className="px-3 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11.5px] font-medium"
          >
            立即重新实测
          </button>
        </div>
      )}

      {loading && !report && (
        <div className="enterprise-card p-14 flex flex-col items-center justify-center gap-3 text-[#4E5969]">
          <RefreshCw className="w-6 h-6 text-[#1664FF] animate-spin" />
          <div className="text-[13.5px] font-medium text-[#1D2129]">
            正在运行真实交易系统回测（4 阶段消融归因 + 真实退市清算 + 端到端前缀审计）...
          </div>
          <div className="text-[12px] text-[#86909C]">
            完全基于本机 US_Equity DuckDB 只读数据逐日因果推进
          </div>
        </div>
      )}

      {!loading && !report && !error && (
        <div className="enterprise-card p-12 text-center space-y-3">
          <div className="text-[14px] font-semibold text-[#1D2129]">准备就绪，等待运行真实模块化交易回测</div>
          <p className="text-[12px] text-[#6B7785] max-w-[540px] mx-auto">
            点击「运行实库交易回测」将在真实 US_Equity 历史上完整运行 4 阶段消融实验、逐日风控干预记录、entity_epochs 退市强制清算与端到端交易前缀审计。
          </p>
          <button
            onClick={() => onRunBacktest()}
            disabled={!canRun}
            className="px-4 py-2 rounded-lg bg-[#1664FF] hover:bg-[#0E4FE0] disabled:opacity-40 text-white text-[12.5px] font-medium"
          >
            立即运行实库回测
          </button>
        </div>
      )}

      {report && (
        <>
          {/* 10 Production Telemetry KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 xl:grid-cols-10 gap-2.5">
            <MetricCard
              compact
              label="净年化收益"
              value={fmtPct(report.summary.annRet)}
              sub={`期末净值 ${report.summary.finalNav.toFixed(2)}x`}
              tone={report.summary.annRet >= 0 ? 'positive' : 'negative'}
            />
            <MetricCard
              compact
              label="净夏普比率"
              value={report.summary.sharpe.toFixed(2)}
              sub={`Sortino ${report.summary.sortino.toFixed(2)}`}
              tone="cyan"
            />
            <MetricCard
              compact
              label="最大回撤"
              value={fmtPct(report.summary.maxDd)}
              sub={`Calmar ${report.summary.calmar.toFixed(2)}`}
              tone="negative"
            />
            <MetricCard
              compact
              label="年化波动率"
              value={`${(report.summary.annVol * 100).toFixed(1)}%`}
              sub={`日胜率 ${(report.summary.winDayRate * 100).toFixed(1)}%`}
            />
            <MetricCard
              compact
              label="平均总杠杆"
              value={`${report.summary.avgGrossLeverage.toFixed(2)}x`}
              sub={`净敞口 ${(report.summary.avgNetExposure * 100).toFixed(1)}%`}
            />
            <MetricCard
              compact
              label="日均换手率"
              value={`${(report.summary.avgDailyTurnover * 100).toFixed(1)}%`}
              sub={`周期 ${config.rebalanceFreq}`}
            />
            <MetricCard
              compact
              label="交易成本拖累"
              value={`-${report.summary.costDragAnnBps} bps`}
              sub="佣金+滑点+冲击"
              tone="amber"
            />
            <MetricCard
              compact
              label="现金国债利息"
              value={`+${report.summary.cashInterestAnnBps} bps`}
              sub="yield_3_month"
              tone="positive"
            />
            <MetricCard
              compact
              label="退市清算拖累"
              value={`-${report.summary.delistingDragBps} bps`}
              sub={`${report.summary.delistingEventsCount} 个退市纪元`}
              tone="negative"
            />
            <MetricCard
              compact
              label="风控介入占比"
              value={`${(report.summary.riskThrottleActiveDaysPct * 100).toFixed(1)}%`}
              sub="缩放系数 < 0.92x"
              tone="cyan"
            />
          </div>

          {/* Incremental Ablation Attribution Matrix */}
          <div className="enterprise-card overflow-hidden">
            <div className="enterprise-card-header">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#00B42A]" />
                <span className="text-[14px] font-semibold text-[#1D2129]">
                  真实模块化增量消融归因（Ablation Study：4 轮独立实测回测对比）
                </span>
              </div>
              <span className="text-[11px] text-[#86909C]">同一开仓 AST · 逐层叠加实测</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12px] font-mono tabular-nums">
                <thead className="bg-[#F7F8FA] text-[11px] font-sans font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                  <tr>
                    <th className="py-2.5 px-4">回测演进阶段</th>
                    <th className="py-2.5 px-2">状态</th>
                    <th className="py-2.5 px-2 text-right">年化收益</th>
                    <th className="py-2.5 px-2 text-right">年化波动</th>
                    <th className="py-2.5 px-2 text-right">夏普比率</th>
                    <th className="py-2.5 px-2 text-right">Δ夏普</th>
                    <th className="py-2.5 px-2 text-right">最大回撤</th>
                    <th className="py-2.5 px-2 text-right">Δ回撤改善</th>
                    <th className="py-2.5 px-2 text-right">Calmar</th>
                    <th className="py-2.5 px-2 text-right">日换手</th>
                    <th className="py-2.5 px-4 text-right">成本+退市</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F5]">
                  {report.ablation.map((row, idx) => (
                    <tr
                      key={row.stage}
                      className={idx === 3 ? 'bg-[#F2F7FF] font-semibold' : 'hover:bg-[#FAFBFD]'}
                    >
                      <td className="py-2.5 px-4 font-sans text-[#1D2129] font-medium">{row.stage}</td>
                      <td className="py-2.5 px-2">
                        <StatusBadge
                          tone={
                            row.tag === 'NET FINAL'
                              ? 'cyan'
                              : row.tag === 'ACTIVE'
                                ? 'emerald'
                                : row.tag === 'BYPASSED'
                                  ? 'amber'
                                  : 'neutral'
                          }
                        >
                          {row.tag === 'NET FINAL'
                            ? '最终净值'
                            : row.tag === 'ACTIVE'
                              ? '已启用'
                              : row.tag === 'BYPASSED'
                                ? '已旁路'
                                : '基准对照'}
                        </StatusBadge>
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#1D2129]">{fmtPct(row.annRet)}</td>
                      <td className="py-2.5 px-2 text-right text-[#4E5969]">{(row.annVol * 100).toFixed(1)}%</td>
                      <td className="py-2.5 px-2 text-right text-[#1664FF] font-semibold">{row.sharpe.toFixed(2)}</td>
                      <td
                        className={`py-2.5 px-2 text-right font-medium ${
                          idx === 0
                            ? 'text-[#A0AAB8]'
                            : row.deltaSharpe >= 0
                              ? 'text-[#009A29]'
                              : 'text-[#CB2634]'
                        }`}
                      >
                        {idx === 0 ? '—' : `${row.deltaSharpe >= 0 ? '+' : ''}${row.deltaSharpe.toFixed(2)}`}
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#CB2634]">{fmtPct(row.maxDd)}</td>
                      <td
                        className={`py-2.5 px-2 text-right font-medium ${
                          idx === 0
                            ? 'text-[#A0AAB8]'
                            : row.deltaMaxDd >= 0
                              ? 'text-[#009A29]'
                              : 'text-[#CB2634]'
                        }`}
                      >
                        {idx === 0 ? '—' : fmtPct(row.deltaMaxDd)}
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#4E5969]">{row.calmar.toFixed(2)}</td>
                      <td className="py-2.5 px-2 text-right text-[#4E5969]">{(row.avgTurnover * 100).toFixed(1)}%</td>
                      <td className="py-2.5 px-4 text-right text-amber-700">
                        {row.totalCostDragBps + row.delistDragBps > 0
                          ? `-${row.totalCostDragBps + row.delistDragBps} bps`
                          : '0 bps'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Primary Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7 enterprise-card">
              <div className="enterprise-card-header">
                <span className="text-[14px] font-semibold text-[#1D2129]">
                  真实净值曲线与水下回撤对比
                </span>
                <span className="text-[11px] text-[#86909C]">完整交易系统 vs 裸因子 vs SP500 PIT 实测基准</span>
              </div>
              <div className="p-3">
                <EChartBox option={equityDdOption} height={320} />
              </div>
            </div>

            <div className="xl:col-span-5 enterprise-card">
              <div className="enterprise-card-header">
                <span className="text-[14px] font-semibold text-[#1D2129]">
                  动态敞口、杠杆与账户风控缩放系数
                </span>
                <span className="text-[11px] text-[#009A29] font-medium">回撤保护 · 目标波控 · 宏观联动</span>
              </div>
              <div className="p-3">
                <EChartBox option={exposureOption} height={320} />
              </div>
            </div>
          </div>

          {/* Bottom Forensic Tabs */}
          <div className="enterprise-card overflow-hidden">
            <div className="enterprise-card-header flex-wrap gap-2">
              <div className="flex flex-wrap items-center gap-1 bg-[#F2F3F5] p-1 rounded-lg">
                {[
                  { id: 'risklog', label: `真实风控日志 (${report.riskLogs.length})` },
                  { id: 'roundtrips', label: `已平仓交易 MAE/MFE (${report.tradeStats?.closedLots ?? 0})` },
                  { id: 'delist', label: `退市清算账本 (${report.delistingLedger.length})` },
                  { id: 'montecarlo', label: '蒙特卡洛压测 & 滚动稳定性' },
                  { id: 'monthly', label: '月度收益热力矩阵' },
                  { id: 'audit', label: '端到端前缀审计证书' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setBottomTab(t.id as typeof bottomTab)}
                    className={`px-3 py-1 rounded-md text-[12px] font-medium transition-all ${
                      bottomTab === t.id
                        ? 'bg-white text-[#1664FF] shadow-xs'
                        : 'text-[#4E5969] hover:text-[#1D2129]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <StatusBadge tone={report.e2ePrefixAudit.status === 'VERIFIED' ? 'emerald' : 'crimson'}>
                <ShieldCheck className="w-3 h-3" /> 端到端交易前缀误差{' '}
                {report.e2ePrefixAudit.maxNavDiff.toExponential(1)}
              </StatusBadge>
            </div>

            {bottomTab === 'risklog' && (
              <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                {report.riskLogs.length === 0 ? (
                  <div className="p-8 text-center text-[12px] text-[#86909C]">
                    本次回测配置下未触发账户级风控介入事件（可能已关闭风控开关或波动/回撤未越过阈值）
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead className="sticky top-0 bg-[#F7F8FA] text-[11px] font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                      <tr>
                        <th className="py-2.5 px-4">触发日期 (t 收盘)</th>
                        <th className="py-2.5 px-3">风控规则</th>
                        <th className="py-2.5 px-3">级别</th>
                        <th className="py-2.5 px-3">当日冻结 AccountState 快照</th>
                        <th className="py-2.5 px-3 text-right">总杠杆变化</th>
                        <th className="py-2.5 px-4">T+1 执行动作说明</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF0F5]">
                      {report.riskLogs.map((ev, i) => (
                        <tr key={i} className="hover:bg-[#F7F9FC]">
                          <td className="py-2.5 px-4 font-mono tabular-nums text-[#1D2129]">{ev.date}</td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-[#1664FF]">{ev.rule}</td>
                          <td className="py-2.5 px-3">
                            <StatusBadge
                              tone={ev.severity === 'BRAKE' ? 'crimson' : ev.severity === 'WARN' ? 'amber' : 'cyan'}
                            >
                              {ev.severity === 'BRAKE' ? '熔断降仓' : ev.severity === 'WARN' ? '预警调节' : '约束裁剪'}
                            </StatusBadge>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11.5px] text-[#4E5969]">{ev.metricSnapshot}</td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-right text-[#4E5969]">
                            {ev.leverageBefore.toFixed(2)}x →{' '}
                            <span className="text-amber-700 font-semibold">{ev.leverageAfter.toFixed(2)}x</span>
                          </td>
                          <td className="py-2.5 px-4 text-[#4E5969]">{ev.actionSummary}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {bottomTab === 'delist' && (
              <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-[12px] text-amber-900 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    以下全部为本次实测回测持仓中真实触及 <code className="bg-white px-1 rounded">entity_epochs (active=FALSE &amp; epoch_end)</code> 并被强制清算的美股实体；困境退市折价：<strong>{config.delistingHaircutPct}%</strong>
                  </span>
                  <span className="font-mono font-semibold text-amber-800">
                    共触发 {report.summary.delistingEventsCount} 次 · 年化拖累 -{report.summary.delistingDragBps} bps
                  </span>
                </div>
                {report.delistingLedger.length === 0 ? (
                  <div className="p-8 text-center text-[12px] text-[#86909C]">
                    本次持仓路径未在退市末日持有即将退市实体
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-[12px] font-mono tabular-nums">
                    <thead className="sticky top-0 bg-[#F7F8FA] text-[11px] font-sans font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                      <tr>
                        <th className="py-2.5 px-4">entity_id</th>
                        <th className="py-2.5 px-2">公司名称</th>
                        <th className="py-2.5 px-2">末交易日</th>
                        <th className="py-2.5 px-2">退市日期</th>
                        <th className="py-2.5 px-2">持仓方向</th>
                        <th className="py-2.5 px-2 text-right">股数</th>
                        <th className="py-2.5 px-2 text-right">末日原价</th>
                        <th className="py-2.5 px-2 text-right">残值折价</th>
                        <th className="py-2.5 px-2 text-right">清算价</th>
                        <th className="py-2.5 px-4 text-right">净值影响</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF0F5]">
                      {report.delistingLedger.map((d, i) => (
                        <tr key={`${d.entityId}-${i}`} className="hover:bg-[#F7F9FC]">
                          <td className="py-2.5 px-4 font-semibold text-[#1664FF]">{d.entityId}</td>
                          <td className="py-2.5 px-2 font-sans text-[#1D2129] font-medium">{d.companyName}</td>
                          <td className="py-2.5 px-2 text-[#4E5969]">{d.epochEnd}</td>
                          <td className="py-2.5 px-2 text-[#86909C]">{d.delistedUtc.slice(0, 10)}</td>
                          <td className="py-2.5 px-2">
                            <StatusBadge tone={d.side === 'LONG' ? 'emerald' : 'crimson'}>
                              {d.side === 'LONG' ? '多头' : '空头'}
                            </StatusBadge>
                          </td>
                          <td className="py-2.5 px-2 text-right text-[#4E5969]">{d.shares.toLocaleString()}</td>
                          <td className="py-2.5 px-2 text-right text-[#4E5969]">${d.lastRawPrice.toFixed(2)}</td>
                          <td className="py-2.5 px-2 text-right text-amber-700">{d.haircutPct}%</td>
                          <td className="py-2.5 px-2 text-right text-[#1D2129] font-medium">${d.settlementPrice.toFixed(2)}</td>
                          <td
                            className={`py-2.5 px-4 text-right font-semibold ${
                              d.navImpactBps >= 0 ? 'text-[#009A29]' : 'text-[#CB2634]'
                            }`}
                          >
                            {d.navImpactBps >= 0 ? '+' : ''}
                            {d.navImpactBps.toFixed(1)} bps
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {bottomTab === 'roundtrips' && (
              <div className="space-y-3 p-4">
                {report.tradeStats && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5 font-mono tabular-nums">
                      <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                        <div className="font-sans text-[11px] text-[#86909C]">已平仓批次</div>
                        <div className="text-[16px] font-semibold text-[#1D2129] mt-0.5">
                          {report.tradeStats.closedLots.toLocaleString()}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                        <div className="font-sans text-[11px] text-[#86909C]">平仓批次胜率</div>
                        <div className="text-[16px] font-semibold text-[#1664FF] mt-0.5">
                          {report.tradeStats.winRate !== null
                            ? `${(report.tradeStats.winRate * 100).toFixed(1)}%`
                            : '—'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                        <div className="font-sans text-[11px] text-[#86909C]">盈亏比 PF</div>
                        <div className="text-[16px] font-semibold text-[#009A29] mt-0.5">
                          {report.tradeStats.profitFactor !== null
                            ? report.tradeStats.profitFactor.toFixed(2)
                            : '—'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                        <div className="font-sans text-[11px] text-[#86909C]">平均持有日数</div>
                        <div className="text-[16px] font-semibold text-[#1D2129] mt-0.5">
                          {report.tradeStats.avgHoldSessions.toFixed(1)}d
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                        <div className="font-sans text-[11px] text-[#86909C]">平均最大有利 MFE</div>
                        <div className="text-[16px] font-semibold text-[#009A29] mt-0.5">
                          {fmtPct(report.tradeStats.avgMfePct, 1)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                        <div className="font-sans text-[11px] text-[#86909C]">平均最大不利 MAE</div>
                        <div className="text-[16px] font-semibold text-[#CB2634] mt-0.5">
                          {fmtPct(report.tradeStats.avgMaePct, 1)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                        <div className="font-sans text-[11px] text-[#86909C]">日内冲突次</div>
                        <div className="text-[16px] font-semibold text-amber-700 mt-0.5">
                          {report.tradeStats.intrabarAmbiguities}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                        <div className="font-sans text-[11px] text-[#86909C]">熔断 / 重武装</div>
                        <div className="text-[16px] font-semibold text-[#1D2129] mt-0.5">
                          {report.tradeStats.circuitBreakerTriggers} / {report.tradeStats.circuitBreakerRearms}
                        </div>
                      </div>
                    </div>
                    <div className="px-3 py-2 rounded-md bg-[#FAFBFD] border border-[#E5E8EF] text-[11.5px] text-[#6B7785]">
                      口径披露：{report.tradeStats.disclosure}（未分摊日度融券成本累计 {report.tradeStats.unallocatedFinancingBps} bps）
                    </div>
                  </>
                )}

                <div className="overflow-x-auto max-h-[340px] overflow-y-auto border border-[#E5E8EF] rounded-lg">
                  <table className="w-full text-left border-collapse text-[12px] font-mono tabular-nums">
                    <thead className="sticky top-0 bg-[#F7F8FA] text-[11px] font-sans font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                      <tr>
                        <th className="py-2 px-3">entity_id</th>
                        <th className="py-2 px-2">方向</th>
                        <th className="py-2 px-2">入场 → 离场</th>
                        <th className="py-2 px-2 text-right">持有日</th>
                        <th className="py-2 px-2 text-right">净收益率</th>
                        <th className="py-2 px-2 text-right">净盈亏 ($)</th>
                        <th className="py-2 px-2 text-right">MFE</th>
                        <th className="py-2 px-2 text-right">MAE</th>
                        <th className="py-2 px-3">退出原因</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF0F5]">
                      {(report.roundTripLedger ?? []).map((rt, idx) => (
                        <tr key={`${rt.entityId}-${rt.exitDate}-${idx}`} className="hover:bg-[#F7F9FC]">
                          <td className="py-2 px-3 font-semibold text-[#1664FF]">{rt.entityId}</td>
                          <td className="py-2 px-2">
                            <StatusBadge tone={rt.side === 'LONG' ? 'emerald' : 'crimson'}>
                              {rt.side === 'LONG' ? '多头' : '空头'}
                            </StatusBadge>
                          </td>
                          <td className="py-2 px-2 text-[#4E5969] whitespace-nowrap">
                            {rt.entryDate} → {rt.exitDate}
                          </td>
                          <td className="py-2 px-2 text-right text-[#4E5969]">{rt.holdingSessions}d</td>
                          <td
                            className={`py-2 px-2 text-right font-semibold ${
                              rt.netReturnPct >= 0 ? 'text-[#009A29]' : 'text-[#CB2634]'
                            }`}
                          >
                            {fmtPct(rt.netReturnPct)}
                          </td>
                          <td
                            className={`py-2 px-2 text-right ${
                              rt.netPnlUsd >= 0 ? 'text-[#009A29]' : 'text-[#CB2634]'
                            }`}
                          >
                            {rt.netPnlUsd >= 0 ? '+' : ''}${rt.netPnlUsd.toLocaleString()}
                          </td>
                          <td className="py-2 px-2 text-right text-[#009A29]">{fmtPct(rt.mfePct, 1)}</td>
                          <td className="py-2 px-2 text-right text-[#CB2634]">{fmtPct(rt.maePct, 1)}</td>
                          <td className="py-2 px-3">
                            <StatusBadge
                              tone={
                                rt.exitReason.includes('stop') || rt.exitReason.includes('delisting') || rt.exitReason.includes('circuit')
                                  ? 'amber'
                                  : rt.exitReason.includes('take_profit')
                                    ? 'emerald'
                                    : 'neutral'
                              }
                            >
                              {rt.exitReason}
                            </StatusBadge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {bottomTab === 'montecarlo' && (
              <div className="p-4 space-y-4">
                {report.monteCarlo && report.monteCarlo.status === 'OK' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-semibold text-[#1D2129]">
                          Moving-Block Bootstrap 压力测试 ({report.monteCarlo.simulations} 条路径 · {report.monteCarlo.blockSize} 日区块)
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums">
                        <div className="p-3 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                          <div className="font-sans text-[11px] text-[#86909C]">全周期亏损概率 P(CAGR&lt;0)</div>
                          <div className="text-[18px] font-semibold text-amber-700 mt-0.5">
                            {(report.monteCarlo.probLoss * 100).toFixed(1)}%
                          </div>
                        </div>
                        <div className="p-3 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                          <div className="font-sans text-[11px] text-[#86909C]">深度回撤概率 P(MDD≤-20%)</div>
                          <div className="text-[18px] font-semibold text-[#CB2634] mt-0.5">
                            {(report.monteCarlo.probDdExceed20 * 100).toFixed(1)}%
                          </div>
                        </div>
                      </div>
                      <div className="border border-[#E5E8EF] rounded-lg overflow-hidden">
                        <table className="w-full text-right border-collapse text-[12px] font-mono tabular-nums">
                          <thead className="bg-[#F7F8FA] text-[11px] font-sans font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                            <tr>
                              <th className="py-2 px-3 text-left">压力指标</th>
                              <th className="py-2 px-2">P05 (极差)</th>
                              <th className="py-2 px-2">P25</th>
                              <th className="py-2 px-2 text-[#1664FF]">P50 (中位)</th>
                              <th className="py-2 px-2">P75</th>
                              <th className="py-2 px-3">P95</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EEF0F5]">
                            <tr>
                              <td className="py-2 px-3 text-left font-sans font-medium text-[#1D2129]">年化收益</td>
                              <td className="py-2 px-2 text-[#CB2634]">{fmtPct(report.monteCarlo.cagr.p05, 1)}</td>
                              <td className="py-2 px-2">{fmtPct(report.monteCarlo.cagr.p25, 1)}</td>
                              <td className="py-2 px-2 font-semibold text-[#1664FF]">{fmtPct(report.monteCarlo.cagr.p50, 1)}</td>
                              <td className="py-2 px-2">{fmtPct(report.monteCarlo.cagr.p75, 1)}</td>
                              <td className="py-2 px-3 text-[#009A29]">{fmtPct(report.monteCarlo.cagr.p95, 1)}</td>
                            </tr>
                            <tr>
                              <td className="py-2 px-3 text-left font-sans font-medium text-[#1D2129]">夏普比率</td>
                              <td className="py-2 px-2 text-[#CB2634]">{report.monteCarlo.sharpe.p05.toFixed(2)}</td>
                              <td className="py-2 px-2">{report.monteCarlo.sharpe.p25.toFixed(2)}</td>
                              <td className="py-2 px-2 font-semibold text-[#1664FF]">{report.monteCarlo.sharpe.p50.toFixed(2)}</td>
                              <td className="py-2 px-2">{report.monteCarlo.sharpe.p75.toFixed(2)}</td>
                              <td className="py-2 px-3 text-[#009A29]">{report.monteCarlo.sharpe.p95.toFixed(2)}</td>
                            </tr>
                            <tr>
                              <td className="py-2 px-3 text-left font-sans font-medium text-[#1D2129]">最大回撤</td>
                              <td className="py-2 px-2 text-[#CB2634]">{fmtPct(report.monteCarlo.maxDd.p05, 1)}</td>
                              <td className="py-2 px-2">{fmtPct(report.monteCarlo.maxDd.p25, 1)}</td>
                              <td className="py-2 px-2 font-semibold text-amber-700">{fmtPct(report.monteCarlo.maxDd.p50, 1)}</td>
                              <td className="py-2 px-2">{fmtPct(report.monteCarlo.maxDd.p75, 1)}</td>
                              <td className="py-2 px-3 text-[#009A29]">{fmtPct(report.monteCarlo.maxDd.p95, 1)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="lg:col-span-7 border border-[#E5E8EF] rounded-lg p-3 bg-white">
                      <div className="text-[12.5px] font-semibold text-[#1D2129] mb-2">
                        滚动 12M / 24M 夏普比率与 12M 年化收益稳定性
                      </div>
                      <EChartBox option={rollingStabilityOption} height={240} />
                    </div>
                  </div>
                )}
              </div>
            )}

            {bottomTab === 'monthly' && (
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse text-[12px] font-mono tabular-nums">
                  <thead className="bg-[#F7F8FA] text-[11px] font-sans font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                    <tr>
                      <th className="py-2.5 px-4 text-left">年份</th>
                      {MONTHS.map((m) => (
                        <th key={m} className="py-2.5 px-2">
                          {m}
                        </th>
                      ))}
                      <th className="py-2.5 px-4 text-[#1664FF]">年度合计</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF0F5]">
                    {report.monthlyReturns.map((row) => (
                      <tr key={row.year} className="hover:bg-[#FAFBFD]">
                        <td className="py-2 px-4 text-left font-semibold text-[#1D2129]">{row.year}</td>
                        {row.months.map((val, idx) => {
                          if (val === null) {
                            return (
                              <td key={idx} className="py-2 px-2 text-[#CBD5E1]">
                                —
                              </td>
                            );
                          }
                          const bg =
                            val > 0.03
                              ? 'bg-emerald-100 text-emerald-800 font-medium'
                              : val > 0
                                ? 'bg-emerald-50/70 text-emerald-700'
                                : val < -0.03
                                  ? 'bg-rose-100 text-rose-800 font-medium'
                                  : 'bg-rose-50/70 text-rose-700';
                          return (
                            <td key={idx} className={`py-2 px-1.5 ${bg}`}>
                              {(val * 100).toFixed(1)}%
                            </td>
                          );
                        })}
                        <td
                          className={`py-2 px-4 font-semibold ${
                            row.ytd >= 0 ? 'text-[#009A29]' : 'text-[#CB2634]'
                          }`}
                        >
                          {fmtPct(row.ytd, 1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {bottomTab === 'audit' && (
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-emerald-50/60 border border-emerald-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-emerald-800 font-semibold text-[13px]">
                      端到端交易系统前缀不变性实测证书
                    </span>
                    <StatusBadge tone={report.e2ePrefixAudit.status === 'VERIFIED' ? 'emerald' : 'crimson'}>
                      {report.e2ePrefixAudit.status}
                    </StatusBadge>
                  </div>
                  <p className="text-[#4E5969] text-[12px] leading-relaxed">
                    引擎在 {report.e2ePrefixAudit.cutsTested} 个真实历史切点硬截断交易面板后重跑完整有状态交易系统，逐日比对净值序列、持仓权重向量、成交笔数与风控触发日志。
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums">
                  <div className="p-3 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                    <div className="font-sans text-[11px] text-[#86909C]">最大逐日净值偏差</div>
                    <div className="text-[18px] text-[#009A29] font-semibold mt-1">
                      {report.e2ePrefixAudit.maxNavDiff.toExponential(1)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                    <div className="font-sans text-[11px] text-[#86909C]">最大持仓权重偏差</div>
                    <div className="text-[18px] text-[#009A29] font-semibold mt-1">
                      {report.e2ePrefixAudit.maxHoldingWeightDiff.toExponential(1)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                    <div className="font-sans text-[11px] text-[#86909C]">成交单差异笔数</div>
                    <div className="text-[18px] text-[#009A29] font-semibold mt-1">
                      {report.e2ePrefixAudit.tradeFillMismatch}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF]">
                    <div className="font-sans text-[11px] text-[#86909C]">风控事件差异笔数</div>
                    <div className="text-[18px] text-[#009A29] font-semibold mt-1">
                      {report.e2ePrefixAudit.riskEventMismatch}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
