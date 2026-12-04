import { useMemo, useRef, useState } from 'react';
import type { ReviewRecord } from '../types';
import { CAUSE_LABEL } from '../ai/review';
import { CLASSROOM_QUESTION, COHORT_CLASS_SIZE, COHORT_LABEL, QUESTION_STATS_AVAILABLE, cohortStats } from '../data/reviewCohort';
import { PRESET_PAPER, paperCoverage } from '../data/paper';
import { paperQuestion } from '../data/paper';
import { extractPdf } from '../lib/pdfText';
import type { PdfExtractResult } from '../lib/pdfText';
import { buildPaperFile, downloadPaper, guessConditions } from '../lib/paperFile';
import type { PaperFileQuestion } from '../lib/paperFile';
import { loadReviews } from '../lib/reviewStore';
import { Badge, Button, Callout, Card, SectionHeading, cn } from '../components/ui';
import { IconAlert, IconArrow, IconDoc, IconLock, IconPaper, IconTarget } from '../components/icons';

function pct(part: number, total: number): string {
  if (!total) return '—';
  return `${Math.round((part / total) * 1000) / 10}%`;
}

function Metric({
  label,
  value,
  total,
  hint,
  tone = 'brand',
  metricId,
}: {
  label: string;
  value: number;
  total: number;
  hint: string;
  tone?: 'brand' | 'amber';
  metricId: string;
}) {
  return (
    <Card className="p-4">
      <div className="text-[11px] text-ink-500">{label}</div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span
          data-role={`${metricId}-value`}
          className={cn('text-2xl font-semibold', tone === 'amber' ? 'text-amber-600' : 'text-ink-900')}
        >
          {value}
        </span>
        <span className="text-sm text-ink-500">
          / <span data-role={`${metricId}-total`}>{total}</span>
        </span>
        <span className="ml-1 text-xs text-ink-500">{pct(value, total)}</span>
      </div>
      <div className="mt-1.5 text-[11px] leading-relaxed text-ink-500">{hint}</div>
    </Card>
  );
}

