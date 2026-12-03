import type { CohortRecord, ReviewCause } from '../types';
import { explainsCondition, explainsConcentration, missedCondition } from '../ai/review';

/**
 * 「模拟班级」示例数据。
 *
 * 用途：课堂展示教师摘要长什么样。
 * 来源：**人工构造的匿名示例**，不是真实采集；
 * 统计口径与学生端完全一致——用同一套规则从原始文字实时算出，
 * 所以页面上的每个数字都能被复算。
 *
 * 按试卷题号分组：第 3 题（恒容充氩气）为主案例，第 4/5 题给出对照。
 */

export const COHORT_LABEL = '模拟班级 · 示例数据';

/** 模拟班级总人数（用于“参与复盘”的分母） */
export const COHORT_CLASS_SIZE = 30;

interface Row {
  id: string;
  recallBasis: string;
  variantChoice: string;
  variantBasis: string;
  /** 学生自报的卡点（模拟数据里直接给出） */
  selfCause: ReviewCause;
  quote?: string;
}

function make(rows: Row[]): CohortRecord[] {
  return rows.map((r) => ({ ...r }) as CohortRecord);
}

/** 第 3 题：恒温恒容充入氩气（重点验收案例） */
const Q3: Row[] = [
  { id: 'SIM-01', recallBasis: '恒容下充氩气各组分浓度不变，平衡不移动；但我当时漏读了“恒容”。', variantChoice: 'B', variantBasis: '恒压时体积会变大，各组分浓度变小，向逆反应方向移动。', selfCause: 'condition', quote: '我当时漏读了“恒容”，直接按压强变大处理了。' },
  { id: 'SIM-02', recallBasis: '我知道恒容浓度不变，可我当时没注意题目写的是恒容还是恒压。', variantChoice: 'B', variantBasis: '恒压充氩气相当于减压，体积变大、浓度变小，逆向移动。', selfCause: 'condition', quote: '恒容和恒压我一直分不太清。' },
  { id: 'SIM-03', recallBasis: '概念清楚：浓度不变所以不移动。当时没看清“恒容密闭”四个字。', variantChoice: 'B', variantBasis: '恒压容器体积增大，浓度减小，平衡逆向移动。', selfCause: 'condition' },
  { id: 'SIM-04', recallBasis: '我记得浓度不变就不移动，但漏读了恒容这个条件。', variantChoice: 'B', variantBasis: '恒压时体积变大，浓度都变小，向逆反应方向移动。', selfCause: 'condition', quote: '题读太快，条件那行基本跳过去了。' },
  { id: 'SIM-05', recallBasis: '老师讲的时候我懂，自己做时忽略了“恒容”，按压强增大处理了。', variantChoice: 'B', variantBasis: '恒压条件下体积增大，各组分浓度减小，逆向移动。', selfCause: 'condition' },
  { id: 'SIM-06', recallBasis: '应该是浓度不变，不过我漏读了题干里的容器条件。', variantChoice: 'B', variantBasis: '恒压时体积变大，浓度减小，逆反应方向。', selfCause: 'condition' },
  { id: 'SIM-07', recallBasis: '恒容下各组分浓度不变，这一点我明白，但当时看题太快，没注意恒容。', variantChoice: 'A', variantBasis: '压强增大，平衡右移。', selfCause: 'condition' },
  { id: 'SIM-08', recallBasis: '浓度不变平衡不移动，我漏读了恒容，套了压强的结论。', variantChoice: 'A', variantBasis: '压强变大，正向移动。', selfCause: 'condition' },
  { id: 'SIM-09', recallBasis: '我清楚恒容时浓度不变，可是那天没仔细看，漏读了条件。', variantChoice: 'B', variantBasis: '恒压时体积增大，浓度变小，逆向移动。', selfCause: 'condition' },
  { id: 'SIM-10', recallBasis: '压强增大，所以平衡右移。', variantChoice: 'A', variantBasis: '压强增大，平衡右移。', selfCause: 'concept', quote: '压强增大，所以平衡右移。' },
  { id: 'SIM-11', recallBasis: '充入气体压强变大，平衡向气体分子数少的方向移动。', variantChoice: 'A', variantBasis: '压强变大，向气体分子数少的方向移动。', selfCause: 'concept' },
  { id: 'SIM-12', recallBasis: '总压增大，平衡右移。', variantChoice: 'A', variantBasis: '总压增大，右移。', selfCause: 'concept' },
  { id: 'SIM-13', recallBasis: '选了 C，因为我觉得压强变大应该右移。', variantChoice: 'C', variantBasis: '浓度增大了，但我以为浓度变大平衡也该不变。', selfCause: 'reasoning' },
  { id: 'SIM-14', recallBasis: '压强增大，平衡移动。', variantChoice: 'A', variantBasis: '压强增大，平衡移动。', selfCause: 'concept' },
  { id: 'SIM-15', recallBasis: '氩气不反应，但压强变大，所以右移。', variantChoice: 'B', variantBasis: '压强变大，平衡逆向移动。', selfCause: 'concept' },
  { id: 'SIM-16', recallBasis: '记不清了。', variantChoice: 'C', variantBasis: '压缩体积浓度变大，我判断不移动。', selfCause: 'concept' },
  { id: 'SIM-17', recallBasis: '选 C，因为答案是 C。', variantChoice: 'A', variantBasis: '因为答案是 A。', selfCause: 'concept' },
  { id: 'SIM-18', recallBasis: '恒容充氩气，各组分浓度不变，平衡不移动。', variantChoice: 'B', variantBasis: '恒压时体积变大，浓度减小，逆向移动。', selfCause: 'condition' },
  { id: 'SIM-19', recallBasis: '浓度不变，所以平衡不移动。', variantChoice: 'A', variantBasis: '浓度变大，向右移动。', selfCause: 'reasoning' },
  { id: 'SIM-20', recallBasis: '氩气不参与反应，各组分浓度没变化，平衡不移动。', variantChoice: 'B', variantBasis: '恒压下体积增大，浓度都变小，逆向移动。', selfCause: 'reasoning' },
  { id: 'SIM-21', recallBasis: '压强变大，我觉得会向右移动，但选了 C。', variantChoice: 'C', variantBasis: '浓度增大，但我觉得不移动。', selfCause: 'reasoning' },
  { id: 'SIM-22', recallBasis: '当时觉得压强大了就是右移。', variantChoice: 'A', variantBasis: '压强大了就右移。', selfCause: 'concept' },
  { id: 'SIM-23', recallBasis: '不确定，随便选的。', variantChoice: 'A', variantBasis: '浓度变大，向右。', selfCause: 'concept' },
  { id: 'SIM-24', recallBasis: '恒容，浓度不变，不移动。', variantChoice: 'B', variantBasis: '恒压时体积增大，浓度减小，逆向移动。', selfCause: 'condition' },
];

