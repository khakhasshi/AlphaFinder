"""End-to-end verification tests against the configured read-only US_Equity DuckDB database."""

from __future__ import annotations

import pytest

from alphafinder.audit.causality import run_dual_causality_audit
from alphafinder.data.catalog import get_live_catalog_snapshot
from alphafinder.data.loader import UniverseSpec, load_pit_panel
from alphafinder.dsl.compiler import (
    compile_account_risk_dsl,
    compile_market_dsl,
    eval_account_risk_dsl,
)
from alphafinder.research.evaluator import evaluate_factor
from alphafinder.trading.engine import run_trading_backtest
from alphafinder.api.schemas import TradingSystemConfigRequest


def test_live_readonly_catalog_and_static_firewall():
    snap = get_live_catalog_snapshot()
    wm = snap["watermark"]
    assert wm["accessMode"] == "READ_ONLY"
    if wm["qaStatus"] == "SYNTHETIC":
        assert wm["entityEpochs"] == 200
        assert wm["dailyCleanRows"] == 200 * wm["tradingDays"]
    else:
        assert wm["dailyCleanRows"] > 20_000_000
        assert wm["entityEpochs"] >= 9_000
    assert wm["delistedWithUtcPct"] > 95.0

    tables_by_name = {t["name"]: t for t in snap["tables"]}
    assert "daily_pit_clean_panel" in tables_by_name
    assert tables_by_name["ticker_snapshot_latest"]["allowedInBacktest"] is False
    assert tables_by_name["float_shares_snapshot"]["allowedInBacktest"] is False


def test_dsl_compiler_four_anti_leakage_gates():
    # Valid certified factor
    valid = compile_market_dsl(
        """
        ret1 = log(tr_c / ts_delay(tr_c, 1));
        mom  = ts_sum(ret1, 20) - ts_sum(ret1, 5);
        vol  = ts_std(ret1, 20);
        raw_sig = group_neutralize(cs_rank(mom / (vol + 1e-8)), sic_code);
        cs_zscore(raw_sig)
        """
    )
    assert valid.ok is True
    assert valid.output_sort == "AnchorInvariant"
    assert valid.effective_clock == "CLOSE_T"
    assert valid.warmup_days == 20
    assert all(v == "PASS" for v in valid.gate_summary.values())

    # Gate 1: Static snapshot firewall
    g1 = compile_market_dsl("cs_rank(free_float_percent) - cs_rank(market_cap)")
    assert g1.ok is False
    assert g1.gate_summary["whitelist"] == "FAIL"
    assert any(d.code == "STATIC_SNAPSHOT_FORBIDDEN" for d in g1.diagnostics)

    # Gate 2: Explicit look-ahead negative delay
    g2 = compile_market_dsl("cs_rank(ts_delay(tr_c, -1) / tr_c - 1)")
    assert g2.ok is False
    assert g2.gate_summary["causality"] == "FAIL"
    assert any(d.code == "CAUSALITY_VIOLATION" for d in g2.diagnostics)

    # Gate 3: Adjustment-anchor leakage (arXiv:2611.07751)
    g3 = compile_market_dsl("cs_rank(tr_c - ts_mean(tr_c, 20))")
    assert g3.ok is False
    assert g3.gate_summary["anchorInvariance"] == "FAIL"
    assert any(d.code == "ANCHOR_LEAKAGE_ERROR" for d in g3.diagnostics)

    # Gate 4: Category arithmetic violation
    g4 = compile_market_dsl("cs_rank(tr_c / ts_delay(tr_c, 5) + sic_code)")
    assert g4.ok is False
    assert g4.gate_summary["typeAndClock"] == "FAIL"
    assert any(d.code == "CATEGORY_ARITHMETIC" for d in g4.diagnostics)

    # Account Risk DSL zero-eval check
    ar_ok = compile_account_risk_dsl("if(acct_dd < -0.08, 0.5, 1.0) * clip(0.12 / (acct_vol_20d + 1e-4), 0.3, 1.1)")
    assert ar_ok.ok is True
    val_normal = eval_account_risk_dsl(ar_ok, {"acct_dd": -0.02, "acct_vol_20d": 0.12})
    val_dd = eval_account_risk_dsl(ar_ok, {"acct_dd": -0.10, "acct_vol_20d": 0.12})
    assert abs(val_normal - 1.0) < 1e-2
    assert abs(val_dd - 0.5) < 1e-2

    ar_leak = compile_account_risk_dsl("if(future_return > 0, 1.5, 0.2)")
    assert ar_leak.ok is False


