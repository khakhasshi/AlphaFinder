import { useMemo, useState } from 'react';
import {
  Play,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  GitBranch,
  Terminal,
  ArrowRight,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import type {
  CompileResult,
  DagNode,
  DslRole,
  DualAuditReport,
  UniverseConfig,
} from '../../contracts/api';
import { OPERATOR_REGISTRY } from '../../dsl/compiler';
import { DSL_PRESETS } from '../../config/presets';
import { ClockBadge, SortTypeBadge, StatusBadge } from '../common/StatusBadge';

interface DslStudioViewProps {
  roleCode: Record<DslRole, string>;
  activeRole: DslRole;
  onSelectRole: (r: DslRole) => void;
  onChangeCode: (r: DslRole, code: string) => void;
  compileResult: CompileResult;
  universe: UniverseConfig;
  auditReport: DualAuditReport | null;
  auditLoading: boolean;
  auditError: string | null;
  onRunAudit: () => void;
  onSelectPreset: (presetId: string) => void;
  onGoToResearch: () => void;
  onGoToTrading: () => void;
}

const ROLE_META: Array<{ id: DslRole; label: string; title: string; desc: string }> = [
  { id: 'entry_alpha', label: '开仓打分', title: 'entry_alpha', desc: '横截面选股与方向排序' },
  { id: 'exit_signal', label: '离场门控', title: 'exit_signal', desc: '流动性/破位外部离场信号' },
  { id: 'sizing_feature', label: '仓位定标', title: 'sizing_feature', desc: '个股波动率/容量特征' },
  { id: 'regime_feature', label: '市场状态', title: 'regime_feature', desc: '宏观利差与市场风控状态' },
];

function DagGraphSvg({ compileResult }: { compileResult: CompileResult }) {
  const [hovered, setHovered] = useState<DagNode | null>(null);

  const layout = useMemo(() => {
    const stages = compileResult.dagStages;
    const colWidth = 198;
    const nodeW = 160;
    const nodeH = 56;
    const rowGap = 16;
    const padX = 24;
    const padY = 44;

    const coords = new Map<string, { x: number; y: number; node: DagNode }>();
    let maxRows = 1;
    for (const s of stages) {
      maxRows = Math.max(maxRows, s.nodes.length);
    }
    const height = Math.max(250, padY + maxRows * (nodeH + rowGap) + 24);
    const width = Math.max(660, padX * 2 + stages.length * colWidth);

    stages.forEach((stage, sIdx) => {
      const colH = stage.nodes.length * nodeH + (stage.nodes.length - 1) * rowGap;
      const startY = padY + (height - padY - 24 - colH) / 2;
      stage.nodes.forEach((node, nIdx) => {
        coords.set(node.id, {
          x: padX + sIdx * colWidth,
          y: startY + nIdx * (nodeH + rowGap),
          node,
        });
      });
    });

    const edges: Array<{ from: string; to: string; x1: number; y1: number; x2: number; y2: number }> = [];
    for (const node of compileResult.dagNodes) {
      const dst = coords.get(node.id);
      if (!dst) continue;
      for (const srcId of node.inputs) {
        const src = coords.get(srcId);
        if (!src) continue;
        edges.push({
          from: srcId,
          to: node.id,
          x1: src.x + nodeW,
          y1: src.y + nodeH / 2,
          x2: dst.x,
          y2: dst.y + nodeH / 2,
        });
      }
    }

    return { stages, coords, edges, width, height, nodeW, nodeH, colWidth, padX };
  }, [compileResult]);

  if (compileResult.dagStages.length === 0) {
    return (
      <div className="h-[250px] dag-grid-bg flex items-center justify-center text-[13px] text-[#86909C]">
        输入有效 DSL 表达式后自动生成分层执行 DAG 图
      </div>
    );
  }

  return (
    <div className="relative dag-grid-bg overflow-x-auto">
      <svg width={layout.width} height={layout.height} className="block select-none">
        <defs>
          <marker
            id="arrow-dag-light"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
          </marker>
        </defs>

        {layout.stages.map((stage, idx) => {
          const x = layout.padX + idx * layout.colWidth - 10;
          const accent =
            stage.kind === 'CS' || stage.kind === 'GROUP'
              ? '#1664FF'
              : stage.kind === 'TS'
                ? '#FF7D00'
                : stage.kind === 'OUTPUT'
                  ? '#00B42A'
                  : '#64748B';
          return (
            <g key={stage.stageIndex}>
              <rect
                x={x}
                y={10}
                width={layout.nodeW + 20}
                height={layout.height - 20}
                rx={8}
                fill="rgba(255, 255, 255, 0.72)"
                stroke="#E2E8F0"
                strokeDasharray={stage.universeScoped ? '4 3' : undefined}
              />
              <rect x={x} y={10} width={layout.nodeW + 20} height={3} rx={1.5} fill={accent} />
              <text
                x={x + 10}
                y={28}
                fill={accent}
                fontSize={10.5}
                fontFamily="Inter, sans-serif"
                fontWeight={600}
              >
                {`阶段 ${stage.stageIndex} · ${stage.kind}`}
              </text>
              <text
                x={x + layout.nodeW + 10}
                y={28}
                textAnchor="end"
                fill="#86909C"
                fontSize={9.5}
                fontFamily="JetBrains Mono, monospace"
              >
                {stage.universeScoped ? 'PIT 掩码' : stage.kind === 'TS' ? 'entity_id' : ''}
              </text>
            </g>
          );
        })}

        {layout.edges.map((e, i) => {
          const midX = (e.x1 + e.x2) / 2;
          const d = `M ${e.x1} ${e.y1} C ${midX} ${e.y1}, ${midX} ${e.y2}, ${e.x2} ${e.y2}`;
          const highlight = hovered && (hovered.id === e.from || hovered.id === e.to);
          return (
            <path
              key={`${e.from}-${e.to}-${i}`}
              d={d}
              fill="none"
              stroke={highlight ? '#1664FF' : '#B8C4D4'}
              strokeWidth={highlight ? 2 : 1.3}
              markerEnd="url(#arrow-dag-light)"
            />
          );
        })}

        {Array.from(layout.coords.values()).map(({ x, y, node }) => {
          const stripe =
            node.sortType === 'AdjPrice' || node.sortType === 'LogAdjPrice'
              ? '#FF7D00'
              : node.sortType === 'Category'
                ? '#722ED1'
                : node.stageKind === 'OUTPUT'
                  ? '#00B42A'
                  : '#1664FF';
          const isHov = hovered?.id === node.id;
          return (
            <g
              key={node.id}
              transform={`translate(${x}, ${y})`}
              onMouseEnter={() => setHovered(node)}
              onMouseLeave={() => setHovered(null)}
              className="cursor-pointer"
            >
              <rect
                width={layout.nodeW}
                height={layout.nodeH}
                rx={6}
                fill="#FFFFFF"
                stroke={isHov ? '#1664FF' : '#DCE2EC'}
                strokeWidth={isHov ? 1.6 : 1}
              />
              <rect x={0} y={8} width={3} height={layout.nodeH - 16} rx={1.5} fill={stripe} />
              <text
                x={10}
                y={18}
                fill="#1D2129"
                fontSize={11}
                fontFamily="JetBrains Mono, monospace"
                fontWeight={600}
              >
                {node.op.length > 17 ? `${node.op.slice(0, 16)}…` : node.op}
              </text>
              {node.cseReuseCount > 0 && (
                <g transform={`translate(${layout.nodeW - 44}, 7)`}>
                  <rect width={38} height={14} rx={7} fill="#EFF6FF" stroke="#BFDBFE" />
                  <text
                    x={19}
                    y={10}
                    textAnchor="middle"
                    fill="#1664FF"
                    fontSize={8.5}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight={600}
                  >
                    复用×{node.cseReuseCount + 1}
                  </text>
                </g>
              )}
              <text
                x={10}
                y={33}
                fill="#6B7785"
                fontSize={9.5}
                fontFamily="JetBrains Mono, monospace"
              >
                {node.label.length > 22 ? `${node.label.slice(0, 21)}…` : node.label}
              </text>
              <text
                x={10}
                y={48}
                fill={
                  node.sortType === 'AnchorInvariant'
                    ? '#009A29'
                    : node.sortType === 'AdjPrice'
                      ? '#D25F00'
                      : '#722ED1'
                }
                fontSize={9}
                fontFamily="JetBrains Mono, monospace"
                fontWeight={500}
              >
                {node.sortType}
              </text>
              <text
                x={layout.nodeW - 8}
                y={48}
                textAnchor="end"
                fill="#86909C"
                fontSize={9}
                fontFamily="JetBrains Mono, monospace"
              >
                {node.warmupDays > 0 ? `预热 ${node.warmupDays}d` : node.clock}
              </text>
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div className="px-4 py-2 border-t border-[#E5E8EF] bg-white text-[12px] flex flex-wrap items-center gap-4 text-[#4E5969]">
          <span className="font-mono font-semibold text-[#1664FF]">
            {hovered.id} · {hovered.op}
          </span>
          <span>
            表达式：<code className="text-[#1D2129]">{hovered.label}</code>
          </span>
          <span>
            分区键：<code className="text-amber-700">{hovered.partitionKey}</code>
          </span>
          <span>类型：{hovered.sortType}</span>
          <span>预热期：{hovered.warmupDays} 交易日</span>
        </div>
      )}
    </div>
  );
}

export function DslStudioView({
  roleCode,
  activeRole,
  onSelectRole,
  onChangeCode,
  compileResult,
  universe,
  auditReport,
  auditLoading,
  auditError,
  onRunAudit,
  onSelectPreset,
  onGoToResearch,
  onGoToTrading,
}: DslStudioViewProps) {
  const [planTab, setPlanTab] = useState<'dag' | 'polars' | 'ops'>('dag');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(DSL_PRESETS[0].id);

  const currentCode = roleCode[activeRole];
  const lines = currentCode.split('\n');

  const handleChoosePreset = (id: string) => {
    setSelectedPresetId(id);
    onSelectPreset(id);
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[20px] font-semibold tracking-tight text-[#1D2129]">
              DSL 因子开发与防泄漏审计工作台
            </h1>
            {compileResult.ok ? (
              <StatusBadge tone="emerald">编译通过 · 零未来函数认证</StatusBadge>
            ) : (
              <StatusBadge tone="crimson">编译已拦截 · 检测到泄漏风险</StatusBadge>
            )}
          </div>
          <p className="text-[12px] text-[#6B7785] mt-1">
            安全白名单 AST 编译器（零 Python eval）· 四重静态防泄漏闸门 + DuckDB & Polars 真实数据黑盒双审计
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onGoToResearch}
            disabled={!compileResult.ok}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#F7F9FC] disabled:opacity-45 border border-[#D9DFE8] text-[#1D2129] text-[12px] font-medium transition-colors"
          >
            <span>单因子实测诊断</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#6B7785]" />
          </button>
          <button
            onClick={onGoToTrading}
            disabled={!compileResult.ok}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1664FF] hover:bg-[#0E4FE0] disabled:opacity-45 text-white text-[12px] font-medium shadow-xs transition-colors"
          >
            <span>进入交易系统回测</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Preset Toolbar */}
      <div className="enterprise-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex items-center gap-1.5 text-[12px] font-medium text-[#4E5969]">
            <Sparkles className="w-3.5 h-3.5 text-[#1664FF]" />
            模板与演练：
          </span>
          <select
            value={selectedPresetId}
            onChange={(e) => handleChoosePreset(e.target.value)}
            className="px-3 py-1.5 enterprise-input text-[12px] min-w-[260px]"
          >
            <optgroup label="生产因子与风控特征模板">
              {DSL_PRESETS.filter((p) => !p.isLeakDemo).map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.role}] {p.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="防泄漏闸门拦截演示">
              {DSL_PRESETS.filter((p) => p.isLeakDemo).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#86909C] mr-1">快捷体验拦截：</span>
          {[
            { id: 'mom_vol_neutral', label: '恢复标准动量因子', leak: false },
            { id: 'leak_lookahead', label: '测试负滞后前视', leak: true },
            { id: 'leak_anchor', label: '测试复权锚定泄漏', leak: true },
            { id: 'leak_static_table', label: '测试静态表防火墙', leak: true },
          ].map((btn) => (
            <button
              key={btn.id}
              onClick={() => handleChoosePreset(btn.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                btn.leak
                  ? 'bg-rose-50 hover:bg-rose-100/80 border-rose-200 text-rose-700'
                  : 'bg-[#F2F5FA] hover:bg-[#E7EEF9] border-[#DCE3F0] text-[#1664FF]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Two-Column Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Multi-Role DSL Editor & Static Diagnostics */}
        <div className="xl:col-span-6 space-y-4">
          <div className="enterprise-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#EEF0F5] bg-[#FAFBFD] px-3 pt-2 gap-2 overflow-x-auto">
              <div className="flex items-center gap-1">
                {ROLE_META.map((r) => {
                  const isActive = activeRole === r.id;
                  return (
                    <button
                      key={r.id}
                      onClick={() => onSelectRole(r.id)}
                      className={`px-3 py-2 text-[12px] font-medium border-b-2 transition-colors whitespace-nowrap ${
                        isActive
                          ? 'border-[#1664FF] text-[#1664FF] bg-white rounded-t-md'
                          : 'border-transparent text-[#6B7785] hover:text-[#1D2129]'
                      }`}
                    >
                      <span>{r.label}</span>
                      <span className="ml-1.5 text-[10px] font-mono opacity-70">{r.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex bg-[#FAFBFD] font-mono text-[12.5px] leading-[1.7] border-b border-[#EEF0F5]">
              <div className="py-3.5 px-3 text-right select-none text-[#94A3B8] bg-[#F2F4F8] border-r border-[#E5E8EF] min-w-[42px]">
                {lines.map((_, idx) => (
                  <div key={idx}>{idx + 1}</div>
                ))}
              </div>
              <textarea
                value={currentCode}
                onChange={(e) => onChangeCode(activeRole, e.target.value)}
                spellCheck={false}
                rows={Math.max(8, lines.length + 1)}
                className="w-full p-3.5 bg-transparent text-[#1E293B] outline-none resize-y font-mono text-[12.5px] leading-[1.7]"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 bg-white divide-x divide-[#EEF0F5]">
              {[
                { label: 'G1 白名单/静态库', status: compileResult.gateSummary.whitelist },
                { label: 'G2 因果正窗口', status: compileResult.gateSummary.causality },
                { label: 'G3 复权锚定认证', status: compileResult.gateSummary.anchorInvariance },
                { label: 'G4 类别与时钟', status: compileResult.gateSummary.typeAndClock },
              ].map((g) => (
                <div
                  key={g.label}
                  className="px-3 py-2.5 flex items-center justify-between gap-1.5 whitespace-nowrap"
                >
                  <span className="text-[11px] font-medium text-[#4E5969]">{g.label}</span>
                  {g.status === 'PASS' ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#009A29] shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" /> 通过
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#CB2634] shrink-0">
                      <XCircle className="w-3.5 h-3.5" /> 拦截
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Static Compiler Diagnostics */}
          <div className="enterprise-card">
            <div className="enterprise-card-header">
              <span className="text-[14px] font-semibold text-[#1D2129]">
                静态编译诊断与自动推导执行契约
              </span>
              <span className="text-[11px] font-mono text-[#6B7785] bg-[#F7F8FA] px-2 py-0.5 rounded border border-[#E5E8EF]">
                AST: {compileResult.canonicalHash}
              </span>
            </div>

            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E8ECF2]">
                  <div className="text-[11px] text-[#86909C]">输出锚定类型</div>
                  <div className="mt-1.5">
                    {!compileResult.ok ? (
                      <StatusBadge tone="crimson">未认证 (拦截)</StatusBadge>
                    ) : compileResult.outputSort ? (
                      <SortTypeBadge sort={compileResult.outputSort} />
                    ) : (
                      <span className="text-[#86909C]">—</span>
                    )}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E8ECF2]">
                  <div className="text-[11px] text-[#86909C]">最晚数据时钟</div>
                  <div className="mt-1.5">
                    {compileResult.effectiveClock ? (
                      <ClockBadge clock={compileResult.effectiveClock} />
                    ) : (
                      <span className="text-[#86909C]">—</span>
                    )}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E8ECF2]">
                  <div className="text-[11px] text-[#86909C]">自动前置预热期</div>
                  <div className="mt-1.5 font-mono text-[13px] font-semibold text-[#1D2129] tabular-nums">
                    {compileResult.warmupDays} 交易日
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E8ECF2]">
                  <div className="text-[11px] text-[#86909C]">CSE 子图复用</div>
                  <div className="mt-1.5 font-mono text-[13px] font-semibold text-[#1664FF] tabular-nums">
                    节省 {compileResult.cseSavedNodes} 节点
                  </div>
                </div>
              </div>

              {compileResult.earliestExecution && (
                <div className="px-3 py-2 rounded-lg bg-[#F2F7FF] border border-[#D4E4FF] text-[12px] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#4E5969] font-medium">系统推导最早合法建仓时机：</span>
                  <span className="font-mono text-[#1664FF] font-medium">
                    {compileResult.earliestExecution}
                  </span>
                </div>
              )}

              {compileResult.diagnostics.length === 0 ? (
                <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12px]">
                  <ShieldCheck className="w-4 h-4 text-[#009A29] shrink-0 mt-0.5" />
                  <span>
                    静态校验通过。有效覆盖区间{' '}
                    <strong className="font-mono">
                      {compileResult.effectiveCoverageStart} → {compileResult.effectiveCoverageEnd}
                    </strong>
                    ，匹配当前回测区间（{universe.dateStart} 至 {universe.dateEnd}）。
                  </span>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {compileResult.diagnostics.map((d, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-lg border text-[12px] space-y-1 ${
                        d.severity === 'error'
                          ? 'bg-rose-50 border-rose-200 text-rose-900'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-semibold">
                          {d.severity === 'error' ? (
                            <ShieldAlert className="w-4 h-4 text-[#CB2634]" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-600" />
                          )}
                          <span className="font-mono">
                            [{d.gate}] {d.code}
                          </span>
                        </span>
                        <span className="text-[11px] font-mono opacity-75">
                          第 {d.line} 行，第 {d.col} 列
                        </span>
                      </div>
                      <div className="leading-relaxed">{d.message}</div>
                      {d.suggestion && (
                        <div className="text-[11.5px] text-[#1664FF] font-medium pt-0.5">
                          修复建议：{d.suggestion}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {compileResult.fieldsUsed.length > 0 && (
                <div className="pt-2 border-t border-[#EEF0F5]">
                  <div className="text-[11px] font-medium text-[#86909C] mb-2">
                    本次表达式引用的白名单字段 ({compileResult.fieldsUsed.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {compileResult.fieldsUsed.map((f) => (
                      <div
                        key={f.name}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FAFBFD] border border-[#E5E8EF] text-[11px]"
                      >
                        <span className="font-mono font-semibold text-[#1664FF]">{f.name}</span>
                        <SortTypeBadge sort={f.sortType} />
                        <ClockBadge clock={f.clock} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Staged DAG & REAL Black-Box Dual Causality Audit */}
        <div className="xl:col-span-6 space-y-4">
          <div className="enterprise-card overflow-hidden">
            <div className="enterprise-card-header flex-wrap gap-2">
              <div className="flex items-center gap-1 bg-[#F2F3F5] p-1 rounded-lg">
                <button
                  onClick={() => setPlanTab('dag')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium transition-all ${
                    planTab === 'dag'
                      ? 'bg-white text-[#1664FF] shadow-xs'
                      : 'text-[#4E5969] hover:text-[#1D2129]'
                  }`}
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  <span>分层执行图 ({compileResult.dagStages.length} 阶段)</span>
                </button>
                <button
                  onClick={() => setPlanTab('polars')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium transition-all ${
                    planTab === 'polars'
                      ? 'bg-white text-[#1664FF] shadow-xs'
                      : 'text-[#4E5969] hover:text-[#1D2129]'
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span>Polars 执行计划</span>
                </button>
                <button
                  onClick={() => setPlanTab('ops')}
                  className={`px-2.5 py-1 rounded-md text-[12px] font-medium transition-all ${
                    planTab === 'ops'
                      ? 'bg-white text-[#1664FF] shadow-xs'
                      : 'text-[#4E5969] hover:text-[#1D2129]'
                  }`}
                >
                  算子白名单 ({Object.keys(OPERATOR_REGISTRY).length})
                </button>
              </div>
              <span className="text-[11px] text-[#86909C]">自动拆解时序 / 截面物化边界</span>
            </div>

            {planTab === 'dag' && <DagGraphSvg compileResult={compileResult} />}
            {planTab === 'polars' && (
              <pre className="p-4 m-0 text-[11.5px] font-mono text-[#334155] bg-[#FAFBFD] overflow-x-auto leading-relaxed max-h-[290px] overflow-y-auto">
                {compileResult.polarsPlanLines.join('\n')}
              </pre>
            )}
            {planTab === 'ops' && (
              <div className="max-h-[290px] overflow-y-auto divide-y divide-[#EEF0F5]">
                {Object.entries(OPERATOR_REGISTRY).map(([name, op]) => (
                  <div
                    key={name}
                    className="px-4 py-2 flex items-center justify-between gap-2 text-[12px] hover:bg-[#F7F9FC]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-semibold text-[#1664FF] min-w-[130px]">
                        {name}
                      </span>
                      <StatusBadge
                        tone={
                          op.stage === 'CS' || op.stage === 'GROUP'
                            ? 'cyan'
                            : op.stage === 'TS'
                              ? 'amber'
                              : 'neutral'
                        }
                      >
                        {op.stage}
                      </StatusBadge>
                      <span className="text-[#4E5969]">{op.description}</span>
                    </div>
                    <span className="text-[10.5px] font-mono text-[#86909C] shrink-0">
                      {op.anchorBehavior}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* REAL Dual Black-Box Anti-Leakage Audit Console */}
          <div className="enterprise-card">
            <div className="enterprise-card-header">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#00B42A]" />
                <span className="text-[14px] font-semibold text-[#1D2129]">
                  实库黑盒双审计（Prefix-Invariance + Re-Anchoring）
                </span>
              </div>
              <button
                onClick={onRunAudit}
                disabled={auditLoading || !compileResult.ok}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1664FF] hover:bg-[#0E4FE0] disabled:opacity-45 text-white text-[12px] font-medium transition-colors shadow-xs"
              >
                {auditLoading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                <span>{auditLoading ? 'DuckDB + Polars 审计中...' : '运行实库双审计'}</span>
              </button>
            </div>

            <div className="p-4 space-y-4">
              {auditError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[12px]">
                  审计执行失败：{auditError}
                </div>
              )}

              {!auditReport && !auditLoading && (
                <div className="p-6 rounded-lg bg-[#FAFBFD] border border-dashed border-[#D0D7E2] text-center space-y-2">
                  <div className="text-[13px] font-medium text-[#1D2129]">
                    尚未对当前表达式执行实库黑盒因果审计
                  </div>
                  <p className="text-[12px] text-[#6B7785] max-w-[460px] mx-auto">
                    点击右上角「运行实库双审计」，系统将从本机只读 <code className="text-[#1664FF]">us_equity_clean.duckdb</code> 读取真实数据，在 3 个历史切点硬截断重跑并随机缩放复权因子进行实证核验。
                  </p>
                </div>
              )}

              {auditLoading && (
                <div className="p-8 rounded-lg bg-[#FAFBFD] border border-[#E5E8EF] flex flex-col items-center justify-center gap-2.5 text-[#4E5969]">
                  <RefreshCw className="w-5 h-5 text-[#1664FF] animate-spin" />
                  <div className="text-[12.5px] font-medium">
                    正在对真实 US_Equity 面板执行 3 切点前缀截断 + 2 轮复权重锚定扰动...
                  </div>
                </div>
              )}

              {auditReport && !auditLoading && (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-[#1D2129]">
                        1. 前缀不变性实测（硬截断至历史切点 T_cut 重跑全 DAG）
                      </span>
                      <StatusBadge
                        tone={auditReport.prefixInvariance.status === 'VERIFIED' ? 'emerald' : 'crimson'}
                      >
                        {auditReport.prefixInvariance.status === 'VERIFIED'
                          ? 'prefix_invariance_verified'
                          : 'FAILED'}
                      </StatusBadge>
                    </div>
                    <div className="border border-[#E5E8EF] rounded-lg overflow-hidden">
                      <table className="w-full text-left border-collapse text-[12px] font-mono tabular-nums">
                        <thead className="bg-[#F7F8FA] text-[11px] font-sans font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                          <tr>
                            <th className="py-2 px-3">历史截断日</th>
                            <th className="py-2 px-2 text-right">核验行数</th>
                            <th className="py-2 px-2 text-right">最大误差</th>
                            <th className="py-2 px-2 text-right">NaN 差异</th>
                            <th className="py-2 px-2 text-right">实测耗时</th>
                            <th className="py-2 px-3 text-right">结论</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF0F5]">
                          {auditReport.prefixInvariance.cuts.map((c) => (
                            <tr key={c.cutDate} className="hover:bg-[#FAFBFD]">
                              <td className="py-2 px-3 text-[#1D2129]">{c.cutDate}</td>
                              <td className="py-2 px-2 text-right text-[#4E5969]">
                                {c.evaluatedRows.toLocaleString()}
                              </td>
                              <td
                                className={`py-2 px-2 text-right font-semibold ${
                                  c.maxAbsDiff === 0 ? 'text-[#009A29]' : 'text-[#CB2634]'
                                }`}
                              >
                                {c.maxAbsDiff.toExponential(1)}
                              </td>
                              <td className="py-2 px-2 text-right text-[#4E5969]">{c.nanMismatchCount}</td>
                              <td className="py-2 px-2 text-right text-[#86909C]">{c.elapsedMs}ms</td>
                              <td className="py-2 px-3 text-right">
                                <StatusBadge tone={c.status === 'PASS' ? 'emerald' : 'crimson'}>
                                  {c.status === 'PASS' ? '通过' : '失败'}
                                </StatusBadge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-[#1D2129]">
                        2. 复权重锚定实测（随机扰动未来拆股/分红缩放因子）
                      </span>
                      <StatusBadge
                        tone={auditReport.reAnchoring.status === 'VERIFIED' ? 'emerald' : 'crimson'}
                      >
                        {auditReport.reAnchoring.status === 'VERIFIED'
                          ? 'anchor_invariance_verified'
                          : 'ANCHOR LEAK'}
                      </StatusBadge>
                    </div>
                    <div className="border border-[#E5E8EF] rounded-lg overflow-hidden">
                      <table className="w-full text-left border-collapse text-[12px] font-mono tabular-nums">
                        <thead className="bg-[#F7F8FA] text-[11px] font-sans font-medium text-[#6B7785] border-b border-[#E5E8EF]">
                          <tr>
                            <th className="py-2 px-3">锚定切点</th>
                            <th className="py-2 px-2 text-right">扰动实体</th>
                            <th className="py-2 px-2">缩放分布</th>
                            <th className="py-2 px-2 text-right">实测偏差</th>
                            <th className="py-2 px-3 text-right">结论</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF0F5]">
                          {auditReport.reAnchoring.checks.map((r) => (
                            <tr key={r.cutDate} className="hover:bg-[#FAFBFD]">
                              <td className="py-2 px-3 text-[#1D2129]">{r.cutDate}</td>
                              <td className="py-2 px-2 text-right text-[#4E5969]">
                                {r.perturbedEntities.toLocaleString()}
                              </td>
                              <td className="py-2 px-2 text-[11px] text-[#6B7785]">{r.scaleRange}</td>
                              <td
                                className={`py-2 px-2 text-right font-semibold ${
                                  r.status === 'PASS' ? 'text-[#009A29]' : 'text-[#CB2634]'
                                }`}
                              >
                                {r.maxAbsDiffBeforeCut.toExponential(2)}
                              </td>
                              <td className="py-2 px-3 text-right">
                                <StatusBadge tone={r.status === 'PASS' ? 'emerald' : 'crimson'}>
                                  {r.status === 'PASS' ? '通过' : '泄漏'}
                                </StatusBadge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="px-3.5 py-2 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#4E5969]">
                    <span>
                      Polars 线程：<strong className="font-mono text-[#1D2129]">{auditReport.computeTelemetry.polarsThreads}T</strong>
                    </span>
                    <span>
                      扫描行数：<strong className="font-mono text-[#1D2129]">{auditReport.computeTelemetry.rowsScanned.toLocaleString()}</strong>
                    </span>
                    <span>
                      求值耗时：<strong className="font-mono text-[#009A29]">{auditReport.computeTelemetry.execMs} ms</strong>
                    </span>
                    <span>
                      面板内存：<strong className="font-mono text-[#1D2129]">{auditReport.computeTelemetry.peakMemoryMb} MB</strong>
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