/** 第 4 题：恒压充入氩气（与第 3 题只改一个条件） */
const Q4: Row[] = [
  { id: 'SIM-04-01', recallBasis: '我按恒容的思路做了，觉得浓度不变所以不移动。', variantChoice: 'C', variantBasis: '浓度没变，所以不移动。', selfCause: 'condition', quote: '我没注意到这题换成了恒压。' },
  { id: 'SIM-04-02', recallBasis: '恒压下应该相当于减压，我选了逆反应方向。', variantChoice: 'B', variantBasis: '恒压时体积增大，各组分浓度减小，向逆反应方向移动。', selfCause: 'reasoning' },
  { id: 'SIM-04-03', recallBasis: '压强变大，平衡右移。', variantChoice: 'A', variantBasis: '压强变大，平衡右移。', selfCause: 'concept' },
  { id: 'SIM-04-04', recallBasis: '漏读了“恒压”两个字，当成恒容处理。', variantChoice: 'C', variantBasis: '浓度不变，不移动。', selfCause: 'condition' },
  { id: 'SIM-04-05', recallBasis: '恒压充惰性气体体积会变大，浓度变小，逆向。', variantChoice: 'B', variantBasis: '恒压容器体积变大，浓度减小，逆向移动。', selfCause: 'reasoning' },
  { id: 'SIM-04-06', recallBasis: '没读清楚容器条件。', variantChoice: 'C', variantBasis: '浓度不变，平衡不移动。', selfCause: 'condition' },
  { id: 'SIM-04-07', recallBasis: '压强增大，平衡向气体分子数少的方向移动。', variantChoice: 'A', variantBasis: '压强增大，正向移动。', selfCause: 'concept' },
  { id: 'SIM-04-08', recallBasis: '恒压时体积会变，浓度会变小，所以逆向。', variantChoice: 'B', variantBasis: '恒压时体积增大，浓度减小，逆向移动。', selfCause: 'reasoning' },
  { id: 'SIM-04-09', recallBasis: '我漏看了恒压，按恒容选了不移动。', variantChoice: 'C', variantBasis: '浓度不变，不移动。', selfCause: 'condition' },
  { id: 'SIM-04-10', recallBasis: '记不清当时怎么想的。', variantChoice: 'A', variantBasis: '压强变大，右移。', selfCause: 'concept' },
  { id: 'SIM-04-11', recallBasis: '恒压充气体积变大，相当于减压。', variantChoice: 'B', variantBasis: '恒压容器体积增大，各组分浓度都减小，向逆反应方向移动。', selfCause: 'reasoning' },
  { id: 'SIM-04-12', recallBasis: '压强变大所以右移。', variantChoice: 'A', variantBasis: '压强变大，右移。', selfCause: 'concept' },
  { id: 'SIM-04-13', recallBasis: '没注意恒压和恒容的区别。', variantChoice: 'C', variantBasis: '浓度没变，不移动。', selfCause: 'condition' },
  { id: 'SIM-04-14', recallBasis: '恒压时体积增大，浓度减小，逆反应方向。', variantChoice: 'B', variantBasis: '恒压时体积增大，浓度减小，逆向移动。', selfCause: 'reasoning' },
  { id: 'SIM-04-15', recallBasis: '漏读恒压，按压强增大处理了。', variantChoice: 'A', variantBasis: '压强增大，右移。', selfCause: 'condition' },
  { id: 'SIM-04-16', recallBasis: '不太确定，选了不移动。', variantChoice: 'C', variantBasis: '我觉得浓度不变。', selfCause: 'concept' },
  { id: 'SIM-04-17', recallBasis: '恒压时体积变大，浓度变小，逆向。', variantChoice: 'B', variantBasis: '恒压时体积增大，浓度减小，逆向移动。', selfCause: 'reasoning' },
  { id: 'SIM-04-18', recallBasis: '没看清题目写的是恒压。', variantChoice: 'C', variantBasis: '浓度不变，不移动。', selfCause: 'condition' },
  { id: 'SIM-04-19', recallBasis: '压强变大就右移。', variantChoice: 'A', variantBasis: '压强变大，右移。', selfCause: 'concept' },
  { id: 'SIM-04-20', recallBasis: '恒压下体积增大，浓度减小，向逆反应方向。', variantChoice: 'B', variantBasis: '恒压时体积增大，各组分浓度减小，逆向移动。', selfCause: 'reasoning' },
];

