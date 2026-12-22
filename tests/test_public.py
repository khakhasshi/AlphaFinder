import numpy as np
from alphafinder.data.loader import UniverseSpec, load_pit_panel
from alphafinder.dsl.compiler import compile_market_dsl
from alphafinder.dsl.executor import execute_compiled_dsl
from alphafinder_research.orchestrator import orient_factor


def test_multistatement_negative_factor():
    panel, _ = load_pit_panel(UniverseSpec(("SP500",), "2021-01-04", "2021-06-30"), {"tr_c"})
    text = "# example\nr = returns(tr_c, 5); s = ts_mean(r, 3); cs_rank(s);"
    def run(sign):
        dsl = compile_market_dsl(orient_factor(text, sign))
        assert dsl.ok, dsl.diagnostics
        return execute_compiled_dsl(panel, dsl, output_col="s_out")["s_out"].to_numpy()
    x = run(1)
    assert np.isfinite(x).any()
    np.testing.assert_allclose(run(-1), -x, equal_nan=True)
