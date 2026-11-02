import { useMemo, useRef, useState } from 'react';
import type { ItemResponse, Question, VerificationResult } from '../types';
import { getUnit, getUnitQuestions } from '../data';
import {
  calibrateHint,
  computeCalibration,
  calibrationLabel,
  computeKcStats,
  gradeQuestion,
  isAnswered,
  sortAnswer,
} from '../lib/scoring';
import { Badge, Button, Callout, Card, Progress, SectionHeading, Stat, TextArea, cn } from '../components/ui';
import { ConfidenceScale } from '../components/inputs';
import { KcTable } from '../components/KcTable';
import { IconAlert, IconArrow, IconCheck, IconLock, IconRefresh } from '../components/icons';
import type { PageProps } from './types';

export function VerificationPage({ session, update, navigate, questions }: PageProps) {
  const unit = getUnit(session.unitId)!;
  const unitQuestions = useMemo(() => getUnitQuestions(session.unitId), [session.unitId]);
  const responses = session.verification?.responses ?? {};
  const [index, setIndex] = useState(() => {
    const i = unitQuestions.findIndex((q) => !responses[q.id]);
    return i < 0 ? 0 : i;
  });
  const [review, setReview] = useState(!!session.verification?.completedAt);
  const [flash, setFlash] = useState<string | null>(null);

  const answeredCount = Object.keys(responses).length;

  const saveResponse = (q: Question, resp: ItemResponse) => {
    update((s) => ({
      verification: {
        responses: { ...(s.verification?.responses ?? {}), [q.id]: resp },
        startedAt: s.verification?.startedAt ?? new Date().toISOString(),
        completedAt: s.verification?.completedAt,
      },
      currentStep: 'verify',
    }));
  };

  const advance = (q: Question, resp: ItemResponse) => {
    saveResponse(q, resp);
    if (index + 1 < unitQuestions.length) {
      setIndex(index + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      const now = new Date().toISOString();
      update((s) => ({
        verification: {
          responses: { ...(s.verification?.responses ?? {}), [q.id]: resp },
          startedAt: s.verification?.startedAt ?? now,
          completedAt: now,
        },
        currentStep: 'verify',
        completedSteps: Array.from(new Set([...s.completedSteps, 'verify' as const])),
      }));
      setReview(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const updateResponse = (qid: string, patch: Partial<ItemResponse>) => {
    update((s) => {
      if (!s.verification) return {};
      const cur = s.verification.responses[qid];
      if (!cur) return {};
      return {
        verification: {
          ...s.verification,
          responses: { ...s.verification.responses, [qid]: { ...cur, ...patch } },
        },
      };
    });
  };

  if (review) {
    return (
      <ReviewView
        session={session}
        update={update}
        navigate={navigate}
        questions={questions}
        unitQuestions={unitQuestions}
        onUpdateResponse={updateResponse}
        onRetake={() => {
          setReview(false);
          setIndex(0);
        }}
      />
    );
  }

  const q = unitQuestions[index];
  const itemLabel = q.kind === 'concept' ? '概念辨析' : '典型例题';

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-20 sm:px-6">
      <div className="pt-6">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <SectionHeading
            eyebrow="第 2 步 · 知识验证"
            title="先给出你的答案和信心"
            desc="作答过程中不会显示对错。全部完成后，再一起看结果——这样“信心”才不会被结果影响。"
          />
          <div className="mb-5 text-right">
            <div className="text-xs text-ink-500">
              已完成 <span className="font-semibold text-ink-800">{answeredCount}</span> / {unitQuestions.length}
            </div>
            <div className="mt-1.5 w-32">
              <Progress value={(answeredCount / unitQuestions.length) * 100} />
            </div>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Badge tone="muted">
            {itemLabel} · 第 {index + 1} 题 / 共 {unitQuestions.length} 题
          </Badge>
          <Badge tone="muted">难度 {'★'.repeat(q.difficulty)}</Badge>
          {!session.selfAssessment?.locked && (
            <Badge tone="warn">
              <IconAlert className="h-3 w-3" /> 尚未锁定自评
            </Badge>
          )}
        </div>
      </div>

      <QuestionForm
        key={q.id}
        question={q}
        initial={responses[q.id]}
        canGoBack={index > 0}
        onBack={() => {
          setIndex(Math.max(0, index - 1));
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSubmit={(resp) => advance(q, resp)}
        flash={flash}
      />

      {flash && (
        <div className="mt-3">
          <Callout tone="warn">{flash}</Callout>
        </div>
      )}

      <div className="mt-5 flex items-center gap-2 text-[11px] text-ink-500">
        <IconLock className="h-3.5 w-3.5" />
        你的作答与信心会被完整记录，作为后面 AI 对话的依据。
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function QuestionForm({
  question,
  initial,
  canGoBack,
  onBack,
  onSubmit,
  flash,
}: {
  question: Question;
  initial?: ItemResponse;
  canGoBack: boolean;
  onBack: () => void;
  onSubmit: (resp: ItemResponse) => void;
  flash: string | null;
}) {
  const [answer, setAnswer] = useState<string | string[]>(
    initial ? initial.answer : question.type === 'multiple' ? [] : '',
  );
  const [confidence, setConfidence] = useState(initial?.confidence ?? 0);
  const [error, setError] = useState<string | null>(null);
  const startRef = useRef(Date.now());

  const toggleMulti = (key: string) => {
    setAnswer((prev) => {
      const arr = Array.isArray(prev) ? prev : [];
      return arr.includes(key) ? arr.filter((k) => k !== key) : sortAnswer([...arr, key]).split('');
    });
  };

  const submit = () => {
    if (confidence < 1) {
      setError('请先选择作答信心（1—5），再提交答案。');
      return;
    }
    if (!isAnswered(question, answer)) {
      setError(question.type === 'short' ? '请写下你的答案，哪怕只写出思路。' : '请选择一个选项。');
      return;
    }
    setError(null);
    const graded = gradeQuestion(question, answer);
    onSubmit({
      questionId: question.id,
      answer,
      confidence,
      correct: graded.correct,
      keywordHit: graded.keywordHit,
      matchedKeywords: graded.matchedKeywords,
      elapsedMs: Date.now() - startRef.current,
      answeredAt: new Date().toISOString(),
    });
  };

  return (
    <Card className="p-5 sm:p-6">
      <p data-role="stem" className="whitespace-pre-wrap text-[15px] leading-relaxed text-ink-800">{question.stem}</p>

      <div className="mt-4 space-y-2">
        {question.type === 'single' &&
          question.options?.map((o) => {
            const active = answer === o.key;
            return (
              <button
                key={o.key}
                type="button"
                data-option={o.key}
                onClick={() => setAnswer(o.key)}
                aria-pressed={active}
                className={cn(
                  'flex w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-all',
                  active
                    ? 'border-brand-400 bg-brand-50/70 text-ink-900 shadow-[0_0_0_3px_rgba(47,131,247,0.08)]'
                    : 'border-line bg-white text-ink-700 hover:border-brand-200',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11px] font-semibold',
                    active ? 'border-brand-500 bg-brand-500 text-white' : 'border-line text-ink-500',
                  )}
                >
                  {o.key}
                </span>
                <span className="leading-relaxed">{o.text}</span>
              </button>
            );
          })}

        {question.type === 'multiple' &&
          question.options?.map((o) => {
            const arr = Array.isArray(answer) ? answer : [];
            const active = arr.includes(o.key);
            return (
              <button
                key={o.key}
                type="button"
                data-option={o.key}
                onClick={() => toggleMulti(o.key)}
                aria-pressed={active}
                className={cn(
                  'flex w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-all',
                  active
                    ? 'border-brand-400 bg-brand-50/70 text-ink-900 shadow-[0_0_0_3px_rgba(47,131,247,0.08)]'
                    : 'border-line bg-white text-ink-700 hover:border-brand-200',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[11px] font-semibold',
                    active ? 'border-brand-500 bg-brand-500 text-white' : 'border-line text-ink-500',
                  )}
                >
                  {o.key}
                </span>
                <span className="leading-relaxed">{o.text}</span>
              </button>
            );
          })}

        {question.type === 'truefalse' && (
          <div className="grid grid-cols-2 gap-2">
            {[
              { v: 'T', t: '正确', d: '这个说法成立' },
              { v: 'F', t: '错误', d: '这个说法不成立' },
            ].map((o) => {
              const active = answer === o.v;
              return (
                <button
                  key={o.v}
                  type="button"
                  data-option={o.v}
                  onClick={() => setAnswer(o.v)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-xl border px-3 py-3 text-left transition-all',
                    active ? 'border-brand-400 bg-brand-50/70' : 'border-line bg-white hover:border-brand-200',
                  )}
                >
                  <div className="text-sm font-medium text-ink-800">{o.t}</div>
                  <div className="mt-0.5 text-[11px] text-ink-500">{o.d}</div>
                </button>
              );
            })}
          </div>
        )}

        {question.type === 'short' && (
          <TextArea
            rows={4}
            data-role="short-answer"
            value={typeof answer === 'string' ? answer : ''}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="写出你的答案与简要理由。简答题会按要点自动初判，完成后你可以自己复核。"
          />
        )}
      </div>

      <div className="mt-5 rounded-xl bg-mist/70 px-4 py-3.5">
        <ConfidenceScale value={confidence} onChange={setConfidence} label="在提交之前：你对这道题有多大把握？" />
      </div>

      {(error || flash) && (
        <p className="mt-3 text-xs font-medium text-rose-600">{error || flash}</p>
      )}

      {question.type === 'short' && (
        <p className="mt-2 text-[11px] text-ink-500">
          说明：简答题的初判只依据要点命中情况，比较机械。完成后你可以自己改判，改判结果会以“学生复核”标记保存。
        </p>
      )}

      <div className="mt-5 flex items-center justify-between gap-2">
        <Button variant="ghost" size="md" onClick={onBack} disabled={!canGoBack}>
          上一题
        </Button>
        <Button variant="primary" size="md" onClick={submit}>
          记录并继续
          <IconArrow className="h-4 w-4" />
        </Button>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function ReviewView({
  session,
  update,
  navigate,
  questions,
  unitQuestions,
  onUpdateResponse,
  onRetake,
}: {
  session: PageProps['session'];
  update: PageProps['update'];
  navigate: PageProps['navigate'];
  questions: Question[];
  unitQuestions: Question[];
  onUpdateResponse: (qid: string, patch: Partial<ItemResponse>) => void;
  onRetake: () => void;
}) {
  const unit = getUnit(session.unitId)!;
  const verification: VerificationResult | undefined = session.verification;
  const cal = computeCalibration(unitQuestions, verification, session.selfAssessment);
  const kcStats = computeKcStats(unit, questions, verification, session.selfAssessment);
  const correctCount = Object.values(verification?.responses ?? {}).filter((r) => r.correct).length;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-20 sm:px-6">
      <div className="pt-6">
        <SectionHeading
          eyebrow="第 2 步 · 结果"
          title="实际表现与你的自评，放在一起看"
          desc="这些是客观记录，不带评价。看完之后，下一页由 AI 陪你把差异说清楚。"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="实际正确率" value={`${cal.actualScore}%`} />
        <Stat label="答对题数" value={`${correctCount}/${unitQuestions.length}`} />
        <Stat
          label="自评 − 实际"
          value={
            cal.direction === 'unknown' ? '—' : `${cal.delta > 0 ? '+' : ''}${cal.delta}`
          }
          tone={cal.direction === 'over' ? 'over' : cal.direction === 'under' ? 'under' : 'even'}
        />
        <Stat label="高信心却答错" value={cal.overconfidentWrong} suffix="题" />
      </div>

      <Callout
        tone={cal.direction === 'over' ? 'warn' : cal.direction === 'under' ? 'info' : 'good'}
        title={`校准结果：${calibrationLabel(cal.direction)}`}
        className="mt-4"
      >
        {calibrateHint(cal)}
      </Callout>

      <Card className="mt-4 p-5 sm:p-6">
        <h3 className="mb-3 text-sm font-semibold text-ink-900">各知识点掌握情况</h3>
        <KcTable stats={kcStats} />
      </Card>

      <Card className="mt-4 p-5 sm:p-6">
        <h3 className="mb-3 text-sm font-semibold text-ink-900">逐题回顾</h3>
        <div className="space-y-3">
          {unitQuestions.map((q, i) => {
            const r = verification?.responses[q.id];
            if (!r) return null;
            return (
              <div key={q.id} className="rounded-xl border border-line p-3.5">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-ink-500">第 {i + 1} 题</span>
                  <Badge tone="muted">{q.kind === 'concept' ? '概念辨析' : '典型例题'}</Badge>
                  <Badge tone={r.correct ? 'good' : 'bad'}>
                    {r.correct ? <IconCheck className="h-3 w-3" /> : <IconAlert className="h-3 w-3" />}
                    {r.correct ? '正确' : '错误'}
                  </Badge>
                  <span className="text-[11px] text-ink-500">
                    信心 {r.confidence}/5 · 用时 {Math.round(r.elapsedMs / 1000)} 秒
                    {r.reviewed && ' · 已人工复核'}
                  </span>
                </div>
                <p className="text-[13px] leading-relaxed text-ink-700">{q.stem}</p>
                <div className="mt-2 grid gap-1 text-xs text-ink-600 sm:grid-cols-2">
                  <div>
                    你的答案：
                    <span className="ml-1 font-medium text-ink-800">
                      {Array.isArray(r.answer) ? r.answer.join('、') : r.answer || '（空）'}
                    </span>
                  </div>
                  <div>
                    正确答案：
                    <span className="ml-1 font-medium text-emerald-700">{q.answer}</span>
                  </div>
                </div>
                {q.type === 'short' && (
                  <div className="mt-2 rounded-lg bg-mist px-3 py-2">
                    <div className="text-[11px] text-ink-500">
                      要点初判：命中 {r.matchedKeywords?.length ?? 0} / {q.keywords?.length ?? 0} 个要点
                      {r.matchedKeywords?.length ? `（${r.matchedKeywords.join('、')}）` : ''}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] text-ink-500">你认为这份初判：</span>
                      <button
                        type="button"
                        onClick={() => onUpdateResponse(q.id, { correct: true, reviewed: true })}
                        className={cn(
                          'rounded-md border px-2 py-0.5 text-[11px]',
                          r.correct && r.reviewed
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                            : 'border-line text-ink-600 hover:border-emerald-300',
                        )}
                      >
                        我答对了
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateResponse(q.id, { correct: false, reviewed: true })}
                        className={cn(
                          'rounded-md border px-2 py-0.5 text-[11px]',
                          !r.correct && r.reviewed
                            ? 'border-rose-300 bg-rose-50 text-rose-700'
                            : 'border-line text-ink-600 hover:border-rose-300',
                        )}
                      >
                        我答错了
                      </button>
                    </div>
                  </div>
                )}
                <details className="mt-2 group">
                  <summary className="cursor-pointer text-[11px] font-medium text-brand-600 hover:underline">
                    看解析
                  </summary>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-ink-600">{q.explanation}</p>
                </details>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="mt-5 flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <Button variant="ghost" size="md" onClick={onRetake}>
          <IconRefresh className="h-4 w-4" />
          重新作答本单元
        </Button>
        <div className="flex flex-col items-stretch gap-2 sm:items-end">
          <Button
            variant="primary"
            size="lg"
            onClick={() => {
              update((s) => ({
                currentStep: 'chat',
                completedSteps: Array.from(new Set([...s.completedSteps, 'verify' as const])),
              }));
              navigate('#/learn/chat');
            }}
          >
            带着这些结果，和 AI 谈谈
            <IconArrow className="h-4 w-4" />
          </Button>
          <p className="text-[11px] text-ink-500">AI 不会告诉你答案，它只会问你问题。</p>
        </div>
      </div>
    </div>
  );
}