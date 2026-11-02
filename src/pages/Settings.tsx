import { useEffect, useState } from 'react';
import type { AppSettings, LiveProviderStatus, Question, Session } from '../types';
import { STEP_ORDER, STORAGE_KEYS, clearAllData } from '../lib/storage';
import { exportAllJson, exportResponsesCsv, exportSessionsCsv } from '../lib/export';
import { Badge, Button, Callout, Card, Modal, SectionHeading, cn } from '../components/ui';
import {
  IconAlert,
  IconArrow,
  IconCheck,
  IconDownload,
  IconLock,
  IconSettings,
  IconSpark,
  IconTrash,
} from '../components/icons';
import { LiveAiError, configureProvider, fetchProviderStatus, resetProvider } from '../ai/client';
import { STATIC_DEMO } from '../config';

const STEP_LABELS: Record<string, string> = {
  self: '自我评价',
  verify: '知识验证',
  chat: 'AI 反思',
  reflect: '独立总结',
  report: '学习报告',
};

export interface SettingsProps {
  sessions: Session[];
  settings: AppSettings;
  saveSettings: (patch: Partial<AppSettings>) => void;
  navigate: (path: string) => void;
  onOpenSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onClearAll: () => void;
  questions: Question[];
  storageWarning: string | null;
}

