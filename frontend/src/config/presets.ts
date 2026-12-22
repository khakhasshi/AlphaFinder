import type { DslRole, TradingSystemConfig } from '../contracts/api';

/**
 * Pure static DSL formula templates & default parameter presets.
 * Zero mock data, zero simulated metrics, zero synthetic curves.
 */

export interface DslPreset {
  id: string;
  name: string;
  role: DslRole;
  badge: string;
  isLeakDemo?: boolean;
  description: string;
  code: string;
}

export const DSL_PRESETS: DslPreset[] = [
  {
    id: 'mom_vol_neutral',
    name: '波动率调整行业中性动量 (1M-1W)',
    role: 'entry_alpha',
    badge: 'CERTIFIED',
    description: '剔除近 5 日短期反转的 20 日波动率调整动量，在 PIT 池内按 SIC 行业中性化并标准化',
    code: `# 1M-1W Volatility-Adjusted Industry-Neutral Momentum
ret1 = log(tr_c / ts_delay(tr_c, 1));
mom  = ts_sum(ret1, 20) - ts_sum(ret1, 5);
vol  = ts_std(ret1, 20);
raw_sig = group_neutralize(cs_rank(mom / (vol + 1e-8)), sic_code);
cs_zscore(raw_sig)`,
  },
  {
    id: 'si_rev_liq',
    name: '空头拥挤反转 + 流动性复合因子 (2018+)',
    role: 'entry_alpha',
    badge: '2017+ BOUNDARY',
    description: '结合短期反转、FINRA 双周空头持仓变化与 20 日美元成交额（自动检测 2017-12-29 边界）',
    code: `# Short-Interest Contrarian + 5D Reversal + Liquidity
ret5   = tr_c / ts_delay(tr_c, 5) - 1;
si_chg = short_interest / (ts_delay(short_interest, 20) + 1) - 1;
adv20  = ts_mean(dollar_vol, 20);
score  = -0.55 * cs_rank(ret5) - 0.30 * cs_rank(si_chg) + 0.15 * cs_rank(log(adv20 + 1));
group_zscore(score, sic_code)`,
  },
  {
    id: 'quality_value_legacy',
    name: 'PIT 季报质量价值复合 (..2020-04)',
    role: 'entry_alpha',
    badge: 'LEGACY 2020-04',
    description: '全部采用 PRE_OPEN_T 的 ASOF 季报字段（自动触发 2020-04-04 边界提示，最早 T 开盘执行）',
    code: `# As-Reported PIT Quality-Value (PRE_OPEN_T Clock)
ep    = netIncome / (marketCapitalization + 1e-6);
fcf_y = freeCashFlow / (enterpriseValue + 1e-6);
combo = 0.4 * cs_rank(ep) + 0.35 * cs_rank(fcf_y) + 0.25 * cs_rank(roe_quarterly_calc);
group_zscore(combo, sic_code)`,
  },
  {
    id: 'exit_liq_break',
    name: '流动性枯竭 & 趋势破位离场信号',
    role: 'exit_signal',
    badge: 'EXIT ROLE',
    description: '用于交易系统 Module B 的外部离场门控：成交额骤降或 60 日相对强度跌破阈值',
    code: `# Exit Signal (External Market Exit Gate)
adv_ratio = ts_mean(dollar_vol, 5) / (ts_mean(dollar_vol, 60) + 1);
rel_pos   = ts_rank(tr_c, 60);
(adv_ratio < 0.30) || (rel_pos < 0.05)`,
  },
  {
    id: 'sizing_inv_vol',
    name: '20D 实现波动率仓位定标特征',
    role: 'sizing_feature',
    badge: 'SIZING ROLE',
    description: '供 Module C 资金管理引擎消费的个股年化实现波动率（完全锚定无关）',
    code: `# Sizing Feature: 20D Annualized Realized Volatility
ret1 = log(tr_c / ts_delay(tr_c, 1));
ts_std(ret1, 20) * 15.8745`,
  },
  {
    id: 'regime_macro_vol',
    name: '美债期限利差 Regime 特征 (10Y-3M)',
    role: 'regime_feature',
    badge: 'REGIME ROLE',
    description: '供 Module D 账户风控层消费的宏观美债收益率斜率特征',
    code: `# Regime Feature: Yield Curve Slope (10Y - 3M)
yield_10_year - yield_3_month`,
  },
  {
    id: 'v2_ols_vol_residual',
    name: 'V2 量价中心化 OLS 残差 + 稳健反转',
    role: 'entry_alpha',
    badge: 'V2 OPERATORS',
    description: '使用 ts_residual / ts_corr_v2 / ts_robust_zscore / cs_residual / winsor_mad 等 V2 高级算子',
    code: `# V2 Operators: Centered Rolling OLS Residual + Robust Z-Score + CS Neutralize
r     = returns(tr_c, 1);
vol_r = dollar_vol / (ts_mean(dollar_vol, 20) + 1e-6);
res_v = rank(ts_residual(r, vol_r, 20));
rev_z = -rank(ts_robust_zscore(returns(tr_c, 20), 20));
combo = cs_residual(0.5 * res_v + 0.5 * rev_z, rank(log(dollar_vol + 1)));
winsor_mad(zscore(combo), 3.0)`,
  },
  {
    id: 'v2_cond_drawdown_streak',
    name: 'V2 条件均值 + 回撤连胜 + 量能分组',
    role: 'entry_alpha',
    badge: 'V2 OPERATORS',
    description: '使用 ts_mean_if / ts_drawdown / ts_streak / ts_ewm 与布尔离散分组 group_rank',
    code: `# V2 Conditional Mean, Drawdown, Streak & Discrete-Key Group Rank
r      = returns(tr_c, 1);
up_day = gt(r, 0);
vol_hi = gt(dollar_vol / (ts_mean(dollar_vol, 20) + 1e-6), 1.0);
sig    = rank(ts_mean_if(r, up_day, 20)) + rank(ts_drawdown(tr_c, 20)) - 0.5 * rank(ts_streak(up_day, 10));
group_zscore(sig, vol_hi)`,
  },
  // Anti-Leakage Gate Interception Demos
  {
    id: 'leak_lookahead',
    name: '❌ 泄漏拦截演示 1：负滞后未来函数',
    role: 'entry_alpha',
    badge: 'GATE 2 BLOCK',
    isLeakDemo: true,
    description: '测试编译器 Gate 2 是否在编译期立即拦截 ts_delay(tr_c, -1)',
    code: `# Attempt to peek 1 day into the future
future_ret = ts_delay(tr_c, -1) / tr_c - 1;
cs_rank(future_ret)`,
  },
  {
    id: 'leak_anchor',
    name: '❌ 泄漏拦截演示 2：复权锚定泄漏 (arXiv:2611.07751)',
    role: 'entry_alpha',
    badge: 'GATE 3 BLOCK',
    isLeakDemo: true,
    description: 'tr_c - ts_mean(tr_c, 20) 未消去未来拆股/分红锚定，进入 cs_rank 即泄漏',
    code: `# Subtle Adjustment-Anchor Leakage:
# tr_c carries future splits & dividends; difference does NOT cancel tr_factor!
diff_price = tr_c - ts_mean(tr_c, 20);
cs_rank(diff_price)`,
  },
  {
    id: 'leak_static_table',
    name: '❌ 泄漏拦截演示 3：静态快照表防火墙',
    role: 'entry_alpha',
    badge: 'GATE 1 BLOCK',
    isLeakDemo: true,
    description: '尝试引用物理隔离表 ticker_snapshot_latest / float_shares_snapshot 字段',
    code: `# Attempt to access isolated current-snapshot fields
cs_rank(free_float_percent) - cs_rank(market_cap)`,
  },
  {
    id: 'leak_category_math',
    name: '❌ 泄漏拦截演示 4：Category 类别误作数值',
    role: 'entry_alpha',
    badge: 'GATE 4 BLOCK',
    isLeakDemo: true,
    description: '防止将 sic_code 行业代码直接当连续数值参与算术运算',
    code: `# Category isolation test
cs_rank(tr_c / ts_delay(tr_c, 5) + sic_code)`,
  },
  {
    id: 'leak_degenerate',
    name: '❌ 退化拦截演示 5：恒常数退化自相关 (x - x / corr(x,x))',
    role: 'entry_alpha',
    badge: 'DEGENERATE BLOCK',
    isLeakDemo: true,
    description: '拦截数学退化恒常数子式，防止经 cs_rank 放大浮点噪声',
    code: `# Degenerate self-correlation guard
cs_rank(ts_corr_v2(returns(tr_c, 1), returns(tr_c, 1), 20))`,
  },
];

