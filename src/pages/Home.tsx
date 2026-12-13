import { useEffect, useMemo, useRef, useState } from 'react';
import type { UnitId } from '../types';
import { units, getUnitQuestions } from '../data';
import { PRESET_PAPER, paperCoverage } from '../data/paper';
import { loadReviews } from '../lib/reviewStore';
import { STATIC_DEMO } from '../config';
import { Badge, Button, cn } from '../components/ui';
import { IconArrow, IconCamera, IconCheck, IconPaper, IconTarget } from '../components/icons';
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
  const panelRef = useRef<HTMLElement | null>(null);

  // 展开后把面板标题滚进视野，避免学生以为没反应
  useEffect(() => {
    if (!showUnitPanel) return;
    const id = window.requestAnimationFrame(() => {
      panelRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(id);
  }, [showUnitPanel]);

  const latest = useMemo(() => {
    if (!sessions.length) return null;
    return [...sessions].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0];
  }, [sessions]);

  const openReview = useMemo(() => loadReviews().find((r) => r.stage !== 'done'), []);
  const selected = units.find((u) => u.id === unitId)!;
  const qCount = getUnitQuestions(unitId).length;
  const coverage = paperCoverage();

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8">
      {/* ---------- 首屏：左侧标题，右侧三个入口（手机自然叠成一列） ---------- */}
      <section className="grid gap-10 pt-10 sm:pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:pt-16">
        <div className="lg:col-start-1 lg:row-start-1">
          <div className="kicker">高中化学 · 元认知训练</div>
          <h1
            className="mt-4 font-serif text-[40px] leading-[1.12] tracking-tight text-ink-900 sm:text-[56px]"
            data-role="home-title"
          >
            复盘一道错题
          </h1>
          <p className="mt-5 max-w-md font-serif text-[17px] leading-[1.85] text-ink-600 sm:text-[19px]">
            从你记得的一步说起，我们一起理清这道题。
          </p>
          <div className="mt-8 hidden flex-wrap gap-x-6 gap-y-1 text-[12px] text-ink-500 lg:flex">
            <span>预置试卷 {PRESET_PAPER.questions.length} 题</span>
            <span>可配套练习 {coverage.linked} 题</span>
            <span>数据只存本机浏览器</span>
          </div>
        </div>

        {/* 三个入口：一套标记，手机在下、桌面在右 */}
        <div className="lg:col-start-2 lg:row-start-1">
          <div className="border-t border-ink-900 pt-6">
            <Button
              variant="primary"
              size="lg"
              data-role="home-review-photo"
              className="w-full justify-between"
              onClick={() => navigate('#/review/upload')}
            >
              <span className="flex items-center gap-2">
                <IconCamera className="h-4 w-4" />
                拍照或上传错题
              </span>
              <IconArrow className="h-4 w-4" />
            </Button>

            <button
              type="button"
              data-role="home-review-paper"
              onClick={() => navigate('#/review/paper')}
              className="group mt-5 flex w-full items-baseline justify-between gap-3 border-b border-line pb-4 text-left sm:mt-6"
            >
              <span>
                <span className="block font-serif text-[18px] text-ink-900 group-hover:text-brand-700 sm:text-[19px]">
                  从老师的试卷选题
                </span>
                <span className="mt-1 block text-[12px] text-ink-500 sm:text-[12.5px]">按课上讲的题号，直接找到那道题</span>
              </span>
              <IconArrow className="h-4 w-4 shrink-0 text-ink-400 group-hover:text-brand-700" />
            </button>

            <button
              type="button"
              data-role="home-check-unit"
              onClick={() => setShowUnitPanel((v) => !v)}
              className="group mt-4 flex w-full items-baseline justify-between gap-3 border-b border-line pb-4 text-left sm:mt-5"
            >
              <span>
                <span className="block font-serif text-[18px] text-ink-900 group-hover:text-brand-700 sm:text-[19px]">
                  检查单元掌握情况
                </span>
                <span className="mt-1 block text-[12px] text-ink-500 sm:text-[12.5px]">
                  五步训练 + 一次独立迁移：自评 → 验证 → 对话 → 反思 → 报告 → 迁移
                </span>
              </span>
              <IconArrow className="h-4 w-4 shrink-0 text-ink-400 group-hover:text-brand-700" />
            </button>

            {openReview?.subject && (
              <button
                type="button"
                data-role="home-resume-review"
                onClick={() => navigate('#/review')}
                className="mt-4 text-[12.5px] text-brand-700 underline underline-offset-4 hover:text-brand-800"
              >
                继续上次没做完的复盘
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ---------- 单元设置（点开才出现，避免首屏噪音） ---------- */}
      {showUnitPanel && (
        <section className="mt-12 scroll-mt-20 border-t border-line pt-8" data-role="unit-panel" ref={panelRef}>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="font-serif text-[22px] text-ink-900">检查单元掌握情况</h2>
            <span className="text-[12px] text-ink-500">
              {selected.name} · {selected.kcs.length} 个知识点 · {qCount} 道题
            </span>
          </div>

          <div className="mt-6 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
            <div>
              <div className="kicker mb-3">学习单元</div>
              <div className="border-t border-line">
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
                        'flex w-full items-baseline justify-between gap-3 border-b border-line py-3 text-left',
                        active ? 'text-brand-800' : 'text-ink-800 hover:text-brand-700',
                      )}
                    >
                      <span className="flex items-baseline gap-2">
                        {active && <span aria-hidden="true" className="text-brand-600">◆</span>}
                        <span className="font-serif text-[15.5px]">{u.name}</span>
                        {u.fullDemo && <span className="text-[11px] text-ink-500">完整演示</span>}
                      </span>
                      <span className="num shrink-0 text-[12px] text-ink-500">
                        {u.kcs.length} 知识点 · {count} 题
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="kicker mb-3">本轮引导强度</div>
              <div className="flex flex-wrap gap-2">
                {SCAFFOLD_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={scaffold === opt.value}
                    onClick={() => setScaffold(opt.value)}
                    className={cn(
                      'border px-3 py-2 text-left',
                      scaffold === opt.value
                        ? 'border-brand-600 bg-brand-50'
                        : 'border-line hover:border-ink-400',
                    )}
                  >
                    <span className="block text-[13px] font-medium text-ink-900">{opt.title}</span>
                    <span className="mt-0.5 block text-[11px] text-ink-500">{opt.desc}</span>
                  </button>
                ))}
              </div>

              <div className="kicker mb-3 mt-6">运行模式</div>
              <div className="flex flex-wrap gap-2">
                {MODE_OPTIONS.filter((m) => !STATIC_DEMO || m.v === 'demo').map((m) => (
                  <button
                    key={m.v}
                    type="button"
                    aria-pressed={mode === m.v}
                    onClick={() => setMode(m.v)}
                    className={cn(
                      'border px-3 py-2 text-left',
                      mode === m.v ? 'border-brand-600 bg-brand-50' : 'border-line hover:border-ink-400',
                    )}
                  >
                    <span className="block text-[13px] font-medium text-ink-900">{m.t}</span>
                    <span className="mt-0.5 block text-[11px] text-ink-500">{m.d}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button
              variant="primary"
              size="md"
              data-role="home-start-unit"
              onClick={() => {
                saveSettings({ scaffold, aiMode: mode });
                onStart(unitId, scaffold, mode);
              }}
            >
              进入单元训练
              <IconArrow className="h-4 w-4" />
            </Button>
            {latest && (
              <button
                type="button"
                onClick={() => onResume(latest.id)}
                className="text-[12.5px] text-ink-600 underline underline-offset-4 hover:text-brand-700"
              >
                继续上次：{latest.unitName}
              </button>
            )}
          </div>
        </section>
      )}

      {/* ---------- 页脚：数据说明，保持一行 ---------- */}
      <footer className="mt-16 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-6 text-[12px] text-ink-500">
        <span className="inline-flex items-center gap-1.5">
          <IconCheck className="h-3.5 w-3.5 text-brand-600" strokeWidth={2.5} />
          不收集身份信息
        </span>
        <span>记录只存在这台设备的浏览器里</span>
        <button type="button" onClick={() => navigate('#/settings')} className="hover:text-brand-700">
          随时可导出或清除
        </button>
        {!STATIC_DEMO && <Badge tone="muted">演示模式可用</Badge>}
      </footer>
    </div>
  );
}