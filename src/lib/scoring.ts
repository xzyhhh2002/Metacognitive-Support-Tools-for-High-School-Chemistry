import type {
  CalibrationSummary,
  KcStat,
  MasteryVerdict,
  Question,
  SelfAssessment,
  Session,
  TransferTest,
  Unit,
  VerificationResult,
} from '../types';

/* ------------------------------------------------------------------ */
/* 文本归一化与简答题要点匹配                                            */
/* ------------------------------------------------------------------ */

const CHAR_MAP: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁺': '+', '⁻': '-', '－': '-', '＋': '+',
};

/** 把 H₂SO₄、c(H₂O)、10⁻³ 之类统一成可比较的纯文本 */
export function normalizeText(input: string): string {
  let out = (input || '').normalize('NFKC');
  out = out.replace(/[₀-₉⁰-⁹⁺⁻－＋]/g, (ch) => CHAR_MAP[ch] ?? ch);
  out = out.replace(/[\s\u3000]+/g, '');
  out = out.replace(/[（）]/g, (m) => (m === '（' ? '(' : ')'));
  return out.toLowerCase();
}

export function splitAlternatives(keyword: string): string[] {
  return keyword
    .split('|')
    .map((s) => normalizeText(s))
    .filter(Boolean);
}

export interface KeywordMatch {
  hit: number;
  total: number;
  ratio: number;
  matched: string[];
}

export function matchKeywords(text: string, keywords?: string[]): KeywordMatch {
  if (!keywords || keywords.length === 0) {
    return { hit: 0, total: 0, ratio: 0, matched: [] };
  }
  const norm = normalizeText(text);
  const matched: string[] = [];
  keywords.forEach((kw) => {
    const alts = splitAlternatives(kw);
    if (alts.some((alt) => norm.includes(alt))) {
      matched.push(kw.split('|')[0]);
    }
  });
  return {
    hit: matched.length,
    total: keywords.length,
    ratio: matched.length / keywords.length,
    matched,
  };
}

/* ------------------------------------------------------------------ */
/* 判分                                                                */
/* ------------------------------------------------------------------ */

export interface GradeResult {
  correct: boolean;
  keywordHit?: number;
  matchedKeywords?: string[];
}

export function sortAnswer(letters: string[]): string {
  return letters
    .map((l) => l.toUpperCase())
    .sort()
    .join('');
}

export function isAnswered(question: Question, answer: string | string[] | undefined): boolean {
  if (answer === undefined || answer === null) return false;
  if (Array.isArray(answer)) return answer.length > 0;
  return answer.trim().length > 0;
}

export function gradeQuestion(question: Question, answer: string | string[]): GradeResult {
  if (question.type === 'single' || question.type === 'truefalse') {
    const given = Array.isArray(answer) ? answer.join('') : answer;
    return { correct: given.trim() === question.answer.trim() };
  }
  if (question.type === 'multiple') {
    const given = Array.isArray(answer) ? sortAnswer(answer) : sortAnswer(String(answer).split(''));
    return { correct: given === sortAnswer(question.answer.split('')) };
  }
  const text = Array.isArray(answer) ? answer.join(' ') : answer;
  const m = matchKeywords(text, question.keywords);
  // 简答题：命中半数以上要点的视为“初判正确”，并允许学生自己复核修正
  return {
    correct: m.total > 0 && m.ratio >= 0.5,
    keywordHit: m.ratio,
    matchedKeywords: m.matched,
  };
}

/* ------------------------------------------------------------------ */
/* 知识点掌握度                                                        */
/* ------------------------------------------------------------------ */

export function verdictLabel(v: MasteryVerdict): string {
  switch (v) {
    case 'mastered':
      return '已掌握';
    case 'partial':
      return '部分掌握';
    case 'weak':
      return '待加强';
    default:
      return '证据不足';
  }
}

export function verdictTone(v: MasteryVerdict): 'good' | 'warn' | 'bad' | 'muted' {
  switch (v) {
    case 'mastered':
      return 'good';
    case 'partial':
      return 'warn';
    case 'weak':
      return 'bad';
    default:
      return 'muted';
  }
}

function selfClaimFor(kcId: string, self?: SelfAssessment): KcStat['selfClaim'] {
  if (!self) return 'none';
  const a = self.answers;
  if (a.claimedMasteredKcs.includes(kcId)) return 'mastered';
  if (a.claimedWeakKcs.includes(kcId)) return 'weak';
  const kcText = normalizeText(`${a.uncertain} ${a.unfamiliar}`);
  if (kcText && kcText.length > 2) {
    // 粗略判断学生是否在自由文本里提到这个知识点
    const names = ['平衡常数', '转化率', '催化剂', '压强', '温度', '惰性气体', '动态平衡', '浓度商', '三段式', '速率'];
    const hit = names.some((n) => kcText.includes(normalizeText(n)));
    if (hit) return 'unsure';
  }
  return 'none';
}

/**
 * 计算每个知识点的掌握证据。
 * 规则：少于 2 道有效题目时不下“没掌握”的结论，一律标为“证据不足”。
 */
