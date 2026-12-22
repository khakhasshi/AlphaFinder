import { useMemo, useState } from 'react';
import { History, GitCompare, FileJson, Copy, Check, ShieldCheck, ShieldAlert } from 'lucide-react';
import type {
  DslRole,
  ExperimentRunRecord,
  TradingSystemConfig,
  UniverseConfig,
} from '../../contracts/api';
import { MetricCard } from '../common/MetricCard';
import { StatusBadge } from '../common/StatusBadge';

interface ExperimentLedgerViewProps {
  runs: ExperimentRunRecord[];
  universe: UniverseConfig;
  roleCode: Record<DslRole, string>;
  tradingConfig: TradingSystemConfig;
  onLoadRunDsl: (dsl: string) => void;
}

const fmtPct = (v: number) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(2)}%`;

export function ExperimentLedgerView({
  runs,
  universe,
  roleCode,
  tradingConfig,
  onLoadRunDsl,
}: ExperimentLedgerViewProps) {
  const [dirFilter, setDirFilter] = useState<'ALL' | 'LONG_SHORT' | 'LONG_ONLY'>('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showContractJson, setShowContractJson] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const filteredRuns = useMemo(() => {
    return runs.filter((r) => (dirFilter === 'ALL' ? true : r.direction === dirFilter));
  }, [runs, dirFilter]);

  const effectiveSelectedIds = useMemo(() => {
    const valid = selectedIds.filter((id) => runs.some((r) => r.runId === id));
    if (valid.length > 0) return valid;
    return runs.slice(0, 2).map((r) => r.runId);
  }, [selectedIds, runs]);

  const toggleCompare = (runId: string) => {
    setSelectedIds((prev) => {
      const base = prev.length > 0 ? prev : effectiveSelectedIds;
      if (base.includes(runId)) return base.filter((id) => id !== runId);
      if (base.length >= 2) return [base[1], runId];
      return [...base, runId];
    });
  };

  const comparedRuns = useMemo(
    () => runs.filter((r) => effectiveSelectedIds.includes(r.runId)),
    [runs, effectiveSelectedIds]
  );

  const verifiedCount = runs.filter((r) => r.auditStatus === 'VERIFIED_ALL').length;
  const blockedCount = runs.filter((r) => r.auditStatus === 'BLOCKED').length;
  const maxTrialIndex = runs.length > 0 ? Math.max(...runs.map((r) => r.trialIndex)) : 0;
  const bestSharpe =
    runs.length > 0 ? Math.max(...runs.map((r) => r.netSharpe)).toFixed(2) : '—';

  const backendContractPayload = useMemo(
    () =>
      JSON.stringify(
        {
          schema_version: 'alphafinder.job.v0.1',
          data_source: {
            duckdb_path: 'var/US_Equity/clean/us_equity_clean.duckdb',
            read_only: true,
          },
          universe,
          dsl_roles: roleCode,
          trading_system: tradingConfig,
          audit_policy: {
            require_prefix_invariance: true,
            require_re_anchoring: true,
            require_e2e_trading_prefix: true,
          },
        },
        null,
        2
      ),
    [universe, roleCode, tradingConfig]
  );

  const handleCopyJson = () => {
    navigator.clipboard?.writeText(backendContractPayload);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1600);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[20px] font-semibold tracking-tight text-[#1D2129]">
              不可变实验账本与复现对比
            </h1>
            <StatusBadge tone="cyan">本工程累计实测 #{maxTrialIndex}</StatusBadge>
          </div>
          <p className="text-[12px] text-[#6B7785] mt-1">
            仅记录真实回测保存的不可变实验快照，自动随 <code className="text-[#1664FF]">.afproj.json</code> 工程文件持久化并参与 DSR 多重检验折减
          </p>
        </div>

        <button
          onClick={() => setShowContractJson((s) => !s)}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#F7F9FC] border border-[#D9DFE8] text-[#1D2129] text-[12px] font-medium transition-colors"
        >
          <FileJson className="w-4 h-4 text-[#1664FF]" />
          <span>{showContractJson ? '收起后端任务契约 JSON' : '查看当前后端任务契约 JSON'}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <MetricCard
          label="工程累计实测 (DSR N)"
          value={`#${maxTrialIndex}`}
          sub="自动计入多重检验惩罚"
          tone="cyan"
        />
        <MetricCard
          label="三重审计通过实验"
          value={`${verifiedCount}`}
          sub="前缀 + 重锚定 + 端到端通过"
          tone="positive"
        />
        <MetricCard
          label="已拦截泄漏实验"
          value={`${blockedCount}`}
          sub="在编译期防泄漏闸门终止"
          tone="negative"
        />
        <MetricCard
          label="最佳实测净夏普"
          value={bestSharpe}
          sub="当前工程账本内最优"
          tone="positive"
        />
      </div>

      {showContractJson && (
        <div className="enterprise-card overflow-hidden">
          <div className="enterprise-card-header">
            <div className="flex items-center gap-2">
              <FileJson className="w-4 h-4 text-[#1664FF]" />
              <span className="text-[14px] font-semibold text-[#1D2129]">
                实时任务契约 JSON（FastAPI / CLI 通用）
              </span>
            </div>
            <button
              onClick={handleCopyJson}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F7F8FA] hover:bg-[#EEF1F6] border border-[#E5E8EF] text-[12px] text-[#4E5969]"
            >
              {copiedJson ? <Check className="w-3.5 h-3.5 text-[#00B42A]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedJson ? '已复制' : '复制 JSON'}</span>
            </button>
          </div>
          <pre className="p-4 m-0 text-[11.5px] font-mono text-[#334155] bg-[#FAFBFD] overflow-x-auto max-h-[340px] overflow-y-auto leading-relaxed">
            {backendContractPayload}
          </pre>
        </div>
      )}

      {comparedRuns.length === 2 && (
        <div className="enterprise-card overflow-hidden">
          <div className="enterprise-card-header">
            <div className="flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-[#1664FF]" />
              <span className="text-[14px] font-semibold text-[#1D2129]">
                实验并排对比（勾选下方任意 2 条实测记录）
              </span>
            </div>
            <span className="text-[11px] font-mono text-[#86909C]">
              {comparedRuns[0].runId} vs {comparedRuns[1].runId}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12px] font-mono tabular-nums">
              <thead className="bg-[#F7F8FA] text-[11px] font-sans font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                <tr>
                  <th className="py-2.5 px-4">对比指标</th>
                  <th className="py-2.5 px-4 text-[#1664FF] font-semibold">{comparedRuns[0].name}</th>
                  <th className="py-2.5 px-4 text-[#009A29] font-semibold">{comparedRuns[1].name}</th>
                  <th className="py-2.5 px-4 text-right">差值 (A − B)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F5]">
                {[
                  { label: '交易方向 / 股票池', a: `${comparedRuns[0].direction === 'LONG_SHORT' ? '多空中性' : '纯多头'} · ${comparedRuns[0].universe}`, b: `${comparedRuns[1].direction === 'LONG_SHORT' ? '多空中性' : '纯多头'} · ${comparedRuns[1].universe}`, d: '—' },
                  { label: 'Rank IC / 年化 ICIR', a: `${comparedRuns[0].rankIc.toFixed(4)} / ${comparedRuns[0].icIr.toFixed(2)}`, b: `${comparedRuns[1].rankIc.toFixed(4)} / ${comparedRuns[1].icIr.toFixed(2)}`, d: `${comparedRuns[0].rankIc - comparedRuns[1].rankIc >= 0 ? '+' : ''}${(comparedRuns[0].rankIc - comparedRuns[1].rankIc).toFixed(4)}` },
                  { label: '净夏普比率', a: comparedRuns[0].netSharpe.toFixed(2), b: comparedRuns[1].netSharpe.toFixed(2), d: `${comparedRuns[0].netSharpe - comparedRuns[1].netSharpe >= 0 ? '+' : ''}${(comparedRuns[0].netSharpe - comparedRuns[1].netSharpe).toFixed(2)}` },
                  { label: '净年化收益率', a: fmtPct(comparedRuns[0].annRet), b: fmtPct(comparedRuns[1].annRet), d: fmtPct(comparedRuns[0].annRet - comparedRuns[1].annRet) },
                  { label: '最大回撤', a: fmtPct(comparedRuns[0].maxDd), b: fmtPct(comparedRuns[1].maxDd), d: fmtPct(comparedRuns[0].maxDd - comparedRuns[1].maxDd) },
                  { label: 'DSR 置信度', a: `${(comparedRuns[0].dsr * 100).toFixed(1)}%`, b: `${(comparedRuns[1].dsr * 100).toFixed(1)}%`, d: `${((comparedRuns[0].dsr - comparedRuns[1].dsr) * 100).toFixed(1)}%` },
                  { label: '日均换手率', a: `${(comparedRuns[0].avgTurnover * 100).toFixed(1)}%`, b: `${(comparedRuns[1].avgTurnover * 100).toFixed(1)}%`, d: `${((comparedRuns[0].avgTurnover - comparedRuns[1].avgTurnover) * 100).toFixed(1)}%` },
                ].map((row) => (
                  <tr key={row.label} className="hover:bg-[#FAFBFD]">
                    <td className="py-2 px-4 font-sans text-[#6B7785] font-medium">{row.label}</td>
                    <td className="py-2 px-4 text-[#1D2129]">{row.a}</td>
                    <td className="py-2 px-4 text-[#1D2129]">{row.b}</td>
                    <td className="py-2 px-4 text-right text-[#1664FF] font-semibold">{row.d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="enterprise-card overflow-hidden">
        <div className="enterprise-card-header flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#1664FF]" />
            <span className="text-[14px] font-semibold text-[#1D2129]">
              实测实验记录 ({filteredRuns.length})
            </span>
          </div>
          <div className="flex items-center gap-1 bg-[#F2F3F5] p-0.5 rounded-md text-[12px] font-medium">
            {[
              { id: 'ALL', label: '全部' },
              { id: 'LONG_SHORT', label: '多空中性' },
              { id: 'LONG_ONLY', label: '纯多头' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setDirFilter(f.id as typeof dirFilter)}
                className={`px-2.5 py-1 rounded transition-all ${
                  dirFilter === f.id ? 'bg-white text-[#1664FF] shadow-xs' : 'text-[#6B7785]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredRuns.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="text-[14px] font-semibold text-[#1D2129]">当前工程尚无已保存的实测实验</div>
            <p className="text-[12px] text-[#6B7785] max-w-[460px] mx-auto">
              在「04 交易系统回测实验室」运行一次真实回测后，点击右上角「保存实验快照」，即可将真实绩效与哈希凭证沉淀到本工程的不可变实验账本中。
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-[#F7F8FA] text-[11px] font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                <tr>
                  <th className="py-2.5 px-3">对比</th>
                  <th className="py-2.5 px-2">序号 / ID</th>
                  <th className="py-2.5 px-2">实验名称与因子表达式</th>
                  <th className="py-2.5 px-2">模式与股票池</th>
                  <th className="py-2.5 px-2">防泄漏审计</th>
                  <th className="py-2.5 px-2 text-right">Rank IC</th>
                  <th className="py-2.5 px-2 text-right">净夏普</th>
                  <th className="py-2.5 px-2 text-right">年化收益</th>
                  <th className="py-2.5 px-2 text-right">最大回撤</th>
                  <th className="py-2.5 px-2 text-right">DSR</th>
                  <th className="py-2.5 px-4 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F5]">
                {filteredRuns.map((r) => {
                  const checked = effectiveSelectedIds.includes(r.runId);
                  return (
                    <tr
                      key={r.runId}
                      className={
                        r.auditStatus === 'BLOCKED'
                          ? 'bg-rose-50/50 hover:bg-rose-50'
                          : checked
                            ? 'bg-[#F2F7FF] hover:bg-[#EAF2FF]'
                            : 'hover:bg-[#F7F9FC]'
                      }
                    >
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCompare(r.runId)}
                          className="accent-[#1664FF] w-3.5 h-3.5 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums whitespace-nowrap">
                        <div className="text-[#1D2129] font-semibold">#{r.trialIndex}</div>
                        <div className="text-[10.5px] text-[#86909C]">{r.runId}</div>
                      </td>
                      <td className="py-2.5 px-2 max-w-[340px]">
                        <div className="font-semibold text-[#1D2129] truncate">{r.name}</div>
                        <div className="font-mono text-[11px] text-[#1664FF] truncate mt-0.5">
                          {r.entryDsl}
                        </div>
                        <div className="text-[11px] text-[#6B7785] truncate mt-0.5">{r.notes}</div>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <StatusBadge tone={r.direction === 'LONG_SHORT' ? 'cyan' : 'emerald'}>
                          {r.direction === 'LONG_SHORT' ? '多空中性' : '纯多头'}
                        </StatusBadge>
                        <div className="text-[11px] text-[#6B7785] mt-1">{r.universe}</div>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        {r.auditStatus === 'VERIFIED_ALL' ? (
                          <StatusBadge tone="emerald">
                            <ShieldCheck className="w-3 h-3" /> 3/3 通过
                          </StatusBadge>
                        ) : (
                          <StatusBadge tone="crimson">
                            <ShieldAlert className="w-3 h-3" /> 已拦截
                          </StatusBadge>
                        )}
                        <div className="font-mono text-[10px] text-[#86909C] mt-1">{r.astHash}</div>
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums text-right text-[#1D2129]">
                        {r.rankIc ? r.rankIc.toFixed(4) : '—'}
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums text-right font-semibold text-[#1664FF]">
                        {r.netSharpe.toFixed(2)}
                      </td>
                      <td
                        className={`py-2.5 px-2 font-mono tabular-nums text-right font-medium ${
                          r.annRet >= 0 ? 'text-[#009A29]' : 'text-[#CB2634]'
                        }`}
                      >
                        {fmtPct(r.annRet)}
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums text-right text-[#CB2634]">
                        {fmtPct(r.maxDd)}
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums text-right text-[#4E5969]">
                        {r.dsr ? `${(r.dsr * 100).toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => onLoadRunDsl(r.entryDsl)}
                          className="px-2.5 py-1 rounded-md bg-white hover:bg-[#EFF6FF] border border-[#D9DFE8] hover:border-[#1664FF]/40 text-[11.5px] font-medium text-[#1664FF] transition-colors"
                        >
                          载入工作台
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
