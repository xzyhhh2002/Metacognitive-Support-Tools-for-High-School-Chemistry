import { useMemo, useState } from 'react';
import type { ReviewCause, ReviewDiagnosis, ReviewRecord, ReviewSubject } from '../types';
import {
  BRANCH_LABEL,
  CAUSE_LABEL,
  DIAGNOSIS_LABEL,
  UNSure_LABEL,
  classifyBranch,
  directionCorrect,
  explainsCondition,
  explainsConcentration,
  judgeBasis,
  isUnclassified,
  nextProbe,
  probeAt,
  resolveCause,
  suggestCause,
} from '../ai/review';
import { getQuestion } from '../data';
import { REVIEW_CASE_ID, REVIEW_SOURCE_ID } from '../data/review';
import { kcsFor, stepLabel, stepsFor } from '../ai/subject';
import { pickPracticeFor, practiceById, relationToOriginal, topicHasPractice } from '../data/practice';
import { judgePracticeBasis } from '../ai/basisJudge';
import { analyzeSubject } from '../ai/subject';
import type { PracticeItem } from '../data/practice';
import { getCurrentReviewId, getReview, openOrCreate, setCurrentReview, startReviewWithSubject, upsertReview } from '../lib/reviewStore';
import { guessConditions } from '../lib/paperFile';
import { nowIso } from '../lib/id';
import { Badge, Button, Callout, Card, Field, SectionHeading, TextArea, cn } from '../components/ui';
import { IconArrow, IconBulb, IconCamera, IconChat, IconCheck, IconLock, IconTarget } from '../components/icons';

const STAGE_LABEL = ['还原想法', '核对考点', '追问', '确认错因', '同类练习'];

const STAGE_ORDER: ReviewRecord['stage'][] = ['capture', 'recall', 'recap', 'dialogue', 'summary', 'variant', 'done'];

const CUSTOM_STEP = 'custom';

function stageIndex(stage: ReviewRecord['stage']): number {
  const i = STAGE_ORDER.indexOf(stage);
  if (i <= 1) return 0; // capture/recall 都算第 1 步「还原想法」
  return Math.min(i - 1, 4);
}

/** 默认复盘对象：题库里的氩气题（重点验收案例） */
function defaultSubject(): ReviewSubject {
  const q = getQuestion(REVIEW_SOURCE_ID);
  return {
    source: 'bank',
    sourceId: REVIEW_SOURCE_ID,
    stem: q?.stem ?? '恒温恒容充入氩气的平衡题',
    options: q?.options ?? [],
    conditions: ['恒温', '恒容密闭容器', '充入少量氩气'],
    hasPractice: true,
  };
}

