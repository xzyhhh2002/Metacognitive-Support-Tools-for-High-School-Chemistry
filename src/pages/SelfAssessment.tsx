import { useMemo, useState } from 'react';
import type { SelfAssessment, SelfAssessmentAnswers } from '../types';
import { getUnit } from '../data';
import { Button, Callout, Card, Field, SectionHeading, TextArea, cn } from '../components/ui';
import { ConfidenceScale, ScoreInput } from '../components/inputs';
import { IconArrow, IconBulb, IconLock } from '../components/icons';
import type { PageProps } from './types';

type Draft = SelfAssessmentAnswers;

const EMPTY: Draft = {
  mastered: '',
  unfamiliar: '',
  uncertain: '',
  claimedMasteredKcs: [],
  claimedWeakKcs: [],
  selfScore: 60,
  confidence: 0,
  unknownFlags: { mastered: false, unfamiliar: false, uncertain: false },
};

export function SelfAssessmentPage({ session, update, navigate, questions }: PageProps) {
  const unit = getUnit(session.unitId)!;
  const existing = session.selfAssessment;
  const locked = !!existing?.locked;

  const initial = useMemo<Draft>(() => {
    if (!existing) return { ...EMPTY, claimedMasteredKcs: [], claimedWeakKcs: [] };
    return { ...existing.answers };
  }, [existing]);

  const [draft, setDraft] = useState<Draft>(initial);
  const [scoreTouched, setScoreTouched] = useState(!!existing);
  const [errors, setErrors] = useState<string[]>([]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const toggleKc = (kcId: string, group: 'mastered' | 'weak') => {
    setDraft((d) => {
      if (group === 'mastered') {
        const has = d.claimedMasteredKcs.includes(kcId);
        return {
          ...d,
          claimedMasteredKcs: has
            ? d.claimedMasteredKcs.filter((x) => x !== kcId)
            : [...d.claimedMasteredKcs, kcId],
          claimedWeakKcs: d.claimedWeakKcs.filter((x) => x !== kcId),
        };
      }
      const has = d.claimedWeakKcs.includes(kcId);
      return {
        ...d,
        claimedWeakKcs: has ? d.claimedWeakKcs.filter((x) => x !== kcId) : [...d.claimedWeakKcs, kcId],
        claimedMasteredKcs: d.claimedMasteredKcs.filter((x) => x !== kcId),
      };
    });
  };

  const quickFill = (key: 'mastered' | 'unfamiliar' | 'uncertain') => {
    const presets = {
      mastered: '说不太上来，好像都还行，具体哪一块掌握了我也不确定。',
      unfamiliar: '不太清楚自己哪里薄弱，做题时才知道。',
      uncertain: '我不确定，很多地方都是似懂非懂。',
    };
    setDraft((d) => ({
      ...d,
      [key]: presets[key],
      unknownFlags: { ...d.unknownFlags, [key]: true },
    }));
  };

  const totalQuestions = questions.filter((q) => q.unitId === unit.id).length;

  const submit = () => {
    const errs: string[] = [];
    if ((draft.mastered || '').trim().length < 2) errs.push('请填写“我认为自己已经掌握的知识点”，或点击“我不知道”。');
    if ((draft.unfamiliar || '').trim().length < 2) errs.push('请填写“我认为自己还不太熟悉的知识点”，或点击“我不知道”。');
    if ((draft.uncertain || '').trim().length < 2) errs.push('请填写“我最不确定的内容”，或点击“我不知道”。');
    if (draft.confidence < 1) errs.push('请选择你对自己这份评价的信心程度（1—5）。');
    if (!scoreTouched) errs.push('请给出整体掌握程度评分（0—100），或选择“我选不确定”。');
    setErrors(errs);
    if (errs.length) return;

    const answers: SelfAssessmentAnswers = { ...draft, selfScore: draft.selfScore };
    const record: SelfAssessment = {
      answers,
      submittedAt: new Date().toISOString(),
      locked: true,
      lockedAt: new Date().toISOString(),
    };
    update((s) => ({
      selfAssessment: record,
      currentStep: 'verify',
      completedSteps: Array.from(new Set([...s.completedSteps.filter((x) => x !== 'verify'), 'self' as const])),
    }));
    navigate('#/learn/verify');
  };

  if (locked && existing) {
    const a = existing.answers;
    return (
      <div className="mx-auto w-full max-w-3xl px-4 pb-16 sm:px-6">
        <div className="pt-6">
          <SectionHeading
            eyebrow="第 1 步 · 已完成"
            title="你在 AI 介入前的原始判断"
            desc="这份记录在生成时就被锁定，AI 对话、测试结果和报告都不会改写它。"
          />
        </div>
        <Callout tone="good" title="原始记录已锁定" icon={<IconLock className="h-4 w-4" />} className="mb-5">
          锁定时间：{new Date(existing.lockedAt || existing.submittedAt).toLocaleString('zh-CN')}
          。下面所有内容都是只读的。
        </Callout>

        <Card className="p-5 sm:p-6">
          <div className="space-y-5">
            <ReadBlock label="我认为自己已经掌握的知识点" text={a.mastered} />
            <ReadBlock label="我认为自己还不太熟悉的知识点" text={a.unfamiliar} />
            <ReadBlock label="我最不确定的内容" text={a.uncertain} />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-white p-4">
                <div className="text-xs text-ink-500">整体掌握程度自评</div>
                <div className="mt-1 text-2xl font-semibold text-brand-700">
                  {a.selfScore === null ? '不确定' : `${a.selfScore} / 100`}
                </div>
              </div>
              <div className="rounded-xl border border-line bg-white p-4">
                <div className="text-xs text-ink-500">对自评的信心</div>
                <div className="mt-1 text-2xl font-semibold text-brand-700">{a.confidence} / 5</div>
              </div>
            </div>
            <div>
              <div className="mb-2 text-xs font-medium text-ink-600">你认为已掌握的知识点</div>
              <div className="flex flex-wrap gap-1.5">
                {a.claimedMasteredKcs.length === 0 && <span className="text-xs text-ink-500">（未勾选）</span>}
                {a.claimedMasteredKcs.map((id) => {
                  const k = unit.kcs.find((x) => x.id === id);
                  return k ? (
                    <span key={id} className="chip border-brand-200 bg-brand-50 text-brand-700">
                      {k.name}
                    </span>
                  ) : null;
                })}
              </div>
              <div className="mb-2 mt-4 text-xs font-medium text-ink-600">你认为薄弱 / 不确定的知识点</div>
              <div className="flex flex-wrap gap-1.5">
                {a.claimedWeakKcs.length === 0 && <span className="text-xs text-ink-500">（未勾选）</span>}
                {a.claimedWeakKcs.map((id) => {
                  const k = unit.kcs.find((x) => x.id === id);
                  return k ? (
                    <span key={id} className="chip border-amber-200 bg-amber-50 text-amber-700">
                      {k.name}
                    </span>
                  ) : null;
                })}
              </div>
            </div>
          </div>
        </Card>

        <div className="mt-5 flex justify-end">
          <Button variant="primary" size="lg" onClick={() => navigate('#/learn/verify')}>
            继续知识验证
            <IconArrow className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-20 sm:px-6">
      <div className="pt-6">
        <SectionHeading
          eyebrow="第 1 步 · 共 5 步"
          title="先别问任何人：你认为自己掌握了什么？"
          desc={`单元：${unit.name}。这一页只有你自己能回答，它是整轮学习的参照点。`}
        />
      </div>

      <Callout tone="info" title="提交后会被锁定" icon={<IconLock className="h-4 w-4" />} className="mb-6">
        这份自我评价会原样保存，之后 AI 对话、测试结果和学习报告都不能修改它。
        所以请按真实想法写，不需要写得漂亮——写得越坦诚，后面的对照越有价值。
      </Callout>

      <div className="space-y-4">
        <QuestionCard index={1} title="我认为自己已经掌握的知识点" hint="可以写具体的结论、公式、题型，也可以只写“大概会做计算题”。">
          <Field label="我的回答">
            <TextArea
              rows={3}
              data-role="self-mastered"
              value={draft.mastered}
              onChange={(e) => set('mastered', e.target.value)}
              placeholder="例如：平衡常数 K 只跟温度有关；勒夏特列原理我会用；三段式计算比较熟。"
            />
          </Field>
          <QuickUnknown onClick={() => quickFill('mastered')} active={draft.unknownFlags.mastered} />
        </QuestionCard>

        <QuestionCard index={2} title="我认为自己还不太熟悉的知识点" hint="这里可以只写一个词，比如“压强对平衡的影响”。">
          <Field label="我的回答">
            <TextArea
              rows={3}
              data-role="self-unfamiliar"
              value={draft.unfamiliar}
              onChange={(e) => set('unfamiliar', e.target.value)}
              placeholder="例如：恒容充惰性气体那类题我总是判断错；平衡常数计算时经常忘记用平衡浓度。"
            />
          </Field>
          <QuickUnknown onClick={() => quickFill('unfamiliar')} active={draft.unknownFlags.unfamiliar} />
        </QuestionCard>

        <QuestionCard index={3} title="我最不确定的内容" hint="不确定是重要的信息，不用勉强写出确定的答案。">
          <Field label="我的回答">
            <TextArea
              rows={3}
              data-role="self-uncertain"
              value={draft.uncertain}
              onChange={(e) => set('uncertain', e.target.value)}
              placeholder="例如：说不清 K 和反应速率到底有没有关系；不知道平衡移动到底看浓度还是看速率。"
            />
          </Field>
          <QuickUnknown onClick={() => quickFill('uncertain')} active={draft.unknownFlags.uncertain} />
        </QuestionCard>

        <Card className="p-5 sm:p-6">
          <div className="mb-4">
            <div className="text-sm font-semibold text-ink-900">
              <span className="mr-2 text-brand-600">04</span>
              勾选这个单元里你认为“已经掌握”和“还薄弱”的知识点
            </div>
            <p className="mt-1 text-xs text-ink-500">
              这一步会用于后面的逐知识点对照。点一下选中，再点一下取消；同一知识点只能属于一类。
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <KcPicker
              title="已掌握"
              tone="brand"
              kcs={unit.kcs}
              selected={draft.claimedMasteredKcs}
              onToggle={(id) => toggleKc(id, 'mastered')}
            />
            <KcPicker
              title="薄弱 / 不确定"
              tone="amber"
              kcs={unit.kcs}
              selected={draft.claimedWeakKcs}
              onToggle={(id) => toggleKc(id, 'weak')}
            />
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="mb-4 flex items-start gap-2">
            <span className="text-brand-600">05</span>
            <div>
              <div className="text-sm font-semibold text-ink-900">对本单元整体掌握程度的评价</div>
              <p className="mt-1 text-xs text-ink-500">
                0 分表示完全没底，100 分表示有把握应对这一单元的大部分题目。这个数字将与本轮 {totalQuestions} 道题的实际正确率直接对照。
              </p>
            </div>
          </div>
          <ScoreInput
            value={draft.selfScore}
            onChange={(v) => {
              setScoreTouched(true);
              set('selfScore', v);
            }}
          />
          <div className="mt-6 max-w-sm">
            <ConfidenceScale
              label="你对自己这份评价的信心？"
              value={draft.confidence}
              onChange={(v) => set('confidence', v)}
            />
            <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
              这一项不是评价你的化学水平，而是评价你“了解自己到什么程度”。
              后面会把它和你的实际表现放在一起看。
            </p>
          </div>
        </Card>
      </div>

      {errors.length > 0 && (
        <Callout tone="warn" title="还差几步" className="mt-4">
          <ul className="space-y-1">
            {errors.map((e) => (
              <li key={e}>· {e}</li>
            ))}
          </ul>
        </Callout>
      )}

      <div className="mt-6 flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-xs leading-relaxed text-ink-500">
          <IconBulb className="mr-1 inline h-3.5 w-3.5 text-amber-500" />
          接下来是 {totalQuestions} 道题，每道题作答前都要先填信心程度。
        </p>
        <Button variant="primary" size="lg" onClick={submit}>
          提交并锁定这份判断
          <IconArrow className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function QuestionCard({
  index,
  title,
  hint,
  children,
}: {
  index: number;
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 text-sm font-semibold text-brand-600">{String(index).padStart(2, '0')}</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold text-ink-900">{title}</h3>
          <p className="mt-1 text-xs text-ink-500">{hint}</p>
          <div className="mt-3">{children}</div>
        </div>
      </div>
    </Card>
  );
}

function QuickUnknown({ onClick, active }: { onClick: () => void; active: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'mt-2 rounded-lg border px-2.5 py-1 text-[11px] transition-colors',
        active
          ? 'border-brand-300 bg-brand-50 text-brand-700'
          : 'border-line bg-white text-ink-500 hover:border-brand-300 hover:text-brand-700',
      )}
    >
      我不知道 / 说不清楚
    </button>
  );
}

function KcPicker({
  title,
  tone,
  kcs,
  selected,
  onToggle,
}: {
  title: string;
  tone: 'brand' | 'amber';
  kcs: { id: string; name: string; summary: string }[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <div className={cn('rounded-xl border p-3', tone === 'brand' ? 'border-brand-100 bg-brand-50/40' : 'border-amber-100 bg-amber-50/40')}>
      <div className="mb-2 text-xs font-medium text-ink-700">{title}</div>
      <div className="flex flex-wrap gap-1.5">
        {kcs.map((k) => {
          const on = selected.includes(k.id);
          return (
            <button
              key={k.id}
              type="button"
              onClick={() => onToggle(k.id)}
              title={k.summary}
              aria-pressed={on}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-[12px] transition-all',
                on
                  ? tone === 'brand'
                    ? 'border-brand-400 bg-white text-brand-700 shadow-sm'
                    : 'border-amber-400 bg-white text-amber-700 shadow-sm'
                  : 'border-line bg-white/70 text-ink-500 hover:border-brand-300',
              )}
            >
              {k.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ReadBlock({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium text-ink-600">{label}</div>
      <p className="whitespace-pre-wrap rounded-xl bg-mist px-4 py-3 text-sm leading-relaxed text-ink-700">
        {text || '（未填写）'}
      </p>
    </div>
  );
}