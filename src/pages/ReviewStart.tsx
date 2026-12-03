import { loadReviews } from '../lib/reviewStore';
import { PRESET_PAPER, paperCoverage } from '../data/paper';
import { Badge, Button, Card, SectionHeading } from '../components/ui';
import { IconArrow, IconBulb, IconCamera, IconPaper } from '../components/icons';

export function ReviewStartPage({ navigate }: { navigate: (path: string) => void }) {
  const open = loadReviews().find((r) => r.stage !== 'done');
  const coverage = paperCoverage();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-20 sm:px-6">
      <div className="pt-8">
        <SectionHeading
          eyebrow="讲评后错题复盘"
          title="这道题，你当时是怎么想的"
          desc="老师课上讲过的那道题，先不用重做——把当时的想法说清楚，再用一道变式检验。"
          right={
            <Button variant="ghost" size="sm" onClick={() => navigate('#/')}>
              返回首页
            </Button>
          }
        />
      </div>

      {open?.subject && (
        <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 border-brand-200 bg-brand-50/50 p-4">
          <div className="min-w-0">
            <div className="text-xs text-ink-500">有一份没做完的复盘</div>
            <p className="mt-0.5 line-clamp-1 text-sm text-ink-800">{open.subject.stem}</p>
          </div>
          <Button variant="secondary" size="sm" data-role="resume-open" onClick={() => navigate('#/review')}>
            继续
          </Button>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          data-role="start-upload"
          onClick={() => navigate('#/review/upload')}
          className="group rounded-2xl border border-brand-300 bg-white p-5 text-left transition-all hover:border-brand-400 hover:shadow-card"
        >
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-600">
            <IconCamera className="h-5 w-5" />
          </span>
          <h3 className="mt-3 text-base font-semibold text-ink-900">拍照或上传错题</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-500">
            用手机拍下试卷上的错题，识别后可逐项核对、修改，再开始复盘。
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-600">
            开始
            <IconArrow className="h-3.5 w-3.5" />
          </span>
        </button>

        <button
          type="button"
          data-role="start-paper"
          onClick={() => navigate('#/review/paper')}
          className="group rounded-2xl border border-line bg-white p-5 text-left transition-all hover:border-brand-300 hover:shadow-card"
        >
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-mist text-ink-600">
            <IconPaper className="h-5 w-5" />
          </span>
          <h3 className="mt-3 text-base font-semibold text-ink-900">从老师的试卷选题</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-500">
            按课上讲的题号直接选到原题，流程与拍照上传一致。
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-ink-500">
            <Badge tone="warn">预置试卷</Badge>
            <span>
              {PRESET_PAPER.questions.length} 题，可匹配练习 {coverage.linked} 题
            </span>
          </div>
        </button>
      </div>

      <Card className="mt-4 p-4">
        <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-ink-500">
          <IconBulb className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          复盘只做三件事：说出当时的想法 → 找到卡住的步骤 → 用一道同类题检验。AI 全程只提问，不给答案，也不会替你改写反思。
        </p>
      </Card>
    </div>
  );
}