export function computeKcStats(
  unit: Unit,
  questions: Question[],
  verification?: VerificationResult,
  self?: SelfAssessment,
): KcStat[] {
  const unitQuestions = questions.filter((q) => q.unitId === unit.id);
  return unit.kcs.map((kc) => {
    const items = unitQuestions.filter((q) => q.kcId === kc.id);
    const answered = items
      .map((q) => verification?.responses[q.id])
      .filter((r): r is NonNullable<typeof r> => !!r);
    const correct = answered.filter((r) => r.correct).length;
    const accuracy = answered.length ? correct / answered.length : 0;
    const avgConfidence = answered.length
      ? answered.reduce((s, r) => s + r.confidence, 0) / answered.length
      : 0;
    const overconfidentWrong = answered.filter((r) => r.confidence >= 4 && !r.correct).length;

    let verdict: MasteryVerdict = 'insufficient';
    if (answered.length >= 2) {
      if (accuracy >= 0.75) verdict = 'mastered';
      else if (accuracy >= 0.5) verdict = 'partial';
      else verdict = 'weak';
    }

    const selfClaim = selfClaimFor(kc.id, self);
    let gap: KcStat['gap'] = 'unknown';
    if (verdict !== 'insufficient') {
      if (selfClaim === 'mastered' && (verdict === 'weak' || verdict === 'partial')) gap = 'over';
      else if (selfClaim === 'weak' && verdict === 'mastered') gap = 'under';
      else if (selfClaim === 'none' || selfClaim === 'unsure') gap = 'unknown';
      else gap = 'aligned';
    }

    return {
      kcId: kc.id,
      kcName: kc.name,
      evidence: answered.length,
      correct,
      accuracy,
      avgConfidence,
      selfClaim,
      verdict,
      gap,
      overconfidentWrong,
    };
  });
}

/* ------------------------------------------------------------------ */
/* 自我判断 vs 实际表现                                                 */
/* ------------------------------------------------------------------ */

export function computeCalibration(
  questions: Question[],
  verification?: VerificationResult,
  self?: SelfAssessment,
): CalibrationSummary {
  const unitIds = new Set(questions.map((q) => q.id));
  const responses = verification
    ? Object.values(verification.responses).filter((r) => unitIds.has(r.questionId))
    : [];
  const total = responses.length;
  const correct = responses.filter((r) => r.correct).length;
  const actualScore = total ? Math.round((correct / total) * 100) : 0;
  const selfScore = self?.answers.selfScore ?? null;
  const delta = selfScore === null || total === 0 ? 0 : selfScore - actualScore;
  let direction: CalibrationSummary['direction'] = 'unknown';
  if (selfScore !== null && total > 0) {
    if (delta > 10) direction = 'over';
    else if (delta < -10) direction = 'under';
    else direction = 'aligned';
  }
  const high = responses.filter((r) => r.confidence >= 4);
  const low = responses.filter((r) => r.confidence <= 2);
  const wrong = responses.filter((r) => !r.correct);
  return {
    selfScore,
    actualScore,
    delta,
    direction,
    highConfAccuracy: high.length ? Math.round((high.filter((r) => r.correct).length / high.length) * 100) : 0,
    lowConfAccuracy: low.length ? Math.round((low.filter((r) => r.correct).length / low.length) * 100) : 0,
    wrongAvgConfidence: wrong.length
      ? Math.round((wrong.reduce((s, r) => s + r.confidence, 0) / wrong.length) * 10) / 10
      : 0,
    overconfidentWrong: responses.filter((r) => r.confidence >= 4 && !r.correct).length,
    selfConfidence: self?.answers.confidence ?? 0,
  };
}

/** 把校准结果翻译成学生能听懂、但不做评判的一句话 */
export function calibrateHint(cal: CalibrationSummary): string {
  if (cal.direction === 'unknown') {
    return '这次没有可比较的自评分（你当时选的是“不确定”）。这本身也是一条信息：你现在还不太愿意给自己的掌握程度下判断。后面的对话可以从这里开始。';
  }
  const base =
    cal.direction === 'over'
      ? `你给自己打了 ${cal.selfScore} 分，实际正确率 ${cal.actualScore}%，高出 ${cal.delta} 分。`
      : cal.direction === 'under'
        ? `你给自己打了 ${cal.selfScore} 分，实际正确率 ${cal.actualScore}%，低了 ${Math.abs(cal.delta)} 分。`
        : `你给自己打了 ${cal.selfScore} 分，实际正确率 ${cal.actualScore}%，两者相当接近。`;
  const confPart =
    cal.overconfidentWrong > 0
      ? `其中 ${cal.overconfidentWrong} 道题你给了 4 分以上的信心，但答错了——这类“有把握却出错”的地方，通常最值得回看。`
      : '没有出现“高信心但答错”的题目。';
  return `${base}${confPart}差值本身不代表水平高低，它说明的是：你对自己掌握程度的判断，和实际表现之间还有多少距离。`;
}

