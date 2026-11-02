import { useMemo, useState } from 'react';
import type { UnitId } from '../types';
import { units, getUnitQuestions } from '../data';
import { STATIC_DEMO } from '../config';
import { Button, Badge, Card, cn } from '../components/ui';
import { IconArrow, IconBulb, IconChat, IconCheck, IconRoute, IconTarget, IconSpark } from '../components/icons';
import type { HomeProps } from './types';

const MODE_OPTIONS = [
  { v: 'demo' as const, t: '演示模式', d: '无需密钥，使用内置分支对话' },
  { v: 'live' as const, t: '真实 AI 模式', d: '需服务端已配置模型接口' },
];

const SCAFFOLD_OPTIONS: { value: 1 | 2 | 3; title: string; desc: string }[] = [
  { value: 1, title: '完整引导', desc: '分环节追问，帮你说清错误从哪来' },
  { value: 2, title: '适度引导', desc: '只给开放式问题，由你主动提出反思' },
  { value: 3, title: '最小干预', desc: '只留一句提醒，尽量独立完成' },
];

const PRINCIPLES = [
  {
    icon: <IconTarget className="h-5 w-5" />,
    title: '先判断，再验证',
    body: '在 AI 介入之前，你先写下“我以为自己会什么”。这份原始判断会被锁定保存，之后不会被任何 AI 输出改写。',
  },
  {
    icon: <IconChat className="h-5 w-5" />,
    title: 'AI 只问，不替你答',
    body: '对话遵循苏格拉底式提问：不点破你的问题、不给答案，每次只问一个问题，直到你自己说出错误是怎么发生的。',
  },
  {
    icon: <IconRoute className="h-5 w-5" />,
    title: '脚手架会逐步撤走',
    body: '引导强度分为三级。最后一关没有 AI：你要独立完成新题、判断掌握程度、分析错误并给出改进策略。',
  },
];

