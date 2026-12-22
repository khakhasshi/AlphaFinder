# 数据和运行契约

[生成器](../scripts/demo.py)给出可执行的最小 DuckDB 模式。先运行示例，再按自己的许可与时点约束提供数据。使用 uv 的源码检出模式，设置环境变量后重启进程，避免复用旧面板缓存。

| 环境变量 | 默认位置或含义 |
| --- | --- |
| ALPHAFINDER_US_EQUITY_ROOT | var/US_Equity，包含 clean 子目录 |
| ALPHAFINDER_DUCKDB_PATH | clean/us_equity_clean.duckdb，优先于根目录 |
| ALPHAFINDER_PARQUET_PATH | clean/daily_clean_all.parquet，数据库视图需要自行指向正确文件 |
| ALPHAFINDER_PROJECTS_DIR | projects，工作台写入的项目 |
| ALPHAFINDER_LEDGER_PATH | var/research_ledger.sqlite，研究任务状态 |

~~~sh
export ALPHAFINDER_US_EQUITY_ROOT=/absolute/path/to/US_Equity
uv run --locked alphafinder serve
~~~

| 关系 | 核对重点 |
| --- | --- |
| daily_all, daily_clean, daily_pit_clean_panel | 每个 entity_id 与 date 唯一。tr_o/h/l/c/vw 是复权价格，raw_* 是未复权值。成交额 dollar_vol 以美元计。保留 otc、is_clean、is_zero_vol 和 is_vwap_outlier |
| trading_dates, entity_epochs | 交易日与稳定实体标识。保留历史退市、改名和行业编码语义 |
| union_pit_intervals_clean | 按 entity_id、index_name、start_date、end_date 提供历史成分区间。示例覆盖 SP500、NDX100、R2000 |
| macro_treasury_yields_clean, macro_inflation_clean, index_vix_daily | 宏观与风险状态。按真实可得时间对齐，考虑公布延迟 |
| 其他关系 | 财务、融券、快照等参见[目录](../src/alphafinder/data/catalog.py)和[加载器](../src/alphafinder/data/loader.py)。最新静态快照禁入历史信号 |

不要直接把供应商的当前股票名单回填至历史，也不要将修订后的宏观值视为当时已知。使用自己的数据时先核验水位、币种、时区、唯一性、公司行动和停牌处理。合成标识只说明数据来源，外部库的质量仍需自行验证。

## 验证入口

- 在回测 API 的 /docs 检查 /api/v1/catalog、/api/v1/dsl/compile、/api/v1/dsl/audit、/api/v1/research/evaluate 和 /api/v1/trading/backtest。请求体以 [Pydantic 模型](../src/alphafinder/api/schemas.py) 为准。
- 在研究 API 上读取 /api/v1/status、/api/v1/trials 和 /api/v1/library。启动、重置、解锁和配置操作会改变本地状态，先用独立账本测试。
- [模型适配器](../src/alphafinder_research/llm_client.py)支持 Gemini、Anthropic 和 OpenAI 兼容端点。仅为当前选择的服务设置相应环境变量，核对基础 URL 和密钥对应关系。不要给演示环境注入生产凭据。
- 时间切分必须按标签退出日独立核查。历史 W1/W2 实验在 L1 尾部有 6 个信号日的退出日落在 L2。新实验应显式清除跨界标签并记录协议版本。