export const DEFAULT_TRADING_CONFIG: TradingSystemConfig = {
  direction: 'LONG_SHORT',
  rebalanceFreq: 'WEEKLY',
  topKLong: 60,
  topKShort: 60,
  dropoutBufferPct: 20,
  enableExitDsl: true,
  hardStopLossPct: -0.10,
  fixedTakeProfitPct: null,
  trailingStopPct: -0.12,
  atrStopMultiple: null,
  atrTakeProfitMultiple: null,
  atrTrailingMultiple: null,
  breakEvenActivationPct: null,
  timeStopSessions: null,
  intrabarConflictPolicy: 'conservative',
  minHoldDays: 5,
  enableSizingModule: true,
  sizingMethod: 'INVERSE_VOL_20D',
  maxSingleWeightPct: 3.0,
  riskPerPositionPct: 1.0,
  enableRiskModule: true,
  enableDrawdownThrottle: true,
  ddThrottleStartPct: -0.08,
  ddThrottleScale: 0.50,
  portfolioStopDrawdownPct: null,
  portfolioDailyLossPct: null,
  riskCooldownSessions: 10,
  enableVolTarget: true,
  targetAnnVolPct: 11.0,
  enableMacroRegimeOverlay: true,
  maxSectorWeightPct: 20.0,
  maxAdvParticipationPct: 2.0,
  maxDailyTurnoverPct: 30.0,
  cashBufferPct: 0.0,
  accountRiskDsl:
    'if(acct_dd < -0.08, 0.50, 1.0) * clip(0.11 / (acct_vol_20d + 0.0001), 0.35, 1.15) * if(regime_yield_spread < -0.50, 0.85, 1.0)',
  execPriceMode: 'NEXT_OPEN',
  feeProfile: 'BPS_LINEAR',
  commissionBps: 1.0,
  fixedSlippageBps: 3.0,
  impactCoeffK: 0.18,
  borrowCostBpsAnn: 65,
  useYield3mForCash: true,
  delistingHaircutPct: -15,
};
