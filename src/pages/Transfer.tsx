import { useMemo, useState } from 'react';
import type { TransferResponse } from '../types';
import { getUnit } from '../data';
import { transferQuestions } from '../data/transfer';
import { analyzeTransfer, gradeQuestion, isAnswered } from '../lib/scoring';
import { Badge, Button, Callout, Card, Progress, SectionHeading, TextArea, cn } from '../components/ui';
import { IconAlert, IconArrow, IconCheck, IconRefresh, IconTarget } from '../components/icons';
import type { PageProps } from './types';

export function TransferPage({ session, update, navigate }: PageProps) {
  const unit = getUnit(session.unitId)!;
  const transfer = session.transfer;
  const responses = transfer?.responses ?? {};
  const [index, setIndex] = useState(() => {
    const i = transferQuestions.findIndex((q) => !responses[q.id]);
    return i < 0 ? 0 : i;
  });
  const [showPlan, setShowPlan] = useState(false);
  const [planText, setPlanText] = useState(transfer?.nextPlan ?? '');
  const [error, setError] = useState<string | null>(null);

  const analysis = analyzeTransfer(transfer);
  const done = !!transfer?.completedAt;
  const answeredCount = Object.keys(responses).length;

  const ensureTransfer = () =>
    update((s) => ({
      transfer: s.transfer ?? {
        questionIds: transferQuestions.map((q) => q.id),
        responses: {},
        startedAt: new Date().toISOString(),
      },
      currentStep: s.currentStep,
    }));

  const submitAnswer = (
    qid: string,
    answer: string | string[],
    selfJudgement: number,
    elapsedMs: number,
  ) => {
    if (!isAnswered(transferQuestions.find((q) => q.id === qid)!, answer)) {
      setError('请先作答。');
      return;
    }
    setError(null);
    const q = transferQuestions.find((x) => x.id === qid)!;
    const graded = gradeQuestion(q, answer);
    const resp: TransferResponse = {
      questionId: qid,
      answer,
      correct: graded.correct,
      keywordHit: graded.keywordHit,
      selfJudgement,
      elapsedMs,
      answeredAt: new Date().toISOString(),
    };
    update((s) => ({
      transfer: {
        questionIds: transferQuestions.map((x) => x.id),
        responses: { ...(s.transfer?.responses ?? {}), [qid]: resp },
        startedAt: s.transfer?.startedAt ?? new Date().toISOString(),
        nextPlan: s.transfer?.nextPlan,
        completedAt: s.transfer?.completedAt,
      },
    }));
  };

  const updateResponse = (qid: string, patch: Partial<TransferResponse>) => {
    update((s) => {
      if (!s.transfer) return {};
      const cur = s.transfer.responses[qid];
      if (!cur) return {};
      return {
        transfer: {
          ...s.transfer,
          responses: { ...s.transfer.responses, [qid]: { ...cur, ...patch } },
        },
      };
    });
  };

  const finish = () => {
    if (planText.trim().length < 6) {
      setError('请写下你下一步的准备，一两句就行。');
      return;
    }
    setError(null);
    update((s) => ({
      transfer: {
        questionIds: transferQuestions.map((x) => x.id),
        responses: s.transfer?.responses ?? {},
        startedAt: s.transfer?.startedAt ?? new Date().toISOString(),
        nextPlan: planText.trim(),
        completedAt: new Date().toISOString(),
      },
    }));
  };

  /* ------------------------- 结果视图 ------------------------- */
  if (done && analysis) {
    const before = session.verification?.responses
      ? (() => {
          const rs = Object.values(session.verification.responses);
          return rs.length ? Math.round((rs.filter((r) => r.correct).length / rs.length) * 100) : 0;
        })()
      : null;
    return (
      <div className="mx-auto w-full max-w-3xl px-4 pb-20 sm:px-6">
        <div className="pt-6">
          <SectionHeading
            eyebrow="附加环节 · 无 AI"
            title="迁移测试完成"
            desc="这一页没有任何 AI 提示。它只能粗略说明：你能不能把刚形成的反思方式，用到没见过的新题上。"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Box label="正确率" value={`${analysis.accuracy}%`} />
          <Box label="自判均值" value={`${analysis.avgSelfJudgement}`} />
          <Box label="自判偏差" value={`${analysis.calibrationDelta > 0 ? '+' : ''}${analysis.calibrationDelta}`} tone={Math.abs(analysis.calibrationDelta) > 15 ? 'rose' : undefined} />
          <Box label="写了错误归因" value={`${Math.round(analysis.errorAnalysisRate * 100)}%`} />
        </div>

        <Callout
          tone={analysis.strategySpecific ? 'good' : 'warn'}
          title={analysis.strategySpecific ? '改进策略写得比较具体' : '改进策略还可以更具体'}
          className="mt-4"
        >
          {analysis.strategySpecific
            ? '你的策略里出现了可执行的动作，这是好现象。真正的检验是一周后还能不能想起来、做出来。'
            : `你写了 ${analysis.strategyLength} 个字的策略。如果换成“哪天、做几道、做完写什么”，它才真的能被执行。`}
        </Callout>

        {before !== null && (
          <Card className="mt-4 p-5">
            <h3 className="text-sm font-semibold text-ink-900">AI 介入前后</h3>
            <div className="mt-3 flex items-end gap-6">
              <div>
                <div className="text-[11px] text-ink-500">验证环节（有 AI）</div>
                <div className="text-2xl font-semibold text-ink-700">{before}%</div>
              </div>
              <IconArrow className="mb-2 h-4 w-4 text-ink-500/50" />
              <div>
                <div className="text-[11px] text-ink-500">迁移测试（无 AI）</div>
                <div className="text-2xl font-semibold text-brand-700">{analysis.accuracy}%</div>
              </div>
              <p className="ml-auto max-w-[240px] text-[10.5px] leading-relaxed text-ink-500">
                两组题难度不同，不能直接当作“进步”或“退步”，只能作为观察线索。
              </p>
            </div>
          </Card>
        )}

        <Card className="mt-4 p-5">
          <h3 className="mb-2 text-sm font-semibold text-ink-900">逐题记录</h3>
          <div className="space-y-2">
            {transferQuestions.map((q, i) => {
              const r = transfer!.responses[q.id];
              if (!r) return null;
              return (
                <div key={q.id} className="rounded-lg border border-line px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-ink-500">第 {i + 1} 题</span>
                    <Badge tone={r.correct ? 'good' : 'bad'}>
                      {r.correct ? <IconCheck className="h-3 w-3" /> : <IconAlert className="h-3 w-3" />}
                      {r.correct ? '正确' : '错误'}
                    </Badge>
                    <span className="text-[10px] text-ink-500">自判掌握度 {r.selfJudgement}/100</span>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-600">{q.stem}</p>
                  {r.errorAnalysis && (
                    <p className="mt-1.5 rounded bg-mist px-2 py-1 text-[11px] text-ink-600">
                      你的错误归因：{r.errorAnalysis}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          {transfer?.nextPlan && (
            <div className="mt-3 rounded-lg bg-brand-50/60 px-3 py-2">
              <div className="text-[10px] text-ink-500">你的改进策略</div>
              <p className="mt-0.5 text-[12px] text-ink-700">{transfer.nextPlan}</p>
            </div>
          )}
        </Card>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="md"
            onClick={() => {
              update(() => ({ transfer: undefined }));
              setShowPlan(false);
              setPlanText('');
              setIndex(0);
            }}
          >
            <IconRefresh className="h-4 w-4" />
            重新做一次
          </Button>
          <div className="flex gap-2">
            <Button variant="secondary" size="md" onClick={() => navigate('#/learn/report')}>
              回到学习报告
            </Button>
            <Button variant="primary" size="md" onClick={() => navigate('#/')}>
              结束本轮
            </Button>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------- 计划填写 ------------------------- */
  if (showPlan) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 pb-20 sm:px-6">
        <div className="pt-6">
          <SectionHeading
            eyebrow="附加环节 · 无 AI"
            title="最后一步：你的改进策略"
            desc="没有提示，也没有标准答案。写你真正打算做的事。"
          />
        </div>
        <Card className="p-5 sm:p-6">
          <label className="label" htmlFor="next-plan">
            下一次遇到类似问题，你准备怎么处理？<span className="ml-1 text-rose-500">*</span>
          </label>
          <TextArea
            id="next-plan"
            className="mt-2"
            rows={5}
            value={planText}
            onChange={(e) => setPlanText(e.target.value)}
            placeholder="例如：这周先找出 3 道“恒容充惰性气体”的题，做之前先写出各物质的浓度是否变化，再判断平衡；做完在旁边写一句我当时为什么犹豫。"
          />
          {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
          <div className="mt-4 flex justify-end">
            <Button variant="primary" size="md" onClick={finish}>
              提交并查看结果
              <IconArrow className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  /* ------------------------- 答题 ------------------------- */
  const q = transferQuestions[index];
  const existing = responses[q.id];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-20 sm:px-6">
      <div className="pt-6">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <SectionHeading
            eyebrow="附加环节 · 无 AI"
            title="这一关没有 AI"
            desc="没有提示、没有追问、没有引导。你只需要用你自己现在的判断完成它。"
          />
          <div className="mb-5 text-right">
            <div className="text-xs text-ink-500">
              {answeredCount} / {transferQuestions.length}
            </div>
            <div className="mt-1.5 w-28">
              <Progress value={(answeredCount / transferQuestions.length) * 100} />
            </div>
          </div>
        </div>
        <Callout tone="warn" title="请先确认" icon={<IconAlert className="h-4 w-4" />} className="mb-4">
          这一部分不会出现任何 AI 提示。作答后你会立刻看到对错，然后被要求自己分析出错的原因——这部分同样没有 AI 帮忙。
        </Callout>
      </div>

      <TransferQuestion
        key={q.id}
        index={index}
        total={transferQuestions.length}
        question={q}
        existing={existing}
        onRoute={ensureTransfer}
        onSubmit={(answer, judgement, ms) => submitAnswer(q.id, answer, judgement, ms)}
        onErrorAnalysis={(text) => updateResponse(q.id, { errorAnalysis: text })}
        onNext={() => {
          if (index + 1 < transferQuestions.length) {
            setIndex(index + 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            setShowPlan(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }}
        error={error}
      />

      <p className="mt-4 text-center text-[11px] text-ink-500">
        <IconTarget className="mr-1 inline h-3.5 w-3.5" />
        单元：{unit.name} · 这一关的成绩不会影响学习报告中的任何结论，只作为观察线索。
      </p>
    </div>
  );
}

function TransferQuestion({
  index,
  total,
  question,
  existing,
  onSubmit,
  onErrorAnalysis,
  onNext,
  onRoute,
  error,
}: {
  index: number;
  total: number;
  question: (typeof transferQuestions)[number];
  existing?: TransferResponse;
  onSubmit: (answer: string | string[], judgement: number, ms: number) => void;
  onErrorAnalysis: (text: string) => void;
  onNext: () => void;
  onRoute: () => void;
  error: string | null;
}) {
  const [answer, setAnswer] = useState<string | string[]>(existing?.answer ?? '');
  const [judgement, setJudgement] = useState(existing?.selfJudgement ?? 50);
  const [start] = useState(Date.now());
  const [err, setErr] = useState<string | null>(null);

  const revealed = !!existing;

  const submit = () => {
    if (!isAnswered(question, answer)) {
      setErr('请先作答。');
      return;
    }
    setErr(null);
    onRoute();
    onSubmit(answer, judgement, Date.now() - start);
  };

  const analysis = useMemo(() => existing?.errorAnalysis ?? '', [existing?.errorAnalysis]);

  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge tone="muted">
          第 {index + 1} / {total} 题
        </Badge>
        <Badge tone="muted">新题 · 无提示</Badge>
      </div>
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
                disabled={revealed}
                onClick={() => setAnswer(o.key)}
                className={cn(
                  'flex w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-all',
                  active ? 'border-brand-400 bg-brand-50/70' : 'border-line bg-white hover:border-brand-200',
                  revealed && 'cursor-default',
                  revealed && o.key === question.answer && 'border-emerald-300 bg-emerald-50/60',
                  revealed && active && o.key !== question.answer && 'border-rose-300 bg-rose-50/60',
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

        {question.type === 'short' && (
          <TextArea
            rows={4}
            data-role="short-answer"
            value={typeof answer === 'string' ? answer : ''}
            disabled={revealed}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="写出你的答案和理由。"
          />
        )}
      </div>

      {!revealed && (
        <>
          <div className="mt-4 rounded-xl bg-mist/70 px-4 py-3">
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="text-xs font-medium text-ink-600">作答之前：你估计自己这道题能得多少分？</span>
              <span className="text-sm font-semibold text-brand-700">{judgement}</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={judgement}
              onChange={(e) => setJudgement(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-brand-100 accent-brand-600"
              aria-label="对自己这道题掌握程度的判断"
            />
            <div className="mt-1 flex justify-between text-[10px] text-ink-500">
              <span>完全不会</span>
              <span>有把握</span>
            </div>
          </div>
          {(err || error) && <p className="mt-2 text-xs text-rose-600">{err || error}</p>}
          <div className="mt-4 flex justify-end">
            <Button variant="primary" size="md" onClick={submit}>
              提交答案
            </Button>
          </div>
        </>
      )}

      {revealed && (
        <div className="mt-4">
          <Callout
            tone={existing!.correct ? 'good' : 'bad'}
            title={existing!.correct ? '答对了' : '这道题答错了'}
            icon={existing!.correct ? <IconCheck className="h-4 w-4" /> : <IconAlert className="h-4 w-4" />}
          >
            <p className="mt-0.5">
              正确答案：<span className="font-medium text-ink-800">{question.answer}</span>
            </p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed">{question.explanation}</p>
            <p className="mt-1.5 text-[11px] text-ink-500">
              你答前的自判：{existing!.selfJudgement}/100 {existing!.selfJudgement >= 70 && !existing!.correct ? '（偏高）' : ''}
            </p>
          </Callout>

          {!existing!.correct && (
            <div className="mt-3">
              <label className="label" htmlFor={`ea-${question.id}`}>
                你觉得这道题错在哪里？（自己分析，没有 AI 帮忙）
              </label>
              <TextArea
                id={`ea-${question.id}`}
                data-role="error-analysis"
                className="mt-2"
                rows={3}
                value={analysis}
                onChange={(e) => onErrorAnalysis(e.target.value)}
                placeholder="例如：我把平衡时的浓度直接用了起始浓度，没有先算变化量。"
              />
            </div>
          )}

          <div className="mt-4 flex justify-end">
            <Button variant="primary" size="md" onClick={onNext}>
              {index + 1 === total ? '完成，写改进策略' : '下一题'}
              <IconArrow className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function Box({ label, value, tone }: { label: string; value: string; tone?: 'rose' }) {
  return (
    <div className="rounded-xl border border-line bg-white px-4 py-3">
      <div className="text-[11px] text-ink-500">{label}</div>
      <div className={cn('mt-0.5 text-2xl font-semibold', tone === 'rose' ? 'text-rose-600' : 'text-ink-900')}>
        {value}
      </div>
    </div>
  );
}