def test_real_dual_causality_audit_detects_anchor_leak_and_verifies_safe_factor():
    universe = UniverseSpec(
        indices=("SP500",),
        date_start="2020-01-02",
        date_end="2025-12-31",
        min_raw_price=5.0,
        min_adv20_usd=5_000_000.0,
    )
    safe_src = """
    ret1 = log(tr_c / ts_delay(tr_c, 1));
    mom  = ts_sum(ret1, 20) - ts_sum(ret1, 5);
    vol  = ts_std(ret1, 20);
    cs_zscore(group_neutralize(cs_rank(mom / (vol + 1e-8)), sic_code))
    """
    c_safe = compile_market_dsl(safe_src, universe.date_start, universe.date_end)
    assert c_safe.ok

    panel, meta = load_pit_panel(
        universe,
        requested_fields={f.name for f in c_safe.fields_used},
        warmup_days=c_safe.warmup_days,
        include_execution_cols=True,
    )
    if get_live_catalog_snapshot()["watermark"]["qaStatus"] == "SYNTHETIC":
        assert panel.height == 200 * panel["date"].n_unique() and panel.height > 300_000
    else:
        assert panel.height > 400_000

    # 1. Safe factor MUST pass both Prefix-Invariance AND Re-Anchoring with ~0 diff!
    audit_safe = run_dual_causality_audit(panel, c_safe, universe.date_start, universe.date_end, "2026-11-25")
    assert audit_safe["prefixInvariance"]["status"] == "VERIFIED"
    assert audit_safe["reAnchoring"]["status"] == "VERIFIED"
    for c in audit_safe["prefixInvariance"]["cuts"]:
        assert c["maxAbsDiff"] == 0.0
        assert c["nanMismatchCount"] == 0
    assert audit_safe["reAnchoring"]["checks"][0]["maxAbsDiffBeforeCut"] == 0.0
    assert audit_safe["reAnchoring"]["checks"][1]["maxAbsDiffBeforeCut"] < 1e-4

    # 2. Intentionally bypass Gate 3 on an anchor-leaking formula to prove the black-box Re-Anchoring Audit catches it!
    c_leaky = compile_market_dsl(
        "cs_rank(tr_c - ts_mean(tr_c, 20))",
        universe.date_start,
        universe.date_end,
        allow_anchor_sensitive_for_audit=True,
    )
    audit_leaky = run_dual_causality_audit(panel, c_leaky, universe.date_start, universe.date_end, "2026-11-25")
    assert audit_leaky["reAnchoring"]["status"] == "FAILED"
    assert audit_leaky["reAnchoring"]["checks"][0]["maxAbsDiffBeforeCut"] > 0.1


