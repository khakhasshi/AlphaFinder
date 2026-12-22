import { useMemo, useState } from 'react';
import {
  Lock,
  ShieldAlert,
  ShieldCheck,
  Database,
  Filter,
  AlertTriangle,
  Search,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';
import type { FieldClock, SortType, UniverseConfig } from '../../contracts/api';
import type { LiveCatalogResponse } from '../../api/client';
import { MetricCard } from '../common/MetricCard';
import { ClockBadge, SortTypeBadge, StatusBadge } from '../common/StatusBadge';
import { ToggleSwitch } from '../common/ToggleSwitch';

interface DataCatalogViewProps {
  catalog: LiveCatalogResponse | null;
  loading: boolean;
  error: string | null;
  onReload: () => void;
  universe: UniverseConfig;
  onChangeUniverse: (u: UniverseConfig) => void;
}

export function DataCatalogView({
  catalog,
  loading,
  error,
  onReload,
  universe,
  onChangeUniverse,
}: DataCatalogViewProps) {
  const [tab, setTab] = useState<'fields' | 'tables' | 'firewall'>('fields');
  const [search, setSearch] = useState('');
  const [sortFilter, setSortFilter] = useState<'ALL' | SortType>('ALL');
  const [clockFilter, setClockFilter] = useState<'ALL' | FieldClock>('ALL');
  const [copiedSql, setCopiedSql] = useState(false);

  const toggleIndex = (idx: 'SP500' | 'NDX100' | 'R2000') => {
    const exists = universe.indices.includes(idx);
    const next = exists
      ? universe.indices.filter((i) => i !== idx)
      : [...universe.indices, idx];
    if (next.length === 0) return;
    onChangeUniverse({ ...universe, indices: next });
  };

  const generatedSql = useMemo(() => {
    const idxCond = universe.indices
      .map((i) =>
        i === 'SP500' ? 'in_sp500_pit' : i === 'NDX100' ? 'in_ndx100_pit' : 'in_r2000_pit'
      )
      .join(' OR ');
    const filters = [
      `date BETWEEN DATE '${universe.dateStart}' AND DATE '${universe.dateEnd}'`,
      `(${idxCond})`,
      `raw_c >= ${universe.minRawPrice.toFixed(2)}`,
      universe.excludeOtc ? 'NOT otc' : null,
      universe.excludeZeroVol ? 'NOT is_zero_vol' : null,
    ].filter(Boolean);

    return `-- DuckDB Read-Only Query (live PIT Universe Contract)
SELECT date, entity_id, ticker,
       tr_o, tr_h, tr_l, tr_c, tr_vw, is_vwap_outlier,
       raw_o, raw_c, raw_v, dollar_vol,
       in_sp500_pit, in_ndx100_pit, in_r2000_pit,
       short_interest, days_to_cover, short_volume_ratio,
       yield_3_month, yield_10_year, vix_c, sic_code,
       is_active_entity, delisted_utc
FROM daily_pit_clean_panel
WHERE ${filters.join('\n  AND ')}
ORDER BY entity_id, date;`;
  }, [universe]);

  const fields = catalog?.fields ?? [];
  const tables = catalog?.tables ?? [];
  const blockedStaticFields = catalog?.blockedStaticFields ?? [];
  const wm = catalog?.watermark;

  const filteredFields = useMemo(() => {
    return fields.filter((f) => {
      if (sortFilter !== 'ALL' && f.sortType !== sortFilter) return false;
      if (clockFilter !== 'ALL' && f.clock !== clockFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          f.name.toLowerCase().includes(q) ||
          f.sourceTable.toLowerCase().includes(q) ||
          f.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [fields, search, sortFilter, clockFilter]);

  const r2000BoundaryWarning =
    universe.indices.includes('R2000') && universe.dateStart < '2006-09-29';

  const handleCopySql = () => {
    navigator.clipboard?.writeText(generatedSql);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 1500);
  };

  if (loading && !catalog) {
    return (
      <div className="enterprise-card p-12 flex flex-col items-center justify-center gap-3 text-[#6B7785]">
        <RefreshCw className="w-6 h-6 text-[#1664FF] animate-spin" />
        <div className="text-[13px] font-medium text-[#1D2129]">
          正在以只读模式查询本机 US_Equity DuckDB 实时元数据...
        </div>
      </div>
    );
  }

  if (error && !catalog) {
    return (
      <div className="enterprise-card p-8 border-rose-200 bg-rose-50/40 space-y-3">
        <div className="text-[14px] font-semibold text-rose-700">无法连接实时 DuckDB 后端服务</div>
        <p className="text-[12px] text-[#4E5969] font-mono">{error}</p>
        <button
          onClick={onReload}
          className="px-3.5 py-1.5 rounded-lg bg-[#1664FF] text-white text-[12px] font-medium"
        >
          重试连接
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[20px] font-semibold tracking-tight text-[#1D2129]">
              数据资产与 PIT 股票池契约（实时只读库）
            </h1>
            <StatusBadge tone="emerald">
              <Lock className="w-3 h-3" /> READ-ONLY 实时直连
            </StatusBadge>
            <StatusBadge tone="cyan">DuckDB 实库探测</StatusBadge>
          </div>
          {wm && (
            <p className="text-[12px] text-[#6B7785] mt-1">
              实库路径：
              <code className="text-[#4E5969] bg-white px-1.5 py-0.5 rounded border border-[#E5E8EF]">
                {wm.duckdbPath}
              </code>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {wm && (
            <div className="flex items-center gap-2 text-[12px] text-[#4E5969] bg-white px-3 py-1.5 rounded-lg border border-[#E5E8EF]">
              <span className="text-[#86909C]">实库覆盖</span>
              <span className="font-mono tabular-nums font-medium text-[#1D2129]">
                {wm.dateStart} 至 {wm.dateEnd}
              </span>
              <span className="text-[#86909C] font-mono tabular-nums">
                ({wm.tradingDays.toLocaleString()} 交易日)
              </span>
            </div>
          )}
          <button
            onClick={onReload}
            className="p-2 rounded-lg bg-white hover:bg-[#F7F9FC] border border-[#E5E8EF] text-[#4E5969]"
            title="重新探测只读数据库元数据"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#1664FF]' : ''}`} />
          </button>
        </div>
      </div>

      {/* Live Headline KPI Strip (100% from DuckDB!) */}
      {wm && (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          <MetricCard
            label="清洗日线总量"
            value={wm.dailyCleanRows.toLocaleString()}
            sub={`精准隔离 ${wm.quarantinedRows} 根坏点`}
            tone="cyan"
          />
          <MetricCard
            label="独立实体纪元 (主键)"
            value={wm.entityEpochs.toLocaleString()}
            sub={`${wm.uniqueTickers.toLocaleString()} 代码 · ${wm.reusedTickers.toLocaleString()} 跨公司复用`}
          />
          <MetricCard
            label="退市实体与退市日"
            value={`${wm.delistedEntities.toLocaleString()} (${wm.delistedWithUtcPct}%)`}
            sub={`在市 ${wm.activeEntities.toLocaleString()} · 100% 具 epoch_end`}
            tone="positive"
          />
          <MetricCard
            label="白名单注册字段"
            value={`${fields.length} 项`}
            sub="含 tr_*/raw_*/FINRA/VIX/季报"
          />
          <MetricCard
            label="全库实体表与视图"
            value={`${tables.length} 张`}
            sub="实时扫描 information_schema"
            tone="positive"
          />
          <MetricCard
            label="静态快照防火墙"
            value="已隔离 2 表"
            sub="禁止回测关联静态快照"
            tone="negative"
          />
        </div>
      )}

      {/* PIT Universe Builder + Live DuckDB SQL Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 enterprise-card">
          <div className="enterprise-card-header">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-[#1664FF]" />
              <span className="text-[14px] font-semibold text-[#1D2129]">
                时点股票池配置（Universe-First 截面掩码）
              </span>
            </div>
            <StatusBadge tone="cyan">已选：{universe.indices.join(' ∪ ')}</StatusBadge>
          </div>

          <div className="p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-medium text-[#1D2129]">
                  历史时点指数并集（去生存者偏差）
                </div>
                <div className="text-[12px] text-[#86909C] mt-0.5">
                  时序算子在连续实体历史上计算避免入池冷启动，横截面算子严格限定于当日 PIT 池内
                </div>
              </div>
              <div className="flex items-center gap-2">
                {(['SP500', 'NDX100', 'R2000'] as const).map((idx) => {
                  const active = universe.indices.includes(idx);
                  return (
                    <button
                      key={idx}
                      onClick={() => toggleIndex(idx)}
                      className={`px-3 py-1.5 text-[12px] font-medium rounded-md border transition-all ${
                        active
                          ? 'bg-[#1664FF] border-[#1664FF] text-white shadow-xs'
                          : 'bg-white border-[#D9DFE8] text-[#4E5969] hover:border-[#1664FF]/50 hover:text-[#1664FF]'
                      }`}
                    >
                      {idx}
                    </button>
                  );
                })}
              </div>
            </div>

            {r2000BoundaryWarning && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-amber-50 border border-amber-200 text-[12px] text-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  上游边界提示：<code>r2000_pit_clean</code> 始于 2006-09-29（此前 <code>in_r2000_pit=FALSE</code>；2017H1 前向持有 2016-12-30 快照）
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <label className="space-y-1.5">
                <span className="text-[12px] font-medium text-[#4E5969]">回测起始日期</span>
                <input
                  type="date"
                  value={universe.dateStart}
                  min={wm?.dateStart ?? '2003-09-10'}
                  max={wm?.dateEnd ?? '2026-11-25'}
                  onChange={(e) => onChangeUniverse({ ...universe, dateStart: e.target.value })}
                  className="w-full px-2.5 py-1.5 enterprise-input font-mono text-[12px]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[12px] font-medium text-[#4E5969]">回测结束日期</span>
                <input
                  type="date"
                  value={universe.dateEnd}
                  min={wm?.dateStart ?? '2003-09-10'}
                  max={wm?.dateEnd ?? '2026-11-25'}
                  onChange={(e) => onChangeUniverse({ ...universe, dateEnd: e.target.value })}
                  className="w-full px-2.5 py-1.5 enterprise-input font-mono text-[12px]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[12px] font-medium text-[#4E5969]">最低原始股价 ($)</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={universe.minRawPrice}
                  onChange={(e) =>
                    onChangeUniverse({ ...universe, minRawPrice: Number(e.target.value) || 0 })
                  }
                  className="w-full px-2.5 py-1.5 enterprise-input font-mono text-[12px] tabular-nums"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[12px] font-medium text-[#4E5969]">最低 20 日均额 ($M)</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={universe.minAdv20Usd / 1e6}
                  onChange={(e) =>
                    onChangeUniverse({
                      ...universe,
                      minAdv20Usd: (Number(e.target.value) || 0) * 1e6,
                    })
                  }
                  className="w-full px-2.5 py-1.5 enterprise-input font-mono text-[12px] tabular-nums"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-[#EEF0F5]">
              <ToggleSwitch
                checked={universe.excludeOtc}
                onChange={(v) => onChangeUniverse({ ...universe, excludeOtc: v })}
                label="剔除 OTC 粉单"
              />
              <ToggleSwitch
                checked={universe.excludeZeroVol}
                onChange={(v) => onChangeUniverse({ ...universe, excludeZeroVol: v })}
                label="剔除零成交停牌日"
              />
              <ToggleSwitch
                checked={universe.excludeVwapOutliersForVwapExec}
                onChange={(v) =>
                  onChangeUniverse({ ...universe, excludeVwapOutliersForVwapExec: v })
                }
                label="VWAP 异常点自动回退至 tr_c"
              />
            </div>
          </div>
        </div>

        {/* Live DuckDB SQL */}
        <div className="xl:col-span-5 enterprise-card flex flex-col">
          <div className="enterprise-card-header">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#00B42A]" />
              <span className="text-[14px] font-semibold text-[#1D2129]">
                DuckDB 只读下推查询预览
              </span>
            </div>
            <button
              onClick={handleCopySql}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F7F8FA] hover:bg-[#EEF1F6] border border-[#E5E8EF] text-[12px] text-[#4E5969]"
            >
              {copiedSql ? (
                <Check className="w-3.5 h-3.5 text-[#00B42A]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedSql ? '已复制' : '复制 SQL'}</span>
            </button>
          </div>
          <pre className="p-4 text-[11.5px] font-mono text-[#334155] bg-[#FAFBFD] overflow-x-auto flex-1 leading-relaxed m-0 rounded-b-lg">
            {generatedSql}
          </pre>
        </div>
      </div>

      {/* Main Catalog Tabs */}
      <div className="enterprise-card overflow-hidden">
        <div className="enterprise-card-header flex-wrap gap-3">
          <div className="flex items-center gap-1 bg-[#F2F3F5] p-1 rounded-lg">
            {[
              { id: 'fields', label: `DSL 字段注册表 (${fields.length})` },
              { id: 'tables', label: `实库全部表与视图 (${tables.length})` },
              { id: 'firewall', label: '静态快照防火墙与实时 QA 检查' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-3 py-1 rounded-md text-[12px] font-medium transition-all ${
                  tab === t.id
                    ? 'bg-white text-[#1664FF] shadow-xs'
                    : 'text-[#4E5969] hover:text-[#1D2129]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'fields' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#86909C] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="搜索字段名或描述..."
                  className="pl-8 pr-3 py-1.5 enterprise-input text-[12px] w-[200px]"
                />
              </div>
              <select
                value={sortFilter}
                onChange={(e) => setSortFilter(e.target.value as 'ALL' | SortType)}
                className="px-2.5 py-1.5 enterprise-input text-[12px]"
              >
                <option value="ALL">全部复权类型</option>
                <option value="AdjPrice">AdjPrice（需消除锚定）</option>
                <option value="AdjVolume">AdjVolume（复权量）</option>
                <option value="AnchorInvariant">AnchorInvariant（锚定安全）</option>
                <option value="Category">Category（仅限分组）</option>
              </select>
              <select
                value={clockFilter}
                onChange={(e) => setClockFilter(e.target.value as 'ALL' | FieldClock)}
                className="px-2.5 py-1.5 enterprise-input text-[12px]"
              >
                <option value="ALL">全部可用时钟</option>
                <option value="PRE_OPEN_T">PRE_OPEN_T（盘前已知）</option>
                <option value="OPEN_T">OPEN_T（开盘已知）</option>
                <option value="CLOSE_T">CLOSE_T（收盘已知）</option>
              </select>
            </div>
          )}
        </div>

        {tab === 'fields' && (
          <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#F7F8FA] text-[12px] font-medium text-[#4E5969] border-b border-[#E5E8EF]">
                <tr>
                  <th className="py-2.5 px-4">字段名</th>
                  <th className="py-2.5 px-3">锚定类型 (Sort)</th>
                  <th className="py-2.5 px-3">可用时钟 (Clock)</th>
                  <th className="py-2.5 px-3">有效覆盖区间</th>
                  <th className="py-2.5 px-3">来源表/视图</th>
                  <th className="py-2.5 px-4">时点对齐规则与说明</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F5] text-[12px]">
                {filteredFields.map((f) => (
                  <tr key={f.name} className="hover:bg-[#F7F9FC] transition-colors">
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#1664FF]">{f.name}</td>
                    <td className="py-2.5 px-3">
                      <SortTypeBadge sort={f.sortType} />
                    </td>
                    <td className="py-2.5 px-3">
                      <ClockBadge clock={f.clock} />
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#4E5969] whitespace-nowrap">
                      {f.coverageStart} →{' '}
                      <span
                        className={
                          f.coverageEnd ? 'text-amber-600 font-semibold' : 'text-[#009A29] font-medium'
                        }
                      >
                        {f.coverageEnd ?? '持续更新'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#6B7785]">
                      {f.sourceTable}
                    </td>
                    <td className="py-2.5 px-4 text-[#1D2129]">
                      <div>{f.description}</div>
                      <div className="text-[11px] text-[#86909C] mt-0.5">{f.pitAlignment}</div>
                      {f.warning && (
                        <div className="text-[11px] text-amber-700 bg-amber-50 inline-block px-1.5 py-0.5 rounded mt-1">
                          注意：{f.warning}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'tables' && (
          <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#F7F8FA] text-[12px] font-medium text-[#4E5969] border-b border-[#E5E8EF]">
                <tr>
                  <th className="py-2.5 px-4">表 / 视图名称</th>
                  <th className="py-2.5 px-3">类型</th>
                  <th className="py-2.5 px-3 text-right">列数</th>
                  <th className="py-2.5 px-3 text-right">实时行数</th>
                  <th className="py-2.5 px-3">主键</th>
                  <th className="py-2.5 px-3">覆盖时间</th>
                  <th className="py-2.5 px-3">回测权限</th>
                  <th className="py-2.5 px-4">时点约束说明</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F5] text-[12px]">
                {tables.map((t) => (
                  <tr
                    key={t.name}
                    className={
                      t.kind === 'BLOCKED_STATIC'
                        ? 'bg-rose-50/60 hover:bg-rose-50'
                        : 'hover:bg-[#F7F9FC]'
                    }
                  >
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#1D2129]">{t.name}</td>
                    <td className="py-2.5 px-3">
                      <StatusBadge
                        tone={
                          t.kind === 'BLOCKED_STATIC'
                            ? 'crimson'
                            : t.kind === 'VIEW'
                              ? 'cyan'
                              : 'neutral'
                        }
                      >
                        {t.kind === 'BLOCKED_STATIC' ? '静态隔离' : t.kind}
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-[#4E5969]">
                      {t.columns}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right font-medium text-[#1D2129]">
                      {t.rows.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#6B7785]">{t.primaryKey}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[11px] text-[#4E5969] whitespace-nowrap">
                      {t.dateRange}
                    </td>
                    <td className="py-2.5 px-3">
                      {t.allowedInBacktest ? (
                        <StatusBadge tone="emerald">允许只读</StatusBadge>
                      ) : (
                        <StatusBadge tone="crimson">物理屏蔽</StatusBadge>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-[#4E5969]">{t.pitRule}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'firewall' && (
          <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-lg border border-rose-200 bg-rose-50/40 p-4 space-y-3">
              <div className="flex items-center gap-2 text-rose-700 font-semibold text-[13px]">
                <ShieldAlert className="w-4 h-4" />
                <span>物理隔离静态快照表（编译器 Gate 1 硬拦截）</span>
              </div>
              <p className="text-[12px] text-[#4E5969]">
                以下字段来自最新截面表 <code className="text-rose-700 bg-white px-1 rounded">ticker_snapshot_latest</code>{' '}
                与 <code className="text-rose-700 bg-white px-1 rounded">float_shares_snapshot</code>，已在数据层与 DSL 编译层双重封禁：
              </p>
              <div className="divide-y divide-rose-100 border border-rose-200 rounded-lg bg-white overflow-hidden">
                {blockedStaticFields.map((b) => (
                  <div key={b.name} className="px-3 py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <div className="font-mono text-[12px] text-rose-700 font-semibold">
                        {b.name}
                      </div>
                      <div className="text-[11px] text-[#6B7785] mt-0.5">{b.reason}</div>
                    </div>
                    <StatusBadge tone="crimson">{b.sourceTable}</StatusBadge>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50/35 p-4 space-y-3">
              <div className="flex items-center gap-2 text-emerald-800 font-semibold text-[13px]">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>DuckDB 只读实库健康探针结果</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(wm?.invariants ?? []).map((inv) => (
                  <div
                    key={inv.label}
                    className="px-3 py-2 rounded-md bg-white border border-emerald-100 flex items-center justify-between"
                  >
                    <span className="text-[12px] text-[#4E5969]">{inv.label}</span>
                    <span className="font-mono text-[12px] font-semibold text-[#009A29] tabular-nums">
                      {inv.value}
                    </span>
                  </div>
                ))}
              </div>
              <div className="text-[12px] text-[#4E5969] space-y-1 pt-3 border-t border-emerald-200/60">
                <div className="text-amber-700 font-semibold">上游覆盖边界（编译器自动校验）：</div>
                <div>• <code className="text-[#1D2129]">r2000_pit_clean</code>：2006-09-29 起（2017H1 前向持有 2016-12-30）</div>
                <div>• <code className="text-[#1D2129]">short_interest_clean</code>：2017-12-29 起（+8 交易日可用，&lt;=45d 有效）</div>
                <div>• <code className="text-[#1D2129]">short_volume_clean</code>：2024-02-06 起（FINRA 日频盘后）</div>
                <div>• <code className="text-[#1D2129]">financials_v2_qa_legacy_clean</code>：覆盖至 2020-04-04（+45d 滞后）</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
