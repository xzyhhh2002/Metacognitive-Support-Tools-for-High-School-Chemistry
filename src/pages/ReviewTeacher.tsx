import { useMemo, useState } from 'react';
import type { ReviewRecord } from '../types';
import { BRANCH_LABEL, DIAGNOSIS_LABEL } from '../ai/review';
import { COHORT, COHORT_CLASS_SIZE, COHORT_LABEL, cohortStats } from '../data/reviewCohort';
import { loadReviews } from '../lib/reviewStore';
import { Badge, Button, Callout, Card, SectionHeading, cn } from '../components/ui';
import { IconArrow, IconBulb, IconChat, IconTarget } from '../components/icons';

function pct(part: number, total: number): string {
  if (!total) return '—';
  return `${Math.round((part / total) * 1000) / 10}%`;
}

/** 一行指标：分子 / 分母，带百分比 */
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
  const stats = useMemo(() => cohortStats(), []);
  const local = useMemo(() => loadReviews(), []);
  const [openQuote, setOpenQuote] = useState(false);

  const participants = stats.participants;
  const classSize = COHORT_CLASS_SIZE;
  const explained = stats.explainsConcentration;
  const directionButNoBasis = Math.max(0, stats.directionCorrect - explained);

  const firstQuote = stats.quotes[0];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-20 sm:px-6">
      <div className="pt-8">
        <SectionHeading
          eyebrow="教师摘要 · 讲评后错题复盘"
          title="明天讲评，先看这三行"
          desc="同一道题、同一批学生：谁只是记住了答案，谁真的能说明“条件如何影响浓度”。"
          right={
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => navigate('#/review')}>
                回到学生端
              </Button>
              <Button variant="ghost" size="sm" onClick={() => navigate('#/')}>
                返回首页
              </Button>
            </div>
          }
        />
      </div>

      <Callout tone="warn" title="数据来源说明" className="mb-5">
        下面的统计来自<b>{COHORT_LABEL}</b>：24 条人工构造的匿名示例，用来演示摘要长什么样，<b>不是真实采集</b>。
        每个数字都由同一套规则（是否自报漏读条件、变式依据里是否说到浓度变化）从原始文字实时算出，
        页面下方附了可查看的匿名理由。真实的复盘记录只存在各自学生的浏览器里，本页单独列出“本机记录”。
      </Callout>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="参与复盘"
          value={participants}
          total={classSize}
          metricId="participants"
          hint={`模拟班级共 ${classSize} 人，${classSize - participants} 人未参与（分母＝班级人数）`}
        />
        <Metric
          label="自报漏读条件"
          value={stats.missedCondition}
          total={participants}
          metricId="missed"
          hint="原话里出现“漏读/没注意/没看清”且提到恒容或浓度（分母＝参与人数）"
        />
        <Metric
          label="变式中仍沿用错误推理"
          value={stats.keptWrongReason}
          total={participants}
          metricId="kept-wrong"
          hint="无提示变式的依据只说“压强”，没有回到各组分浓度（分母＝参与人数）"
          tone="amber"
        />
        <Metric
          label="变式方向判断正确"
          value={stats.directionCorrect}
          total={participants}
          metricId="direction"
          hint={`其中 ${directionButNoBasis} 人方向对但没说清浓度（${pct(directionButNoBasis, stats.directionCorrect)}）`}
        />
      </div>

      {/* 可查看的匿名理由 */}
      <Card className="mt-5 p-5">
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
            <div className="mb-1 flex items-center gap-2 text-[11px] text-ink-500">
              <Badge tone="muted">{firstQuote.id}</Badge>
              <span>变式依据：</span>
              <span className="text-ink-700">
                {COHORT.find((c) => c.id === firstQuote.id)?.variantBasis}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-ink-800" data-role="quote-text">
              “{firstQuote.text}”
            </p>
          </div>
        )}
        {stats.quotes.length > 1 && (
          <p className="mt-2 text-[11px] text-ink-500">另有 {stats.quotes.length - 1} 条匿名理由可展开查看（演示版仅展示第一条）。</p>
        )}
      </Card>

      {/* 课堂提问 */}
      <Card className="mt-5 border-brand-200 bg-brand-50/40 p-5">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-800">
          <IconChat className="h-4 w-4 text-brand-600" />
          明天可以直接问这一句
        </div>
        <p className="text-[17px] leading-relaxed text-ink-900" data-role="classroom-question">
          同样看到总压强升高，充入氩气和压缩容器时，氮气浓度分别怎样变？
        </p>
        <p className="mt-2 text-xs text-ink-500">
          这一问能把「背结论」和「看条件→看浓度」区分开：前者只会说“压强增大平衡移动”，后者能说出两者浓度的差别。
        </p>
      </Card>

      {/* 小组分布 */}
      <Card className="mt-5 p-5">
        <h3 className="mb-3 text-sm font-semibold text-ink-800">下一步怎么分（模拟班级）</h3>
        <div className="grid gap-2 sm:grid-cols-3">
          {[
            {
              title: '概念 × 条件',
              body: `${stats.missedCondition} 人自报漏读条件`,
              tone: 'bg-amber-50 border-amber-200 text-amber-800',
            },
            {
              title: '只记结论',
              body: `${stats.keptWrongReason} 人变式里只说压强`,
              tone: 'bg-rose-50 border-rose-200 text-rose-800',
            },
            {
              title: '可以进阶',
              body: `${explained} 人已能说明浓度变化`,
              tone: 'bg-emerald-50 border-emerald-200 text-emerald-800',
            },
          ].map((g) => (
            <div key={g.title} className={cn('rounded-xl border px-3 py-2.5', g.tone)}>
              <div className="text-xs font-medium">{g.title}</div>
              <div className="mt-1 text-[11px] leading-relaxed opacity-90">{g.body}</div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-ink-500">
          {stats.missedAndKeptWrong > 0
            ? `“只记结论”与“概念×条件”有 ${stats.missedAndKeptWrong} 人重叠——他们既自报了漏读条件，变式里又只说压强。`
            : '两组在示例数据里没有重叠：会背结论的学生往往并不觉得自己“漏读了条件”，这两类问题要分开处理。'}
        </p>
      </Card>

      {/* 本机记录 */}
      <Card className="mt-5 p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink-800">本机记录（真实操作，非模拟）</h3>
          <Badge tone="info">{local.filter((r) => !!r.variant).length} 条已完成</Badge>
        </div>
        <p className="mt-1 text-[11px] text-ink-500">
          这些是这台浏览器里真实走过的复盘，与你刚才演示的两次一致；它们不会与上面的模拟班级合并统计。
        </p>
        {local.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">
            还没有记录。先回学生端走一遍，这里就会出现。
            <button type="button" className="ml-1 text-brand-600 hover:underline" onClick={() => navigate('#/review')}>
              去走一遍
            </button>
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="text-ink-500">
                <tr className="border-b border-line">
                  <th className="py-2 font-medium">编号</th>
                  <th className="py-2 font-medium">分支</th>
                  <th className="py-2 font-medium">自判困难</th>
                  <th className="py-2 font-medium">变式方向</th>
                  <th className="py-2 font-medium">依据说清浓度</th>
                </tr>
              </thead>
              <tbody>
                {local.map((r: ReviewRecord) => (
                  <tr key={r.id} data-role="local-record" className="border-b border-line/60">
                    <td className="py-2 font-mono text-[11px] text-ink-700">{r.id}</td>
                    <td className="py-2">{r.dialogue ? BRANCH_LABEL[r.dialogue.branch].split(' · ')[0] : '—'}</td>
                    <td className="py-2">{r.diagnosis ? DIAGNOSIS_LABEL[r.diagnosis] : '—'}</td>
                    <td className="py-2">{r.variant ? (r.variant.directionCorrect ? '正确' : '错误') : '未作答'}</td>
                    <td className="py-2">{r.variant ? (r.variant.explainsConcentration ? '是' : '否') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* 口径说明 */}
      <Callout tone="info" title="统计口径" className="mt-5" icon={<IconTarget className="h-4 w-4" />}>
        <ul className="mt-1 list-disc space-y-1 pl-4 text-xs">
          <li>“自报漏读条件”：原话含漏读/没注意/没看清等词，并且提到恒容或浓度。</li>
          <li>“仍沿用错误推理”：无提示变式的依据里没有出现“浓度增大”一类表述，只重复“压强”。</li>
          <li>“方向正确”：变式选项为 A（向正反应方向移动）；方向对但依据缺失会被单独标出，不并入“已掌握”。</li>
          <li>分母已在每个数字下方注明；模拟班级 30 人，参与 24 人。</li>
        </ul>
      </Callout>

      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => navigate('#/review')}>
          回到学生端再走一遍
          <IconArrow className="h-4 w-4" />
        </Button>
        <Button variant="secondary" onClick={() => navigate('#/')}>
          返回首页
        </Button>
      </div>

      <p className="mt-6 flex items-start gap-2 text-[11px] leading-relaxed text-ink-500">
        <IconBulb className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        摘要只用于决定“明天先讲什么”，不用于给学生打分或排名；单个学生是否掌握，仍需看他自己的原话与多题证据。
      </p>
    </div>
  );
}