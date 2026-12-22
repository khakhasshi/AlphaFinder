"""Real-data verification tests for AlphaResearcher Multi-Pod Factor Mining Engine."""

from __future__ import annotations

from alphafinder_research.combiner import run_multi_sleeve_internal_crossing
from alphafinder_research.gates import (
    evaluate_candidate_funnel,
    run_stage0_static_and_domain_gate,
)
from alphafinder_research.specs import WORKER_SPEC_MAP


def test_gate5_domain_isolation_and_fake_ablation_block():
    w5 = WORKER_SPEC_MAP["W5_SHORT_FLOW"]
    w6 = WORKER_SPEC_MAP["W6_FUNDAMENTAL"]

    # W5 rejects factor that doesn't reference short_interest or days_to_cover
    r_miss = run_stage0_static_and_domain_gate(
        "winsor_mad(group_zscore(returns(tr_c, 20), sic_code), 3.0)",
        w5,
        lambda _: False,
    )
    assert r_miss.ok is False
    assert r_miss.reject_code == "GATE5_MISSING_DOMAIN_FIELD"

    # W6 rejects high-frequency price field tr_c
    r_disallowed = run_stage0_static_and_domain_gate(
        "winsor_mad(group_zscore(returns(tr_c, 5) + roe_quarterly_calc, sic_code), 3.0)",
        w6,
        lambda _: False,
    )
    assert r_disallowed.ok is False
    assert r_disallowed.reject_code == "GATE5_DISALLOWED_FIELD"

    # W5 fake domain dressing: tiny 1e-6 weight on short_interest + dominant price reversal
    fake_expr = "winsor_mad(group_zscore(-rank(returns(tr_c, 10)) + 0.00001 * rank(short_interest), sic_code), 3.0)"
    res_fake = evaluate_candidate_funnel(
        expression=fake_expr,
        hypothesis="Fake short interest dressing test",
        spec=w5,
        existing_dir_hash_fn=lambda _: False,
        admitted_signals_cache={},
        n_global_trials_next=1,
        db_watermark="2026-11-25",
    )
    assert res_fake["status"] == "REJECTED"
    assert res_fake["reject_code"] == "GATE5_FAKE_DOMAIN_DRESSING"
    assert res_fake["ablation_corr"] > 0.85


def test_real_multi_sleeve_internal_crossing_reduces_turnover():
    f1 = {
        "factorId": "F-W1-TEST",
        "workerId": "W1_MOMENTUM",
        "name": "Momentum 60-5",
        "expression": "r = returns(tr_c, 1); mom = ts_sum(r, 60) - ts_sum(r, 5); winsor_mad(group_zscore(mom / (ts_std(r, 20) + 1e-6), sic_code), 3.0)",
        "direction": 1,
        "indices": ["SP500"],
    }
    f2 = {
        "factorId": "F-W2-TEST",
        "workerId": "W2_REVERSAL",
        "name": "Reversal 10D",
        "expression": "winsor_mad(group_zscore(-ts_ewm(rank(returns(tr_c, 10)), 3), sic_code), 3.0)",
        "direction": 1,
        "indices": ["SP500"],
    }
    res = run_multi_sleeve_internal_crossing(
        [f1, f2],
        direction_mode="LONG_SHORT",
        allocation_method="ROBUST_RISK_BUDGET",
        date_start="2021-01-04",
        date_end="2025-12-31",
        top_k=30,
        rebalance_every=5,
        one_way_cost_bps=6.0,
    )
    assert res["internalCrossingBenefit"]["turnoverReductionPct"] > 0.0
    assert res["internalCrossingBenefit"]["costSavedBpsPerYear"] > 0.0
    assert len(res["sleeves"]) == 2
    assert len(res["navSeries"]) > 50