export function SettingsPage({
  sessions,
  settings,
  saveSettings,
  navigate,
  onOpenSession,
  onDeleteSession,
  onClearAll,
  questions,
  storageWarning,
}: SettingsProps) {
  const [status, setStatus] = useState<LiveProviderStatus | null>(null);
  const [baseUrl, setBaseUrl] = useState(settings.live.baseUrl);
  const [model, setModel] = useState(settings.live.model);
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  useEffect(() => {
    if (STATIC_DEMO) return; // 纯前端演示版没有 /api，跳过探测
    void fetchProviderStatus().then(setStatus);
  }, []);

  const sizeKb = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SESSIONS_KEY) || '';
      return Math.max(1, Math.round(new Blob([raw]).size / 1024));
    } catch {
      return 0;
    }
  })();

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const next = await configureProvider({ baseUrl, model, apiKey });
      setStatus(next);
      saveSettings({ live: { baseUrl, model }, aiMode: 'live' });
      setApiKey('');
      setMessage({
        tone: 'good',
        text: '接口验证通过，配置已在本机服务端生效。现在可以切到真实 AI 模式了。',
      });
    } catch (err) {
      setMessage({
        tone: 'bad',
        text: err instanceof LiveAiError ? err.message : `配置失败：${(err as Error).message}`,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-20 sm:px-6">
      <div className="pt-8">
        <SectionHeading
          eyebrow="研究与设置"
          title="数据与设置"
          desc="这一页面向教师或研究者：配置真实模型接口、查看本机保存的会话、导出或清除数据。"
        />
      </div>

      {storageWarning && (
        <Callout tone="bad" title="本地存储出现异常" icon={<IconAlert className="h-4 w-4" />} className="mb-4">
          {storageWarning}
        </Callout>
      )}

      {/* AI 接口 */}
      {STATIC_DEMO ? (
        <Callout tone="info" title="纯前端演示版" icon={<IconLock className="h-4 w-4" />} className="mb-4">
          这个版本由静态文件直接提供，没有后端代理，因此固定使用演示模式。六个模块、学习报告与数据导出全部可用，
          学生的数据只保存在各自的浏览器里。
        </Callout>
      ) : (
      <Card className="mb-4 p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-900">
            <IconSpark className="h-4 w-4 text-brand-600" />
            真实 AI 模式
          </h3>
          <Badge tone={status?.configured ? 'good' : 'muted'}>
            {status?.configured ? (
              <>
                <IconCheck className="h-3 w-3" />
                已配置 · {status.source === 'server-env' ? '服务端环境变量' : '运行时配置'}
              </>
            ) : (
              '未配置 · 当前使用演示模式'
            )}
          </Badge>
        </div>

        <p className="text-[12.5px] leading-relaxed text-ink-600">
          {status?.canConfigure === false
            ? '本部署的模型接口由服务端环境变量固定提供，页面上不开放修改，所有访客共用同一份配置。'
            : '系统通过本机 Node 服务代理调用 OpenAI 兼容接口。密钥只存在于服务端进程内存（或服务端 .env），不会写进前端代码，也不会存进浏览器 localStorage。'}
        </p>

        {status?.canConfigure === false ? (
          <div className="mt-4 rounded-xl border border-line bg-mist/70 px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12.5px] text-ink-700">
              <span>
                接口地址：
                <span className="font-mono text-[11.5px] text-ink-800">{status.baseUrl || '未配置'}</span>
              </span>
              <span>
                模型：
                <span className="font-mono text-[11.5px] text-ink-800">{status.model || '未配置'}</span>
              </span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
              未配置时系统会自动使用演示模式，学生端不受影响。如需更换模型，请修改服务端环境变量后重启服务。
            </p>
          </div>
        ) : (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="baseUrl">
                  接口地址
                </label>
                <input
                  id="baseUrl"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.deepseek.com/v1"
                  className="mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100"
                />
              </div>
              <div>
                <label className="label" htmlFor="model">
                  模型名称
                </label>
                <input
                  id="model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="deepseek-chat"
                  className="mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="apiKey">
                  API 密钥
                </label>
                <input
                  id="apiKey"
                  type="password"
                  autoComplete="off"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={status?.configured ? '已配置。如要更换，请重新填写' : 'sk-...'}
                  className="mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100"
                />
                <p className="mt-1.5 text-[11px] text-ink-500">
                  保存时会先做一次最小请求验证连通性；验证失败会明确报错，不会伪装成可用。
                </p>
              </div>
            </div>

            {message && (
              <div
                className={cn(
                  'mt-3 rounded-xl border px-3.5 py-2.5 text-[12.5px]',
                  message.tone === 'good'
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                    : 'border-rose-200 bg-rose-50/70 text-rose-800',
                )}
              >
                {message.text}
              </div>
            )}
          </>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {status?.canConfigure !== false && (
            <Button variant="primary" size="md" onClick={save} disabled={busy || !apiKey.trim()}>
              {busy ? '正在验证…' : '保存并测试连接'}
            </Button>
          )}
          {status?.configured && status.source === 'runtime' && status.canConfigure !== false && (
            <Button
              variant="danger"
              size="md"
              onClick={async () => {
                await resetProvider();
                setStatus(await fetchProviderStatus());
                setMessage({ tone: 'good', text: '已清除运行时配置。' });
              }}
            >
              清除运行时配置
            </Button>
          )}
          <span className="text-[11px] text-ink-500">
            当前模式：
            {settings.aiMode === 'live' ? '真实 AI（失败会提示切换）' : '演示模式'}
          </span>
        </div>
      </Card>
      )}

      {/* 默认设置 */}
      <Card className="mb-4 p-5 sm:p-6">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-900">
          <IconSettings className="h-4 w-4 text-brand-600" />
          默认设置（用于新建会话）
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="text-[11px] font-medium text-ink-600">默认引导强度</div>
            <div className="mt-2 flex gap-1.5">
              {[
                { v: 1 as const, t: '完整引导' },
                { v: 2 as const, t: '适度引导' },
                { v: 3 as const, t: '最小干预' },
              ].map((o) => (
                <button
                  key={o.v}
                  type="button"
                  onClick={() => saveSettings({ scaffold: o.v })}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 text-xs transition-colors',
                    settings.scaffold === o.v
                      ? 'border-brand-400 bg-brand-50 text-brand-700'
                      : 'border-line bg-white text-ink-600 hover:border-brand-200',
                  )}
                >
                  {o.t}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-ink-600">默认运行模式</div>
            <div className="mt-2 flex gap-1.5">
              {[
                { v: 'demo' as const, t: '演示模式' },
                { v: 'live' as const, t: '真实 AI' },
              ]
                .filter((o) => !STATIC_DEMO || o.v === 'demo')
                .map((o) => (
                <button
                  key={o.v}
                  type="button"
                  onClick={() => saveSettings({ aiMode: o.v })}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 text-xs transition-colors',
                    settings.aiMode === o.v
                      ? 'border-brand-400 bg-brand-50 text-brand-700'
                      : 'border-line bg-white text-ink-600 hover:border-brand-200',
                  )}
                >
                  {o.t}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* 数据 */}
      <Card className="mb-4 p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-900">
            <IconDownload className="h-4 w-4 text-brand-600" />
            本机数据（{sessions.length} 个会话 · 约 {sizeKb} KB）
          </h3>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => exportSessionsCsv(sessions, questions)}>
              <IconDownload className="h-3.5 w-3.5" />
              会话汇总 CSV
            </Button>
            <Button size="sm" variant="secondary" onClick={() => exportResponsesCsv(sessions, questions)}>
              <IconDownload className="h-3.5 w-3.5" />
              答题明细 CSV
            </Button>
            <Button size="sm" variant="secondary" onClick={() => exportAllJson(sessions, questions)}>
              <IconDownload className="h-3.5 w-3.5" />
              完整 JSON
            </Button>
          </div>
        </div>

        {sessions.length === 0 ? (
          <p className="rounded-xl bg-mist px-4 py-6 text-center text-sm text-ink-500">
            还没有任何学习记录。回到首页开始一轮学习吧。
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-ink-500">
                  <th className="py-2 pr-3 font-medium">会话编号</th>
                  <th className="py-2 pr-3 font-medium">单元</th>
                  <th className="py-2 pr-3 font-medium">进度</th>
                  <th className="py-2 pr-3 font-medium">更新时间</th>
                  <th className="py-2 font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {[...sessions]
                  .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
                  .map((s) => (
                    <tr key={s.id} className="border-b border-line/70 last:border-0">
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-ink-600">{s.id}</td>
                      <td className="py-2.5 pr-3 text-[12.5px] text-ink-800">{s.unitName}</td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-ink-600">
                            {STEP_LABELS[s.currentStep] ?? s.currentStep}
                          </span>
                          <span className="text-[10px] text-ink-500">
                            ({s.completedSteps.filter((x) => STEP_ORDER.includes(x)).length}/5)
                          </span>
                          {s.transfer?.completedAt && <Badge tone="info">迁移已完成</Badge>}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-[11px] text-ink-500">
                        {new Date(s.updatedAt).toLocaleString('zh-CN', {
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenSession(s.id)}
                            className="rounded-md px-2 py-1 text-[11px] text-brand-600 hover:bg-brand-50"
                          >
                            打开
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(s.id)}
                            className="rounded-md px-2 py-1 text-[11px] text-ink-500 hover:bg-rose-50 hover:text-rose-600"
                          >
                            删除
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <p className="text-[11px] leading-relaxed text-ink-500">
            导出文件不含姓名、学号等身份信息；CSV 已加 BOM，可直接用 Excel 打开。
          </p>
          <Button variant="danger" size="sm" onClick={() => setConfirmClear(true)}>
            <IconTrash className="h-3.5 w-3.5" />
            清除全部数据
          </Button>
        </div>
      </Card>

      {/* 隐私 */}
      <Card className="p-5 sm:p-6">
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-900">
          <IconLock className="h-4 w-4 text-brand-600" />
          数据与隐私说明
        </h3>
        <ul className="space-y-1.5 text-[12.5px] leading-relaxed text-ink-600">
          <li>· 所有学习数据默认保存在当前浏览器的 localStorage 中，不上传云端。</li>
          <li>· 每次学习自动生成匿名会话编号，不收集姓名、学号、学校、班级。</li>
          <li>· 切换浏览器、清理浏览器数据或使用无痕模式会导致记录丢失，请及时导出。</li>
          <li>· 真实 AI 模式下，学生的自评与答题摘要会发送到你所配置的模型接口；演示模式完全离线。</li>
          <li>· 数据采集遵循最小必要原则，仅用于教学反思与研究分析。</li>
        </ul>
      </Card>

      <Modal
        open={confirmClear}
        title="清除全部本机数据？"
        onClose={() => setConfirmClear(false)}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setConfirmClear(false)}>
              取消
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                clearAllData();
                setConfirmClear(false);
                onClearAll();
              }}
            >
              确认清除
            </Button>
          </>
        }
      >
        这会删除本机保存的所有会话、对话记录与反思文本，且无法恢复。
        如果这些数据还要用于研究分析，请先导出 CSV 或 JSON。
      </Modal>

      <Modal
        open={!!pendingDelete}
        title="删除这个会话？"
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setPendingDelete(null)}>
              取消
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                if (pendingDelete) onDeleteSession(pendingDelete);
                setPendingDelete(null);
              }}
            >
              删除
            </Button>
          </>
        }
      >
        会话 {pendingDelete} 的所有数据将被删除，且无法恢复。
      </Modal>

      <div className="mt-6 flex justify-center">
        <Button variant="ghost" size="sm" onClick={() => navigate('#/')}>
          <IconArrow className="h-3.5 w-3.5 rotate-180" />
          回到首页
        </Button>
      </div>
    </div>
  );
}