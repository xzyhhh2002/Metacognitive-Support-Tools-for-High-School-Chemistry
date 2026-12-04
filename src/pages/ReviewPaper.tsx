import { useRef, useState } from 'react';
import { PRESET_PAPER } from '../data/paper';
import { analyzeSubject } from '../ai/subject';
import { topicHasPractice } from '../data/practice';
import { getQuestion } from '../data';
import type { PaperQuestion } from '../data/paper';
import { startReviewWithSubject } from '../lib/reviewStore';
import { REVIEW_CASE_ID } from '../data/review';
import { clearImportedPaper, loadImportedPaper, parsePaperFile, saveImportedPaper } from '../lib/paperFile';
import type { PaperFile } from '../lib/paperFile';
import { Badge, Button, Callout, Card, SectionHeading, cn } from '../components/ui';
import { IconAlert, IconArrow, IconDoc, IconPaper } from '../components/icons';

type Source = { kind: 'preset' } | { kind: 'imported'; paper: PaperFile };

export function ReviewPaperPage({ navigate }: { navigate: (path: string) => void }) {
  const [imported, setImported] = useState<PaperFile | null>(() => loadImportedPaper());
  const [source, setSource] = useState<Source>(imported ? { kind: 'imported', paper: imported } : { kind: 'preset' });
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const text = await file.text();
      const parsed = parsePaperFile(text);
      if (!parsed.ok || !parsed.paper) {
        setError(parsed.error || '导入失败。');
        return;
      }
      saveImportedPaper(parsed.paper);
      setImported(parsed.paper);
      setSource({ kind: 'imported', paper: parsed.paper });
    } catch (err) {
      setError(`读取文件失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const startPreset = (q: PaperQuestion) => {
    startReviewWithSubject(REVIEW_CASE_ID, {
      source: 'paper',
      sourceId: q.linkedQuestionId,
      paperNo: q.no,
      stem: q.stem,
      options: q.options,
      conditions: q.conditions,
      hasPractice: !!q.linkedQuestionId || q.kcIds.some((k) => k === 'eq-shift' || k === 'eq-rate-vs-shift'),
    });
    navigate('#/review');
  };

  const startImported = (paper: PaperFile, no: number) => {
    const q = paper.questions.find((item) => item.no === no);
    if (!q) return;
    startReviewWithSubject(REVIEW_CASE_ID, {
      source: 'paper',
      paperNo: q.no,
      stem: q.stem,
      options: q.options,
      conditions: q.conditions.length ? q.conditions : [],
      hasPractice: true,
    });
    navigate('#/review');
  };

  const current = source.kind === 'imported' ? source.paper : null;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-20 sm:px-6">
      <div className="pt-8">
        <SectionHeading
          eyebrow="复盘一道错题"
          title="从老师的试卷里选题"
          desc="按课上讲的题号选，进入的复盘流程和拍照上传完全一致。"
          right={
            <Button variant="ghost" size="sm" onClick={() => navigate('#/review/start')}>
              返回
            </Button>
          }
        />
      </div>

      {/* 导入 */}
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
              <IconDoc className="h-4 w-4" />
            </span>
            <div>
              <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-900">
                导入老师的试卷
                <Badge tone="info">导出／导入试卷</Badge>
              </h3>
              <p className="mt-0.5 text-[11.5px] text-ink-500">
                老师导出的 <code className="rounded bg-mist px-1">.chempaper.json</code> 文件，在这里选一下即可按题号复盘。
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" data-role="import-paper" onClick={() => fileRef.current?.click()}>
            选择试卷文件
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          data-role="paper-file-input"
          onChange={(e) => void onImport(e.target.files?.[0])}
        />

        {error && (
          <Callout tone="warn" className="mt-3" title="导入失败" icon={<IconAlert className="h-4 w-4" />}>
            {error}
          </Callout>
        )}

        {imported && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-mist/60 px-3 py-2">
            <div className="min-w-0 text-[11.5px] text-ink-600">
              <span className="font-medium text-ink-800">{imported.title}</span>
              <span className="ml-2">{imported.questions.length} 题</span>
              <span className="ml-2 text-ink-500">导入于 {new Date(imported.exportedAt).toLocaleString()}</span>
            </div>
            <div className="flex gap-2">
              <Button
                variant={source.kind === 'imported' ? 'soft' : 'ghost'}
                size="sm"
                data-role="use-imported"
                onClick={() => setSource({ kind: 'imported', paper: imported })}
              >
                用这份试卷
              </Button>
              <Button
                variant="ghost"
                size="sm"
                data-role="clear-imported"
                onClick={() => {
                  clearImportedPaper();
                  setImported(null);
                  setSource({ kind: 'preset' });
                }}
              >
                移除
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* 列表 */}
      {current ? (
        <>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink-800">
              {current.title}（老师导入）
              <span className="ml-2 text-[11px] font-normal text-ink-500">{current.questions.length} 题</span>
            </h3>
            <Button variant="ghost" size="sm" onClick={() => setSource({ kind: 'preset' })}>
              改用预置试卷
            </Button>
          </div>
          <div className="space-y-2">
            {current.questions.map((q) => {
              const t = analyzeSubject({ stem: q.stem, conditions: q.conditions }).topic;
              const linked = topicHasPractice(t);
              return (
                <Card key={q.no} className="p-3.5">
                  <div className="flex items-center gap-3">
                    <span className="flex shrink-0 items-baseline gap-1.5">
                      <span className="text-lg leading-none font-semibold text-ink-700">{q.no}</span>
                      <span
                        role="img"
                        aria-label={linked ? '有配套练习' : '暂无配套练习'}
                        title={linked ? '有配套练习' : '暂无配套练习'}
                        className={cn('text-[13px] leading-none', linked ? 'text-brand-600' : 'text-ink-400')}
                      >
                        {linked ? '◆' : '◇'}
                      </span>
                    </span>
                    <p className="min-w-0 flex-1 line-clamp-2 text-sm leading-relaxed text-ink-800" data-role={`imported-stem-${q.no}`}>
                      {q.stem}
                    </p>
                    <Button
                      variant="primary"
                      size="sm"
                      data-role={`imported-pick-${q.no}`}
                      onClick={() => startImported(current, q.no)}
                      className="shrink-0"
                    >
                      复盘这题
                      <IconArrow className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <Card className="mb-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <IconPaper className="h-4 w-4" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-ink-900">{PRESET_PAPER.title}</h3>
                    <Badge tone="warn">预置试卷</Badge>
                    <span className="text-[11px] text-ink-500">已校对 · {PRESET_PAPER.questions.length} 题</span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-500">{PRESET_PAPER.subtitle}</p>
                </div>
              </div>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-500">{PRESET_PAPER.note}</p>
          </Card>

          {/* 图例放在第一题之前 */}
          <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-white px-3 py-2 text-[11.5px] text-ink-600" data-role="paper-legend">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="text-brand-600">◆</span>
              有配套练习
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="text-ink-400">◇</span>
              暂无配套练习
            </span>
            <span className="text-ink-400">两种都可以点「复盘这题」</span>
          </div>

          <div className="space-y-2">
            {PRESET_PAPER.questions.map((q) => {
              const linked = !!q.linkedQuestionId && !!getQuestion(q.linkedQuestionId);
              return (
                <Card key={q.no} className="p-3.5">
                  <div className="flex items-center gap-3">
                    <span className="flex shrink-0 items-baseline gap-1.5">
                      <span className="text-lg leading-none font-semibold text-ink-700" data-role={`paper-no-${q.no}`}>
                        {q.no}
                      </span>
                      <span
                        data-role={`paper-status-${q.no}`}
                        role="img"
                        aria-label={linked ? '有配套练习' : '暂无配套练习'}
                        title={linked ? '有配套练习' : '暂无配套练习'}
                        className={cn('text-[13px] leading-none', linked ? 'text-brand-600' : 'text-ink-400')}
                      >
                        {linked ? '◆' : '◇'}
                      </span>
                    </span>
                    <p className="min-w-0 flex-1 line-clamp-2 text-sm leading-relaxed text-ink-800" data-role={`paper-stem-${q.no}`}>
                      {q.stem}
                    </p>
                    <Button
                      variant={q.no === 3 ? 'primary' : 'secondary'}
                      size="sm"
                      data-role={`paper-pick-${q.no}`}
                      onClick={() => startPreset(q)}
                      className="shrink-0"
                    >
                      复盘这题
                      <IconArrow className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>

          <Callout tone="info" title="关于这份试卷" className="mt-4">
            老师也可以上传自己的 PDF、校正题号与边界后导出，你再从这里导入——全程不经服务器。
          </Callout>
        </>
      )}
    </div>
  );
}