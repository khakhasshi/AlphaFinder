# AlphaFinder

> **Iterative Search by Large Language Models and Out-of-Sample Factor Performance**
>
> [**Download English PDF**](https://github.com/khakhasshi/AlphaFinder-Research/releases/download/v0.2.0/AlphaFinder_W1_W2_EN.pdf) (16 pages)　·　[**下载中文 PDF**](https://github.com/khakhasshi/AlphaFinder-Research/releases/download/v0.2.0/AlphaFinder_W1_W2.pdf)（15 页）

**English** · [简体中文](README.zh-CN.md)　|　[Quick start](#quick-start) · [Architecture](#architecture) · [480-round study](#what-survived-the-holdout) · [Releases](https://github.com/khakhasshi/AlphaFinder/releases)

[![Checks](https://github.com/khakhasshi/AlphaFinder/actions/workflows/checks.yml/badge.svg)](https://github.com/khakhasshi/AlphaFinder/actions/workflows/checks.yml)
[MIT license](LICENSE)

**Take a stock-ranking idea from formula to portfolio on your own machine.** Check what the signal could have known at the time, inspect its predictive power, then measure what turnover, execution and risk controls do to the result.

本地美股因子研究与回测平台。用合成行情即可走通公式编译、时点审计与组合回测，也可以导入[配套研究](https://github.com/khakhasshi/AlphaFinder-Research)中的 61 条晋级公式。

![Portfolio backtest on synthetic data, showing module comparisons, equity, drawdown and exposure](docs/images/returns.png)

*The backtest compares four configurations on the same synthetic market. The interface is in Chinese. All screenshots here use fictitious prices.*

## Quick start

With Git and [uv](https://docs.astral.sh/uv/) installed, run the following from a fresh checkout. No data subscription, model key or web server is required.

```sh
git clone https://github.com/khakhasshi/AlphaFinder.git
cd AlphaFinder
uv sync --locked --python 3.14
uv run --locked python scripts/demo.py
uv run --locked alphafinder run examples/demo.afproj.json
```

The [generator](scripts/demo.py) creates 200 fictitious securities on a weekday calendar with a fixed seed. It leaves existing market directories untouched. Look for `summary`, `ablation` and `e2ePrefixAudit.status` in the JSON. A status of `VERIFIED` means the tested prefixes agreed with the full run. It cannot rule out every timing or data-quality issue.

## From formula to portfolio

**1. Write a signal.** The [demo project](examples/demo.afproj.json) ranks stocks by volatility-adjusted momentum, skips the latest five days and removes industry effects. Edit `dslModules.entry_alpha` and rerun the CLI to compare variants.

```text
ret1 = log(tr_c / ts_delay(tr_c, 1));
mom = ts_sum(ret1, 20) - ts_sum(ret1, 5);
vol = ts_std(ret1, 20);
cs_zscore(group_neutralize(cs_rank(mom / (vol + 1e-8)), sic_code))
```

**2. Inspect timing and dependencies.** The editor displays the formula graph, fields, warm-up window and earliest execution time. Static checks catch issues such as future references and snapshot-only fields. Dynamic audits check prefix stability and sensitivity to adjustment anchors.

![Formula editor showing the example program, static checks and dependency graph](docs/images/dsl.png)

**3. Compare proposals.** Use the separate search console to give each worker a domain and budget. The ledger records proposal ancestry, rejection codes and admitted formulas. Offline structured proposals let you exercise the workflow before configuring a model.

<details>
<summary>See the seven research workers and their budgets</summary>

![Research console with seven workers, idle in offline mode](docs/images/pods.png)

</details>

## Architecture

![Research and backtest services use a shared data and DSL layer. Admitted factors move between them as project files.](docs/images/architecture.svg)

| Question | Implementation |
| --- | --- |
| Which securities and fields were available on that date? | [Point-in-time universe and data loader](src/alphafinder/data) · [Data contract](docs/data.md) |
| Can the formula use this input at signal time? | [DSL compiler and executor](src/alphafinder/dsl) · [Causality audits](src/alphafinder/audit) |
| How does the signal behave after portfolio rules? | [Signal diagnostics](src/alphafinder/research) · [Backtest engine](src/alphafinder/trading) |
| Why did the search admit or reject a candidate? | [Workers, gates, memory and SQLite ledger](src/alphafinder_research) |

## Run the interfaces

After the demo, install dependencies with Node.js 22 and pnpm 10. Start each API and its client in separate terminals at the repository root.

```sh
pnpm --dir frontend install --frozen-lockfile
pnpm --dir research-web install --frozen-lockfile
```

| Workspace | API | React client |
| --- | --- | --- |
| [Backtest](http://127.0.0.1:5173) | `uv run --locked alphafinder serve` · [API docs](http://127.0.0.1:8000/docs) | `pnpm --dir frontend dev` |
| [Search](http://127.0.0.1:5174) | `uv run --locked alphafinder-research serve` · [API docs](http://127.0.0.1:8001/docs) | `pnpm --dir research-web dev` |

[Open the local demo](http://127.0.0.1:5173/?openProject=demo.afproj.json) and select **04** for the portfolio view. Both APIs expose `GET /api/v1/health`. Keep them on trusted loopback interfaces. Starting a server does not launch a search. Testing a remote provider or using it for proposals may transmit data and incur charges. See [Security](SECURITY.md).

## What survived the holdout?

The [companion study](https://github.com/khakhasshi/AlphaFinder-Research) tracked eight models across momentum and reversal tasks. More proposals passed the holdout screen in later rounds. Each ten-round block produced just two passes with positive returns after assumed costs.

![The study recorded 480 proposals, 61 admissions and 29 passes. Six passes were positive after estimated costs.](docs/images/rounds.svg)

*Historical study results, separate from the synthetic demo. Figure from [AlphaFinder Research](https://github.com/khakhasshi/AlphaFinder-Research/blob/main/scripts/readme_figures.py), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).*

### Try an archived formula

Clone the study once alongside the engine. Run these commands from the engine root after creating the demo.

```sh
git clone https://github.com/khakhasshi/AlphaFinder-Research.git ../AlphaFinder-Research
uv run --locked python scripts/import_factor.py ../AlphaFinder-Research/data/admissions.csv --check-all
uv run --locked python scripts/import_factor.py ../AlphaFinder-Research/data/admissions.csv --key A63-W1-13
uv run --locked alphafinder run projects/A63-W1-13.afproj.json
```

The [importer](scripts/import_factor.py) applies the frozen direction and sets the holdout dates. It keeps the demo portfolio rules and refuses to overwrite an existing project. To reproduce the historical statistics, use the [archived evaluation workflow](https://github.com/khakhasshi/AlphaFinder-Research#reproduce).

## Development

```sh
uv run --locked pytest -q
uv build
pnpm --dir frontend build
pnpm --dir research-web build
```

Generate the demo before integration tests. [Contributing](CONTRIBUTING.md) · [Citation](CITATION.cff) · [MIT license](LICENSE). Research software only. Synthetic returns carry no investment meaning.
