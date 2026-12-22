import { useCallback, useEffect, useState } from 'react';
import {
  Cpu,
  ShieldCheck,
  Brain,
  History,
  Layers,
  ExternalLink,
  Bot,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  researchApi,
  type AdmittedFactor,
  type ColdMemoryDossier,
  type CorrelationMatrix,
  type GraveyardItem,
  type ProviderKind,
  type StatusSnapshot,
  type TrialRecord,
  type UniverseTier,
  type WorkerColdMemorySummary,
} from './api/client';
import { PodControlView } from './components/PodControlView';
import { FactorVaultView } from './components/FactorVaultView';
import { ColdMemoryView } from './components/ColdMemoryView';
import { TrialLedgerView } from './components/TrialLedgerView';
import { MultiSleeveView } from './components/MultiSleeveView';
import { LlmSettingsModal } from './components/LlmSettingsModal';

type Section = 'pods' | 'vault' | 'memory' | 'ledger' | 'combiner';

const NAV_ITEMS: Array<{ id: Section; step: string; title: string; sub: string; icon: typeof Cpu }> = [
  { id: 'pods', step: '01', title: '多专家 Pod 调度室', sub: 'W1–W7 并发挖掘 · 三级漏斗', icon: Cpu },
  { id: 'vault', step: '02', title: '晋级因子库 & Gate B', sub: 'L3/L4 人工解锁 · 正交矩阵', icon: ShieldCheck },
  { id: 'memory', step: '03', title: '单 Worker 冷记忆对照', sub: '正反差分 · 算子计分 · 谱系', icon: Brain },
  { id: 'ledger', step: '04', title: '全局试验账本 & 墓碑', sub: 'N_global DSR · 脱敏信封', icon: History },
  { id: 'combiner', step: '05', title: '多袖套组合与内部轧差', sub: 'ERC 配权 · 降换手省成本', icon: Layers },
];

