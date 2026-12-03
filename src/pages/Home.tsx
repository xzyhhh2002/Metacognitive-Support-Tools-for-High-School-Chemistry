import { useMemo, useState } from 'react';
import type { UnitId } from '../types';
import { units, getUnitQuestions } from '../data';
import { PRESET_PAPER, paperCoverage } from '../data/paper';
import { loadReviews } from '../lib/reviewStore';
import { STATIC_DEMO } from '../config';
import { Button, Badge, Card, cn } from '../components/ui';
import { IconArrow, IconCamera, IconCheck, IconPaper, IconSettings, IconTarget } from '../components/icons';
import type { HomeProps } from './types';

const SCAFFOLD_OPTIONS: { value: 1 | 2 | 3; title: string; desc: string }[] = [
  { value: 1, title: '完整引导', desc: '分环节追问' },
  { value: 2, title: '适度引导', desc: '只给开放问题' },
  { value: 3, title: '最小干预', desc: '尽量独立完成' },
];

const MODE_OPTIONS = [
  { v: 'demo' as const, t: '演示模式', d: '无需密钥' },
  { v: 'live' as const, t: '真实 AI', d: '需服务端配置' },
];

export function Home({ sessions, settings, saveSettings, onStart, onResume, navigate }: HomeProps) {
  const [unitId, setUnitId] = useState<UnitId>('equilibrium');
  const [scaffold, setScaffold] = useState<1 | 2 | 3>(settings.scaffold);
  const [mode, setMode] = useState<'demo' | 'live'>(STATIC_DEMO ? 'demo' : settings.aiMode);
  const [showUnitPanel, setShowUnitPanel] = useState(false);

  const latest = useMemo(() => {
    if (!sessions.length) return null;
    return [...sessions].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0];
  }, [sessions]);

  const openReview = useMemo(() => loadReviews().find((r) => r.stage !== 'done'), []);
  const selected = units.find((u) => u.id === unitId)!;
  const qCount = getUnitQuestions(unitId).length;
  const coverage = paperCoverage();

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-16 sm:px-6">
      {/* ---------------- 主入口 ---------------- */}
      <section className="pt-8 sm:pt-12">
        <Badge tone="info" className="mb-4">
          高中化学 · 元认知训练
        </Badge>
        <h1 className="text-[28px] font-semibold leading-[1.2] tracking-tight text-ink-900 sm:text-[38px]">
          先看清自己，
          <br className="hidden sm:block" />
          再开始学<span className="text-brand-600">。</span>
        </h1>
        <p className="mt-3 max-w-md text-[14px] leading-relaxed text-ink-500 sm:text-[15px]">
          AI 只提问、不给答案，差距留给你自己说清楚。
        </p>

        {/* 主入口：复盘一道错题 */}
        <Card className="mt-5 border-brand-300 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
              <IconPaper className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-ink-900">复盘一道错题</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-ink-500">
                老师讲评过的题，回家再看一遍：说出当时为什么这么选，再练一道同类题。
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Button
              variant="primary"
              size="lg"
              data-role="home-review-photo"
              className="w-full"
              onClick={() => navigate('#/review/upload')}
            >
              <IconCamera className="h-4 w-4" />
              拍照或上传错题
            </Button>
            <Button
              variant="secondary"
              size="lg"
              data-role="home-review-paper"
              className="w-full"
              onClick={() => navigate('#/review/paper')}
            >
              <IconPaper className="h-4 w-4" />
              从老师的试卷选题
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-500">
            <span>预置试卷 {PRESET_PAPER.questions.length} 题</span>
            <span>可匹配练习 {coverage.linked} 题</span>
            {openReview?.subject && (
              <button
                type="button"
                className="text-brand-600 hover:underline"
                data-role="home-resume-review"
                onClick={() => navigate('#/review')}
              >
                继续上次的复盘
              </button>
            )}
          </div>
        </Card>

        {/* 次入口：检查单元掌握情况 */}
        <Card className="mt-3 p-5">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mist text-ink-600">
              <IconTarget className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-ink-900">检查单元掌握情况</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-ink-500">
                完整的六步训练：自评 → 验证 → AI 对话 → 独立反思 → 报告 → 无 AI 迁移测试。
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="md"
              data-role="home-check-unit"
              onClick={() => {
                saveSettings({ scaffold, aiMode: mode });
                onStart(unitId, scaffold, mode);
              }}
            >
              进入单元训练
              <IconArrow className="h-4 w-4" />
            </Button>
            {latest && (
              <Button variant="ghost" size="md" onClick={() => onResume(latest.id)}>
                继续上次：{latest.unitName}
              </Button>
            )}
            <button
              type="button"
              className="text-[11px] text-ink-500 hover:text-brand-700"
              onClick={() => setShowUnitPanel((v) => !v)}
            >
              {showUnitPanel ? '收起设置' : '选单元 / 引导强度'}
            </button>
          </div>

          {showUnitPanel && (
            <div className="mt-4 border-t border-line pt-4">
              <div className="label mb-2">学习单元</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {units.map((u) => {
                  const count = getUnitQuestions(u.id).length;
                  const active = u.id === unitId;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      data-role={`unit-${u.id}`}
                      aria-pressed={active}
                      onClick={() => setUnitId(u.id)}
                      className={cn(
                        'rounded-xl border px-3 py-2.5 text-left transition-colors',
                        active ? 'border-brand-400 bg-brand-50/70' : 'border-line bg-white hover:border-brand-200',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-ink-800">{u.name}</span>
                        {active && <IconCheck className="h-3.5 w-3.5 text-brand-600" strokeWidth={3} />}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-ink-500">
                        <span>{u.kcs.length} 个知识点</span>
                        <span>{count} 道题</span>
                        {u.fullDemo && <span className="text-brand-600">完整演示</span>}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="label mb-2">引导强度</div>
                  <div className="grid grid-cols-3 gap-2">
                    {SCAFFOLD_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={scaffold === opt.value}
                        onClick={() => setScaffold(opt.value)}
                        className={cn(
                          'rounded-xl border px-2 py-2 text-left transition-colors',
                          scaffold === opt.value ? 'border-brand-400 bg-brand-50/60' : 'border-line bg-white hover:border-brand-200',
                        )}
                      >
                        <div className="text-[12px] font-medium text-ink-800">{opt.title}</div>
                        <div className="mt-0.5 text-[10px] text-ink-500">{opt.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="label mb-2">运行模式</div>
                  <div className="grid grid-cols-2 gap-2">
                    {MODE_OPTIONS.filter((m) => !STATIC_DEMO || m.v === 'demo').map((m) => (
                      <button
                        key={m.v}
                        type="button"
                        aria-pressed={mode === m.v}
                        onClick={() => setMode(m.v)}
                        className={cn(
                          'rounded-xl border px-2 py-2 text-left transition-colors',
                          mode === m.v ? 'border-brand-400 bg-brand-50/60' : 'border-line bg-white hover:border-brand-200',
                        )}
                      >
                        <div className="text-[12px] font-medium text-ink-800">{m.t}</div>
                        <div className="mt-0.5 text-[10px] text-ink-500">{m.d}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <p className="mt-3 text-[11px] text-ink-500">
                即将开始：{selected.name} · {selected.kcs.length} 个知识点 · {qCount} 道题
                {STATIC_DEMO ? ' · 纯前端演示版' : ''}
              </p>
            </div>
          )}
        </Card>

        {/* 教师入口 */}
        <button
          type="button"
          data-role="home-teacher"
          onClick={() => navigate('#/review/teacher')}
          className="mt-3 flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-left transition-colors hover:border-brand-300"
        >
          <span className="flex items-center gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-mist text-ink-600">
              <IconSettings className="h-4 w-4" />
            </span>
            <span>
              <span className="block text-sm font-medium text-ink-800">教师入口</span>
              <span className="block text-[11px] text-ink-500">准备试卷、查看这道题的班级摘要</span>
            </span>
          </span>
          <IconArrow className="h-4 w-4 text-ink-400" />
        </button>
      </section>

      {/* ---------------- 说明 ---------------- */}
      <section className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-line pt-5 text-[11px] text-ink-500">
        <span>不收集身份信息</span>
        <span className="text-line">·</span>
        <span>数据只存本机浏览器</span>
        <span className="text-line">·</span>
        <span>随时可导出或清除</span>
      </section>
    </div>
  );
}