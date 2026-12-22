import { useEffect, useState } from 'react';
import { Bot, X, CheckCircle2, AlertCircle, Zap } from 'lucide-react';
import { researchApi, type LlmConfigSafe, type LlmTestResult, type ProviderKind } from '../api/client';

interface LlmSettingsModalProps {
  open: boolean;
  config: LlmConfigSafe | null;
  onClose: () => void;
  onSave: (payload: {
    provider: ProviderKind;
    apiKey?: string;
    baseUrl?: string;
    plannerModel?: string;
    synthesizerModel?: string;
    temperature?: number;
    batchSize?: number;
  }) => Promise<void>;
}

export function LlmSettingsModal({ open, config, onClose, onSave }: LlmSettingsModalProps) {
  const [provider, setProvider] = useState<ProviderKind>('STRUCTURED_ENGINE');
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [plannerModel, setPlannerModel] = useState('gemini-2.5-pro');
  const [synthesizerModel, setSynthesizerModel] = useState('gemini-2.5-flash');
  const [temperature, setTemperature] = useState(0.65);
  const [batchSize, setBatchSize] = useState(3);
  const [saving, setSaving] = useState(false);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<LlmTestResult | null>(null);

  useEffect(() => {
    if (open && config) {
      setProvider(config.provider);
      setApiKey('');
      setBaseUrl(config.baseUrl);
      setPlannerModel(config.plannerModel);
      setSynthesizerModel(config.synthesizerModel);
      setTemperature(config.temperature);
      setBatchSize(config.batchSize ?? 3);
      setTestResult(null);
    }
  }, [open, config]);

  if (!open) return null;

  const handleProviderChange = (p: ProviderKind) => {
    setProvider(p);
    setTestResult(null);
    if (p === 'GEMINI') {
      setPlannerModel('gemini-2.5-pro');
      setSynthesizerModel('gemini-2.5-flash');
      setBaseUrl('');
    } else if (p === 'OPENAI_COMPAT') {
      setPlannerModel('deepseek-reasoner');
      setSynthesizerModel('deepseek-chat');
      setBaseUrl('https://api.deepseek.com/v1');
    } else if (p === 'ANTHROPIC') {
      setPlannerModel('claude-sonnet-4-20250514');
      setSynthesizerModel('claude-3-5-haiku-latest');
      setBaseUrl('');
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await researchApi.testLlm({
        provider,
        apiKey: apiKey.trim() || undefined,
        baseUrl,
        plannerModel,
        synthesizerModel,
      });
      setTestResult(res);
    } catch (err) {
      setTestResult({
        ok: false,
        provider,
        model: synthesizerModel,
        latencyMs: 0,
        promptTokens: 0,
        completionTokens: 0,
        replyPreview: '',
        error: err instanceof Error ? err.message : '测试失败',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        provider,
        apiKey: apiKey.trim() || undefined,
        baseUrl,
        plannerModel,
        synthesizerModel,
        temperature,
        batchSize,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-[610px] max-w-full bg-white rounded-xl border border-[#E5E8EF] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#EEF0F5] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-[#1D2129]">多 Worker 推理引擎、批量提案与连通性测试</h2>
              <p className="text-[11.5px] text-[#86909C]">
                支持 Gemini / OpenAI 兼容 / Claude 强弱分层调度、单次批量多候选提案与周期性冷记忆反思
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-md hover:bg-[#F2F3F5] text-[#6B7785]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-[12px]">
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { id: 'STRUCTURED_ENGINE', title: '规则先验引擎 ($0 Token)', desc: '确定性金融先验 + 冷记忆 UCB1 变异，全真 DuckDB 实测' },
              {
                id: 'GEMINI',
                title: 'Google Gemini API',
                desc: config?.detectedEnvKeys.GEMINI ? '已自动检测到本机 GEMINI_API_KEY' : '支持 gemini-2.5-pro / flash',
              },
              { id: 'OPENAI_COMPAT', title: 'OpenAI 兼容接口', desc: 'DeepSeek / OpenAI / Qwen / OpenRouter / Ollama' },
              { id: 'ANTHROPIC', title: 'Anthropic Claude API', desc: 'Claude Sonnet + Haiku 分层调度' },
            ].map((item) => {
              const active = provider === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleProviderChange(item.id as ProviderKind)}
                  className={`text-left p-3 rounded-lg border transition-all ${
                    active
                      ? 'border-indigo-500 bg-indigo-50/50 ring-2 ring-indigo-500/15'
                      : 'border-[#E5E8EF] bg-white hover:border-[#C2CEDE]'
                  }`}
                >
                  <div className="font-semibold text-[#1D2129] flex items-center justify-between">
                    <span>{item.title}</span>
                    {item.id === 'GEMINI' && config?.detectedEnvKeys.GEMINI && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#009A29]" />
                    )}
                  </div>
                  <div className="text-[11px] text-[#6B7785] mt-0.5">{item.desc}</div>
                </button>
              );
            })}
          </div>

          {provider !== 'STRUCTURED_ENGINE' && (
            <div className="space-y-3 pt-2 border-t border-[#EEF0F5]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-[#4E5969]">Planner 强推理模型（反思 / 主假说）</span>
                  <input
                    value={plannerModel}
                    onChange={(e) => setPlannerModel(e.target.value)}
                    className="w-full px-3 py-1.5 enterprise-input font-mono text-[12px]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-[#4E5969]">Synthesizer 快速模型（批量合成 / 自修复）</span>
                  <input
                    value={synthesizerModel}
                    onChange={(e) => setSynthesizerModel(e.target.value)}
                    className="w-full px-3 py-1.5 enterprise-input font-mono text-[12px]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-medium text-[#4E5969]">
                  API Key（留空则自动使用本机环境变量 {provider === 'GEMINI' ? 'GEMINI_API_KEY' : ''}）
                </span>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={config?.hasApiKey ? '已检测到可用密钥，留空保持不变' : '粘贴你的 API Key'}
                  className="w-full px-3 py-1.5 enterprise-input font-mono text-[12px]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <label className="sm:col-span-2 space-y-1">
                  <span className="font-medium text-[#4E5969]">自定义 Base URL（可选）</span>
                  <input
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder="默认官方端点"
                    className="w-full px-3 py-1.5 enterprise-input font-mono text-[12px]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-[#4E5969]">单次批量提案数</span>
                  <select
                    value={batchSize}
                    onChange={(e) => setBatchSize(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 enterprise-input font-mono text-[12px]"
                  >
                    <option value={1}>1 候选 / 次</option>
                    <option value={2}>2 候选 / 次</option>
                    <option value={3}>3 候选 / 次 (推荐)</option>
                    <option value={4}>4 候选 / 次</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-[#4E5969]">Temperature</span>
                  <input
                    type="number"
                    min={0}
                    max={1.2}
                    step={0.05}
                    value={temperature}
                    onChange={(e) => setTemperature(Number(e.target.value) || 0.6)}
                    className="w-full px-3 py-1.5 enterprise-input font-mono tabular-nums text-[12px]"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Live Connectivity Test Feedback */}
          {testResult && (
            <div
              className={`p-3 rounded-lg border text-[11.5px] flex items-start gap-2 ${
                testResult.ok
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50/70 border-rose-200 text-rose-900'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 text-[#009A29] shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 space-y-0.5">
                <div className="font-semibold">
                  {testResult.ok
                    ? `连通成功 · ${testResult.model} · 延迟 ${testResult.latencyMs.toFixed(0)} ms`
                    : `连通失败 · ${testResult.model}`}
                </div>
                <div className="font-mono text-[11px] opacity-85 break-all">
                  {testResult.ok ? testResult.replyPreview : testResult.error}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#EEF0F5] bg-[#FAFBFD] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={testing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-indigo-50 border border-[#D9DFE8] text-[12px] font-medium text-[#4F46E5]"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{testing ? '探测连通性中...' : '测试连通性与延迟'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-white hover:bg-[#F2F3F5] border border-[#D9DFE8] text-[12px] font-medium text-[#4E5969]"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-white text-[12px] font-medium"
            >
              {saving ? '保存中...' : '应用配置'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
