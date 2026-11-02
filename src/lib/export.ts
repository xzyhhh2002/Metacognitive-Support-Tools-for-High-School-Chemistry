import type { Question, Session, TransferTest } from '../types';
import { analyzeTransfer, computeCalibration, computeKcStats, verdictLabel } from './scoring';
import { getUnit } from '../data';

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value).replace(/\r?\n/g, ' ').replace(/"/g, '""');
  return `"${s}"`;
}

function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}

function download(filename: string, content: string, mime: string): void {
  // Excel 打开 UTF-8 CSV 需要 BOM，否则中文乱码
  const payload = mime.startsWith('text/csv') ? `\uFEFF${content}` : content;
  const blob = new Blob([payload], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/** 会话汇总 CSV：一行一个会话，适合研究分析 */
export function exportSessionsCsv(sessions: Session[], questions: Question[]): void {
  const header = [
    '会话编号',
    '创建时间',
    '结束时间',
    '单元',
    'AI模式',
    '脚手架等级',
    '已完成步骤',
    '自评分数',
    '自评信心',
    '自评掌握(结构化)',
    '自评薄弱(结构化)',
    '自评已掌握(文本)',
    '自评不熟悉(文本)',
    '自评最不确定(文本)',
    '自评是否选择不确定',
    '实际正确率',
    '自评分-实际分',
    '校准方向',
    '高信心题正确率',
    '答错题平均信心',
    '高信心答错题数',
    '知识点诊断',
    '对话轮数',
    '对话干预等级',
    '提示请求次数',
    'AI对话全文',
    '反思-真正掌握',
    '反思-尚未掌握',
    '反思-主要原因',
    '反思-学习方式不足',
    '反思-调整计划',
    'AI反馈',
    '迁移测试正确率',
    '迁移测试自判均值',
    '迁移测试自判偏差',
    '迁移测试错误归因率',
    '迁移测试策略文本',
    '迁移独立性提示分',
  ];
  const rows: (string | number | null)[][] = [header];
  sessions.forEach((s) => {
    const unit = getUnit(s.unitId);
    const unitQuestions = questions.filter((q) => q.unitId === s.unitId);
    const cal = computeCalibration(unitQuestions, s.verification, s.selfAssessment);
    const kcStats = unit ? computeKcStats(unit, questions, s.verification, s.selfAssessment) : [];
    const kcText = kcStats
      .filter((k) => k.evidence > 0)
      .map((k) => `${k.kcName}:${verdictLabel(k.verdict)}(${k.correct}/${k.evidence})`)
      .join('；');
    const ta = analyzeTransfer(s.transfer);
    const a = s.selfAssessment?.answers;
    rows.push([
      s.id,
      s.createdAt,
      s.finishedAt || '',
      s.unitName,
      s.aiMode === 'demo' ? '演示模式' : '真实AI',
      `L${s.scaffold}`,
      s.completedSteps.join('/'),
      a?.selfScore ?? '不确定',
      a?.confidence ?? '',
      (a?.claimedMasteredKcs || []).join('|'),
      (a?.claimedWeakKcs || []).join('|'),
      a?.mastered || '',
      a?.unfamiliar || '',
      a?.uncertain || '',
      a?.unknownFlags ? Object.values(a.unknownFlags).some(Boolean) ? '是' : '否' : '',
      `${cal.actualScore}`,
      cal.delta,
      cal.direction,
      cal.highConfAccuracy,
      cal.wrongAvgConfidence,
      cal.overconfidentWrong,
      kcText,
      s.chat?.turns.length ?? 0,
      s.chat ? `L${s.chat.scaffold}` : '',
      s.chat?.hintRequests ?? '',
      s.chat?.turns.map((t) => `${t.role === 'ai' ? 'AI' : '学生'}:${t.text}`).join(' ⏎ ') || '',
      s.reflection?.mastered || '',
      s.reflection?.notMastered || '',
      s.reflection?.cause || '',
      s.reflection?.habitGap || '',
      s.reflection?.nextPlan || '',
      s.reflection?.aiFeedback?.text || '',
      ta ? ta.accuracy : '',
      ta ? ta.avgSelfJudgement : '',
      ta ? ta.calibrationDelta : '',
      ta ? Math.round(ta.errorAnalysisRate * 100) : '',
      s.transfer?.nextPlan || '',
      ta ? ta.independenceHint : '',
    ]);
  });
  download(`chem-meta-会话汇总-${stamp()}.csv`, toCsv(rows), 'text/csv');
}

/** 答题明细 CSV：一行一题，适合做项目分析 */
export function exportResponsesCsv(sessions: Session[], questions: Question[]): void {
  const header = [
    '会话编号',
    '单元',
    '阶段',
    '题号',
    '题型',
    '知识点',
    '题目',
    '学生作答',
    '正确答案',
    '是否正确',
    '作答信心',
    '用时(秒)',
    '作答时间',
  ];
  const rows: (string | number | null)[][] = [header];
  const qmap = new Map(questions.map((q) => [q.id, q]));
  sessions.forEach((s) => {
    const push = (
      stage: string,
      responses: Record<string, { questionId: string; answer: string | string[]; correct: boolean; confidence?: number; elapsedMs: number; answeredAt: string }>,
    ) => {
      Object.values(responses).forEach((r) => {
        const q = qmap.get(r.questionId);
        if (!q) return;
        rows.push([
          s.id,
          s.unitName,
          stage,
          q.id,
          q.type,
          q.kcId,
          q.stem,
          Array.isArray(r.answer) ? r.answer.join('') : r.answer,
          q.answer,
          r.correct ? '正确' : '错误',
          r.confidence ?? '',
          Math.round(r.elapsedMs / 1000),
          r.answeredAt,
        ]);
      });
    };
    if (s.verification) push('知识验证', s.verification.responses);
    if (s.transfer) {
      push(
        '无AI迁移测试',
        s.transfer.responses as unknown as Record<string, { questionId: string; answer: string | string[]; correct: boolean; elapsedMs: number; answeredAt: string }>,
      );
    }
  });
  download(`chem-meta-答题明细-${stamp()}.csv`, toCsv(rows), 'text/csv');
}

/** 完整 JSON：保留所有原始文本与对话，适合质性研究 */
export function exportAllJson(sessions: Session[], questions: Question[]): void {
  const payload = {
    schema: 'chem-meta-reflect/v1',
    exportedAt: new Date().toISOString(),
    note: '本文件由浏览器本地生成，不含姓名、学号等身份信息。session.id 为匿名会话编号。',
    units: Array.from(new Set(sessions.map((s) => s.unitId))),
    sessions: sessions.map((s) => {
      const unit = getUnit(s.unitId);
      const unitQuestions = questions.filter((q) => q.unitId === s.unitId);
      return {
        ...s,
        derived: {
          calibration: computeCalibration(unitQuestions, s.verification, s.selfAssessment),
          kcStats: unit ? computeKcStats(unit, questions, s.verification, s.selfAssessment) : [],
          transfer: analyzeTransfer(s.transfer),
        },
      };
    }),
  };
  download(
    `chem-meta-完整数据-${stamp()}.json`,
    JSON.stringify(payload, null, 2),
    'application/json',
  );
}

/** 单次学习记录 JSON */
export function exportSessionJson(session: Session, questions: Question[]): void {
  const unit = getUnit(session.unitId);
  const unitQuestions = questions.filter((q) => q.unitId === session.unitId);
  const payload = {
    schema: 'chem-meta-reflect/v1',
    exportedAt: new Date().toISOString(),
    session: {
      ...session,
      derived: {
        calibration: computeCalibration(unitQuestions, session.verification, session.selfAssessment),
        kcStats: unit ? computeKcStats(unit, questions, session.verification, session.selfAssessment) : [],
        transfer: analyzeTransfer(session.transfer),
      },
    },
  };
  download(`chem-meta-${session.id}.json`, JSON.stringify(payload, null, 2), 'application/json');
}

/** 导出单次会话的答题明细 */
export function exportSessionResponsesCsv(session: Session, questions: Question[]): void {
  exportResponsesCsv([session], questions);
}

export type { TransferTest };