def test_per_worker_cold_memory_contrastive_engine(tmp_path):
    from alphafinder_research.ledger import ResearchLedger
    from alphafinder_research.llm_client import LlmConfig, generate_pod_proposal
    from alphafinder_research.memory import (
        build_worker_cold_memory_dossier,
        extract_ast_signature,
        record_and_distill_after_trial,
    )

    ledger = ResearchLedger(db_path=tmp_path / "cold_mem_test.sqlite")
    w1 = WORKER_SPEC_MAP["W1_MOMENTUM"]
    w2 = WORKER_SPEC_MAP["W2_REVERSAL"]

    # 1. Weak baseline trial in W1 (raw momentum)
    expr_weak = "r = returns(tr_c, 1); mom = ts_sum(r, 60) - ts_sum(r, 5); winsor_mad(group_zscore(mom, sic_code), 3.0)"
    ops_w, flds_w = extract_ast_signature(expr_weak, w1.splits.l1_train_start, w1.splits.l2_val_end)
    t1 = ledger.record_trial(
        {
            "worker_id": "W1_MOMENTUM",
            "generation_id": w1.splits.generation_id,
            "hypothesis": "raw mom baseline",
            "expression": expr_weak,
            "ast_hash": "h1",
            "dir_hash": "dh1",
            "stage_reached": "STAGE_1",
            "status": "REJECTED",
            "reject_code": "WEAK_L1_SIGNAL",
            "reject_reason": "L1 weak",
            "l1_rank_ic": 0.0021,
            "l1_icir": 0.35,
            "l1_nw_t": 0.92,
            "l1_turnover": 0.08,
            "l1_breakeven_bps": 2.3,
            "l1_coverage": 0.95,
            "l1_size_corr": 0.04,
            "operators": ops_w,
            "fields": flds_w,
            "mutation_type": "EXPLORE",
        }
    )
    record_and_distill_after_trial(ledger, w1, t1)

    # 2. Evolved child trial in W1 (adds ts_rsquare + ts_ewm, admitted!)
    expr_win = "r = returns(tr_c, 1); trend = ts_ewm(r, 40) * ts_rsquare(ts_sum(r, 20), 20); winsor_mad(group_zscore(rank(trend), sic_code), 3.0)"
    ops_win, flds_win = extract_ast_signature(expr_win, w1.splits.l1_train_start, w1.splits.l2_val_end)
    t2 = ledger.record_trial(
        {
            "worker_id": "W1_MOMENTUM",
            "generation_id": w1.splits.generation_id,
            "hypothesis": "R2 filtered smooth trend",
            "expression": expr_win,
            "ast_hash": "h2",
            "dir_hash": "dh2",
            "stage_reached": "STAGE_2",
            "status": "ADMITTED",
            "l1_rank_ic": 0.0055,
            "l1_icir": 0.78,
            "l1_nw_t": 2.08,
            "l1_turnover": 0.098,
            "l1_breakeven_bps": 3.1,
            "l1_coverage": 0.95,
            "l1_size_corr": 0.002,
            "l2_sign_preserved": True,
            "l2_rank_ic": 0.0047,
            "cliff_retention": 0.918,
            "era_consistency": 0.857,
            "dual_audit_passed": True,
            "parent_trial_id": t1,
            "mutation_type": "CONTRASTIVE_REFINE",
            "operators": ops_win,
            "fields": flds_win,
        }
    )
    record_and_distill_after_trial(ledger, w1, t2)

    dossier_w1 = build_worker_cold_memory_dossier(ledger, w1)
    dossier_w2 = build_worker_cold_memory_dossier(ledger, w2)

    # Strict per-worker isolation
    assert dossier_w2["totalTrials"] == 0
    assert len(dossier_w2["contrastivePairs"]) == 0

    # W1 captured exact lineage + positive-vs-negative contrastive pair & AST diff
    assert len(dossier_w1["contrastivePairs"]) >= 1
    p0 = dossier_w1["contrastivePairs"][0]
    assert p0["anchorTrialId"] == t2
    assert p0["contrastTrialId"] == t1
    assert p0["deltaSummary"]["deltaIc"] > 0.003
    assert "ts_rsquare" in p0["deltaSummary"]["addedOps"]
    assert "ts_ewm" in p0["deltaSummary"]["addedOps"]

    # Strict 4-tier firewall audit: ZERO L3/L4 content in Cold Memory or Prompt!
    assert dossier_w1["firewallAudit"]["containsL3"] is False
    assert dossier_w1["firewallAudit"]["containsL4"] is False
    assert "l3_holdout" not in dossier_w1["promptPreview"].lower()
    assert "l4_vault" not in dossier_w1["promptPreview"].lower()
    assert "ts_rsquare" in dossier_w1["promptPreview"]

    # Deterministic generator actually consults Cold Memory Near-Miss / Positive Anchor for lineage mutation
    hyp, cand_expr, mode, pid, mtype = generate_pod_proposal(
        LlmConfig(provider="STRUCTURED_ENGINE"),
        w1,
        iteration=3,
        last_envelope=None,
        cold_dossier=dossier_w1,
        graveyard=[],
        admitted_summary=[],
        tried_expressions={s[1] for s in w1.seed_hypotheses},
    )
    assert mode == "STRUCTURED_ENGINE"
    assert pid == t2
    assert mtype == "CONTRASTIVE_REFINE"
    assert "cs_residual(" in cand_expr

    # Session reset with preserve_cold_memory=True retains W1 contrastive pairs & playbook!
    ledger.clear_all_for_new_session(preserve_cold_memory=True)
    assert ledger.get_trial_counts()["globalTrials"] == 0
    assert len(ledger.list_contrastive_pairs("W1_MOMENTUM")) >= 1
    assert len(ledger.list_pod_playbook_rules("W1_MOMENTUM")) >= 1


