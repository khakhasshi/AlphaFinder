# AlphaFinder

> **大语言模型的迭代搜索与因子的样本外表现——来自美股横截面 480 次提案的证据**
>
> [**下载中文 PDF**](https://github.com/khakhasshi/AlphaFinder-Research/releases/download/v0.2.0/AlphaFinder_W1_W2.pdf)（15 页）　·　[**Download English PDF**](https://github.com/khakhasshi/AlphaFinder-Research/releases/download/v0.2.0/AlphaFinder_W1_W2_EN.pdf) (16 pages)

[English](README.md) · **简体中文**　|　[快速开始](#快速运行示例) · [项目架构](#项目架构) · [480 轮实验](#多少因子经得住留出检验) · [下载版本](https://github.com/khakhasshi/AlphaFinder/releases)

[![Checks](https://github.com/khakhasshi/AlphaFinder/actions/workflows/checks.yml/badge.svg)](https://github.com/khakhasshi/AlphaFinder/actions/workflows/checks.yml) [MIT 许可证](LICENSE)

**一条选股公式，经过交易成本和风险控制后，还剩多少收益？** AlphaFinder 让你在本机检查公式当时能看到哪些数据，衡量它的预测能力，再用相同的股票池对比仓位、退出和风控规则带来的变化。

Local US equity factor research, from signal timing checks to portfolio backtests. [Read in English](README.md).

![合成行情上的组合回测，展示四种配置、净值、回撤和仓位变化](docs/images/returns.png)

*回测工作台在同一段行情上比较四种组合配置。本页界面截图均使用虚构行情。*

## 快速运行示例

准备 Git、[uv](https://docs.astral.sh/uv/) 和可写磁盘空间。推荐 Python 3.14，安装依赖后可离线运行，不需要行情账号或模型密钥。

```sh
git clone https://github.com/khakhasshi/AlphaFinder.git
cd AlphaFinder
uv sync --locked --python 3.14
uv run --locked python scripts/demo.py
uv run --locked alphafinder run examples/demo.afproj.json
```

命令会生成 200 只虚构证券的工作日行情，把示例复制到 projects/，输出 JSON 回测摘要、模块消融和前缀审计。若 `e2ePrefixAudit.status` 为 `VERIFIED`，表示抽查的截短样本与完整回测在相同区间内一致。演示数据使用固定种子、简化交易日历和虚构的指数成员关系，只适合验证软件。脚本不会覆盖已有行情目录。

## 从公式到组合

**第一步，写一个可以检验的选股假设。** 在[示例工程](examples/demo.afproj.json)的 `dslModules.entry_alpha` 中，取过去 20 日扣除最近 5 日的对数收益，按波动率调整，再排名、做行业中性化与标准化。修改窗口后重跑同一工程，即可对比结果。

```text
ret1 = log(tr_c / ts_delay(tr_c, 1));
mom = ts_sum(ret1, 20) - ts_sum(ret1, 5);
vol = ts_std(ret1, 20);
cs_zscore(group_neutralize(cs_rank(mom / (vol + 1e-8)), sic_code))
```

**第二步，检查信号最早何时可用。** 工作台展示依赖图、预热窗口和最早执行时间。静态检查会拦截未来引用、静态快照字段等问题。动态审计进一步检查截短样本和调整复权锚点后，历史信号是否发生变化。

![DSL 编辑器中的示例公式、静态闸门与计算依赖图](docs/images/dsl.png)

**第三步，追踪每条候选公式的来历。** 研究调度台可以给不同任务指定探索范围和预算。账本记录父子关系、拒绝原因和晋级结果。可先使用离线规则提案体验流程。

<details>
<summary>展开查看七个研究任务的配置与预算</summary>

![研究调度台，七个任务处于离线规则模式下的待机状态](docs/images/pods.png)

</details>

## 项目架构

![调度台与回测台共用数据和 DSL，通过项目文件传递晋级公式](docs/images/architecture.zh-CN.svg)

| 代码 | 负责的工作 |
| --- | --- |
| [data](src/alphafinder/data) | DuckDB 只读目录、历史成员区间、滞后过滤和面板 |
| [dsl](src/alphafinder/dsl) 与 [audit](src/alphafinder/audit) | 解析、表达式哈希、静态检查、Polars 执行与动态审计 |
| [research](src/alphafinder/research) 与 [trading](src/alphafinder/trading) | 因子评估、组合模拟、成本、风控和消融 |
| [alphafinder_research](src/alphafinder_research) | 分工搜索、候选门槛、记忆、模型适配和 SQLite 账本 |
| [frontend](frontend) 与 [research-web](research-web) | React + TypeScript 研究工作台和多任务实验界面 |

## 本地界面

需要 Node.js 22 和 pnpm 10。先安装所需界面的依赖，然后在仓库根目录的独立终端运行相应 API 与前端。

| 用途 | API 命令 | 网页命令 | 浏览器 |
| --- | --- | --- | --- |
| 回测 | `uv run --locked alphafinder serve` | `pnpm --dir frontend dev` | [5173](http://127.0.0.1:5173) |
| 多任务探索 | `uv run --locked alphafinder-research serve` | `pnpm --dir research-web dev` | [5174](http://127.0.0.1:5174) |

```sh
pnpm --dir frontend install --frozen-lockfile
pnpm --dir research-web install --frozen-lockfile
```

[回测 API](http://127.0.0.1:8000/docs) 与 [研究 API](http://127.0.0.1:8001/docs) 提供交互文档。两端都有 GET /api/v1/health。仅在可信本机使用，服务不提供多租户隔离。启动服务不会自动发起挖掘。先用离线结构化提案检查流程。主动启用外部模型或测试连接可能产生费用并向提供商传输内容。密钥仅在后端配置，详见 [Security](SECURITY.md)。

服务启动后可[直接打开本地示例](http://127.0.0.1:5173/?openProject=demo.afproj.json)，选择左侧的 **04 交易系统回测实验室**。

## 多少因子经得住留出检验

[配套研究](https://github.com/khakhasshi/AlphaFinder-Research/blob/main/README.zh-CN.md)记录了 8 个模型在动量和反转两项任务中的表现。每 10 轮新增通过数从 6 个增至 12 个，其中按单边 5 个基点扣费后仍为正的数量，每段均为 2 个。

![480 条候选中有 61 条晋级、29 条通过留出检验、6 条通过且扣费后为正](docs/images/rounds.zh-CN.svg)

*图表来自 [AlphaFinder Research 历史实验](https://github.com/khakhasshi/AlphaFinder-Research/blob/main/scripts/readme_figures.py)，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 授权。上方合成行情示例仅用于演示软件。*

### 复用论文中的公式

生成合成行情后，在本仓库根目录执行以下命令，两个仓库应位于同一父目录。第一步仅需克隆一次。

```sh
git clone https://github.com/khakhasshi/AlphaFinder-Research.git ../AlphaFinder-Research
uv run --locked python scripts/import_factor.py ../AlphaFinder-Research/data/admissions.csv --check-all
uv run --locked python scripts/import_factor.py ../AlphaFinder-Research/data/admissions.csv --key A63-W1-13
uv run --locked alphafinder run projects/A63-W1-13.afproj.json
```

[导入器](scripts/import_factor.py)使用原始公式和冻结方向，只替换示例的入场因子并设定 L3 日期，已有同名项目会受到保护。组合规则沿用演示配置。要复算论文统计，请使用[研究仓库的复现入口](https://github.com/khakhasshi/AlphaFinder-Research#reproduce)。该仓库保留历史评估器，便于核查与当前引擎的差异。

## 开发

```sh
uv run --locked pytest -q
uv build
pnpm --dir frontend build
pnpm --dir research-web build
```

先生成演示数据再运行集成测试。参阅[数据契约](docs/data.md)、[贡献说明](CONTRIBUTING.md)和[引用信息](CITATION.cff)。代码按 [MIT](LICENSE) 发布。仅供研究，示例不代表可交易收益。