export function ReviewTeacherPage({ navigate }: { navigate: (path: string) => void }) {
  const [no, setNo] = useState(3);
  const stats = useMemo(() => cohortStats(no), [no]);
  const question = paperQuestion(no);
  const local = useMemo(() => loadReviews().filter((r) => r.stage === 'done'), []);
  const [openQuote, setOpenQuote] = useState(false);
  const [showMethod, setShowMethod] = useState(false);
  const [pdf, setPdf] = useState<PdfExtractResult | null>(null);
  const [pdfError, setPdfError] = useState('');
  const [pdfName, setPdfName] = useState('');
  const pdfRef = useRef<HTMLInputElement>(null);

  /** 校对列表：老师可改题号、题干，合并/拆分边界 */
  const [editor, setEditor] = useState<PaperFileQuestion[]>([]);
  const [editorTitle, setEditorTitle] = useState('老师上传的试卷');
  const [editorMsg, setEditorMsg] = useState('');
  const cursorRef = useRef<Record<number, number>>({});

  const updateQ = (i: number, patch: Partial<PaperFileQuestion>) => {
    setEditor((prev) => prev.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  };

  const mergeNext = (i: number) => {
    setEditor((prev) => {
      if (i >= prev.length - 1) return prev;
      const a = prev[i];
      const b = prev[i + 1];
      const merged: PaperFileQuestion = {
        no: a.no,
        stem: `${a.stem.trim()}\n${b.stem.trim()}`.trim(),
        options: [...a.options, ...b.options],
        conditions: Array.from(new Set([...a.conditions, ...b.conditions])),
      };
      const next = prev.slice();
      next.splice(i, 2, merged);
      // 后面的题号顺延，保持连续
      return next.map((q, idx) => (idx <= i ? q : { ...q, no: q.no - 1 > 0 ? q.no - 1 : idx + 1 }));
    });
  };

  const splitAtCursor = (i: number) => {
    const at = cursorRef.current[i] ?? 0;
    setEditor((prev) => {
      const q = prev[i];
      const head = q.stem.slice(0, at).trim();
      const tail = q.stem.slice(at).trim();
      if (!head || !tail) {
        setEditorMsg('请先把光标放在要切开的位置（前半段和后半段都不能为空）。');
        return prev;
      }
      const next = prev.slice();
      next.splice(i, 1, { ...q, stem: head }, { no: q.no + 1, stem: tail, options: [], conditions: guessConditions(tail) });
      return next.map((item, idx) => (idx <= i ? item : { ...item, no: item.no + 1 }));
    });
  };

  const coverage = paperCoverage();
  const firstQuote = stats.quotes[0];
  const causeEntries = (Object.keys(stats.causes) as (keyof typeof stats.causes)[])
    .map((k) => ({ key: k, label: CAUSE_LABEL[k as keyof typeof CAUSE_LABEL] ?? k, value: stats.causes[k] }))
    .sort((a, b) => b.value - a.value);

  const onPdf = async (file: File | undefined) => {
    if (!file) return;
    setPdfError('');
    setPdfName(file.name);
    setEditorMsg('');
    try {
      const result = await extractPdf(file);
      setPdf(result);
      if (!result.scanned && result.questions.length > 0) {
        setEditor(
          result.questions.map((q) => ({
            no: q.no,
            stem: q.text,
            options: q.options,
            conditions: guessConditions(q.text),
          })),
        );
        setEditorTitle(file.name.replace(/\.pdf$/i, ''));
        setEditorMsg(`已拆出 ${result.questions.length} 题，请核对题号与边界后导出。`);
      }
    } catch (err) {
      setPdf(null);
      setPdfError(`PDF 读取失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-20 sm:px-6">
      <div className="pt-8">
        <SectionHeading
          eyebrow="教师入口"
          title="明天讲评，先看这一题"
          right={
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => navigate('#/review')}>
                学生端
              </Button>
              <Button variant="ghost" size="sm" onClick={() => navigate('#/')}>
                首页
              </Button>
            </div>
          }
        />
      </div>

      {/* 试卷 */}
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
              <IconPaper className="h-4 w-4" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-ink-900">{PRESET_PAPER.title}</h3>
                <Badge tone="warn">预置试卷</Badge>
              </div>
              <p className="mt-0.5 text-[11px] text-ink-500">
                {PRESET_PAPER.subtitle} · 校对日期 {PRESET_PAPER.verifiedAt} · 可匹配练习 {coverage.linked}/{coverage.total} 题
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" data-role="pick-pdf" onClick={() => pdfRef.current?.click()}>
            <IconDoc className="h-4 w-4" />
            上传自己的试卷 PDF
          </Button>
        </div>
        <input
          ref={pdfRef}
          type="file"
          accept="application/pdf"
          className="hidden"
          data-role="pdf-input"
          onChange={(e) => void onPdf(e.target.files?.[0])}
        />

        {pdfError && (
          <Callout tone="warn" className="mt-3" title="读取失败" icon={<IconAlert className="h-4 w-4" />}>
            {pdfError}
          </Callout>
        )}

        {pdf && (
          <div className="mt-3 rounded-xl border border-line bg-mist/60 p-3" data-role="pdf-result">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-ink-600">
              <span className="font-medium text-ink-800">{pdfName}</span>
              <span>{pdf.pageCount} 页</span>
              <span>提取到 {pdf.charCount} 字</span>
              <span>按题号切出 {pdf.questions.length} 题</span>
            </div>
            {pdf.scanned ? (
              <p className="mt-2 text-[11.5px] text-amber-700">
                这份 PDF 几乎没有文字层（像是扫描件或照片导出）。本方案只做文字抽取、不做 OCR，
                请改用“拍照上传”逐题录入，或先另存为带文字层的 PDF。
              </p>
            ) : pdf.questions.length === 0 ? (
              <p className="mt-2 text-[11.5px] text-amber-700">
                没有按题号切出题目。请确认卷面题号写成“1.”“2、”这类格式，或直接使用预置试卷。
              </p>
            ) : (
              <p className="mt-2 text-[11.5px] text-ink-600">
                拆题结果已进入下方的校对列表，修正题号与边界后即可导出。
              </p>
            )}
          </div>
        )}
      </Card>

      {/* 试卷校对与导出 */}
      <Card className="mb-4 p-4" data-role="paper-editor">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-900">
              试卷校对与导出
              <Badge tone="info">导出／导入试卷</Badge>
            </h3>
            <p className="mt-1 max-w-xl text-[11.5px] leading-relaxed text-ink-500">
              拆题只是按题号机械切分，边界常常不对。请在这里改题号、合并或拆分边界，导出后学生就能在另一台设备导入。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              data-role="load-preset"
              onClick={() => {
                setEditor(
                  PRESET_PAPER.questions.map((q) => ({
                    no: q.no,
                    stem: q.stem,
                    options: q.options.map((o) => ({ ...o })),
                    conditions: q.conditions.slice(),
                  })),
                );
                setEditorTitle(PRESET_PAPER.title);
                setEditorMsg('已载入预置试卷，可继续修改后导出。');
              }}
            >
              载入预置试卷
            </Button>
            <Button
              variant="primary"
              size="sm"
              data-role="export-paper"
              disabled={editor.length === 0}
              onClick={() => {
                const file = buildPaperFile(editorTitle, editor);
                downloadPaper(file);
                setEditorMsg(`已导出 ${file.questions.length} 题。请把文件发给学生，由他们在「从老师的试卷选题」页导入。`);
              }}
            >
              <IconDoc className="h-4 w-4" />
              导出试卷文件
            </Button>
          </div>
        </div>

        {editor.length === 0 ? (
          <p className="mt-3 text-[12px] text-ink-500">
            还没有可校对的题目。上传带文字层的 PDF，或点「载入预置试卷」。
          </p>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-ink-500">试卷名称</span>
              <input
                data-role="paper-title"
                value={editorTitle}
                onChange={(e) => setEditorTitle(e.target.value)}
                className="h-8 min-w-[12rem] flex-1 rounded-lg border border-line bg-white px-2 text-[12px]"
              />
              <span className="text-[11px] text-ink-500">
                {editor.length} 题 · 共 {editor.reduce((n, q) => n + q.stem.length, 0)} 字
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {editor.map((q, i) => (
                <div key={i} className="rounded-xl border border-line bg-white p-3" data-role={`editor-item-${i}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-ink-500">第</span>
                    <input
                      data-role={`editor-no-${i}`}
                      value={q.no}
                      inputMode="numeric"
                      onChange={(e) => updateQ(i, { no: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                      className="h-8 w-14 rounded-lg border border-line bg-white px-2 text-center text-[12px]"
                    />
                    <span className="text-[11px] text-ink-500">题</span>
                    <span className="ml-auto flex flex-wrap gap-1">
                      <button
                        type="button"
                        data-role={`editor-merge-${i}`}
                        disabled={i === editor.length - 1}
                        onClick={() => mergeNext(i)}
                        className="rounded-lg border border-line px-2 py-1 text-[11px] text-ink-600 hover:border-brand-300 disabled:opacity-40"
                      >
                        与下一题合并
                      </button>
                      <button
                        type="button"
                        data-role={`editor-split-${i}`}
                        onClick={() => splitAtCursor(i)}
                        className="rounded-lg border border-line px-2 py-1 text-[11px] text-ink-600 hover:border-brand-300"
                      >
                        在光标处拆分
                      </button>
                      <button
                        type="button"
                        data-role={`editor-delete-${i}`}
                        onClick={() => setEditor((prev) => prev.filter((_, j) => j !== i))}
                        className="rounded-lg border border-line px-2 py-1 text-[11px] text-rose-600 hover:border-rose-300"
                      >
                        删除
                      </button>
                    </span>
                  </div>
                  <textarea
                    data-role={`editor-stem-${i}`}
                    value={q.stem}
                    rows={3}
                    onChange={(e) => updateQ(i, { stem: e.target.value })}
                    onSelect={(e) => {
                      cursorRef.current[i] = (e.target as HTMLTextAreaElement).selectionStart;
                    }}
                    onKeyUp={(e) => {
                      cursorRef.current[i] = (e.target as HTMLTextAreaElement).selectionStart;
                    }}
                    className="mt-2 w-full resize-y rounded-lg border border-line bg-white px-2 py-1.5 text-[12.5px] leading-relaxed text-ink-800"
                  />
                  {q.options.length > 0 && (
                    <div className="mt-1 text-[11px] text-ink-500">
                      识别到 {q.options.length} 个选项：{q.options.map((o) => o.key).join('、')}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                data-role="editor-add"
                onClick={() =>
                  setEditor((prev) => [
                    ...prev,
                    { no: (prev[prev.length - 1]?.no ?? prev.length) + 1, stem: '', options: [], conditions: [] },
                  ])
                }
                className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-ink-600 hover:border-brand-300"
              >
                + 手动新增一题
              </button>
              <Button
                variant="primary"
                size="sm"
                data-role="export-paper-bottom"
                disabled={editor.filter((q) => q.stem.trim()).length === 0}
                onClick={() => {
                  const file = buildPaperFile(editorTitle, editor);
                  downloadPaper(file);
                  setEditorMsg(`已导出 ${file.questions.length} 题。学生端在「从老师的试卷选题」页导入即可。`);
                }}
              >
                导出试卷文件
              </Button>
            </div>
          </>
        )}

        {editorMsg && (
          <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-[11.5px] text-emerald-800" data-role="editor-msg">
            {editorMsg}
          </p>
        )}
      </Card>

      {/* 题号选择 */}
      <Card className="mb-4 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink-800">选择要看的题目</h3>
          <span className="text-[11px] text-ink-500">有模拟班级数据的题：{QUESTION_STATS_AVAILABLE.join('、')}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {PRESET_PAPER.questions.map((q) => {
            const has = QUESTION_STATS_AVAILABLE.includes(q.no);
            return (
              <button
                key={q.no}
                type="button"
                data-role={`teacher-q-${q.no}`}
                aria-pressed={no === q.no}
                onClick={() => setNo(q.no)}
                className={cn(
                  'rounded-xl border px-3 py-1.5 text-xs transition-colors',
                  no === q.no
                    ? 'border-brand-400 bg-brand-50 text-brand-700'
                    : has
                      ? 'border-line bg-white text-ink-700 hover:border-brand-200'
                      : 'border-dashed border-line bg-white text-ink-500',
                )}
                title={has ? '' : '该题暂无模拟班级数据'}
              >
                第 {q.no} 题
                {!has && <span className="ml-1 text-[10px]">·无数据</span>}
              </button>
            );
          })}
        </div>
        {question && (
          <p className="mt-2 line-clamp-2 text-[11.5px] text-ink-500">
            第 {no} 题：{question.stem}
          </p>
        )}
      </Card>

      {/* 醒目的短标签：一眼分清模拟数据与本机记录 */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="chip bg-amber-50 text-amber-800" data-role="stats-chip">
          模拟班级 · 第 {no} 题 · {stats.participants} 人参与
        </span>
        <span className="chip bg-white text-ink-600" data-role="variant-chip">
          本题变式：{stats.variantLabel}
        </span>
        <button
          type="button"
          data-role="toggle-method"
          onClick={() => setShowMethod((v) => !v)}
          className="ml-auto text-[11px] text-brand-600 underline-offset-2 hover:underline"
        >
          {showMethod ? '收起统计口径' : '查看统计口径'}
        </button>
      </div>

      {showMethod && (
        <Callout tone="warn" title="统计口径" className="mb-3" data-role="method-panel">
          <b>{COHORT_LABEL}</b>：第 {no} 题的 {stats.participants} 条人工构造记录，<b>不是真实采集</b>；
          每个数字都由与学生端相同的规则从原始文字实时算出。
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11.5px]">
            <li>参与复盘：分母＝模拟班级人数 {stats.classSize}</li>
            <li>自报漏读条件：原话含“漏读/没注意/没看清”，且提到条件或浓度；分母＝参与人数</li>
            <li>
              选项正确：按<b>本题实际做的变式</b>判定（{stats.variantLabel}），不是一律按 A；分母＝参与人数
            </li>
            <li>理由与事实相反：句子明确否定了事实（如“浓度并没有增大”）；分母＝参与人数</li>
            <li>理由依据不足：只提压强或表述含糊，没说清浓度；分母＝参与人数</li>
            <li>
              原题与变式沿用同一错误推理：要求<b>两侧都有证据</b>——原题只提压强且未提浓度，变式也没说到浓度；
              分母＝参与人数
            </li>
          </ul>
          <span className="mt-1 block text-[11px]">
            真实记录只存在各自学生的浏览器里，本页底部「本机记录」单独列出，不与模拟数据合并。
          </span>
        </Callout>
      )}

      {/* 指标 */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="参与复盘"
          value={stats.participants}
          total={stats.classSize}
          metricId="participants"
          hint={`未参与 ${stats.classSize - stats.participants} 人`}
        />
        <Metric
          label={`选项正确（${stats.correctChoice}）`}
          value={stats.optionCorrect}
          total={stats.participants}
          metricId="option-correct"
          hint="按本题变式的答案判定"
        />
        <Metric
          label="理由与事实相反"
          value={stats.basisOpposite}
          total={stats.participants}
          metricId="basis-opposite"
          hint="如“浓度并没有增大”"
          tone="amber"
        />
        <Metric
          label="理由依据不足"
          value={stats.basisVague}
          total={stats.participants}
          metricId="basis-vague"
          hint="只提压强或含糊"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-white px-3 py-2 text-[11.5px] text-ink-600">
        <span>
          理由说清：<b>{stats.basisClear}</b> / {stats.participants}
        </span>
        <span>
          原题与变式沿用同一错误推理：<b data-role="same-wrong">{stats.sameWrongBoth}</b> / {stats.participants}
          <span className="ml-1 text-ink-400">（需两侧证据）</span>
        </span>
      </div>

      {/* 卡点分布 */}
      <Card className="mt-4 p-5">
        <h3 className="mb-3 text-sm font-semibold text-ink-800">学生自报的卡点（分母 {stats.participants}）</h3>
        <div className="space-y-2">
          {causeEntries.map((c) => (
            <div key={c.key} className="flex items-center gap-3">
              <span className="w-20 shrink-0 text-xs text-ink-600">{c.label}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-mist">
                <div
                  className="h-full rounded-full bg-brand-500"
                  style={{ width: `${stats.participants ? (c.value / stats.participants) * 100 : 0}%` }}
                />
              </div>
              <span className="w-16 shrink-0 text-right text-xs text-ink-600" data-role={`cause-${c.key}`}>
                {c.value} 人
              </span>
            </div>
          ))}
        </div>
      </Card>

      {/* 匿名理由 */}
      <Card className="mt-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-ink-800">一条可查看的匿名理由</h3>
            <p className="mt-1 text-[11px] text-ink-500">原话照录，未做改写；编号可回溯，但不对应任何身份信息。</p>
          </div>
          <Button variant="soft" size="sm" data-role="toggle-quote" onClick={() => setOpenQuote((v) => !v)}>
            {openQuote ? '收起' : '查看理由'}
          </Button>
        </div>
        {openQuote && firstQuote && (
          <div className="mt-3 rounded-xl border border-line bg-mist px-4 py-3">
            <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] text-ink-500">
              <Badge tone="muted">{firstQuote.id}</Badge>
              <span>变式依据：</span>
              <span className="text-ink-700">
                {(stats.quotes.find((q) => q.id === firstQuote.id) ? '' : '')}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-ink-800" data-role="quote-text">
              “{firstQuote.text}”
            </p>
          </div>
        )}
        {stats.quotes.length > 1 && (
          <p className="mt-2 text-[11px] text-ink-500">另有 {stats.quotes.length - 1} 条匿名理由（演示版仅展开第一条）。</p>
        )}
      </Card>

      {/* 课堂提问 */}
      <Card className="mt-4 border-brand-200 bg-brand-50/40 p-5">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-800">
          <IconTarget className="h-4 w-4 text-brand-600" />
          明天可以直接问这一句
        </div>
        <p className="text-[17px] leading-relaxed text-ink-900" data-role="classroom-question">
          {CLASSROOM_QUESTION[no] ?? CLASSROOM_QUESTION[3]}
        </p>
      </Card>

      {/* 本机记录 */}
      <Card className="mt-4 p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink-800">本机记录（真实操作，非模拟）</h3>
          <Badge tone="info">{local.length} 条已完成</Badge>
        </div>
        <p className="mt-1 text-[11px] text-ink-500">这台浏览器里真实走过的复盘，不与上面的模拟班级合并统计。</p>
        {local.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">
            还没有记录。
            <button type="button" className="ml-1 text-brand-600 hover:underline" onClick={() => navigate('#/review')}>
              去走一遍
            </button>
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="text-ink-500">
                <tr className="border-b border-line">
                  <th className="py-2 font-medium">编号</th>
                  <th className="py-2 font-medium">题目来源</th>
                  <th className="py-2 font-medium">变式</th>
                  <th className="py-2 font-medium">首次选项</th>
                  <th className="py-2 font-medium">首次理由</th>
                  <th className="py-2 font-medium">改写</th>
                </tr>
              </thead>
              <tbody>
                {local.map((r: ReviewRecord) => {
                  // 教师端的“独立表现”取首次提交，而不是提示后的改写
                  const first = r.practiceAttempts?.[0];
                  const attempts = r.practiceAttempts?.length ?? 0;
                  return (
                    <tr key={r.id} data-role="local-record" className="border-b border-line/60">
                      <td className="py-2 font-mono text-[11px] text-ink-700">{r.id}</td>
                      <td className="py-2">
                        {r.subject?.source === 'photo'
                          ? '拍照'
                          : r.subject?.source === 'paper'
                            ? `第 ${r.subject.paperNo} 题`
                            : '题库'}
                      </td>
                      <td className="py-2">{r.practice?.tag ?? '无匹配'}</td>
                      <td className="py-2" data-role={`local-choice-${r.id}`}>
                        {first ? (
                          <span className={first.correct ? 'text-emerald-700' : 'text-rose-600'}>
                            {first.choice} · {first.correct ? '正确' : '错误'}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2" data-role={`local-basis-${r.id}`}>
                        {first
                          ? first.basisVerdict === 'clear'
                            ? '说清'
                            : first.basisVerdict === 'opposite'
                              ? '与事实相反'
                              : '依据不足'
                          : '—'}
                      </td>
                      <td className="py-2">{attempts > 1 ? `${attempts - 1} 次` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* 试卷交接状态 */}
      <Card className="mt-4 border-dashed p-5">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mist text-ink-500">
            <IconLock className="h-4 w-4" />
          </span>
          <div>
            <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-900">
              把试卷交给学生
              <Badge tone="good">已可用（导出文件）</Badge>
              <Badge tone="muted">一键发链接 · 待完成</Badge>
            </h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-600">
              现在的交接方式是<b>文件</b>：在这里校对完点「导出试卷文件」，把 <code className="rounded bg-mist px-1">.chempaper.json</code>
              发给学生（微信、群文件、U 盘都行）；学生在「从老师的试卷选题 → 导入老师的试卷」里选中它，就能按题号复盘。
              文件里只有题号、题干、选项、条件，<b>不含答案</b>，也不需要账号或服务器。
            </p>
            <p className="mt-2 text-[11.5px] text-ink-500">
              已验证：另一台设备（独立浏览器配置）导入后，题号、题干、选项、`N₂/H₂/NH₃/⇌` 均原样保留，点进去直接进入复盘。
              尚未做的是「一键生成班级链接、学生打开即用」——那需要服务端存储与账号，按计划留到学校试用阶段；
              在真机跨设备验证通过之前，这里不会显示「已发布」。
            </p>
          </div>
        </div>
      </Card>

      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => navigate('#/review')}>
          回到学生端
          <IconArrow className="h-4 w-4" />
        </Button>
        <Button variant="secondary" onClick={() => navigate('#/')}>
          返回首页
        </Button>
      </div>

      <p className="mt-6 text-[11px] leading-relaxed text-ink-500">
        摘要只用于决定“明天先讲什么”，不用于给学生打分或排名；单个学生是否掌握，仍需看他自己的原话与多题证据。
      </p>
    </div>
  );
}