def test_p0_p3_upgrades_buffer_composite_export_dynamic_w7_sp500_ucb(tmp_path):
    from alphafinder.config import PROJECTS_DIR
    from alphafinder.dsl.compiler import compile_market_dsl
    from alphafinder_research.combiner import (
        export_composite_alpha_to_afproj,
        run_multi_sleeve_internal_crossing,
    )
    from alphafinder_research.gates import evaluate_candidate_funnel, prepare_research_panel
    from alphafinder_research.ledger import ResearchLedger
    from alphafinder_research.llm_client import (
        LlmConfig,
        generate_pod_proposal_batch,
        test_llm_connection,
    )
    from alphafinder_research.specs import UNIVERSE_TIERS

    # 1. P0 + P3: LARGE_CAP_CORE tier + real SP500 split IC + 5bps net Sharpe
    w1 = WORKER_SPEC_MAP["W1_MOMENTUM"]
    expr_w1 = "r = returns(tr_c, 1); trend = ts_ewm(r, 40) * ts_rsquare(ts_sum(r, 20), 20); winsor_mad(group_zscore(rank(trend), sic_code), 3.0)"
    res_lc = evaluate_candidate_funnel(
        expression=expr_w1,
        hypothesis="Large-cap core test",
        spec=w1,
        existing_dir_hash_fn=lambda _: False,
        admitted_signals_cache={},
        n_global_trials_next=1,
        db_watermark="2026-11-25",
        indices_override=UNIVERSE_TIERS["LARGE_CAP_CORE"],
        strict_cost_gate=False,
    )
    assert res_lc["l1"]["sp500RankIc"] is not None
    assert "netLsSharpe" in res_lc["l1"]

    # 2. P0: W6 canonical field cache loads cleanly with real PIT fundamentals
    w6 = WORKER_SPEC_MAP["W6_FUNDAMENTAL"]
    p_w6, _ = prepare_research_panel(w6, set(), 60, indices_override=UNIVERSE_TIERS["LARGE_CAP_CORE"])
    assert "revenues" in p_w6.columns and "roe_quarterly_calc" in p_w6.columns

    # 3. P1: Dropout Buffer (100%) cuts turnover vs 0% buffer + Signal-Level Composite Blending + Export
    f1 = {
        "factorId": "F-W1-COMP",
        "workerId": "W1_MOMENTUM",
        "name": "W1 Smooth Trend",
        "expression": expr_w1,
        "direction": 1,
        "indices": ["SP500"],
    }
    f2 = {
        "factorId": "F-W4-COMP",
        "workerId": "W4_GAP_INTRADAY",
        "name": "W4 VWAP Dev",
        "expression": "vw_dev = tr_c / tr_vw - 1; sig = -ts_ewm(vw_dev, 10); winsor_mad(group_zscore(rank(sig), sic_code), 3.0)",
        "direction": 1,
        "indices": ["SP500"],
    }
    res_no_buf = run_multi_sleeve_internal_crossing(
        [f1, f2],
        date_start="2021-01-04",
        date_end="2025-12-31",
        top_k=30,
        rebalance_every=5,
        dropout_buffer_pct=0.0,
        signal_smooth_span=1,
    )
    res_buf = run_multi_sleeve_internal_crossing(
        [f1, f2],
        date_start="2021-01-04",
        date_end="2025-12-31",
        top_k=30,
        rebalance_every=5,
        dropout_buffer_pct=100.0,
        signal_smooth_span=3,
    )
    assert res_buf["crossedSummary"]["avgTurnover"] < res_no_buf["crossedSummary"]["avgTurnover"]
    assert res_buf["compositeSummary"] is not None
    assert "compositeNav" in res_buf["navSeries"][0]

    exp = export_composite_alpha_to_afproj(
        [f1, f2],
        weights=res_buf["finalWeights"],
        date_start="2021-01-04",
        date_end="2025-12-31",
        dropout_buffer_pct=100.0,
        signal_smooth_span=3,
    )
    assert exp["fileName"].startswith("composite_multipod_2pods_")
    assert "?openProject=" in exp["openUrl5173"]
    out_file = PROJECTS_DIR / exp["fileName"]
    assert out_file.exists()
    out_file.unlink(missing_ok=True)  # clean up test artifact

    # 4. P1: Dynamic W7 composes live admitted W1 & W4 factors with zero variable collision!
    w7 = WORKER_SPEC_MAP["W7_CROSS_COMBINER"]
    batch_w7, _ = generate_pod_proposal_batch(
        LlmConfig(provider="STRUCTURED_ENGINE"),
        w7,
        iteration=0,
        batch_size=3,
        last_envelope=None,
        cold_dossier=None,
        graveyard=[],
        admitted_summary=[f1, f2],
        tried_expressions=set(),
    )
    assert len(batch_w7) == 3
    assert "F-W1-COMP" in batch_w7[0][0] and "F-W4-COMP" in batch_w7[0][0]
    c_w7 = compile_market_dsl(batch_w7[0][1], w7.splits.l1_train_start, w7.splits.l2_val_end)
    assert c_w7.ok is True

    # 5. P2: LLM connectivity probe + usage log accounting
    ping = test_llm_connection(LlmConfig(provider="STRUCTURED_ENGINE"))
    assert ping["ok"] is True
    led = ResearchLedger(db_path=tmp_path / "usage_test.sqlite")
    led.record_llm_usage(
        worker_id="W1_MOMENTUM",
        provider="GEMINI",
        model="gemini-2.5-flash",
        purpose="PROPOSAL_BATCH",
        prompt_tokens=800,
        completion_tokens=300,
        estimated_cost_usd=0.0003,
        latency_ms=420.0,
    )
    us = led.get_llm_usage_summary()
    assert us["totalCalls"] == 1
    assert us["totalTokens"] == 1100
    assert us["estimatedCostUsd"] > 0.0


