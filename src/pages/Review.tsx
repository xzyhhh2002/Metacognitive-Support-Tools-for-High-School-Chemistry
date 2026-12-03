import { useMemo, useState } from 'react';
import type { ReviewDiagnosis, ReviewRecord, ReviewBranch } from '../types';
import {
  BRANCH_LABEL,
  DIAGNOSIS_LABEL,
  PRACTICE,
  classifyBranch,
  explainsConcentration,
  directionCorrect,
  probeAt,
} from '../ai/review';
import { getQuestion, getUnit } from '../data';
import { REVIEW_CASE_ID, REVIEW_KEY_KCS, REVIEW_SCENARIO, REVIEW_SOURCE_ID, REVIEW_STEPS, REVIEW_VARIANT } from '../data/review';
import { createReview, loadReviews, upsertReview } from '../lib/reviewStore';
import { nowIso } from '../lib/id';
import { Badge, Button, Callout, Card, Field, SectionHeading, TextArea, cn } from '../components/ui';
import { IconArrow, IconBulb, IconChat, IconCheck, IconTarget } from '../components/icons';

const STAGE_LABEL = ['还原想法', '核对考点', '追问', '小结', '变式'];

const STAGE_ORDER: ReviewRecord['stage'][] = ['recall', 'recap', 'dialogue', 'summary', 'variant', 'done'];

const STEP_OPTIONS = [...REVIEW_STEPS, { id: 'unknown', label: '记不清是哪一步' }];

function stageIndex(stage: ReviewRecord['stage']): number {
  const i = STAGE_ORDER.indexOf(stage);
  return i < 0 ? 0 : Math.min(i, 4);
}