export function Home({ sessions, settings, saveSettings, onStart, onResume, navigate }: HomeProps) {
  const [unitId, setUnitId] = useState<UnitId>('equilibrium');
  const [scaffold, setScaffold] = useState<1 | 2 | 3>(settings.scaffold);
  const [mode, setMode] = useState<'demo' | 'live'>(STATIC_DEMO ? 'demo' : settings.aiMode);

  const latest = useMemo(() => {
    if (!sessions.length) return null;
    return [...sessions].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0];
  }, [sessions]);

  const selected = units.find((u) => u.id === unitId)!;
  const qCount = getUnitQuestions(unitId).length;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
      {/* ---------------- Hero ---------------- */}
      <section className="grid items-center gap-10 pt-10 pb-14 sm:pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
        <div className="animate-fade-up">
          <Badge tone="info" className="mb-5">
            <IconSpark className="h-3.5 w-3.5" />
            高中化学 · 元认知训练
          </Badge>
          <h1 className="text-[34px] font-semibold leading-[1.18] tracking-tight text-ink-900 sm:text-[44px]">
            先看清自己，
            <br className="hidden sm:block" />
            再开始学<span className="text-brand-600">。</span>
          </h1>
          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink-500">
            这不是一个答疑工具，也不会直接给你解题答案。它会做一件更难的事：
            让你发现“我以为我懂了”和“我实际做到了”之间的那道缝隙，然后陪你把这道缝隙说清楚。
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button variant="primary" size="lg" onClick={() => onStart(unitId, scaffold, mode)}>
              开始本轮学习
              <IconArrow className="h-4 w-4" />
            </Button>
            {latest && (
              <Button variant="secondary" size="lg" onClick={() => onResume(latest.id)}>
                继续上次：{latest.unitName}
              </Button>
            )}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-500">
            <span className="inline-flex items-center gap-1.5">
              <IconCheck className="h-3.5 w-3.5 text-emerald-500" />
              免注册，无需 API 密钥
            </span>
            <span className="inline-flex items-center gap-1.5">
              <IconCheck className="h-3.5 w-3.5 text-emerald-500" />
              数据只存在本机浏览器
            </span>
            <span className="inline-flex items-center gap-1.5">
              <IconCheck className="h-3.5 w-3.5 text-emerald-500" />
              匿名会话编号
            </span>
          </div>
        </div>

        {/* 数据对照示意卡 */}
        <div className="relative">
          <div className="pointer-events-none absolute -inset-6 rounded-[2rem] bg-[radial-gradient(60%_60%_at_60%_30%,rgba(89,164,255,0.16),transparent)]" />
          <Card className="relative p-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-[0.16em] text-ink-500">本次对照</div>
                <div className="mt-1 text-sm font-medium text-ink-800">化学平衡 · 第 1 次学习</div>
              </div>
              <Badge tone="muted">SESSION</Badge>
            </div>

            <div className="mt-5 space-y-4">
              <CompareBar label="你的自评" value={82} tone="brand" note="“平衡常数和勒夏特列我都掌握了”" />
              <CompareBar label="实际正确率" value={58} tone="rose" note="概念辨析 4/6，典型例题 2/4" />
            </div>

            <div className="mt-5 rounded-xl bg-brand-50/80 px-4 py-3">
              <div className="flex items-start gap-2">
                <IconBulb className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                <p className="text-[13px] leading-relaxed text-ink-600">
                  “你在『平衡常数』相关题目上给了 4 分信心，但两道都错了。
                  先别急着解释——你当时是怎么判断的？”
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-5 gap-1.5">
              {['自评', '验证', '对话', '总结', '报告'].map((s, i) => (
                <div key={s} className="text-center">
                  <div
                    className={cn(
                      'mx-auto h-1.5 rounded-full',
                      i < 2 ? 'bg-brand-500' : 'bg-brand-100',
                    )}
                  />
                  <div className="mt-1.5 text-[10px] text-ink-500">{s}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </section>

      {/* ---------------- 理念 ---------------- */}
      <section className="grid gap-4 sm:grid-cols-3">
        {PRINCIPLES.map((p) => (
          <Card key={p.title} className="p-5">
            <div className="mb-3 grid h-9 w-9 place-items-center rounded-lg bg-brand-50 text-brand-600">
              {p.icon}
            </div>
            <h3 className="text-sm font-semibold text-ink-800">{p.title}</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">{p.body}</p>
          </Card>
        ))}
      </section>

      {/* ---------------- 单元选择 ---------------- */}
      <section className="mt-14">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-ink-900">选择学习单元</h2>
            <p className="mt-1 text-sm text-ink-500">
              “化学平衡”是完整演示单元；其他单元为精简单元，流程完全一致，题量较少。
            </p>
          </div>
          <span className="chip">共 {units.length} 个单元</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {units.map((u) => {
            const count = getUnitQuestions(u.id).length;
            const active = u.id === unitId;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => setUnitId(u.id)}
                aria-pressed={active}
                className={cn(
                  'group relative rounded-2xl border bg-white p-5 text-left transition-all',
                  active
                    ? 'border-brand-400 shadow-[0_0_0_4px_rgba(47,131,247,0.1)]'
                    : 'border-line hover:border-brand-200 hover:shadow-card',
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-ink-900">{u.name}</h3>
                      {u.fullDemo && <Badge tone="info">完整演示</Badge>}
                    </div>
                    <p className="mt-1 text-xs text-ink-500">{u.subtitle}</p>
                  </div>
                  <span
                    className={cn(
                      'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-white transition-colors',
                      active ? 'border-brand-500 bg-brand-500' : 'border-line bg-white',
                    )}
                  >
                    {active && <IconCheck className="h-3 w-3" strokeWidth={3} />}
                  </span>
                </div>
                <p className="mt-3 text-[13px] leading-relaxed text-ink-500 line-clamp-2">{u.description}</p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-500">
                  <span>{u.kcs.length} 个知识点</span>
                  <span>{count} 道题</span>
                  <span>5 环节苏格拉底对话</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ---------------- 本轮设置 ---------------- */}
      <section className="mt-8">
        <Card className="p-5 sm:p-6">
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <div>
              <h3 className="text-sm font-semibold text-ink-800">本轮 AI 引导强度</h3>
              <p className="mt-1 text-xs text-ink-500">
                教师演示时可以手动切换。真实使用中，这个等级会随学生独立反思的质量逐步撤走。
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {SCAFFOLD_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setScaffold(opt.value)}
                    aria-pressed={scaffold === opt.value}
                    className={cn(
                      'rounded-xl border px-3 py-3 text-left transition-all',
                      scaffold === opt.value
                        ? 'border-brand-400 bg-brand-50/60'
                        : 'border-line bg-white hover:border-brand-200',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full',
                          scaffold === opt.value ? 'bg-brand-500' : 'bg-line',
                        )}
                      />
                      <span className="text-sm font-medium text-ink-800">{opt.title}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-500">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:border-l lg:border-line lg:pl-6">
              <h3 className="text-sm font-semibold text-ink-800">运行模式</h3>
              <div className="mt-3 space-y-2">
                {MODE_OPTIONS.filter((m) => !STATIC_DEMO || m.v === 'demo').map((m) => (
                  <button
                    key={m.v}
                    type="button"
                    onClick={() => setMode(m.v)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors',
                      mode === m.v ? 'border-brand-400 bg-brand-50/60' : 'border-line bg-white hover:border-brand-200',
                    )}
                  >
                    <span
                      className={cn(
                        'grid h-4 w-4 place-items-center rounded-full border',
                        mode === m.v ? 'border-brand-500 bg-brand-500 text-white' : 'border-line',
                      )}
                    >
                      {mode === m.v && <IconCheck className="h-2.5 w-2.5" strokeWidth={4} />}
                    </span>
                    <span>
                      <span className="block text-sm font-medium text-ink-800">{m.t}</span>
                      <span className="block text-[11px] text-ink-500">{m.d}</span>
                    </span>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-ink-500">
                {STATIC_DEMO ? (
                  '当前是纯前端演示版：学习流程全部离线可用，不连接任何模型接口。'
                ) : (
                  <>
                    真实模式需要服务端代理配置，密钥不会写入前端代码。
                    <button
                      type="button"
                      className="ml-1 text-brand-600 underline-offset-2 hover:underline"
                      onClick={() => navigate('#/settings')}
                    >
                      去配置
                    </button>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
            <p className="text-xs text-ink-500">
              即将开始：<span className="font-medium text-ink-700">{selected.name}</span> ·{' '}
              {selected.kcs.length} 个知识点 · {qCount} 道题 ·{' '}
              {SCAFFOLD_OPTIONS.find((o) => o.value === scaffold)?.title}
            </p>
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                saveSettings({ scaffold, aiMode: mode });
                onStart(unitId, scaffold, mode);
              }}
            >
              进入自我评价
              <IconArrow className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      </section>

      {/* ---------------- 页脚说明 ---------------- */}
      <section className="mt-12 grid gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-ink-800">这个系统会记录什么</h3>
          <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-ink-500">
            <li>· 你在 AI 介入前的自我评价与信心程度</li>
            <li>· 每道题的作答、信心、用时与判分</li>
            <li>· AI 对话全文，以及你独立完成的反思文本</li>
            <li>· 无 AI 迁移测试的结果</li>
          </ul>
        </Card>
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-ink-800">不会记录什么</h3>
          <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-ink-500">
            <li>· 姓名、学号、学校、班级等身份信息</li>
            <li>· 任何上传到云端的内容（演示模式完全本地运行）</li>
            <li>· 你随时可以在“数据与设置”中导出或清除全部数据</li>
          </ul>
        </Card>
      </section>
    </div>
  );
}

function CompareBar({
  label,
  value,
  tone,
  note,
}: {
  label: string;
  value: number;
  tone: 'brand' | 'rose';
  note: string;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-xs text-ink-600">{label}</span>
        <span className={cn('text-sm font-semibold', tone === 'brand' ? 'text-brand-700' : 'text-rose-600')}>
          {value}
          <span className="ml-0.5 text-[10px] font-normal text-ink-500">分</span>
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-brand-50">
        <div
          className={cn('h-full rounded-full', tone === 'brand' ? 'bg-brand-500' : 'bg-rose-400')}
          style={{ width: `${value}%` }}
        />
      </div>
      <p className="mt-1 text-[11px] text-ink-500">{note}</p>
    </div>
  );
}