def test_real_factor_research_and_modular_trading_backtest_ls_and_lo():
    universe = UniverseSpec(
        indices=("SP500",),
        date_start="2020-01-02",
        date_end="2025-12-31",
        min_raw_price=5.0,
        min_adv20_usd=5_000_000.0,
    )
    entry_src = """
    ret1 = log(tr_c / ts_delay(tr_c, 1));
    mom  = ts_sum(ret1, 20) - ts_sum(ret1, 5);
    vol  = ts_std(ret1, 20);
    cs_zscore(group_neutralize(cs_rank(mom / (vol + 1e-8)), sic_code))
    """
    exit_src = "(ts_mean(dollar_vol, 5) / (ts_mean(dollar_vol, 60) + 1) < 0.25) || (ts_rank(tr_c, 60) < 0.05)"
    sizing_src = "ts_std(log(tr_c / ts_delay(tr_c, 1)), 20) * 15.8745"
    regime_src = "yield_10_year - yield_3_month"

    c_entry = compile_market_dsl(entry_src, universe.date_start, universe.date_end)
    c_exit = compile_market_dsl(exit_src, universe.date_start, universe.date_end)
    c_sizing = compile_market_dsl(sizing_src, universe.date_start, universe.date_end)
    c_regime = compile_market_dsl(regime_src, universe.date_start, universe.date_end)
    assert all(c.ok for c in (c_entry, c_exit, c_sizing, c_regime))

    fields = set()
    for c in (c_entry, c_exit, c_sizing, c_regime):
        fields.update(f.name for f in c.fields_used)

    panel, _ = load_pit_panel(universe, requested_fields=fields, warmup_days=255, include_execution_cols=True)

    # Real Single-Factor Research
    res = evaluate_factor(panel, c_entry, "MomVolNeutral", universe, trials_count=10)
    assert len(res["icSeries"]) > 50
    assert len(res["quantiles"]) == 10
    assert len(res["alphaDecay"]) == 7
    assert len(res["splitMetrics"]) == 3
    assert 0.0 <= res["headline"]["deflatedSharpeRatio"] <= 1.0

    # Real Modular Trading Backtest — LONG_SHORT
    cfg_ls = TradingSystemConfigRequest(direction="LONG_SHORT").model_dump()
    bt_ls = run_trading_backtest(panel, c_entry, c_exit, c_sizing, c_regime, cfg_ls, universe)
    assert len(bt_ls["ablation"]) == 4
    assert len(bt_ls["timeSeries"]) > 100
    assert bt_ls["e2ePrefixAudit"]["status"] == "VERIFIED"
    assert bt_ls["e2ePrefixAudit"]["maxNavDiff"] == 0.0
    assert bt_ls["e2ePrefixAudit"]["maxHoldingWeightDiff"] == 0.0

    # Real Modular Trading Backtest — LONG_ONLY
    cfg_lo = TradingSystemConfigRequest(direction="LONG_ONLY", topKShort=0, borrowCostBpsAnn=0.0).model_dump()
    bt_lo = run_trading_backtest(panel, c_entry, c_exit, c_sizing, c_regime, cfg_lo, universe)
    assert bt_lo["direction"] == "LONG_ONLY"
    assert bt_lo["summary"]["avgNetExposure"] > 0.3
    assert bt_lo["e2ePrefixAudit"]["status"] == "VERIFIED"