/** 第 5 题：NO₂/N₂O₄ 颜色变化 */
const Q5: Row[] = [
  { id: 'SIM-05-01', recallBasis: '压缩体积浓度变大，颜色变深，选 A。', variantChoice: 'A', variantBasis: '压缩体积各组分浓度增大，颜色变深。', selfCause: 'reasoning' },
  { id: 'SIM-05-02', recallBasis: '升温平衡逆向移动，NO2 增多，颜色变深。', variantChoice: 'B', variantBasis: '升温使平衡逆向移动，NO2 浓度增大。', selfCause: 'reasoning' },
  { id: 'SIM-05-03', recallBasis: '我记得颜色只跟浓度有关。', variantChoice: 'A', variantBasis: '压缩体积浓度增大，颜色变深。', selfCause: 'concept' },
  { id: 'SIM-05-04', recallBasis: '加了催化剂反应更快，颜色应该变深。', variantChoice: 'D', variantBasis: '催化剂让反应更快。', selfCause: 'concept' },
  { id: 'SIM-05-05', recallBasis: '恒容压缩体积，浓度都变大。', variantChoice: 'A', variantBasis: '体积变小浓度变大，颜色变深。', selfCause: 'reasoning' },
  { id: 'SIM-05-06', recallBasis: '我不确定颜色跟什么有关。', variantChoice: 'B', variantBasis: '升温颜色变深。', selfCause: 'concept' },
  { id: 'SIM-05-07', recallBasis: '充入 N2O4 颜色变浅。', variantChoice: 'C', variantBasis: '充入生成物颜色变浅。', selfCause: 'condition' },
  { id: 'SIM-05-08', recallBasis: '压缩体积浓度增大，颜色变深。', variantChoice: 'A', variantBasis: '体积减小浓度增大，颜色变深。', selfCause: 'reasoning' },
  { id: 'SIM-05-09', recallBasis: '升温有利于吸热方向。', variantChoice: 'B', variantBasis: '升温逆向移动，NO2 增多。', selfCause: 'reasoning' },
  { id: 'SIM-05-10', recallBasis: '没注意它是放热反应。', variantChoice: 'C', variantBasis: '充入 N2O4 颜色变浅。', selfCause: 'condition' },
  { id: 'SIM-05-11', recallBasis: '压缩体积浓度变大。', variantChoice: 'A', variantBasis: '浓度变大，颜色变深。', selfCause: 'reasoning' },
  { id: 'SIM-05-12', recallBasis: '我猜是升温。', variantChoice: 'B', variantBasis: '升温颜色变深。', selfCause: 'concept' },
  { id: 'SIM-05-13', recallBasis: '颜色和浓度有关。', variantChoice: 'A', variantBasis: '浓度增大颜色变深。', selfCause: 'concept' },
  { id: 'SIM-05-14', recallBasis: '没读懂题目问的是颜色。', variantChoice: 'D', variantBasis: '催化剂加快反应。', selfCause: 'condition' },
  { id: 'SIM-05-15', recallBasis: '压缩体积各组分浓度都变大。', variantChoice: 'A', variantBasis: '体积减小，浓度增大，颜色变深。', selfCause: 'reasoning' },
  { id: 'SIM-05-16', recallBasis: '升温平衡逆向，NO2 变多。', variantChoice: 'B', variantBasis: '升温逆向移动，NO2 增多，颜色变深。', selfCause: 'reasoning' },
  { id: 'SIM-05-17', recallBasis: '不确定。', variantChoice: 'C', variantBasis: '充入 N2O4。', selfCause: 'concept' },
  { id: 'SIM-05-18', recallBasis: '漏看了“恒容”和“放热”。', variantChoice: 'D', variantBasis: '催化剂。', selfCause: 'condition' },
];