def test_p0_p2_campaign_fixes_macro_ablation_crossing_invvol_vault_and_twotier(tmp_path):
    from alphafinder.dsl.compiler import compile_market_dsl
    from alphafinder.dsl.executor import execute_compiled_dsl
    from alphafinder_research.combiner import run_multi_sleeve_internal_crossing
    from alphafinder_research.gates import (
        _worker_horizon_days,
        evaluate_candidate_funnel,
        prepare_research_panel,
        run_domain_ablation_check,
    )
    from alphafinder_research.ledger import ResearchLedger
    from alphafinder_research.memory import build_worker_cold_memory_dossier
    from alphafinder_research.specs import UNIVERSE_TIERS

    # 1. P1 #5: Pod-native horizons (W5 = 10d bi-weekly FINRA, W6 = 20d monthly, W1 = 5d weekly)
    assert _worker_horizon_days(WORKER_SPEC_MAP["W1_MOMENTUM"]) == 5
    assert _worker_horizon_days(WORKER_SPEC_MAP["W5_SHORT_FLOW"]) == 10
    assert _worker_horizon_days(WORKER_SPEC_MAP["W6_FUNDAMENTAL"]) == 20

    # 2. P0 #3: Fixed W7 Macro Ablation (p10 vs p90) PASSES real VIX switching, BLOCKS fake macro dressing!
    w7 = WORKER_SPEC_MAP["W7_CROSS_COMBINER"]
    real_macro_expr = (
        "r = returns(tr_c, 1); mom = rank(ts_sum(r, 40)); rev = -rank(ts_sum(r, 5)); "
        "sig = where(gt(vix_c, 18), rev, mom); winsor_mad(group_zscore(sig, sic_code), 3.0)"
    )
    fake_macro_expr = (
        "r = returns(tr_c, 1); sig = rank(ts_sum(r, 40)) + 1e-6 * vix_c; "
        "winsor_mad(group_zscore(sig, sic_code), 3.0)"
    )
    c_real = compile_market_dsl(real_macro_expr, w7.splits.l1_train_start, w7.splits.l2_val_end)
    c_fake = compile_market_dsl(fake_macro_expr, w7.splits.l1_train_start, w7.splits.l2_val_end)
    assert c_real.ok and c_fake.ok
    panel_w7, _ = prepare_research_panel(w7, {"vix_c"}, 60, indices_override=UNIVERSE_TIERS["LARGE_CAP_CORE"])
    sig_real = execute_compiled_dsl(panel_w7, c_real, output_col="signal")
    sig_fake = execute_compiled_dsl(panel_w7, c_fake, output_col="signal")
    abl_real = run_domain_ablation_check(panel_w7, c_real, sig_real, w7)
    abl_fake = run_domain_ablation_check(panel_w7, c_fake, sig_fake, w7)
    assert abl_real is not None and abl_real < 0.85
    assert abl_fake is not None and abl_fake > 0.85

    # 3. P1 #6 + P2 #7: Two-Tier Fast Funnel + volCorr style exposure diagnostic
    w1 = WORKER_SPEC_MAP["W1_MOMENTUM"]
    expr_w1 = "r = returns(tr_c, 1); up = delay(ts_mean(gt(r, 0.0), 180), 21); vol = ts_std(r, 120); group_rank(ts_ewm(up / (vol + 1e-6), 20), sic_code)"
    res_tt = evaluate_candidate_funnel(
        expression=expr_w1,
        hypothesis="Two-tier fast check",
        spec=w1,
        existing_dir_hash_fn=lambda _: False,
        admitted_signals_cache={},
        n_global_trials_next=1,
        db_watermark="2026-11-25",
        indices_override=UNIVERSE_TIERS["BROAD_US"],
        two_tier_fast=True,
    )
    assert "volCorr" in res_tt["l1"]

    # 4. P0 #2 + P1 #4: Triangle inequality guaranteed (`crossed <= uncrossed`) + Inverse-Vol + Sector Cap + Spread IR
    f1 = {"factorId": "F-W1-T", "workerId": "W1_MOMENTUM", "name": "W1", "expression": expr_w1, "direction": 1, "indices": ["SP500"]}
    f2 = {
        "factorId": "F-W4-T",
        "workerId": "W4_GAP_INTRADAY",
        "name": "W4",
        "expression": "up_gap = gt(tr_o, delay(tr_c, 1)); sig = ts_ewm(ts_ewm(up_gap, 90), 20); winsor_mad(group_zscore(sig, sic_code), 3.0)",
        "direction": 1,
        "indices": ["SP500"],
    }
    comb = run_multi_sleeve_internal_crossing(
        [f1, f2],
        direction_mode="LONG_SHORT",
        allocation_method="ROBUST_RISK_BUDGET",
        sizing_mode="INVERSE_VOL_20D",
        max_sector_weight_pct=20.0,
        date_start="2021-01-04",
        date_end="2025-12-31",
        top_k=50,
        rebalance_every=5,
        dropout_buffer_pct=100.0,
    )
    assert comb["crossedSummary"]["avgTurnover"] <= comb["uncrossedSummary"]["avgTurnover"] + 1e-9
    assert comb["internalCrossingBenefit"]["turnoverReductionPct"] >= 0.0
    assert comb["compositeSummary"]["sharpe"] == comb["compositeSummary"]["spreadIr"]

    # 5. P0 #1 + P2 #8: Tried Skeletons blocklist in Cold Memory + Permanent Production Vault survives Reset!
    led = ResearchLedger(db_path=tmp_path / "vault_test.sqlite")
    tid = led.record_trial(
        {
            "worker_id": "W1_MOMENTUM",
            "generation_id": w1.splits.generation_id,
            "hypothesis": "h",
            "expression": expr_w1,
            "ast_hash": "a1",
            "dir_hash": "d1",
            "stage_reached": "STAGE_2",
            "status": "ADMITTED",
            "l1_rank_ic": 0.01,
            "l1_nw_t": 2.2,
            "l1_vol_corr": -0.35,
        }
    )
    dos = build_worker_cold_memory_dossier(led, w1)
    assert len(dos["triedSkeletons"]) == 1
    assert "本赛道已试过表达式禁区" in dos["promptPreview"]

    base_adm = {
        "trial_id": tid,
        "worker_id": "W1_MOMENTUM",
        "generation_id": w1.splits.generation_id,
        "name": "Prod Champ",
        "hypothesis": "h",
        "expression": expr_w1,
        "ast_hash": "a1",
        "dir_hash": "d1",
        "direction": 1,
        "indices": ["SP500"],
        "l1_rank_ic": 0.01,
        "l1_icir": 1.2,
        "l1_nw_t": 2.2,
        "l1_turnover": 0.015,
        "l1_breakeven_bps": 10.0,
        "l2_rank_ic": 0.012,
        "l2_icir": 1.1,
        "cliff_retention": 0.95,
        "era_consistency": 0.85,
        "global_dsr": 0.9,
        "max_cross_pod_corr": 0.1,
        "dual_audit": {},
    }
    led.admit_factor({**base_adm, "factor_id": "F-PROD-KEEP"})
    led.admit_factor({**base_adm, "factor_id": "F-TEMP-DROP"})
    led.set_factor_production_status("F-PROD-KEEP", True)
    led.clear_all_for_new_session(preserve_cold_memory=False)
    remaining_ids = [f["factorId"] for f in led.list_admitted_factors()]
    assert remaining_ids == ["F-PROD-KEEP"]