def test_absorbed_v2_operators_degenerate_guard_and_step_event_features():
    # 1. Degenerate expression rejection
    d1 = compile_market_dsl("cs_rank(tr_c - tr_c)")
    assert d1.ok is False and any(x.code == "DEGENERATE_EXPRESSION" for x in d1.diagnostics)
    d2 = compile_market_dsl("cs_rank(ts_corr_v2(returns(tr_c, 1), returns(tr_c, 1), 20))")
    assert d2.ok is False and any(x.code == "DEGENERATE_EXPRESSION" for x in d2.diagnostics)

    # 2. Direction-invariant hash parity
    h_pos = compile_market_dsl("cs_rank(returns(tr_c, 20))")
    h_neg = compile_market_dsl("-cs_rank(returns(tr_c, 20))")
    assert h_pos.ok and h_neg.ok
    assert h_pos.direction_invariant_hash == h_neg.direction_invariant_hash

    # 3. Full V2 + Qlib operator execution on real US_Equity panel
    universe = UniverseSpec(
        indices=("SP500",),
        date_start="2022-01-03",
        date_end="2025-12-31",
        min_raw_price=5.0,
        min_adv20_usd=5_000_000.0,
    )
    v2_expr = """
    r = returns(tr_c, 1);
    vol_r = dollar_vol / (ts_mean(dollar_vol, 20) + 1e-6);
    up_cond = gt(r, 0);
    s1 = rank(ts_mean_if(r, up_cond, 20));
    s2 = rank(ts_drawdown(tr_c, 20) * (ts_bars_since(up_cond, 20) + 1));
    s3 = -rank(ts_robust_zscore(returns(tr_c, 20), 20));
    s4 = rank(ts_corr_v2(r, vol_r, 20));
    s5 = rank(ts_beta(r, vol_r, 20));
    s6 = rank(ts_residual(r, vol_r, 20));
    s7 = cs_residual(rank(ts_ewm(r, 20)), rank(log(dollar_vol + 1)));
    s8 = group_rank(ts_streak(up_cond, 10) + ts_rsquare(r, 15) + ts_quantile(r, 20, 0.75), gt(vol_r, 1));
    winsor_mad(zscore(s1 + s2 + s3 + s4 + s5 + s6 + s7 + s8), 3.0)
    """
    c_v2 = compile_market_dsl(v2_expr, universe.date_start, universe.date_end)
    assert c_v2.ok, [d.to_api_dict() for d in c_v2.diagnostics]

    panel, _ = load_pit_panel(
        universe,
        requested_fields={f.name for f in c_v2.fields_used},
        warmup_days=max(60, c_v2.warmup_days),
        include_execution_cols=True,
    )

    # Verify V2 expression passes REAL Prefix + Re-Anchoring Dual Audit!
    audit = run_dual_causality_audit(panel, c_v2, universe.date_start, universe.date_end, "2026-11-25")
    assert audit["prefixInvariance"]["status"] == "VERIFIED"
    assert audit["reAnchoring"]["status"] == "VERIFIED"

    # 4. Verify ATR Exits + Break-Even + Time-Stop + Stateful Circuit Breaker + IBKR_PRO_FIXED + ROBUST_RISK_BUDGET + MAE/MFE + Monte Carlo!
    cfg_adv = TradingSystemConfigRequest(
        direction="LONG_ONLY",
        topKLong=30,
        topKShort=0,
        rebalanceFreq="WEEKLY",
        sizingMethod="ROBUST_RISK_BUDGET",
        feeProfile="IBKR_PRO_FIXED",
        cashBufferPct=5.0,
        fixedTakeProfitPct=0.25,
        atrStopMultiple=2.5,
        atrTrailingMultiple=3.0,
        breakEvenActivationPct=0.08,
        timeStopSessions=40,
        portfolioStopDrawdownPct=0.12,
        portfolioDailyLossPct=0.04,
        riskCooldownSessions=10,
        borrowCostBpsAnn=0.0,
    ).model_dump()
    bt_adv = run_trading_backtest(panel, c_v2, None, None, None, cfg_adv, universe)
    assert bt_adv["e2ePrefixAudit"]["status"] == "VERIFIED"
    assert bt_adv["tradeStats"]["closedLots"] > 0
    assert len(bt_adv["roundTripLedger"]) > 0
    assert bt_adv["monteCarlo"]["status"] == "OK"
    assert bt_adv["monteCarlo"]["simulations"] == 1000
    assert len(bt_adv["rollingStability"]) > 10

    # Also test ATR_RISK sizing
    cfg_atr = TradingSystemConfigRequest(
        direction="LONG_SHORT",
        topKLong=30,
        topKShort=30,
        sizingMethod="ATR_RISK",
        riskPerPositionPct=1.0,
        atrStopMultiple=2.0,
        feeProfile="IBKR_PRO_FIXED",
    ).model_dump()
    bt_atr = run_trading_backtest(panel, c_v2, None, None, None, cfg_atr, universe)
    assert bt_atr["e2ePrefixAudit"]["status"] == "VERIFIED"
    assert bt_atr["tradeStats"]["closedLots"] > 0