export function calibrationLabel(direction: CalibrationSummary['direction']): string {
  switch (direction) {
    case 'over':
      return '高估了自己';
    case 'under':
      return '低估了自己';
    case 'aligned':
      return '判断较准确';
    default:
      return '无法比较';
  }
}

/* ------------------------------------------------------------------ */
/* 对话重点：哪些知识点值得拿来谈                                        */
/* ------------------------------------------------------------------ */

export interface FocusPoint {
  kcId: string;
  kcName: string;
  /** 对话切入点的类型，决定开场问题怎么问 */
  reason: 'overconfident' | 'claimed-but-failed' | 'weak' | 'misjudged-weak' | 'uncertain';
  wrongQuestions: Question[];
  accuracy: number;
  evidence: number;
  avgConfidence: number;
}

export function pickFocusPoints(
  unit: Unit,
  questions: Question[],
  kcStats: KcStat[],
  verification?: VerificationResult,
  limit = 2,
): FocusPoint[] {
  const unitQuestions = questions.filter((q) => q.unitId === unit.id);
  const wrongIds = new Set(
    verification
      ? Object.values(verification.responses)
          .filter((r) => !r.correct)
          .map((r) => r.questionId)
      : [],
  );

  const points: FocusPoint[] = [];
  kcStats.forEach((stat) => {
    const wrongQuestions = unitQuestions.filter((q) => q.kcId === stat.kcId && wrongIds.has(q.id));
    let reason: FocusPoint['reason'] | null = null;
    if (stat.selfClaim === 'mastered' && stat.overconfidentWrong > 0) reason = 'overconfident';
    else if (stat.selfClaim === 'mastered' && (stat.verdict === 'weak' || stat.verdict === 'partial'))
      reason = 'claimed-but-failed';
    else if (stat.verdict === 'weak') reason = 'weak';
    else if (stat.selfClaim === 'weak' && stat.verdict === 'mastered') reason = 'misjudged-weak';
    else if (stat.selfClaim === 'unsure' && stat.evidence > 0) reason = 'uncertain';
    if (!reason) return;
    points.push({
      kcId: stat.kcId,
      kcName: stat.kcName,
      reason,
      wrongQuestions,
      accuracy: stat.accuracy,
      evidence: stat.evidence,
      avgConfidence: stat.avgConfidence,
    });
  });

  const priority: Record<FocusPoint['reason'], number> = {
    overconfident: 0,
    'claimed-but-failed': 1,
    weak: 2,
    uncertain: 3,
    'misjudged-weak': 4,
  };
  return points.sort((a, b) => priority[a.reason] - priority[b.reason]).slice(0, limit);
}

/* ------------------------------------------------------------------ */
/* 无 AI 迁移测试的初步观察指标                                          */
/* ------------------------------------------------------------------ */

export interface TransferAnalysis {
  total: number;
  correct: number;
  accuracy: number;
  /** 学生自判掌握度均值 */
  avgSelfJudgement: number;
  /** 自判 - 实际，正数为高估 */
  calibrationDelta: number;
  /** 答错题中写了错误归因的比例 */
  errorAnalysisRate: number;
  /** 应对策略文本的长度与要点命中，作为“策略具体度”的粗略指标 */
  strategyLength: number;
  strategySpecific: boolean;
  /** 三道主观指标合成的 0—100 独立性提示分，仅用于初步观察 */
  independenceHint: number;
}

export function analyzeTransfer(test?: TransferTest): TransferAnalysis | null {
  if (!test) return null;
  const responses = Object.values(test.responses);
  if (responses.length === 0) return null;
  const total = responses.length;
  const correct = responses.filter((r) => r.correct).length;
  const accuracy = Math.round((correct / total) * 100);
  const avgSelfJudgement = Math.round(
    responses.reduce((s, r) => s + r.selfJudgement, 0) / total,
  );
  const wrong = responses.filter((r) => !r.correct);
  const withAnalysis = wrong.filter((r) => (r.errorAnalysis || '').trim().length >= 8).length;
  const plan = (test.nextPlan || '').trim();
  const strategySpecific = plan.length >= 25 && /(复习|重做|整理|对比|练习|总结|标注|问|写|画|计算|检查|条件|公式|概念)/.test(plan);
  const errorAnalysisRate = wrong.length ? withAnalysis / wrong.length : 1;
  const independenceHint = Math.round(
    accuracy * 0.4 +
      errorAnalysisRate * 100 * 0.25 +
      (strategySpecific ? 100 : plan.length >= 10 ? 60 : 20) * 0.2 +
      Math.max(0, 100 - Math.abs(avgSelfJudgement - accuracy)) * 0.15,
  );
  return {
    total,
    correct,
    accuracy,
    avgSelfJudgement,
    calibrationDelta: avgSelfJudgement - accuracy,
    errorAnalysisRate,
    strategyLength: plan.length,
    strategySpecific,
    independenceHint,
  };
}

/* ------------------------------------------------------------------ */
/* 会话级汇总                                                          */
/* ------------------------------------------------------------------ */

export function sessionHasData(s: Session): boolean {
  return !!(s.selfAssessment || s.verification || s.chat || s.reflection || s.transfer);
}