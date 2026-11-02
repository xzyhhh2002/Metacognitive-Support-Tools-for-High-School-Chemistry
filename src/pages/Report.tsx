import { useEffect, useMemo } from 'react';
import type { KcStat, Session } from '../types';
import { getUnit } from '../data';
import {
  analyzeTransfer,
  calibrateHint,
  calibrationLabel,
  computeCalibration,
  computeKcStats,
  verdictLabel,
  verdictTone,
} from '../lib/scoring';
import { analyzeReflection } from '../lib/reflection';
import { exportSessionJson, exportSessionResponsesCsv, exportSessionsCsv } from '../lib/export';
import { Badge, Button, Callout, Card, SectionHeading, cn } from '../components/ui';
import { KcTable } from '../components/KcTable';
import { EChart } from '../components/EChart';
import {
  IconAlert,
  IconArrow,
  IconChart,
  IconCheck,
  IconDoc,
  IconDownload,
  IconLock,
  IconSpark,
  IconTarget,
} from '../components/icons';
import type { PageProps } from './types';

const VERDICT_COLOR: Record<KcStat['verdict'], string> = {
  mastered: '#34d399',
  partial: '#fbbf24',
  weak: '#fb7185',
  insufficient: '#cbd5e1',
};

export function ReportPage({ session, update, navigate, questions }: PageProps) {
  const unit = getUnit(session.unitId)!;
  const unitQuestions = useMemo(() => questions.filter((q) => q.unitId === unit.id), [questions, unit.id]);
  const cal = computeCalibration(unitQuestions, session.verification, session.selfAssessment);
  const kcStats = computeKcStats(unit, questions, session.verification, session.selfAssessment);
  const transfer = analyzeTransfer(session.transfer);
  const reflectionAnalysis = session.reflection
    ? analyzeReflection(unit, {
        mastered: session.reflection.mastered,
        notMastered: session.reflection.notMastered,
        cause: session.reflection.cause,
        habitGap: session.reflection.habitGap,
        nextPlan: session.reflection.nextPlan,
      })
    : null;

  useEffect(() => {
    if (!session.completedSteps.includes('report')) {
      update((s) => ({
        completedSteps: Array.from(new Set([...s.completedSteps, 'report' as const])),
        finishedAt: s.finishedAt ?? new Date().toISOString(),
        currentStep: 'report',
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kcOption = useMemo(() => {
    const names = kcStats.map((k) => k.kcName);
    return {
      grid: { left: 4, right: 46, top: 8, bottom: 4, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#fff',
        borderColor: '#e2ebf6',
        textStyle: { color: '#273447', fontSize: 12 },
        formatter: (params: { dataIndex: number }[]) => {
          const k = kcStats[params[0].dataIndex];
          return `${k.kcName}<br/>正确率：${Math.round(k.accuracy * 100)}%（${k.correct}/${k.evidence} 题）<br/>判断：${verdictLabel(
            k.verdict,
          )}`;
        },
      },
      xAxis: {
        type: 'value',
        max: 100,
        axisLabel: { formatter: '{value}%', color: '#7c8ba1', fontSize: 10 },
        splitLine: { lineStyle: { color: '#f0f6fc' } },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'category',
        data: names,
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { color: '#4a5a72', fontSize: 11, width: 132, overflow: 'break' },
      },
      series: [
        {
          type: 'bar',
          barWidth: 12,
          data: kcStats.map((k) => ({
            value: k.evidence ? Math.round(k.accuracy * 100) : 0,
            itemStyle: { color: VERDICT_COLOR[k.verdict], borderRadius: [0, 6, 6, 0] },
          })),
          label: {
            show: true,
            position: 'right',
            formatter: (p: { dataIndex: number }) =>
              kcStats[p.dataIndex].evidence ? `${Math.round(kcStats[p.dataIndex].accuracy * 100)}%` : '无证据',
            color: '#4a5a72',
            fontSize: 10,
          },
        },
      ],
    };
  }, [kcStats]);

  const confOption = useMemo(() => {
    const levels = [1, 2, 3, 4, 5];
    const data = levels.map((lv) => {
      const rs = Object.values(session.verification?.responses ?? {}).filter((r) => r.confidence === lv);
      const acc = rs.length ? Math.round((rs.filter((r) => r.correct).length / rs.length) * 100) : 0;
      return { count: rs.length, acc };
    });
    return {
      grid: { left: 4, right: 12, top: 24, bottom: 4, containLabel: true },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#fff',
        borderColor: '#e2ebf6',
        textStyle: { color: '#273447', fontSize: 12 },
        formatter: (params: { dataIndex: number }[]) => {
          const d = data[params[0].dataIndex];
          return `信心 ${params[0].dataIndex + 1} 分<br/>题目数：${d.count}<br/>正确率：${d.acc}%`;
        },
      },
      xAxis: {
        type: 'category',
        data: ['1 凭感觉', '2', '3', '4', '5 有把握'],
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#e2ebf6' } },
        axisLabel: { color: '#7c8ba1', fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        max: 100,
        axisLabel: { formatter: '{value}%', color: '#7c8ba1', fontSize: 10 },
        splitLine: { lineStyle: { color: '#f0f6fc' } },
      },
      series: [
        {
          type: 'bar',
          barWidth: 26,
          data: data.map((d) => ({
            value: d.acc,
            itemStyle: {
              color: d.count === 0 ? '#eef4fb' : d.acc >= 75 ? '#59a4ff' : d.acc >= 40 ? '#fbbf24' : '#fb7185',
              borderRadius: [6, 6, 0, 0],
            },
          })),
          label: {
            show: true,
            position: 'top',
            formatter: (p: { dataIndex: number }) => (data[p.dataIndex].count ? `${data[p.dataIndex].count} 题` : ''),
            color: '#7c8ba1',
            fontSize: 10,
          },
        },
      ],
    };
  }, [session.verification]);

  const blindSpots = kcStats.filter(
    (k) => k.verdict === 'weak' || (k.verdict === 'partial' && k.gap === 'over') || k.overconfidentWrong > 0,
  );
  const strengths = kcStats.filter((k) => k.verdict === 'mastered');

  const chatStudentTurns = (session.chat?.turns ?? []).filter((t) => t.role === 'student');
  const stageKeyTurns = useMemo(() => {
    const out: { stage: string; text: string }[] = [];
    const seen = new Set<string>();
    chatStudentTurns.forEach((t) => {
      if (seen.has(t.stage)) return;
      seen.add(t.stage);
      out.push({ stage: t.stage, text: t.text });
    });
    return out;
  }, [chatStudentTurns]);

  const started = new Date(session.createdAt);
  const finished = session.finishedAt ? new Date(session.finishedAt) : new Date();
  const durationMin = Math.max(1, Math.round((finished.getTime() - started.getTime()) / 60000));

  return (
    <div className="print-area mx-auto w-full max-w-4xl px-4 pb-20 sm:px-6">
      {/* 打印页眉 */}
      <div className="print-only mb-4 border-b border-line pb-2">
        <div className="text-lg font-semibold">高中化学学习反思报告 · {session.unitName}</div>
        <div className="mt-1 text-xs text-ink-500">
          会话编号 {session.id} · {started.toLocaleDateString('zh-CN')} · 共 {durationMin} 分钟
        </div>
      </div>

      <div className="pt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <SectionHeading
            eyebrow="第 5 步 · 学习报告"
            title="这一轮，你看到了什么"
            desc="报告只整理你自己产生的数据与文字：自评、作答、对话、反思。系统不替你下结论。"
          />
          <div className="no-print mb-5 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => window.print()}>
              <IconDoc className="h-4 w-4" />
              导出 PDF
            </Button>
            <Button size="sm" variant="secondary" onClick={() => exportSessionJson(session, questions)}>
              <IconDownload className="h-4 w-4" />
              JSON
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => exportSessionResponsesCsv(session, questions)}
            >
              <IconDownload className="h-4 w-4" />
              CSV
            </Button>
          </div>
        </div>
      </div>

      {/* 元信息 */}
      <Card className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3.5 text-xs text-ink-500">
        <span className="inline-flex items-center gap-1.5">
          <IconTarget className="h-3.5 w-3.5" />
          {session.unitName}
        </span>
        <span>匿名编号 <span className="font-mono text-ink-600">{session.id}</span></span>
        <span>
          {started.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
          {' — '}
          {finished.toLocaleString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
        </span>
        <span>用时约 {durationMin} 分钟</span>
        <span>
          {session.aiMode === 'demo' ? '演示模式' : '真实 AI'} · 引导等级 L{session.scaffold}
        </span>
      </Card>

      {/* 1. 自评 vs 实际 */}
      <Card className="mb-4 p-5 sm:p-6">
        <SectionTitle index="01" title="自我判断 vs 实际表现" />
        <div className="grid gap-5 sm:grid-cols-[240px_1fr] sm:items-center">
          <div className="space-y-3">
            <CompareRow label="你的自评" value={cal.selfScore} tone="brand" />
            <CompareRow label="实际正确率" value={cal.actualScore} tone="rose" />
            <div className="flex items-baseline gap-2 pt-1">
              <span className="text-xs text-ink-500">差值</span>
              <span
                className={cn(
                  'text-2xl font-semibold',
                  cal.direction === 'over'
                    ? 'text-rose-600'
                    : cal.direction === 'under'
                      ? 'text-amber-600'
                      : cal.direction === 'aligned'
                        ? 'text-emerald-600'
                        : 'text-ink-500',
                )}
              >
                {cal.direction === 'unknown' ? '—' : `${cal.delta > 0 ? '+' : ''}${cal.delta}`}
              </span>
              <Badge tone={cal.direction === 'over' ? 'warn' : cal.direction === 'under' ? 'info' : 'good'}>
                {calibrationLabel(cal.direction)}
              </Badge>
            </div>
          </div>
          <div>
            <div className="grid grid-cols-3 gap-2">
              <MiniBox label="高信心题正确率" value={`${cal.highConfAccuracy}%`} />
              <MiniBox label="答错题平均信心" value={`${cal.wrongAvgConfidence}/5`} />
              <MiniBox label="高信心却答错" value={`${cal.overconfidentWrong} 题`} tone="rose" />
            </div>
            <p className="mt-3 text-[12.5px] leading-relaxed text-ink-600">{calibrateHint(cal)}</p>
          </div>
        </div>
      </Card>

      {/* 2. 知识点可视化 */}
      <Card className="mb-4 p-5 sm:p-6">
        <SectionTitle index="02" title="知识点掌握情况" />
        <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
          <div>
            <EChart option={kcOption} height={Math.max(200, kcStats.length * 34 + 40)} ariaLabel="各知识点正确率条形图" />
            <div className="mt-1 flex flex-wrap gap-3 text-[10px] text-ink-500">
              {(['mastered', 'partial', 'weak', 'insufficient'] as const).map((v) => (
                <span key={v} className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full" style={{ background: VERDICT_COLOR[v] }} />
                  {verdictLabel(v)}
                </span>
              ))}
            </div>
          </div>
          <div className="border-line lg:border-l lg:pl-5">
            <div className="mb-1 text-[11px] font-medium text-ink-600">信心的“准头”</div>
            <p className="mb-2 text-[10.5px] leading-relaxed text-ink-500">
              信心高但柱子矮，说明你在这些题上有“以为自己会”的偏差。
            </p>
            <EChart option={confOption} height={180} ariaLabel="不同信心档位的正确率" />
          </div>
        </div>
        <div className="mt-4">
          <KcTable stats={kcStats} />
        </div>
      </Card>

      {/* 3. 自评原文 */}
      <Card className="mb-4 p-5 sm:p-6">
        <SectionTitle
          index="03"
          title="AI 介入前的原始判断"
          right={
            <Badge tone="muted">
              <IconLock className="h-3 w-3" />
              已锁定 · 只读
            </Badge>
          }
        />
        {session.selfAssessment ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <QuoteBlock label="认为已掌握" text={session.selfAssessment.answers.mastered} />
            <QuoteBlock label="认为不熟悉" text={session.selfAssessment.answers.unfamiliar} />
            <QuoteBlock label="最不确定" text={session.selfAssessment.answers.uncertain} />
            <div className="rounded-xl bg-mist px-4 py-3">
              <div className="text-[11px] text-ink-500">整体自评 / 自评信心</div>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="text-xl font-semibold text-brand-700">
                  {session.selfAssessment.answers.selfScore === null
                    ? '不确定'
                    : `${session.selfAssessment.answers.selfScore} 分`}
                </span>
                <span className="text-sm text-ink-600">{session.selfAssessment.answers.confidence} / 5</span>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-ink-500">没有自评记录。</p>
        )}
      </Card>

      {/* 4. 盲点与优势 */}
      <Card className="mb-4 p-5 sm:p-6">
        <SectionTitle index="04" title="主要知识盲点与已有优势" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-rose-600">
              <IconAlert className="h-3.5 w-3.5" />
              需要优先回看（{blindSpots.length}）
            </div>
            <div className="space-y-2">
              {blindSpots.length === 0 && (
                <p className="rounded-lg bg-mist px-3 py-2 text-xs text-ink-500">
                  本轮没有出现明显的盲点。可以看看“证据不足”的知识点，也许只是题量不够。
                </p>
              )}
              {blindSpots.map((k) => (
                <div key={k.kcId} className="rounded-lg border border-line px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] font-medium text-ink-800">{k.kcName}</span>
                    <Badge tone={verdictTone(k.verdict)}>{verdictLabel(k.verdict)}</Badge>
                    {k.gap === 'over' && <Badge tone="warn">高估</Badge>}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-ink-500">
                    {k.correct}/{k.evidence} 题正确
                    {k.overconfidentWrong > 0 && ` · ${k.overconfidentWrong} 道高信心答错`}
                    {k.evidence < 2 && ' · 题量不足，暂不下结论'}
                  </p>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-emerald-600">
              <IconCheck className="h-3.5 w-3.5" />
              本轮证据支持的优势（{strengths.length}）
            </div>
            <div className="space-y-2">
              {strengths.length === 0 && (
                <p className="rounded-lg bg-mist px-3 py-2 text-xs text-ink-500">
                  暂时没有达到“已掌握”标准的知识点。注意：这只说明证据不足或还需要再练，不代表你学不会。
                </p>
              )}
              {strengths.map((k) => (
                <div key={k.kcId} className="rounded-lg border border-emerald-100 bg-emerald-50/40 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] font-medium text-ink-800">{k.kcName}</span>
                    <Badge tone="good">{k.correct}/{k.evidence} 题正确</Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* 5. 对话关键反思 */}
      <Card className="mb-4 p-5 sm:p-6">
        <SectionTitle index="05" title="AI 对话中的关键反思" />
        {session.chat && session.chat.turns.length > 0 ? (
          <>
            <div className="space-y-2">
              {stageKeyTurns.map((t) => (
                <div key={t.stage + t.text} className="flex gap-3 rounded-lg bg-mist/70 px-3 py-2.5">
                  <span className="mt-0.5 shrink-0 text-[10px] font-medium text-brand-600">
                    {stageLabel(t.stage)}
                  </span>
                  <p className="text-[12.5px] leading-relaxed text-ink-700">「{clip(t.text, 90)}」</p>
                </div>
              ))}
            </div>
            <details className="mt-4">
              <summary className="cursor-pointer text-[11px] font-medium text-brand-600 hover:underline">
                展开完整对话（{session.chat.turns.filter((t) => t.role !== 'system').length} 条）
              </summary>
              <div className="mt-3 space-y-2.5 border-t border-line pt-3">
                {session.chat.turns.map((t) => {
                  if (t.role === 'system')
                    return (
                      <p key={t.id} className="text-center text-[10px] text-ink-500">
                        — {t.text} —
                      </p>
                    );
                  return (
                    <div key={t.id} className={t.role === 'ai' ? '' : 'pl-6'}>
                      <span className="mr-1.5 text-[10px] font-medium text-ink-500">
                        {t.role === 'ai' ? 'AI' : '学生'}
                      </span>
                      <span className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink-700">{t.text}</span>
                    </div>
                  );
                })}
              </div>
            </details>
          </>
        ) : (
          <p className="text-sm text-ink-500">本轮没有进行 AI 对话。</p>
        )}
      </Card>

      {/* 6. 独立反思 */}
      <Card className="mb-4 p-5 sm:p-6">
        <SectionTitle
          index="06"
          title="你独立写下的反思"
          right={reflectionAnalysis ? <Badge tone="info">具体度 {reflectionAnalysis.specificity}</Badge> : undefined}
        />
        {session.reflection ? (
          <div className="space-y-3">
            {(
              [
                ['mastered', '本次真正掌握了什么'],
                ['notMastered', '还有什么没有掌握'],
                ['cause', '出现问题的主要原因'],
                ['habitGap', '原来学习方式的不足'],
                ['nextPlan', '下一次准备如何调整'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="grid gap-1 sm:grid-cols-[132px_1fr] sm:gap-3">
                <div className="text-[11px] font-medium text-ink-500 sm:pt-0.5">{label}</div>
                <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink-700">
                  {session.reflection![key] || '（未填写）'}
                </p>
              </div>
            ))}
            {session.reflection.aiFeedback && (
              <div className="mt-2 rounded-xl border border-brand-100 bg-brand-50/40 px-4 py-3">
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-brand-700">
                  <IconSpark className="h-3.5 w-3.5" />
                  系统反馈（只指出位置，未改写原文）
                </div>
                <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-ink-600">
                  {session.reflection.aiFeedback.text}
                </p>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-ink-500">尚未提交独立反思。</p>
        )}
      </Card>

      {/* 7. 迁移测试 */}
      <Card className="mb-4 p-5 sm:p-6">
        <SectionTitle index="07" title="无 AI 迁移测试" />
        {session.transfer && transfer ? (
          <div className="grid gap-4 sm:grid-cols-[1fr_260px]">
            <div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <MiniBox label="正确率" value={`${transfer.accuracy}%`} />
                <MiniBox label="自判均值" value={`${transfer.avgSelfJudgement}`} />
                <MiniBox label="自判偏差" value={`${transfer.calibrationDelta > 0 ? '+' : ''}${transfer.calibrationDelta}`} />
                <MiniBox label="错误归因" value={`${Math.round(transfer.errorAnalysisRate * 100)}%`} />
              </div>
              <p className="mt-3 text-[12px] leading-relaxed text-ink-600">
                这一部分没有 AI 提示。你的“独立性提示值”是 {transfer.independenceHint} / 100，
                由正确率、错误归因的完整度、改进策略的具体程度、自判偏差合成，仅用于初步观察。
              </p>
              {session.transfer.nextPlan && (
                <p className="mt-2 rounded-lg bg-mist px-3 py-2 text-[12px] leading-relaxed text-ink-700">
                  <span className="text-ink-500">你的改进策略：</span>
                  {session.transfer.nextPlan}
                </p>
              )}
              <div className="no-print mt-3">
                <Button size="sm" variant="ghost" onClick={() => navigate('#/transfer')}>
                  查看 / 重做迁移测试
                  <IconArrow className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-mist/60 p-3">
              <div className="text-[10px] text-ink-500">迁移独立性提示</div>
              <div className="mt-1 text-3xl font-semibold text-brand-700">{transfer.independenceHint}</div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white">
                <div className="h-full rounded-full bg-brand-500" style={{ width: `${transfer.independenceHint}%` }} />
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-ink-500">
                不是测评分数，也不能用来比较同学之间谁更会反思。
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-mist px-4 py-3">
            <p className="text-[12.5px] leading-relaxed text-ink-600">
              还没有做。这一关没有 AI 提示，用来看看你能不能把刚形成的反思方式用到新题上。
            </p>
            <Button size="sm" variant="primary" onClick={() => navigate('#/transfer')}>
              进入迁移测试
            </Button>
          </div>
        )}
      </Card>

      {/* 8. 下一步 */}
      <Card className="mb-4 border-brand-200 bg-brand-50/30 p-5 sm:p-6">
        <SectionTitle index="08" title="下一步改进计划" />
        <div className="space-y-2 text-[13px] leading-relaxed text-ink-700">
          {session.reflection?.nextPlan ? (
            <p className="whitespace-pre-wrap">{session.reflection.nextPlan}</p>
          ) : (
            <p className="text-ink-500">独立反思中还没有写“下一次准备如何调整”。</p>
          )}
          {(() => {
            const strategyTurns = chatStudentTurns.filter((t) => t.stage === 'strategy');
            if (!strategyTurns.length) return null;
            return (
              <div className="mt-2 rounded-lg bg-white/70 px-3 py-2 text-[12px]">
                <span className="text-ink-500">你在对话中提到的做法：</span>
                {strategyTurns.map((t) => `「${clip(t.text, 60)}」`).join('；')}
              </div>
            );
          })()}
        </div>
      </Card>

      {/* 操作区 */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => window.print()}>
            <IconDoc className="h-4 w-4" />
            导出 PDF
          </Button>
          <Button size="sm" variant="secondary" onClick={() => exportSessionJson(session, questions)}>
            <IconDownload className="h-4 w-4" />
            导出本次 JSON
          </Button>
          <Button size="sm" variant="secondary" onClick={() => exportSessionsCsv([session], questions)}>
            <IconDownload className="h-4 w-4" />
            导出本次汇总 CSV
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={() => navigate('#/settings')}>
            数据与设置
          </Button>
          <Button size="sm" variant="primary" onClick={() => navigate('#/')}>
            <IconChart className="h-4 w-4" />
            回到首页
          </Button>
        </div>
      </div>

      <p className="mt-3 text-center text-[10.5px] leading-relaxed text-ink-500">
        导出 PDF 时，浏览器打印窗口请选择“另存为 PDF”，并保留背景图形以显示图表颜色。
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function SectionTitle({ index, title, right }: { index: string; title: string; right?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-900">
        <span className="text-[11px] font-normal tracking-wider text-brand-500">{index}</span>
        {title}
      </h3>
      {right}
    </div>
  );
}

function CompareRow({ label, value, tone }: { label: string; value: number | null; tone: 'brand' | 'rose' }) {
  const v = value ?? 0;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-[11px] text-ink-500">
        <span>{label}</span>
        <span className={cn('font-semibold', tone === 'brand' ? 'text-brand-700' : 'text-rose-600')}>
          {value === null ? '未打分' : `${value}`}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-brand-50">
        <div
          className={cn('h-full rounded-full', tone === 'brand' ? 'bg-brand-500' : 'bg-rose-400')}
          style={{ width: `${v}%` }}
        />
      </div>
    </div>
  );
}

function MiniBox({ label, value, tone }: { label: string; value: string; tone?: 'rose' }) {
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2">
      <div className="text-[10px] text-ink-500">{label}</div>
      <div className={cn('mt-0.5 text-base font-semibold', tone === 'rose' ? 'text-rose-600' : 'text-ink-900')}>
        {value}
      </div>
    </div>
  );
}

function QuoteBlock({ label, text }: { label: string; text: string }) {
  return (
    <div className="rounded-xl bg-mist px-4 py-3">
      <div className="text-[11px] text-ink-500">{label}</div>
      <p className="mt-1 whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink-700">{text || '（未填写）'}</p>
    </div>
  );
}

function stageLabel(stage: string): string {
  const map: Record<string, string> = {
    gap: '认识差异',
    locate: '定位问题',
    attribute: '错误归因',
    deep: '深度反思',
    strategy: '策略调整',
    done: '收束',
  };
  return map[stage] || stage;
}

function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

export type { Session };