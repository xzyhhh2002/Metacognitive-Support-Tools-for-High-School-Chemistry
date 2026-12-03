import { PRESET_PAPER, paperCoverage } from '../data/paper';
import { getQuestion } from '../data';
import type { PaperQuestion } from '../data/paper';
import { startReviewWithSubject } from '../lib/reviewStore';
import { REVIEW_CASE_ID } from '../data/review';
import { Badge, Button, Callout, Card, SectionHeading, cn } from '../components/ui';
import { IconArrow, IconCheck, IconPaper } from '../components/icons';

export function ReviewPaperPage({ navigate }: { navigate: (path: string) => void }) {
  const coverage = paperCoverage();

  const start = (q: PaperQuestion) => {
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
              </div>
              <p className="mt-0.5 text-xs text-ink-500">{PRESET_PAPER.subtitle}</p>
            </div>
          </div>
          <span className="text-[11px] text-ink-500">
            有匹配练习 {coverage.linked}/{coverage.total} 题
          </span>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-ink-500">{PRESET_PAPER.note}</p>
      </Card>

      <div className="space-y-2">
        {PRESET_PAPER.questions.map((q) => {
          const linked = !!q.linkedQuestionId && !!getQuestion(q.linkedQuestionId);
          return (
            <Card key={q.no} className="p-4">
              <div className="flex items-start gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-mist text-sm font-semibold text-ink-700">
                  {q.no}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm leading-relaxed text-ink-800" data-role={`paper-stem-${q.no}`}>
                    {q.stem}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-500">
                    <span className="inline-flex items-center gap-1">
                      {linked ? (
                        <>
                          <IconCheck className="h-3 w-3 text-emerald-500" strokeWidth={3} />
                          可匹配练习
                        </>
                      ) : (
                        <span className="text-amber-600">暂无匹配练习</span>
                      )}
                    </span>
                    <span>{q.focus}</span>
                    <span>{q.conditions.slice(0, 2).join(' · ')}</span>
                  </div>
                </div>
                <Button
                  variant={q.no === 3 ? 'primary' : 'secondary'}
                  size="sm"
                  data-role={`paper-pick-${q.no}`}
                  onClick={() => start(q)}
                  className={cn('shrink-0')}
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
        本轮先用<b>预置且已校对</b>的试卷跑通单题复盘；老师上传自己的整卷、核对拆题结果、再发布给学生，属于下一阶段（见教师入口说明）。
      </Callout>
    </div>
  );
}