# AlphaFinder

[![Checks](https://github.com/khakhasshi/AlphaFinder/actions/workflows/checks.yml/badge.svg)](https://github.com/khakhasshi/AlphaFinder/actions/workflows/checks.yml)
[MIT](LICENSE) · [数据接口](docs/data.md) · [480 轮实验与论文](https://github.com/khakhasshi/AlphaFinder-Research)

本地运行的美股横截面因子研究系统。用同一套 DSL 编写信号、检查未来信息、评估因子并回测组合。研究端可以按任务探索候选公式，记录拒绝原因、父子关系、冻结方向和留出检验。

**AlphaFinder is a local factor research engine.** Run a synthetic backtest with the commands below. The [companion archive](https://github.com/khakhasshi/AlphaFinder-Research) contains the frozen evaluator, 480 proposals and a reproducible analysis of eight model labels. Each repository works independently.

## 快速运行示例

准备 Git、[uv](https://docs.astral.sh/uv/) 和可写磁盘空间。推荐 Python 3.14，安装依赖后可离线运行，不需要行情账号或模型密钥。

~~~sh
git clone https://github.com/khakhasshi/AlphaFinder.git
cd AlphaFinder
uv sync --locked --python 3.14
uv run --locked python scripts/demo.py
uv run --locked alphafinder run examples/demo.afproj.json
~~~

命令会生成 200 只虚构证券的工作日行情，把示例复制到 projects/，输出 JSON 回测摘要、模块消融和前缀审计。检查 e2ePrefixAudit.status 是否为 VERIFIED。演示数据使用固定种子、简化交易日历和虚构的指数成员关系，只适合验证软件。脚本不会覆盖已有行情目录。

## 从公式到组合

~~~text
ret1 = log(tr_c / ts_delay(tr_c, 1));
mom = ts_sum(ret1, 20) - ts_sum(ret1, 5);
vol = ts_std(ret1, 20);
cs_zscore(group_neutralize(cs_rank(mom / (vol + 1e-8)), sic_code))
~~~

[项目文件](examples/demo.afproj.json)中的 entry_alpha 控制入场排名。示例先计算过去 20 日扣除最近 5 日的对数收益，再按波动调整、排名、做行业中性化与标准化。退出、仓位和市场状态分别配置。编译器检查字段、时间因果、复权锚点和可用时钟。动态审计用于抽查信号和组合在截短样本后是否一致。通过这些检查仍需独立核验数据时点和执行假设。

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

~~~sh
pnpm --dir frontend install --frozen-lockfile
pnpm --dir research-web install --frozen-lockfile
~~~

[回测 API](http://127.0.0.1:8000/docs) 与 [研究 API](http://127.0.0.1:8001/docs) 提供交互文档。两端都有 GET /api/v1/health。仅在可信本机使用，服务不提供多租户隔离。启动服务不会自动发起挖掘。先用离线结构化提案检查流程。主动启用外部模型或测试连接可能产生费用并向提供商传输内容。密钥仅在后端配置，详见 [Security](SECURITY.md)。

## 复用论文中的公式

在本仓库根目录执行以下命令，两个仓库应位于同一父目录。第一步仅需克隆一次。

~~~sh
git clone https://github.com/khakhasshi/AlphaFinder-Research.git ../AlphaFinder-Research
uv run --locked python scripts/import_factor.py ../AlphaFinder-Research/data/admissions.csv --check-all
uv run --locked python scripts/import_factor.py ../AlphaFinder-Research/data/admissions.csv --key A63-W1-13
uv run --locked alphafinder run projects/A63-W1-13.afproj.json
~~~

[导入器](scripts/import_factor.py)使用原始公式和冻结方向，只替换示例的入场因子并设定 L3 日期，已有同名项目会受到保护。组合规则沿用演示配置。要复算论文统计，请使用[研究仓库的复现入口](https://github.com/khakhasshi/AlphaFinder-Research#reproduce)。该仓库保留历史评估器，便于核查与当前引擎的差异。

## 开发

~~~sh
uv run --locked pytest -q
uv build
pnpm --dir frontend build
pnpm --dir research-web build
~~~

先生成演示数据再运行集成测试。参阅[数据契约](docs/data.md)、[贡献说明](CONTRIBUTING.md)和[引用信息](CITATION.cff)。代码按 [MIT](LICENSE) 发布。仅供研究，示例不代表可交易收益。