export const COHORT_BY_QUESTION: Record<number, CohortRecord[]> = {
  3: make(Q3),
  4: make(Q4),
  5: make(Q5),
};

/** 兼容旧调用：默认第 3 题 */
export const COHORT = COHORT_BY_QUESTION[3];

export interface CohortStats {
  questionNo: number;
  /** 本次参与人数 */
  participants: number;
  /** 班级人数 */
  classSize: number;
  missedCondition: number;
  keptWrongReason: number;
  directionCorrect: number;
  explainsBasis: number;
  /** 自报卡点分布 */
  causes: Record<ReviewCause, number>;
  quotes: { id: string; text: string }[];
  /** 每组的分母口径说明 */
  basis: 'concentration' | 'condition';
}

const CONDITION_QUESTIONS = new Set([4]);

export function cohortStats(questionNo = 3): CohortStats {
  const rows = COHORT_BY_QUESTION[questionNo] ?? [];
  const participants = rows.length;
  const basis: 'concentration' | 'condition' = CONDITION_QUESTIONS.has(questionNo) ? 'condition' : 'concentration';
  const explains = (r: CohortRecord) =>
    basis === 'condition' ? explainsCondition(r.variantBasis) : explainsConcentration(r.variantBasis);
  const causes: Record<ReviewCause, number> = { condition: 0, concentration: 0, concept: 0, reasoning: 0 };
  for (const r of rows) {
    const c = (r as CohortRecord & { selfCause?: ReviewCause }).selfCause;
    if (c) causes[c] += 1;
  }
  return {
    questionNo,
    participants,
    classSize: COHORT_CLASS_SIZE,
    missedCondition: rows.filter((r) => missedCondition(r.recallBasis)).length,
    keptWrongReason: rows.filter((r) => !explains(r)).length,
    directionCorrect: rows.filter((r) => r.variantChoice === 'A').length,
    explainsBasis: rows.filter(explains).length,
    causes,
    quotes: rows.filter((r) => !!r.quote).map((r) => ({ id: r.id, text: r.quote as string })),
    basis,
  };
}

/** 每题次日可用的讲评提问 */
export const CLASSROOM_QUESTION: Record<number, string> = {
  3: '同样看到总压强升高，充入氩气和压缩容器时，氮气浓度分别怎样变？',
  4: '都是充入氩气，为什么恒容时平衡不动，恒压时会向逆反应方向移动？',
  5: '压缩体积和升高温度都能让颜色变深，这两条路子里 NO₂ 的浓度各自怎么变？',
};

export const QUESTION_STATS_AVAILABLE = Object.keys(COHORT_BY_QUESTION).map(Number);