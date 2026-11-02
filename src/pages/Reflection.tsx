import { useMemo, useState } from 'react';
import type { IndependentReflection } from '../types';
import { getUnit } from '../data';
import { REFLECTION_FIELDS, analyzeReflection, reflectionIndependence, type ReflectionKey } from '../lib/reflection';
import { Badge, Button, Callout, Card, Progress, SectionHeading, TextArea, cn } from '../components/ui';
import { IconArrow, IconBulb, IconChat, IconSpark } from '../components/icons';
import type { PageProps } from './types';

export function ReflectionPage({ session, update, navigate }: PageProps) {
  const unit = getUnit(session.unitId)!;
  const existing = session.reflection;
  const chatFinished = !!session.chat?.finishedAt || session.chat?.currentStage === 'done';

  const [draft, setDraft] = useState<Record<ReflectionKey, string>>(() => ({
    mastered: existing?.mastered ?? '',
    notMastered: existing?.notMastered ?? '',
    cause: existing?.cause ?? '',
    nextPlan: existing?.nextPlan ?? '',
    habitGap: existing?.habitGap ?? '',
  }));
  const [errors, setErrors] = useState<string[]>([]);

  const analysis = useMemo(() => analyzeReflection(unit, draft), [unit, draft]);
  const filled = analysis.filledFields;
  const independence = reflectionIndependence(analysis);

  const submit = () => {
    const errs: string[] = [];
    REFLECTION_FIELDS.forEach((f) => {
      if ((draft[f.key] || '').trim().length < 4) errs.push(`「${f.label.replace(/[？?]/g, '')}」还空着，写一两句就行。`);
    });
    setErrors(errs);
    if (errs.length) return;

    const now = new Date().toISOString();
    const record: IndependentReflection = {
      ...draft,
      submittedAt: now,
      aiFeedback: {
        text: analysis.feedback,
        at: now,
        mode: 'demo',
      },
    };
    update((s) => ({
      reflection: record,
      currentStep: 'reflect',
      completedSteps: Array.from(new Set([...s.completedSteps, 'reflect' as const])),
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!chatFinished) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 pt-10 sm:px-6">
        <Callout tone="warn" title="先完成 AI 反思对话">
          独立反思要在对话结束之后写，这样才是你自己整理出来的内容。
          <div className="mt-3">
            <Button variant="primary" size="sm" onClick={() => navigate('#/learn/chat')}>
              回到对话
            </Button>
          </div>
        </Callout>
      </div>
    );
  }

  const submitted = !!existing?.submittedAt;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-20 sm:px-6">
      <div className="pt-6">
        <SectionHeading
          eyebrow="第 4 步 · 独立总结"
          title="现在轮到你自己写，AI 不会动笔"
          desc="这一页没有 AI 提问，也没有提示按钮。写多写少都可以，但请写你自己的话。"
        />
      </div>

      <Callout tone="info" title="这一页的规则" icon={<IconBulb className="h-4 w-4" />} className="mb-5">
        你的原文会被完整保存。提交后系统只会给一段“指出还可以更具体之处”的反馈，不会替你改写，
        也不会生成一份看起来更完整的反思。
      </Callout>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Badge tone="muted">
          已填写 {filled} / {REFLECTION_FIELDS.length}
        </Badge>
        <div className="w-32">
          <Progress value={(filled / REFLECTION_FIELDS.length) * 100} />
        </div>
        <span className="text-[11px] text-ink-500">
          具体度 {analysis.specificity}（只反映“写得是否具体”，不评价对错）
        </span>
      </div>

      <div className="space-y-3">
        {REFLECTION_FIELDS.map((f, i) => {
          const value = draft[f.key];
          const field = analysis.fields.find((x) => x.key === f.key)!;
          return (
            <Card key={f.key} className="p-5">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 text-sm font-semibold text-brand-600">{String(i + 1).padStart(2, '0')}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[15px] font-semibold text-ink-900">{f.label}</h3>
                    <span
                      className={cn(
                        'text-[10px]',
                        field.level === 'specific'
                          ? 'text-emerald-600'
                          : field.level === 'ok'
                            ? 'text-brand-600'
                            : field.level === 'vague'
                              ? 'text-amber-600'
                              : 'text-ink-500',
                      )}
                    >
                      {field.level === 'specific'
                        ? '具体'
                        : field.level === 'ok'
                          ? '可以再细一点'
                          : field.level === 'vague'
                            ? '还比较笼统'
                            : '未填写'}
                      {field.length > 0 && ` · ${field.length} 字`}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink-500">{f.hint}</p>
                  <TextArea
                    className="mt-3"
                    rows={3}
                    data-role={`reflection-${f.key}`}
                    value={value}
                    onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    disabled={submitted}
                  />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {errors.length > 0 && (
        <Callout tone="warn" title="还有内容没写" className="mt-4">
          <ul className="space-y-1">
            {errors.map((e) => (
              <li key={e}>· {e}</li>
            ))}
          </ul>
        </Callout>
      )}

      {!submitted ? (
        <div className="mt-5 flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
          <p className="text-[11px] leading-relaxed text-ink-500">
            写不出来的时候，可以回忆对话里你被问住的那一瞬间。
          </p>
          <Button variant="primary" size="lg" onClick={submit}>
            提交我的反思
            <IconArrow className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <>
          <Card className="mt-5 border-brand-200 bg-brand-50/30 p-5 sm:p-6">
            <div className="mb-2 flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-white text-brand-600 shadow-sm">
                <IconSpark className="h-4 w-4" />
              </span>
              <h3 className="text-sm font-semibold text-ink-900">反馈：指出位置，不改写原文</h3>
              <Badge tone="muted" className="ml-auto">
                {new Date(existing!.submittedAt).toLocaleTimeString('zh-CN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Badge>
            </div>
            <div className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-700">
              {existing?.aiFeedback?.text}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <MiniStat label="反思具体度" value={`${analysis.specificity}`} suffix="/100" />
              <MiniStat label="提到知识点" value={`${analysis.kcMentioned.length}`} suffix="个" />
              <MiniStat label="含具体动作" value={`${analysis.actionableFields}`} suffix="栏" />
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-ink-500">
              上面的“反思独立性提示值”仅供参考，不是测评结论。它只看你写得多具体、有多少可执行动作。
            </p>
          </Card>

          <div className="mt-5 flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
            <Button
              variant="ghost"
              size="md"
              onClick={() =>
                update((s) => (s.reflection ? { reflection: { ...s.reflection, submittedAt: '' } } : {}))
              }
            >
              我想再改一改
            </Button>
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                update((s) => ({ currentStep: 'report' }));
                navigate('#/learn/report');
              }}
            >
              生成我的学习报告
              <IconArrow className="h-4 w-4" />
            </Button>
          </div>
        </>
      )}

      <div className="mt-8 rounded-xl border border-line bg-white px-4 py-3">
        <div className="flex items-center gap-2 text-[11px] text-ink-500">
          <IconChat className="h-3.5 w-3.5" />
          AI 对话已经保存在本机。报告会把「对话前」与「对话后」两段文本并排放在一起，方便你自己对比。
          <span className="ml-auto">独立性提示值 {independence}</span>
        </div>
      </div>
    </div>
  );
}

function MiniStat({ label, value, suffix }: { label: string; value: string; suffix?: string }) {
  return (
    <div className="rounded-lg border border-brand-100 bg-white px-3 py-2">
      <div className="text-[10px] text-ink-500">{label}</div>
      <div className="mt-0.5 text-lg font-semibold text-brand-700">
        {value}
        <span className="ml-0.5 text-[10px] font-normal text-ink-500">{suffix}</span>
      </div>
    </div>
  );
}