export function ReviewPage({ navigate, bankId }: { navigate: (path: string) => void; bankId?: string }) {
  const [record, setRecord] = useState<ReviewRecord>(() => {
    // 从题库题号直接进入（#/review/bank/<id>）：
    // 同一道题若已有“当前复盘”，接着这一份（刷新后才不会丢结果）；
    // 换题或没有记录时才新开一份。
    if (bankId) {
      const currentId = getCurrentReviewId();
      const current = currentId ? getReview(currentId) : undefined;
      if (current && current.subject?.sourceId === bankId) return current;
      const q = getQuestion(bankId);
      if (q) {
        return startReviewWithSubject(REVIEW_CASE_ID, {
          source: 'bank',
          sourceId: q.id,
          stem: q.stem,
          options: q.options ?? [],
          conditions: guessConditions(q.stem),
          hasPractice: true,
        });
      }
    }
    return openOrCreate(REVIEW_CASE_ID, defaultSubject());
  });
  const subject = record.subject ?? defaultSubject();

  const [choice, setChoice] = useState<string | null>(record.recall?.choice ?? null);
  const [choiceUnknown, setChoiceUnknown] = useState(record.recall?.choiceUnknown ?? false);
  /** 无选项题：学生当时写的原答案或算式 */
  const [answerText, setAnswerText] = useState(record.recall?.answerText ?? '');
  const [basis, setBasis] = useState(record.recall?.basis ?? '');
  const [basisUnknown, setBasisUnknown] = useState(record.recall?.basisUnknown ?? false);
  const [hardest, setHardest] = useState(record.recall?.hardestStep ?? '');
  const [hardestUnknown, setHardestUnknown] = useState(record.recall?.hardestUnknown ?? false);
  const [hardestNote, setHardestNote] = useState(record.recall?.hardestNote ?? '');

  const [pickedKcs, setPickedKcs] = useState<string[]>(record.recap?.kcs ?? []);
  const [customKcs, setCustomKcs] = useState<string[]>(record.recap?.kcsCustom ?? []);
  const [pickedSteps, setPickedSteps] = useState<string[]>(record.recap?.steps ?? []);
  const [input, setInput] = useState('');

  const [practiceChoice, setPracticeChoice] = useState(record.practice?.answer ?? '');
  const [practiceBasis, setPracticeBasis] = useState(record.practice?.basis ?? '');
  const [strategy, setStrategy] = useState(record.strategy ?? '');
  const rewriting = (record.practiceAttempts?.length ?? 0) > 0;
  const firstConfidence = record.practiceAttempts?.[0]?.confidence;
  const [confidence, setConfidence] = useState<'sure' | 'maybe' | 'unsure' | null>(
    (record.practiceAttempts?.[record.practiceAttempts.length - 1]?.confidence as 'sure' | 'maybe' | 'unsure' | undefined) ?? null,
  );
  const [showImage, setShowImage] = useState(false);

  const persist = (next: ReviewRecord) => {
    setRecord(next);
    upsertReview(next);
    // 不清“当前复盘”：刷新后仍要能看到刚完成的结果与两次作答。
    // 换题由各选题入口重新设置 current，不受影响。
  };

  const recall = record.recall;
  const dialogue = record.dialogue;
  const practiceResult = record.practice;
  const branch = dialogue?.branch ?? (recall ? classifyBranch(recall) : null);
  const profile = useMemo(() => analyzeSubject(subject), [subject]);
  const topicKcs = useMemo(() => kcsFor(profile.topic), [profile.topic]);
  const cause: ReviewCause | null = record.diagnosis
    ? resolveCause(record.diagnosis, branch, recall?.basis ?? '', dialogue?.verified)
    : null;
  const practice: PracticeItem | null = cause ? pickPracticeFor(profile.topic, cause, subject.practices) : null;
  const practiceJudged = practice ? judgePracticeBasis(practice, practiceResult?.basis ?? '') : null;
  const relation = practice ? relationToOriginal(subject, practice) : null;
  const basisVerdict = practiceJudged ?? { verdict: 'uncertain' as const, label: '', needsCheck: false };

  /* ------------------------- 一、还原想法 ------------------------- */
  const hasOptions = subject.options.length > 0;
  // 有选项：选一个字母或「记不清」；无选项：写原答案/算式，或「记不清」
  const answerFilled = hasOptions
    ? choice !== null || choiceUnknown
    : answerText.trim().length > 0 || choiceUnknown;
  const canSaveRecall =
    answerFilled && (basis.trim().length > 0 || basisUnknown) && (hardest !== '' || hardestUnknown);

  const saveRecall = () => {
    persist({
      ...record,
      stage: 'recap',
      recall: {
        choice: choiceUnknown ? null : choice,
        choiceUnknown,
        answerText: hasOptions ? undefined : answerText.trim(),
        basis: basisUnknown ? '' : basis.trim(),
        basisUnknown,
        hardestStep: hardestUnknown ? 'unknown' : hardest,
        hardestNote: hardestNote.trim(),
        hardestUnknown,
        savedAt: nowIso(),
      },
    });
  };

  /* ------------------------- 二、核对考点 ------------------------- */
  const saveRecap = () => {
    const next: ReviewRecord = {
      ...record,
      stage: 'dialogue',
      recap: { kcs: pickedKcs, kcsCustom: customKcs, steps: pickedSteps, savedAt: nowIso() },
    };
    if (!record.dialogue && record.recall) {
      const b = classifyBranch(record.recall);
      const first = probeAt(profile.topic, b, profile, 0, record.recall.basis);
      next.dialogue = {
        branch: b,
        turns: [{ role: 'ai', text: first.text, at: nowIso(), branch: b, kind: 'opening' }],
        answers: 0,
      };
    }
    persist(next);
  };

  /* ------------------------- 三、追问 ------------------------- */
  const send = (raw: string) => {
    if (!dialogue || dialogue.finishedAt || !raw.trim()) return;
    const answers = dialogue.answers + 1;
    const next = nextProbe(profile.topic, dialogue.branch, profile, raw, answers, recall?.basis ?? '', {
      verified: dialogue.verified,
      statements: dialogue.evidence,
      hedges: dialogue.hedges,
    });
    persist({
      ...record,
      dialogue: {
        ...dialogue,
        turns: [
          ...dialogue.turns,
          { role: 'student', text: raw.trim(), at: nowIso() },
          {
            role: 'ai',
            text: next.text,
            at: nowIso(),
            branch: dialogue.branch,
            kind: next.closing ? 'closing' : 'probe',
          },
        ],
        answers,
        verified: next.verified,
        evidence: next.statements,
        hedges: (dialogue.hedges ?? 0) + (next.signal === 'hedge' ? 1 : 0),
        finishedAt: next.closing ? nowIso() : undefined,
      },
    });
    setInput('');
  };

  /* ------------------------- 四、确认错因 ------------------------- */
  const confirmDiagnosis = (d: ReviewDiagnosis) => {
    if (!recall) return;
    const stuck = stepLabel(profile.topic, recall.hardestStep, recall.hardestNote);
    const c = resolveCause(d, branch, recall.basis, dialogue?.verified);
    const picked = pickPracticeFor(profile.topic, c, subject.practices);
    persist({
      ...record,
      stage: 'summary',
      diagnosis: d,
      summary: {
        stuckStep: stuck,
        practice: picked ? picked.tag : '暂无可匹配的练习',
        confirmedAt: nowIso(),
      },
    });
  };

  /* ------------------------- 五、同类练习 ------------------------- */
  const submitPractice = () => {
    if (!practice || !practiceChoice || !practiceBasis.trim()) return;
    const ok = directionCorrect(practiceChoice, practice.answer);
    const judgement = judgePracticeBasis(practice, practiceBasis);
    const previous = record.practiceAttempts ?? [];
    const attempt = {
      choice: practiceChoice,
      basis: practiceBasis.trim(),
      correct: ok,
      basisVerdict: judgement.verdict,
      confidence: (previous[0]?.confidence ?? confidence) ?? undefined,
      practiceId: practice.id,
      judgeVersion: 2,
      // 已经有作答记录时，这一次是“看过提示后的改写”
      afterHint: previous.length > 0,
      submittedAt: nowIso(),
    };
    persist({
      ...record,
      stage: 'done',
      // 结果页展示最新一次；attempts 里两条都留着，互不覆盖
      practice: {
        id: practice.id,
        tag: practice.tag,
        answer: practiceChoice,
        correct: ok,
        basis: practiceBasis.trim(),
        submittedAt: attempt.submittedAt,
      },
      practiceAttempts: [...previous, attempt],
      variant: {
        choice: practiceChoice,
        basis: practiceBasis.trim(),
        directionCorrect: ok,
        explainsConcentration: judgement.verdict === 'clear',
        submittedAt: attempt.submittedAt,
      },
    });
  };

  const restart = () => {
    navigate('#/review/start');
  };

  const canShowFlow = record.stage !== 'capture';

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-20 sm:px-6">
      <div className="pt-8">
        <SectionHeading
          eyebrow="讲评后错题复盘"
          title="这道题，你当时是怎么想的"
          desc="不用重做，先把当时的选择和依据说清楚。"
          right={
            <div className="flex items-center gap-2">
              <Badge tone="info">演示模式 · 预设分支</Badge>
              <Button variant="ghost" size="sm" onClick={() => navigate('#/review/start')}>
                换一道题
              </Button>
            </div>
          }
        />
      </div>

      {!canShowFlow && (
        <section className="border-t border-line pt-6">
          <p className="text-sm text-ink-700">还没有选复盘对象。</p>
          <Button variant="primary" className="mt-3" onClick={() => navigate('#/review/start')}>
            去选一道错题
          </Button>
        </section>
      )}

      {canShowFlow && (
        <>
          {/* 进度：桌面显示五段，窄屏压成一行 */}
          <div className="mb-6 flex items-center justify-between gap-4 border-b border-line pb-3">
            <ol className="hidden flex-wrap items-center gap-x-5 gap-y-1 text-[12px] sm:flex">
              {STAGE_LABEL.map((label, i) => {
                const active = stageIndex(record.stage) === i;
                const done = stageIndex(record.stage) > i;
                return (
                  <li
                    key={label}
                    className={cn(
                      'flex items-baseline gap-1.5',
                      active ? 'text-brand-700' : done ? 'text-ink-500' : 'text-ink-400',
                    )}
                  >
                    <span className="num text-[11px]">{i + 1}</span>
                    <span className={cn(active && 'font-medium')}>{label}</span>
                    {done && <IconCheck className="h-3 w-3" strokeWidth={3} />}
                  </li>
                );
              })}
            </ol>
            <span className="text-[12px] text-ink-500 sm:hidden" data-role="step-indicator">
              第 {stageIndex(record.stage) + 1}/5 步 · {STAGE_LABEL[stageIndex(record.stage)]}
            </span>
            <button
              type="button"
              onClick={() => navigate('#/review/start')}
              className="text-[12px] text-ink-500 underline underline-offset-4 hover:text-brand-700"
            >
              换一道题
            </button>
          </div>

          {/* 原题：书页排版 */}
          <section className="mb-8">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="kicker">原题</h2>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="muted">
                  {subject.source === 'photo'
                    ? '拍照上传'
                    : subject.source === 'paper'
                      ? `试卷第 ${subject.paperNo} 题`
                      : '题库原题'}
                </Badge>
                {subject.ocr && (
                  <Badge tone={subject.ocr.corrected ? 'warn' : 'good'}>
                    {subject.ocr.corrected ? `已手动修正：${subject.ocr.correctedFields.join('、')}` : '识别结果未修改'}
                  </Badge>
                )}
                {subject.imageDataUrl && (
                  <button
                    type="button"
                    data-role="toggle-image"
                    onClick={() => setShowImage((v) => !v)}
                    className="text-[12px] text-brand-700 underline underline-offset-4 hover:text-brand-800"
                  >
                    {showImage ? '收起原图' : '看原图'}
                  </button>
                )}
              </div>
            </div>
            {showImage && subject.imageDataUrl && (
              <img
                src={subject.imageDataUrl}
                alt="错题原图"
                data-role="subject-image"
                className="mb-4 max-h-64 w-full border border-line object-contain"
              />
            )}
            <p className="book" data-role="review-stem">
              {subject.stem}
            </p>
            {subject.options.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {subject.options.map((o) => (
                  <li key={o.key} className="text-sm text-ink-600">
                    <span className="mr-2 font-medium text-ink-800">{o.key}</span>
                    {o.text}
                  </li>
                ))}
              </ul>
            )}
            {subject.conditions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {subject.conditions.map((c) => (
                  <span key={c} className="bg-mist px-2 py-0.5 font-sans text-[11px] text-ink-600">
                    {c}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* 一、还原想法 */}
          {record.stage === 'recall' && (
            <section className="border-t border-line pt-6">
              <Field
                label={hasOptions ? '① 我当时选的是' : '① 我当时写的是'}
                hint={
                  hasOptions
                    ? '记不住就选“记不清”，这也是有效信息。'
                    : '把当时的答案或算式照原样写下来（不用改对），记不住就选“记不清”。'
                }
              >
                <div className="flex flex-wrap gap-2">
                  {subject.options.map((o) => (
                    <button
                      key={o.key}
                      type="button"
                      data-role={`recall-choice-${o.key}`}
                      onClick={() => {
                        setChoice(o.key);
                        setChoiceUnknown(false);
                      }}
                      className={cn(
                        'border px-4 py-2 font-sans text-sm transition-colors',
                        !choiceUnknown && choice === o.key
                          ? 'border-brand-400 bg-brand-50 text-brand-700'
                          : 'border-line bg-white text-ink-700 hover:border-brand-200',
                      )}
                    >
                      {o.key}
                    </button>
                  ))}
                  <button
                    type="button"
                    data-role="recall-choice-unknown"
                    onClick={() => {
                      setChoice(null);
                      setChoiceUnknown(true);
                    }}
                    className={cn(
                      'border px-4 py-2 font-sans text-sm transition-colors',
                      choiceUnknown ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink-700 hover:border-brand-200',
                    )}
                  >
                    记不清
                  </button>
                </div>

                {!hasOptions && (
                  <div className="mt-3">
                    <input
                      data-role="recall-answer"
                      value={answerText}
                      disabled={choiceUnknown}
                      onChange={(e) => setAnswerText(e.target.value)}
                      placeholder="例如：0.1 mol/L，或 c₁V₁ = c₂V₂ 代入后的算式"
                      className="h-11 w-full border border-line bg-[#FCFAF5] px-3.5 font-serif text-[15px] text-ink-900 placeholder:font-sans placeholder:text-[13px] placeholder:text-ink-400 focus:border-brand-600 focus:outline-none disabled:bg-mist"
                    />
                    <p className="mt-1.5 text-[11px] text-ink-500">
                      本题没有选项，直接写你当时得到的答案或列式即可；后面会原样保留。
                    </p>
                  </div>
                )}
              </Field>

              <div className="mt-5">
                <Field
                  label="② 当时的依据是什么"
                  hint="用你当时脑子里的话，不用改成标准答案。"
                  right={
                    <button
                      type="button"
                      data-role="recall-basis-unknown"
                      className="text-[11px] text-brand-600 hover:underline"
                      onClick={() => {
                        setBasisUnknown((v) => !v);
                        if (!basisUnknown) setBasis('');
                      }}
                    >
                      {basisUnknown ? '改为自己写' : '记不清了'}
                    </button>
                  }
                >
                  <TextArea
                    data-role="recall-basis"
                    rows={3}
                    value={basis}
                    disabled={basisUnknown}
                    onChange={(e) => setBasis(e.target.value)}
                    placeholder="用你当时脑子里的话写，不必改成标准答案"
                  />
                </Field>
              </div>

              <div className="mt-5">
                <Field
                  label="③ 哪一步最没把握"
                  hint="选项按这道题的题型生成；都不合适就选「自己填写」。"
                >
                  <select
                    data-role="recall-hardest"
                    value={hardestUnknown ? 'unknown' : hardest}
                    onFocus={(e) => {
                      // 小屏上吸底按钮会压住选择框：聚焦时把它滚到视口中部
                      e.currentTarget.scrollIntoView({ block: 'center', behavior: 'smooth' });
                    }}
                    onChange={(e) => {
                      const v = e.target.value;
                      setHardestUnknown(v === 'unknown');
                      setHardest(v);
                    }}
                    className="h-10 w-full border border-line bg-[#FCFAF5] px-3 font-sans text-[13.5px] text-ink-900 focus:border-brand-600 focus:outline-none"
                  >
                    <option value="">请选择</option>
                    {stepsFor(profile.topic).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                    <option value={CUSTOM_STEP}>其他（自己填写这一步）</option>
                    <option value="unknown">记不清是哪一步</option>
                  </select>
                  <TextArea
                    data-role="recall-hardest-note"
                    rows={2}
                    value={hardestNote}
                    onChange={(e) => setHardestNote(e.target.value)}
                    placeholder={
                      hardest === CUSTOM_STEP
                        ? '写下卡住的那一步（这里的内容会出现在小结里）'
                        : '补一句：当时卡在哪儿（可不填）'
                    }
                    className="mt-2"
                  />
                </Field>
              </div>

              {/* 小屏留出与吸底按钮等高的空白，最后一项才能滚到按钮上方 */}
              <div className="h-24 sm:hidden" aria-hidden="true" data-role="action-spacer" />

              {/* 主操作：手机上吸底，保证随时可点；桌面跟在表单后面 */}
              <div className="sticky bottom-0 z-10 -mx-5 border-t border-line bg-paper/95 px-5 py-3 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0">
                <div className="flex justify-end">
                  <Button
                    variant="primary"
                    size="md"
                    data-role="recall-next"
                    disabled={!canSaveRecall}
                    onClick={saveRecall}
                    className="w-full sm:w-auto"
                  >
                    保存这份回顾
                    <IconArrow className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </section>
          )}

          {/* 二、核对考点 */}
          {record.stage === 'recap' && (
            <section className="border-t border-line pt-6">
              <h3 className="text-sm font-semibold text-ink-800">核对：这道题涉及哪些知识点和步骤</h3>
              <p className="mt-1 text-xs text-ink-500">
                知识点按这道题生成，不判对错。没有合适的可以自己补，或者直接跳过。
              </p>

              <div className="mt-4">
                <div className="label mb-2">知识点</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {topicKcs.map((k) => {
                    const on = pickedKcs.includes(k.id);
                    return (
                      <button
                        key={k.id}
                        type="button"
                        data-role={`kc-${k.id}`}
                        aria-pressed={on}
                        onClick={() => setPickedKcs((prev) => (on ? prev.filter((x) => x !== k.id) : [...prev, k.id]))}
                        className={cn(
                          'border px-3 py-2.5 text-left transition-colors',
                          on ? 'border-brand-400 bg-brand-50/70 text-brand-800' : 'border-line bg-white text-ink-700 hover:border-brand-200',
                        )}
                      >
                        <span className="flex items-center gap-2 font-medium">
                          <span className={cn('grid h-4 w-4 shrink-0 place-items-center rounded border', on ? 'border-brand-500 bg-brand-500 text-white' : 'border-line')}>
                            {on && <IconCheck className="h-2.5 w-2.5" strokeWidth={4} />}
                          </span>
                          {k.name}
                        </span>
                        {k.summary && <span className="mt-1 block pl-6 text-[11px] leading-relaxed text-ink-500">{k.summary}</span>}
                      </button>
                    );
                  })}
                </div>

                {topicKcs.length === 0 && (
                  <p className="bg-mist px-3 py-2 font-sans text-[11.5px] text-ink-600">
                    题库里还没有这道题对应的知识点——你可以在下面自己写，也可以直接跳过这一步。
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    data-role="kc-custom-input"
                    placeholder="自己补充一个知识点（按回车加入）"
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter') return;
                      const v = (e.target as HTMLInputElement).value.trim();
                      if (!v) return;
                      setCustomKcs((prev) => [...prev, v]);
                      (e.target as HTMLInputElement).value = '';
                    }}
                    className="h-9 min-w-[12rem] flex-1 border border-line bg-[#FCFAF5] px-3 font-sans text-[12px]"
                  />
                  <span className="text-[11px] text-ink-400">按回车加入</span>
                </div>
                {customKcs.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {customKcs.map((k, i) => (
                      <span key={`${k}-${i}`} className="inline-flex items-center gap-1 border border-brand-200 bg-brand-50 px-2.5 py-1 font-sans text-[12px] text-brand-800">
                        {k}
                        <button
                          type="button"
                          onClick={() => setCustomKcs((prev) => prev.filter((_, j) => j !== i))}
                          className="text-brand-600 hover:text-brand-800"
                          aria-label={`删除知识点 ${k}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                {pickedKcs.length === 0 && customKcs.length === 0 && (
                  <p className="mt-2 text-[11px] text-ink-500">不选也可以继续——这一步只是帮你看清考什么。</p>
                )}
              </div>

              <div className="mt-5">
                <div className="label mb-2">解题步骤（按本题题型生成）</div>
                <div className="space-y-2">
                  {stepsFor(profile.topic).map((s) => {
                    const on = pickedSteps.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        data-role={`step-${s.id}`}
                        aria-pressed={on}
                        onClick={() => setPickedSteps((prev) => (on ? prev.filter((x) => x !== s.id) : [...prev, s.id]))}
                        className={cn(
                          'flex w-full items-center gap-2 border px-3 py-2 text-left font-serif text-[14.5px] transition-colors',
                          on ? 'border-brand-400 bg-brand-50/70 text-brand-800' : 'border-line bg-white text-ink-700 hover:border-brand-200',
                        )}
                      >
                        <span className={cn('grid h-4 w-4 place-items-center rounded border', on ? 'border-brand-500 bg-brand-500 text-white' : 'border-line')}>
                          {on && <IconCheck className="h-2.5 w-2.5" strokeWidth={4} />}
                        </span>
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 flex justify-end">
                <Button variant="primary" data-role="recap-next" onClick={saveRecap}>
                  进入追问
                  <IconArrow className="h-4 w-4" />
                </Button>
              </div>
            </section>
          )}

          {/* 三、追问 */}
          {record.stage === 'dialogue' && dialogue && (
            <section className="border-t border-line pt-6">
              <Callout tone="info" title="预设分支" icon={<IconChat className="h-4 w-4" />} className="mb-4">
                <span data-role="branch-label">
                  {dialogue.branch === 'unclear' && recall?.basisUnknown ? UNSure_LABEL : BRANCH_LABEL[dialogue.branch]}
                </span>
                <span className="mt-1 block text-[11px] text-ink-500">
                  {dialogue.branch === 'unclear' && recall && isUnclassified(recall)
                    ? '规则没能把你的话归类，所以下面先按你的原话接着问——你写的内容会原样保留。'
                    : '演示模式按你写的原话匹配追问，不是实时模型；每条只问一个问题，不给答案。'}
                </span>
              </Callout>

              <div className="space-y-3">
                {dialogue.turns.map((t, i) => (
                  <div key={`${t.at}-${i}`} className={cn('flex', t.role === 'student' ? 'justify-end' : 'justify-start')}>
                    <div
                      data-role={t.role === 'student' ? 'student-turn' : 'ai-turn'}
                      className={cn(
                        'max-w-[85%] px-4 py-2.5 font-serif text-[15px] leading-[1.85]',
                        t.role === 'student' ? 'bg-brand-500 text-white' : 'border border-line bg-white text-ink-800',
                      )}
                    >
                      {t.text}
                    </div>
                  </div>
                ))}
              </div>

              {!dialogue.finishedAt ? (
                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                  <TextArea
                    data-role="dialogue-input"
                    rows={2}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="用你自己的话说，不用组织得很工整"
                    className="flex-1"
                  />
                  <div className="flex gap-2 sm:flex-col">
                    <Button variant="primary" data-role="dialogue-send" disabled={!input.trim()} onClick={() => send(input)}>
                      发送
                    </Button>
                    <Button variant="ghost" data-role="dialogue-idk" onClick={() => send('我不知道')}>
                      我不知道
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-5">
                  <p className="mb-2 text-xs text-ink-500">追问结束。现在由你自己判断：这次的困难主要出在哪里？</p>
                  {dialogue?.verified && (
                    <p className="mb-2 text-[11.5px] text-ink-500" data-role="cause-suggestion">
                      系统根据你刚才的回答，倾向
                      <b className="mx-1 text-brand-700">
                        {profile.topic === 'temperature' && suggestCause(dialogue.verified) === 'concentration'
                        ? '推理步骤'
                        : CAUSE_LABEL[suggestCause(dialogue.verified) ?? 'concept']}
                      </b>
                      ；你可以按自己的判断改。
                    </p>
                  )}
                  <div className="grid gap-2 sm:grid-cols-3">
                    {(
                      [
                        { id: 'concept' as const, label: '概念理解' },
                        { id: 'condition' as const, label: '条件识别' },
                        { id: 'reasoning' as const, label: '推理步骤' },
                      ]
                    ).map((d) => (
                      <Button key={d.id} variant="secondary" data-role={`diag-${d.id}`} onClick={() => confirmDiagnosis(d.id)}>
                        {d.label}
                      </Button>
                    ))}
                  </div>
                  <button
                    type="button"
                    data-role="diag-undecided"
                    className="mt-2 text-xs text-ink-500 hover:text-brand-600"
                    onClick={() => confirmDiagnosis('undecided')}
                  >
                    说不上来，按我说的判断
                  </button>
                </div>
              )}
            </section>
          )}

          {/* 四、小结 + 练习匹配 */}
          {record.stage === 'summary' && recall && record.diagnosis && cause && (
            <div className="space-y-4">
              <section className="border-t border-line pt-6">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-800">
                  <IconTarget className="h-4 w-4 text-brand-600" />
                  复盘小结
                </h3>
                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="text-[11px] text-ink-500">{hasOptions ? '我当时选的是' : '我当时写的答案是'}</dt>
                    <dd className="mt-1 text-ink-800" data-role="summary-answer">
                      {recall.choiceUnknown
                        ? '（当时选了“记不清”）'
                        : hasOptions
                          ? `选项 ${recall.choice ?? '—'}`
                          : recall.answerText?.trim() || '（未填写）'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-ink-500">我的原话</dt>
                    <dd className="mt-1 bg-mist px-3 py-2 font-serif text-[15px] text-ink-900" data-role="summary-basis">
                      {recall.basisUnknown ? '（当时选了“记不清”）' : recall.basis}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-ink-500">我认为卡住的地方</dt>
                    <dd className="mt-1 text-ink-800" data-role="summary-stuck">
                      {DIAGNOSIS_LABEL[record.diagnosis]} · {record.summary?.stuckStep}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-ink-500">按你的原话，练习方向放在</dt>
                    <dd className="mt-1 text-ink-800" data-role="summary-cause">
                      {profile.topic === 'temperature' && cause === 'concentration' ? '推理步骤' : CAUSE_LABEL[cause]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-ink-500">下一条练习</dt>
                    <dd className="mt-1 border-l-2 border-brand-600 bg-brand-50 px-3 py-2 font-serif text-[14.5px] text-brand-900" data-role="summary-practice">
                      {practice ? `${practice.tag}${relation ? ` · ${relation}` : ''}` : '暂无可匹配的练习'}
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 text-[11px] text-ink-500">
                  练习方向由你的判断与原话共同决定；不满意可以回上一步改。
                </p>
              </section>

              <div className="flex flex-wrap justify-between gap-2">
                <Button variant="ghost" onClick={() => persist({ ...record, stage: 'dialogue' })}>
                  回到追问
                </Button>
                <Button
                  variant="primary"
                  data-role="summary-next"
                  onClick={() => persist({ ...record, stage: 'variant' })}
                >
                  {practice ? '去做这道练习' : '继续（暂无匹配练习）'}
                  <IconArrow className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* 五、同类练习 */}
          {record.stage === 'variant' && (
            <section className="border-t border-line pt-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink-800">
                  {rewriting ? '同类练习 · 看过提示后改写' : '同类练习 · 首次独立作答'}
                </h3>
                <div className="flex items-center gap-2">
                  <Badge tone={rewriting ? 'info' : 'warn'}>{rewriting ? '改写' : '首次独立作答'}</Badge>
                </div>
              </div>

              {!practice && (
                <div data-role="no-practice">
                  <Callout tone="warn" title="这道题暂时没有匹配的练习" className="mb-4">
                    题库里还没有与这道题对应的已核对变式。下面的内容仍然完整保留：
                    <span className="mt-1 block text-[11px]">
                      原图、你的原话、追问记录、错因与复盘小结都会保存；缺的只是“自动推荐同类题”。
                    </span>
                  </Callout>

                  {subject.imageDataUrl && (
                    <div className="mb-3">
                      <div className="mb-1 text-[11px] text-ink-500">原图（已保留）</div>
                      <img
                        src={subject.imageDataUrl}
                        alt="错题原图"
                        data-role="no-practice-image"
                        className="max-h-56 w-full border border-line object-contain"
                      />
                    </div>
                  )}

                  <div className="mb-3 border-l-2 border-brand-600 bg-mist px-3 py-2">
                    <div className="text-[11px] text-ink-500">你的原话（未改写）</div>
                    <p className="mt-1 text-sm text-ink-800" data-role="no-practice-basis">
                      {recall?.basisUnknown ? '（当时选了“记不清”）' : recall?.basis}
                    </p>
                  </div>

                  <div className="border-l-2 border-brand-600 bg-brand-50 px-4 py-3">
                    <div className="text-[12px] font-medium text-ink-800">通用复盘：三个可以自己问的问题</div>
                    <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[12.5px] leading-relaxed text-ink-700">
                      <li>这道题当时考的是哪一条公式或规律，我能不看答案说出来吗？</li>
                      <li>我卡住的那一步，具体是“没想到”还是“想到了但算错/看错”？</li>
                      <li>下次遇到同类题，我会先做什么动作（圈条件、写公式、还是先估数量级）？</li>
                    </ol>
                  </div>
                </div>
              )}

              {practice && (
                <>
                  <p className="text-[15px] leading-relaxed text-ink-800" data-role="variant-stem">
                    {practice.stem}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {practice.options.map((o) => (
                      <button
                        key={o.key}
                        type="button"
                        data-role={`variant-choice-${o.key}`}
                        aria-pressed={practiceChoice === o.key}
                        onClick={() => setPracticeChoice(o.key)}
                        className={cn(
                          'border px-3 py-2 font-sans text-[13.5px] transition-colors',
                          practiceChoice === o.key ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink-700 hover:border-brand-200',
                        )}
                      >
                        <span className="mr-1.5 font-medium">{o.key}</span>
                        {o.text}
                      </button>
                    ))}
                  </div>

                  <div className="mt-5">
                    <Field label="写出你的依据" hint="用你自己的话说清判断依据，不必写成标准答案。">
                      <TextArea
                        data-role="variant-basis"
                        rows={3}
                        value={practiceBasis}
                        onChange={(e) => setPracticeBasis(e.target.value)}
                        placeholder="请写出你的判断依据"
                      />
                    </Field>
                  </div>

                  <div className="mt-5" data-role="variant-confidence">
                    <div className="label">你有多大把握能独立完成这道题？</div>
                    {rewriting ? (
                      <p className="mt-2 text-[12px] text-ink-600" data-role="confidence-locked">
                        第一次作答时记录的信心是「
                        {firstConfidence === 'sure'
                          ? '有把握，也能解释原因'
                          : firstConfidence === 'maybe'
                            ? '大致知道怎么做'
                            : firstConfidence === 'unsure'
                              ? '不太确定'
                              : '未记录'}
                        」，改写时不重新选择。
                      </p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {([
                          ['sure', '有把握，也能解释原因'],
                          ['maybe', '大致知道怎么做'],
                          ['unsure', '不太确定'],
                        ] as const).map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            data-role={`variant-confidence-${value}`}
                            aria-pressed={confidence === value}
                            onClick={() => setConfidence(value)}
                            className={cn(
                              'border px-3 py-1.5 text-[12.5px] transition-colors',
                              confidence === value
                                ? 'border-brand-600 bg-brand-50 text-brand-800'
                                : 'border-line bg-white text-ink-700 hover:border-brand-300',
                            )}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-ink-500">
                      {rewriting ? '这次是看过反馈后的改写；首次作答会单独保留。' : '提交前不提供答案、解析或提示；这是一道预设变式。'}
                    </span>
                    <Button
                      variant="primary"
                      data-role="variant-submit"
                      disabled={!practiceChoice || !practiceBasis.trim() || (!rewriting && !confidence)}
                      onClick={submitPractice}
                    >
                      {rewriting ? '提交改写' : '提交并看结果'}
                    </Button>
                  </div>
                </>
              )}

              {!practice && (
                <Button variant="primary" data-role="variant-finish" onClick={() => persist({ ...record, stage: 'done' })}>
                  继续，查看本次复盘
                </Button>
              )}
            </section>
          )}

          {/* 完成 */}
          {record.stage === 'done' && recall && (
            <div className="space-y-4">
              <section className="border-t border-line pt-6">
                <h3 className="mb-3 text-sm font-semibold text-ink-800">原题理由 vs 练习理由</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="border border-line bg-[#FCFAF5] p-3">
                    <div className="text-[11px] text-ink-500">
                      原题你当时的{hasOptions ? '选项与理由' : '答案与理由'}
                    </div>
                    {!hasOptions && (
                      <p className="mt-1 text-sm text-ink-800" data-role="result-original-answer">
                        答案：{recall.choiceUnknown ? '（记不清）' : recall.answerText?.trim() || '（未填写）'}
                      </p>
                    )}
                    {hasOptions && (
                      <p className="mt-1 text-sm text-ink-800" data-role="result-original-choice">
                        选项：{recall.choiceUnknown ? '（记不清）' : recall.choice || '（未填写）'}
                      </p>
                    )}
                    <p className="mt-1 text-sm text-ink-800" data-role="result-original">
                      {recall.basisUnknown ? '（记不清）' : recall.basis}
                    </p>
                  </div>
                  <div className="border border-line bg-[#FCFAF5] p-3">
                    <div className="text-[11px] text-ink-500">
                      练习（{practice?.tag ?? '暂无匹配'}{relation ? ` · ${relation}` : ''}）你的理由
                    </div>
                    <p className="mt-1 text-sm text-ink-800" data-role="result-variant">
                      {practiceResult?.basis || '（本次暂无匹配练习）'}
                    </p>
                  </div>
                </div>

                {practiceResult && practice && (
                  <>
                    {/* 选项判分与理由反馈分开呈现，避免学生把“选项对”读成“理由也对” */}
                    <div className="mt-4 flex flex-wrap gap-2">
                      <span data-role="result-direction">
                        <Badge tone={practiceResult.correct ? 'good' : 'bad'}>
                          选项：{practiceResult.correct ? '正确' : '错误'}
                        </Badge>
                      </span>
                      <span data-role="result-basis">
                        <Badge
                          tone={
                            basisVerdict.verdict === 'clear'
                              ? 'good'
                              : basisVerdict.verdict === 'opposite'
                                ? 'bad'
                                : 'warn'
                          }
                        >
                          理由：{basisVerdict.label}
                        </Badge>
                      </span>
                    </div>

                    {basisVerdict.needsCheck && (
                      <div data-role="basis-recheck">
                        <Callout tone="warn" className="mt-3" title="再检查一步">
                          选对选项不等于理由成立。回看你的依据：条件变了以后，哪些量变了、往哪边变？
                          <button
                            type="button"
                            data-role="retry-basis"
                            onClick={() => {
                              setPracticeBasis('');
                              persist({ ...record, stage: 'variant' });
                            }}
                            className="ml-1 font-medium text-brand-700 underline-offset-2 hover:underline"
                          >
                            改写理由
                          </button>
                        </Callout>
                      </div>
                    )}

                    {(() => {
                      const first = record.practiceAttempts?.[0];
                      if (!first?.confidence) {
                        return (
                          <p className="mt-3 text-[11px] text-ink-500" data-role="confidence-missing">
                            这次作答没有记录信心判断。
                          </p>
                        );
                      }
                      const confLabel =
                        first.confidence === 'sure' ? '有把握，也能解释原因' : first.confidence === 'maybe' ? '大致知道怎么做' : '不太确定';
                      const perf =
                        first.correct && first.basisVerdict === 'clear'
                          ? '选项与理由都成立'
                          : first.correct
                            ? first.basisVerdict === 'opposite'
                              ? '选项正确，但理由与事实相反'
                              : '选项正确，但理由还不完整'
                            : '选项错误';
                      return (
                        <div className="mt-4 border border-line bg-[#FCFAF5] p-3" data-role="confidence-compare">
                          <div className="text-[11px] text-ink-500">你的判断 vs 这次的实际表现</div>
                          <div className="mt-1 grid gap-1 text-[13px] text-ink-800 sm:grid-cols-2">
                            <div>
                              我的判断：<b>{confLabel}</b>
                            </div>
                            <div>
                              实际表现：<b>{perf}</b>
                            </div>
                          </div>
                          <p className="mt-2 text-[12px] text-ink-600">
                            这只说明这一道题，不代表你的整体水平。回看一下：哪一步还需要再检查？
                          </p>
                          <label className="mt-2 block text-[11px] text-ink-500" htmlFor="next-strategy">
                            下一次，我准备先检查什么？
                          </label>
                          <TextArea
                            id="next-strategy"
                            data-role="next-strategy"
                            rows={2}
                            value={strategy}
                            onChange={(e) => setStrategy(e.target.value)}
                            placeholder="例如：先圈条件，再判断体积和浓度怎么变"
                            className="mt-1"
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            className="mt-2"
                            data-role="save-strategy"
                            onClick={() => persist({ ...record, strategy: strategy.trim() })}
                          >
                            记下这句
                          </Button>
                        </div>
                      );
                    })()}

                    <Callout tone="info" className="mt-4" title="对照" icon={<IconBulb className="h-4 w-4" />}>
                      {practice.contrast}
                    </Callout>
                    <p className="mt-2 text-xs text-ink-500">{practice.explanation}</p>
                  </>
                )}

                {!practice && (
                <Callout tone="warn" className="mt-4" title="本次没有匹配练习" data-role="no-practice-note">
                  这与题目是否超出题库覆盖有关。原图、原话、追问、错因与通用复盘都已完整保存，随时可以导出。
                </Callout>
              )}
              </section>

              {(record.practiceAttempts?.length ?? 0) > 1 && (
                <section className="border-t border-line pt-6" data-role="attempts-history">
                  <h3 className="mb-1 text-sm font-semibold text-ink-800">共 {record.practiceAttempts?.length} 次作答</h3>
                  <p className="mb-3 text-[11px] text-ink-500">
                    第一次是独立作答，之后的每一次都是看过提示后的改写；系统不会用后一次覆盖前一次。
                  </p>
                  <ol className="space-y-3">
                    {record.practiceAttempts!.map((a, i) => (
                      <li key={`${a.submittedAt}-${i}`} className="border border-line bg-[#FCFAF5] p-3">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-500">
                          <Badge tone={a.afterHint ? 'info' : 'muted'}>
                            {a.afterHint ? '看提示后改写' : '首次独立表现'}
                          </Badge>
                          <span>选项 {a.choice}</span>
                          <Badge tone={a.correct ? 'good' : 'bad'}>{a.correct ? '选项正确' : '选项错误'}</Badge>
                          <Badge
                            tone={
                              a.basisVerdict === 'clear'
                                ? 'good'
                                : a.basisVerdict === 'opposite'
                                  ? 'bad'
                                  : 'warn'
                            }
                          >
                            {a.basisVerdict === 'clear'
                              ? '理由说清'
                              : a.basisVerdict === 'opposite'
                                ? '理由与事实相反'
                                : a.basisVerdict === 'incomplete'
                                  ? '理由依据不足'
                                  : '理由无法判断'}
                          </Badge>
                        </div>
                        <p className="mt-1.5 text-sm text-ink-800">“{a.basis}”</p>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              <Callout tone="info" title="关于证据" icon={<IconLock className="h-4 w-4" />}>
                本次只记录这一道题的表现；单题证据不足以判断你是否掌握该知识点，系统不会据此给你贴标签。
              </Callout>

              <div className="flex flex-wrap justify-between gap-2">
                <Button variant="ghost" onClick={restart} data-role="restart">
                  复盘另一道题
                </Button>
                <div className="flex gap-2">
                  <Button variant="secondary" data-role="open-teacher" onClick={() => navigate('#/review/teacher')}>
                    查看教师摘要
                  </Button>
                  <Button variant="primary" data-role="back-home" onClick={() => navigate('#/')}>
                    返回首页
                  </Button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}