export function App() {
  const [section, setSection] = useState<Section>('pods');
  const [status, setStatus] = useState<StatusSnapshot | null>(null);
  const [online, setOnline] = useState(false);

  const [factors, setFactors] = useState<AdmittedFactor[]>([]);
  const [corrMatrix, setCorrMatrix] = useState<CorrelationMatrix | null>(null);
  const [corrLoading, setCorrLoading] = useState(false);

  const [trials, setTrials] = useState<TrialRecord[]>([]);
  const [graveyard, setGraveyard] = useState<GraveyardItem[]>([]);
  const [trialWorkerFilter, setTrialWorkerFilter] = useState('');

  const [memSummaries, setMemSummaries] = useState<WorkerColdMemorySummary[]>([]);
  const [selectedMemWorker, setSelectedMemWorker] = useState('W1_MOMENTUM');
  const [memDossier, setMemDossier] = useState<ColdMemoryDossier | null>(null);
  const [memLoading, setMemLoading] = useState(false);

  const [llmModalOpen, setLlmModalOpen] = useState(false);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  const showToast = useCallback((tone: 'success' | 'error', msg: string) => {
    setToast({ tone, msg });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const refreshAll = useCallback(async () => {
    try {
      const [st, lib, tr] = await Promise.all([
        researchApi.getStatus(),
        researchApi.getLibrary(),
        researchApi.getTrials(trialWorkerFilter || undefined),
      ]);
      setStatus(st);
      setFactors(lib.factors);
      setTrials(tr.trials);
      setGraveyard(tr.graveyard);
      setOnline(true);
    } catch {
      setOnline(false);
    }
  }, [trialWorkerFilter]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Poll fast (1.5s) while running, gentle (4s) while idle, and always refresh on tab change
  useEffect(() => {
    void refreshAll();
  }, [section, refreshAll]);

  useEffect(() => {
    const iv = setInterval(() => {
      void refreshAll();
    }, status?.running ? 1500 : 4000);
    return () => clearInterval(iv);
  }, [status?.running, refreshAll]);

  const handleRefreshCorr = useCallback(async () => {
    setCorrLoading(true);
    try {
      const mat = await researchApi.getLibraryCorrelation();
      setCorrMatrix(mat);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '计算相关性矩阵失败');
    } finally {
      setCorrLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (section === 'vault' && factors.length >= 2 && !corrMatrix && !corrLoading) {
      void handleRefreshCorr();
    }
  }, [section, factors.length, corrMatrix, corrLoading, handleRefreshCorr]);

  const handleStart = async () => {
    try {
      await researchApi.startOrchestrator();
      showToast('success', '已启动多专家 Pod 并行因子挖掘');
      await refreshAll();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '启动失败');
    }
  };

  const handleStop = async () => {
    try {
      await researchApi.stopOrchestrator();
      showToast('success', '已发送停止指令，等待当前批次退出');
      await refreshAll();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '停止失败');
    }
  };

  const refreshMemory = useCallback(async (workerId: string) => {
    setMemLoading(true);
    try {
      const [sums, dos] = await Promise.all([
        researchApi.getMemorySummaries(),
        researchApi.getWorkerMemory(workerId),
      ]);
      setMemSummaries(sums.workers);
      setMemDossier(dos);
    } catch {
      // ignore transient offline
    } finally {
      setMemLoading(false);
    }
  }, []);

  useEffect(() => {
    if (section === 'memory') {
      void refreshMemory(selectedMemWorker);
    }
  }, [section, selectedMemWorker, refreshMemory]);

  const handleReset = async (preserveColdMemory: boolean) => {
    const msg = preserveColdMemory
      ? '确认清空当前试验进度并开启新会话，同时【保留】各 Worker 积累的冷记忆正反对照经验？'
      : '确认彻底清空当前研究账本、入库因子和全部冷记忆？';
    if (!window.confirm(msg)) return;
    try {
      await researchApi.resetOrchestrator(preserveColdMemory);
      setCorrMatrix(null);
      setMemDossier(null);
      showToast(
        'success',
        preserveColdMemory
          ? '已开启新会话（完整保留各 Worker 冷记忆正反对照库）'
          : '已彻底清空研究账本与所有 Worker 冷记忆'
      );
      await refreshAll();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '重置失败');
    }
  };

  const handlePatchPod = async (
    workerId: string,
    body: {
      enabled?: boolean;
      budget?: number;
      universeTier?: UniverseTier;
      strictCostGate?: boolean;
    }
  ) => {
    try {
      await researchApi.patchPod(workerId, body);
      await refreshAll();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '更新 Pod 配置失败');
    }
  };

  const handleSaveLlm = async (payload: {
    provider: ProviderKind;
    apiKey?: string;
    baseUrl?: string;
    plannerModel?: string;
    synthesizerModel?: string;
    temperature?: number;
    batchSize?: number;
  }) => {
    await researchApi.updateLlmConfig(payload);
    showToast('success', `已切换推理引擎为 ${payload.provider}（批量 ${payload.batchSize ?? 3}x）`);
    await refreshAll();
  };

  const handleUnlockTier = async (factorId: string, tier: 'L3' | 'L4') => {
    try {
      const rep = await researchApi.unlockBlindTier(factorId, tier);
      showToast(
        rep.status === 'PASS' ? 'success' : 'error',
        `${factorId} [${tier}] 盲测结果：${rep.status}（Rank IC=${rep.rankIc.toFixed(4)}）`
      );
      await refreshAll();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '解锁失败');
    }
  };

  const handlePromoteFactor = async (factorId: string, promoted: boolean) => {
    try {
      await researchApi.promoteFactor(factorId, promoted);
      showToast('success', promoted ? `${factorId} 已收入永久生产金库（重置会话永不删除）` : `${factorId} 已移出永久生产金库`);
      await refreshAll();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '归档失败');
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F5F7FA] text-[#1D2129]">
      {/* Enterprise Top Bar (Port 5174 Identity) */}
      <header className="h-[52px] shrink-0 border-b border-[#E5E8EF] bg-white px-4 flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#4F46E5] to-[#1664FF] flex items-center justify-center shadow-xs">
              <Cpu className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-[15px] tracking-tight text-[#1D2129]">
              AlphaResearcher
            </span>
            <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
              Multi-Pod Factory · :5174
            </span>
          </div>

          <div className="h-4 w-[1px] bg-[#E5E8EF] shrink-0" />

          <div className="hidden md:flex items-center gap-2 text-[12px] text-[#4E5969]">
            <span className={`w-2 h-2 rounded-full ${online ? 'bg-[#00B42A]' : 'bg-rose-500'}`} />
            <span>
              {online
                ? `端口 8001 调度内核在线 · US_Equity ${status?.dbWatermark ?? ''}`
                : '端口 8001 调度内核离线'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setLlmModalOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#F7F9FC] hover:bg-[#EDF2FA] border border-[#E5E8EF] text-[12px] font-medium text-[#4E5969]"
          >
            <Bot className="w-3.5 h-3.5 text-[#4F46E5]" />
            <span>{status?.llmConfig.provider ?? 'STRUCTURED_ENGINE'}</span>
          </button>

          <a
            href="http://127.0.0.1:5173/"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#EFF6FF] hover:bg-[#E0EEFF] border border-[#BFDBFE] text-[12px] font-medium text-[#1664FF]"
          >
            <span>打开 5173 回测台</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </header>

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Navigation */}
        <aside className="w-[236px] shrink-0 border-r border-[#E5E8EF] bg-white flex flex-col justify-between p-2.5">
          <nav className="space-y-1">
            <div className="px-2.5 py-1.5 text-[11px] font-medium text-[#86909C]">
              多专家因子挖掘工作流
            </div>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setSection(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                    active
                      ? 'bg-indigo-50 text-[#4F46E5]'
                      : 'text-[#4E5969] hover:bg-[#F7F8FA] hover:text-[#1D2129]'
                  }`}
                >
                  <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-[#4F46E5]' : 'text-[#86909C]'}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-mono opacity-65">{item.step}</span>
                      <span className={`text-[13px] truncate ${active ? 'font-semibold' : 'font-medium text-[#1D2129]'}`}>
                        {item.title}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#86909C] truncate mt-0.5">{item.sub}</div>
                  </div>
                </button>
              );
            })}
          </nav>

          <div className="p-3 rounded-lg bg-[#F7F9FC] border border-[#E5E8EF] text-[11px] space-y-1">
            <div className="font-semibold text-[#1D2129]">物理架构隔离说明</div>
            <div className="text-[#6B7785] leading-snug">
              本系统（:5174 / :8001）与回测工作台（:5173 / :8000）完全独立；晋级因子以标准{' '}
              <code>.afproj.json</code> 落盘互通。
            </div>
          </div>
        </aside>

        <main className="flex-1 min-w-0 overflow-y-auto bg-[#F5F7FA]">
          <div className="max-w-[1600px] mx-auto p-5">
            {section === 'pods' && (
              <PodControlView
                status={status}
                onStart={() => void handleStart()}
                onStop={() => void handleStop()}
                onReset={(preserve) => void handleReset(preserve)}
                onOpenLlmModal={() => setLlmModalOpen(true)}
                onPatchPod={(wid, b) => void handlePatchPod(wid, b)}
                onGoToVault={() => setSection('vault')}
                onInspectWorkerMemory={(wid) => {
                  setSelectedMemWorker(wid);
                  setSection('memory');
                }}
              />
            )}
            {section === 'vault' && (
              <FactorVaultView
                factors={factors}
                corrMatrix={corrMatrix}
                corrLoading={corrLoading}
                onRefreshCorr={() => void handleRefreshCorr()}
                onUnlockTier={handleUnlockTier}
                onPromoteFactor={handlePromoteFactor}
              />
            )}
            {section === 'memory' && (
              <ColdMemoryView
                summaries={memSummaries}
                selectedWorkerId={selectedMemWorker}
                dossier={memDossier}
                loading={memLoading}
                onSelectWorker={setSelectedMemWorker}
                onRefresh={() => void refreshMemory(selectedMemWorker)}
              />
            )}
            {section === 'ledger' && (
              <TrialLedgerView
                trials={trials}
                graveyard={graveyard}
                globalTrials={status?.globalTrials ?? 0}
                selectedWorker={trialWorkerFilter}
                onChangeWorker={setTrialWorkerFilter}
              />
            )}
            {section === 'combiner' && <MultiSleeveView factors={factors} />}
          </div>
        </main>
      </div>

      <footer className="h-[28px] shrink-0 border-t border-[#E5E8EF] bg-white px-4 flex items-center justify-between text-[11px] text-[#86909C] whitespace-nowrap overflow-hidden">
        <span>AlphaResearcher Multi-Pod Factory (:5174 → :8001) · 只读复用 AlphaFinder 裁判内核</span>
        <span>
          全局试验 #{status?.globalTrials ?? 0} · 已入库 {status?.admittedTotal ?? 0} 个正交因子
        </span>
      </footer>

      <LlmSettingsModal
        open={llmModalOpen}
        config={status?.llmConfig ?? null}
        onClose={() => setLlmModalOpen(false)}
        onSave={handleSaveLlm}
      />

      {toast && (
        <div className="fixed bottom-10 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-[#E5E8EF] shadow-lg text-[12.5px] font-medium text-[#1D2129]">
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#00B42A] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-[#F53F3F] shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}

export default App;