export function ReviewPage({ navigate }: { navigate: (path: string) => void }) {
  const question = useMemo(() => getQuestion(REVIEW_SOURCE_ID), []);
  const unit = useMemo(() => getUnit('equilibrium'), []);
  const kcs = unit?.kcs ?? [];

  const [record, setRecord] = useState<ReviewRecord>(() => {
    // 有未完成的复盘就接着做，避免刷新丢失；已完成的则开启新的一次
    const open = loadReviews().find((r) => r.stage !== 'done');
    return open ?? createReview(REVIEW_CASE_ID);
  });

  // 一、还原想法
  const [choice, setChoice] = useState<string | null>(record.recall?.choice ?? null);
  const [choiceUnknown, setChoiceUnknown] = useState(record.recall?.choiceUnknown ?? false);
  const [basis, setBasis] = useState(record.recall?.basis ?? '');
  const [basisUnknown, setBasisUnknown] = useState(record.recall?.basisUnknown ?? false);
  const [hardest, setHardest] = useState(record.recall?.hardestStep ?? '');
  const [hardestUnknown, setHardestUnknown] = useState(record.recall?.hardestUnknown ?? false);
  const [hardestNote, setHardestNote] = useState(record.recall?.hardestNote ?? '');

  // 二、核对知识点
  const [pickedKcs, setPickedKcs] = useState<string[]>(record.recap?.kcs ?? []);
  const [pickedSteps, setPickedSteps] = useState<string[]>(record.recap?.steps ?? []);

  // 三、对话
  const [input, setInput] = useState('');

  // 变式
  const [variantChoice, setVariantChoice] = useState(record.variant?.choice ?? '');
  const [variantBasis, setVariantBasis] = useState(record.variant?.basis ?? '');

  const persist = (next: ReviewRecord) => {
    setRecord(next);
    upsertReview(next);
  };

  const recall = record.recall;
  const dialogue = record.dialogue;
  const variant = record.variant;
  const branch: ReviewBranch | null = dialogue?.branch ?? (recall ? classifyBranch(recall) : null);

  /* ------------------------- 第一步 ------------------------- */
  const canSaveRecall = (choice !== null || choiceUnknown) && (basis.trim().length > 0 || basisUnknown) &&
    (hardest !== '' || hardestUnknown);

  const saveRecall = () => {
    const ts = nowIso();
    const next: ReviewRecord = {
      ...record,
      stage: 'recap',
      recall: {
        choice: choiceUnknown ? null : choice,
        choiceUnknown,
        basis: basisUnknown ? '' : basis.trim(),
        basisUnknown,
        hardestStep: hardestUnknown ? 'unknown' : hardest,
        hardestNote: hardestNote.trim(),
        hardestUnknown,
        savedAt: ts,
      },
    };
    persist(next);
  };

  /* ------------------------- 第二步 ------------------------- */
  const saveRecap = () => {
    const next: ReviewRecord = {
      ...record,
      stage: 'dialogue',
      recap: { kcs: pickedKcs, steps: pickedSteps, savedAt: nowIso() },
    };
    // 进入对话时立即生成第一条预设追问
    if (!record.dialogue && record.recall) {
      const b = classifyBranch(record.recall);
      const first = probeAt(b, 0);
      next.dialogue = {
        branch: b,
        turns: [{ role: 'ai', text: first.text, at: nowIso(), branch: b, kind: 'opening' }],
        answers: 0,
      };
    }
    persist(next);
  };

  /* ------------------------- 对话推进 ------------------------- */
  const send = (text: string) => {
    if (!dialogue || dialogue.finishedAt || !text.trim()) return;
    const answers = dialogue.answers + 1;
    const next = probeAt(dialogue.branch, answers);
    const turns = [
      ...dialogue.turns,
      { role: 'student' as const, text: text.trim(), at: nowIso() },
      {
        role: 'ai' as const,
        text: next.text,
        at: nowIso(),
        branch: dialogue.branch,
        kind: next.closing ? ('closing' as const) : ('probe' as const),
      },
    ];
    persist({
      ...record,
      dialogue: { ...dialogue, turns, answers, finishedAt: next.closing ? nowIso() : undefined },
    });
    setInput('');
  };

  /* ------------------------- 诊断 + 小结 ------------------------- */
  const confirmDiagnosis = (d: ReviewDiagnosis) => {
    if (!recall) return;
    const stuck = recall.hardestUnknown
      ? '记不清是哪一步'
      : REVIEW_STEPS.find((s) => s.id === recall.hardestStep)?.label ?? '未填写';
    persist({
      ...record,
      stage: 'summary',
      diagnosis: d,
      summary: { stuckStep: stuck, practice: PRACTICE[d], confirmedAt: nowIso() },
    });
  };

  /* ------------------------- 变式 ------------------------- */
  const submitVariant = () => {
    if (!variantChoice || !variantBasis.trim()) return;
    const result = {
      choice: variantChoice,
      basis: variantBasis.trim(),
      directionCorrect: directionCorrect(variantChoice, REVIEW_VARIANT.answer),
      explainsConcentration: explainsConcentration(variantBasis),
      submittedAt: nowIso(),
    };
    persist({ ...record, stage: 'done', variant: result });
  };

  const restart = () => {
    const fresh = createReview(REVIEW_CASE_ID);
    setRecord(fresh);
    setChoice(null);
    setChoiceUnknown(false);
    setBasis('');
    setBasisUnknown(false);
    setHardest('');
    setHardestUnknown(false);
    setHardestNote('');
    setPickedKcs([]);
    setPickedSteps([]);
    setInput('');
    setVariantChoice('');
    setVariantBasis('');
  };

  const completedCount = loadReviews().filter((r) => !!r.variant).length;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-20 sm:px-6">
      <div className="pt-8">
        <SectionHeading
          eyebrow="讲评后错题复盘 · 演示案例"
          title="这道题，你当时是怎么想的"
          desc={REVIEW_SCENARIO}
          right={
            <div className="flex items-center gap-2">
              <Badge tone="info">演示模式 · 预设分支</Badge>
              <Button variant="ghost" size="sm" onClick={() => navigate('#/')}>
                返回首页
              </Button>
            </div>
          }
        />
      </div>

      {/* 进度 */}
      <ol className="mb-6 flex flex-wrap items-center gap-2 text-xs">
        {STAGE_LABEL.map((label, i) => {
          const active = stageIndex(record.stage) === i;
          const done = stageIndex(record.stage) > i;
          return (
            <li
              key={label}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1',
                active ? 'border-brand-400 bg-brand-50 text-brand-700' : done ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-line bg-white text-ink-500',
              )}
            >
              <span className="font-medium">{i + 1}</span>
              {label}
              {done && <IconCheck className="h-3 w-3" strokeWidth={3} />}
            </li>
          );
        })}
      </ol>

      {/* ------------------------------ 一、还原想法 ------------------------------ */}
      {record.stage === 'recall' && question && (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink-800">原题</h3>
              <Badge tone="muted">{question.id}</Badge>
            </div>
            <p className="text-[15px] leading-relaxed text-ink-800" data-role="review-stem">
              {question.stem}
            </p>
            <ul className="mt-3 space-y-1.5">
              {question.options?.map((o) => (
                <li key={o.key} className="text-sm text-ink-600">
                  <span className="mr-2 font-medium text-ink-800">{o.key}</span>
                  {o.text}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-ink-500">正确答案与解析先不显示——这一轮要还原的是你当时的想法。</p>
          </Card>

          <Card className="p-5">
            <Field label="① 我当时选的是" hint="如果确实记不住，可以选“记不清”，这也是有效信息。">
              <div className="flex flex-wrap gap-2">
                {question.options?.map((o) => (
                  <button
                    key={o.key}
                    type="button"
                    data-role={`recall-choice-${o.key}`}
                    onClick={() => {
                      setChoice(o.key);
                      setChoiceUnknown(false);
                    }}
                    className={cn(
                      'rounded-xl border px-4 py-2 text-sm transition-colors',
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
                    'rounded-xl border px-4 py-2 text-sm transition-colors',
                    choiceUnknown ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink-700 hover:border-brand-200',
                  )}
                >
                  记不清
                </button>
              </div>
            </Field>

            <div className="mt-5">
              <Field
                label="② 当时的依据是什么"
                hint="尽量用你当时脑子里的话，不用改成标准答案。"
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
                  placeholder="例如：压强增大，所以平衡右移"
                />
              </Field>
            </div>

            <div className="mt-5">
              <Field label="③ 哪一步最没把握">
                <select
                  data-role="recall-hardest"
                  value={hardestUnknown ? 'unknown' : hardest}
                  onChange={(e) => {
                    const v = e.target.value;
                    setHardestUnknown(v === 'unknown');
                    setHardest(v);
                  }}
                  className="h-10 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink-800 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100"
                >
                  <option value="">请选择</option>
                  {STEP_OPTIONS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <TextArea
                  data-role="recall-hardest-note"
                  rows={2}
                  value={hardestNote}
                  onChange={(e) => setHardestNote(e.target.value)}
                  placeholder="补一句：当时卡在哪儿（可不填）"
                  className="mt-2"
                />
              </Field>
            </div>

            <div className="mt-5 flex justify-end">
              <Button variant="primary" data-role="recall-next" disabled={!canSaveRecall} onClick={saveRecall}>
                保存这份回顾
                <IconArrow className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* ------------------------------ 二、核对考点 ------------------------------ */}
      {record.stage === 'recap' && (
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-ink-800">核对：这道题涉及哪些知识点和步骤</h3>
          <p className="mt-1 text-xs text-ink-500">
            只做核对，不判对错。选错了也没关系——它会影响后面追问的角度。
          </p>

          <div className="mt-5">
            <div className="label mb-2">知识点</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {kcs.map((k) => {
                const on = pickedKcs.includes(k.id);
                return (
                  <button
                    key={k.id}
                    type="button"
                    data-role={`kc-${k.id}`}
                    aria-pressed={on}
                    onClick={() => setPickedKcs((prev) => (on ? prev.filter((x) => x !== k.id) : [...prev, k.id]))}
                    className={cn(
                      'rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
                      on ? 'border-brand-400 bg-brand-50/70 text-brand-800' : 'border-line bg-white text-ink-700 hover:border-brand-200',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className={cn('grid h-4 w-4 place-items-center rounded border', on ? 'border-brand-500 bg-brand-500 text-white' : 'border-line')}>
                        {on && <IconCheck className="h-2.5 w-2.5" strokeWidth={4} />}
                      </span>
                      {k.name}
                    </span>
                  </button>
                );
              })}
            </div>
            {pickedKcs.length > 0 && (
              <p className="mt-2 text-[11px] text-ink-500">
                本案例的主要考点是「
                {REVIEW_KEY_KCS.map((id) => kcs.find((k) => k.id === id)?.name).filter(Boolean).join('」「')}
                」——你选中了几个不重要，重要的是你能否说清它们的关系。
              </p>
            )}
          </div>

          <div className="mt-5">
            <div className="label mb-2">解题步骤</div>
            <div className="space-y-2">
              {REVIEW_STEPS.map((s) => {
                const on = pickedSteps.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    data-role={`step-${s.id}`}
                    aria-pressed={on}
                    onClick={() => setPickedSteps((prev) => (on ? prev.filter((x) => x !== s.id) : [...prev, s.id]))}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-colors',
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
        </Card>
      )}

      {/* ------------------------------ 三、追问 ------------------------------ */}
      {record.stage === 'dialogue' && dialogue && (
        <div className="space-y-4">
          <Callout tone="info" title="预设分支" icon={<IconChat className="h-4 w-4" />}>
            {BRANCH_LABEL[dialogue.branch]}
            <span className="mt-1 block text-[11px] text-ink-500">
              这一轮追问由演示模式按你写的原话匹配生成，不是实时模型；每条只问一个问题，不提供答案。
            </span>
          </Callout>

          <Card className="p-5">
            <div className="space-y-3">
              {dialogue.turns.map((t, i) => (
                <div key={`${t.at}-${i}`} className={cn('flex', t.role === 'student' ? 'justify-end' : 'justify-start')}>
                  <div
                    data-role={t.role === 'student' ? 'student-turn' : 'ai-turn'}
                    className={cn(
                      'max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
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
                <div className="grid gap-2 sm:grid-cols-3">
                  {(
                    [
                      { id: 'concept' as const, label: '概念理解' },
                      { id: 'condition' as const, label: '条件识别' },
                      { id: 'reasoning' as const, label: '推理步骤' },
                    ]
                  ).map((d) => (
                    <Button
                      key={d.id}
                      variant="secondary"
                      data-role={`diag-${d.id}`}
                      onClick={() => confirmDiagnosis(d.id)}
                    >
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
                  说不上来
                </button>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ------------------------------ 四、小结 ------------------------------ */}
      {record.stage === 'summary' && recall && record.diagnosis && (
        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-800">
              <IconTarget className="h-4 w-4 text-brand-600" />
              复盘小结
            </h3>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-[11px] text-ink-500">我的原话</dt>
                <dd className="mt-1 rounded-xl bg-mist px-3 py-2 text-ink-800" data-role="summary-basis">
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
                <dt className="text-[11px] text-ink-500">下一条练习建议</dt>
                <dd className="mt-1 rounded-xl border border-brand-200 bg-brand-50/60 px-3 py-2 text-brand-800" data-role="summary-practice">
                  {record.summary?.practice}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-[11px] text-ink-500">
              建议来自你自己的判断，不是系统给你贴的标签；随时可以回到上一步改。
            </p>
          </Card>

          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => persist({ ...record, stage: 'dialogue' })}>
              回到追问
            </Button>
            <Button variant="primary" data-role="summary-next" onClick={() => persist({ ...record, stage: 'variant' })}>
              去做变式题
              <IconArrow className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* ------------------------------ 五、变式 ------------------------------ */}
      {record.stage === 'variant' && (
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink-800">变式题 · 不给提示</h3>
            <Badge tone="warn">独立作答</Badge>
          </div>
          <p className="text-[15px] leading-relaxed text-ink-800" data-role="variant-stem">
            {REVIEW_VARIANT.stem}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {REVIEW_VARIANT.options.map((o) => (
              <button
                key={o.key}
                type="button"
                data-role={`variant-choice-${o.key}`}
                aria-pressed={variantChoice === o.key}
                onClick={() => setVariantChoice(o.key)}
                className={cn(
                  'rounded-xl border px-3 py-2 text-sm transition-colors',
                  variantChoice === o.key ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink-700 hover:border-brand-200',
                )}
              >
                <span className="mr-1.5 font-medium">{o.key}</span>
                {o.text}
              </button>
            ))}
          </div>

          <div className="mt-5">
            <Field label="写出你的依据" hint="用你自己的话写清楚判断依据，不需要按格式。">
              <TextArea
                data-role="variant-basis"
                rows={3}
                value={variantBasis}
                onChange={(e) => setVariantBasis(e.target.value)}
                placeholder="因为……所以……"
              />
            </Field>
          </div>

          <div className="mt-4 flex items-center justify-between">
            <span className="text-[11px] text-ink-500">提交前不提供任何提示；本题已由教师预先核对。</span>
            <Button variant="primary" data-role="variant-submit" disabled={!variantChoice || !variantBasis.trim()} onClick={submitVariant}>
              提交并看结果
            </Button>
          </div>
        </Card>
      )}

      {/* ------------------------------ 完成 ------------------------------ */}
      {record.stage === 'done' && variant && recall && (
        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-ink-800">原题理由 vs 变式理由</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-white p-3">
                <div className="text-[11px] text-ink-500">原题（恒容充氩气）你当时的理由</div>
                <p className="mt-1 text-sm text-ink-800" data-role="result-original">
                  {recall.basisUnknown ? '（记不清）' : recall.basis}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-white p-3">
                <div className="text-[11px] text-ink-500">变式（压缩体积）你刚才的理由</div>
                <p className="mt-1 text-sm text-ink-800" data-role="result-variant">
                  {variant.basis}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <span data-role="result-direction">
                <Badge tone={variant.directionCorrect ? 'good' : 'bad'}>
                  方向判断：{variant.directionCorrect ? '正确' : '错误'}
                </Badge>
              </span>
              <span data-role="result-basis">
                <Badge tone={variant.explainsConcentration ? 'good' : 'warn'}>
                  依据说明浓度变化：{variant.explainsConcentration ? '说明清楚了' : '还没说到'}
                </Badge>
              </span>
            </div>

            <Callout tone="info" className="mt-4" title="对照" icon={<IconBulb className="h-4 w-4" />}>
              {REVIEW_VARIANT.contrast}
            </Callout>
            <p className="mt-2 text-xs text-ink-500">{REVIEW_VARIANT.explanation}</p>
          </Card>

          <Callout tone="warn" title="关于证据">
            本次只记录这一题的表现；该知识点累计证据 {completedCount} 条，不足 2 条时仍按现有规则显示「证据不足」，不据此判定掌握与否。
          </Callout>

          <div className="flex flex-wrap justify-between gap-2">
            <Button variant="ghost" onClick={restart} data-role="restart">
              再走一遍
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
    </div>
  );
}