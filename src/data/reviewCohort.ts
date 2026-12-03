import type { CohortRecord } from '../types';
import { explainsConcentration, missedCondition } from '../ai/review';

/**
 * 「模拟班级」示例数据。
 *
 * 用途：课堂展示教师摘要长什么样。
 * 来源：**人工构造的 24 条匿名示例**，不是真实采集；
 * 统计口径与学生端完全一致——用同一套规则（missedCondition / explainsConcentration）
 * 从原始文字实时算出来，所以页面上的每个数字都能被复算。
 */
export const COHORT_LABEL = '模拟班级 · 示例数据';

/** 模拟班级总人数（用于“参与复盘”的分母） */
export const COHORT_CLASS_SIZE = 30;

export const COHORT: CohortRecord[] = [
  {
    id: 'SIM-01',
    recallBasis: '恒容下充氩气各组分浓度不变，平衡不移动；但我当时漏读了“恒容”。',
    variantChoice: 'A',
    variantBasis: '体积变小，各组分浓度都增大，向气体分子数减少的方向移动。',
    quote: '我当时漏读了“恒容”，直接按压强变大处理了。',
  },
  {
    id: 'SIM-02',
    recallBasis: '我知道恒容浓度不变，可我当时没注意题目写的是恒容还是恒压。',
    variantChoice: 'A',
    variantBasis: '压缩体积，浓度增大，平衡向正反应方向移动。',
    quote: '恒容和恒压我一直分不太清。',
  },
  {
    id: 'SIM-03',
    recallBasis: '概念清楚：浓度不变所以不移动。当时没看清“恒容密闭”四个字。',
    variantChoice: 'A',
    variantBasis: '浓度同倍增大，Q 变小，向右移动。',
  },
  {
    id: 'SIM-04',
    recallBasis: '我记得浓度不变就不移动，但漏读了恒容这个条件。',
    variantChoice: 'A',
    variantBasis: '各物质浓度都变大，平衡向气体分子数少的方向移动。',
    quote: '题读太快，条件那行基本跳过去了。',
  },
  {
    id: 'SIM-05',
    recallBasis: '老师讲的时候我懂，自己做时忽略了“恒容”，按压强增大处理了。',
    variantChoice: 'A',
    variantBasis: '浓度增大，正向移动。',
  },
  {
    id: 'SIM-06',
    recallBasis: '应该是浓度不变，不过我漏读了题干里的容器条件。',
    variantChoice: 'A',
    variantBasis: '体积减半，浓度增大，右移。',
  },
  {
    id: 'SIM-07',
    recallBasis: '恒容下各组分浓度不变，这一点我明白，但当时看题太快，没注意恒容。',
    variantChoice: 'A',
    variantBasis: '浓度变大，平衡右移。',
  },
  {
    id: 'SIM-08',
    recallBasis: '浓度不变平衡不移动，我漏读了恒容，套了压强的结论。',
    variantChoice: 'A',
    variantBasis: '各组分浓度都变大，向正反应方向移动。',
  },
  {
    id: 'SIM-09',
    recallBasis: '我清楚恒容时浓度不变，可是那天没仔细看，漏读了条件。',
    variantChoice: 'A',
    variantBasis: '浓度增大所以右移。',
  },
  {
    id: 'SIM-10',
    recallBasis: '压强增大，所以平衡右移。',
    variantChoice: 'A',
    variantBasis: '压强增大，平衡右移。',
    quote: '压强增大，所以平衡右移。',
  },
  {
    id: 'SIM-11',
    recallBasis: '充入气体压强变大，平衡向气体分子数少的方向移动。',
    variantChoice: 'A',
    variantBasis: '压强变大，向气体分子数少的方向移动。',
  },
  {
    id: 'SIM-12',
    recallBasis: '总压增大，平衡右移。',
    variantChoice: 'A',
    variantBasis: '总压增大，右移。',
  },
  {
    id: 'SIM-13',
    recallBasis: '选了 C，因为我觉得压强变大应该右移。',
    variantChoice: 'C',
    variantBasis: '浓度增大了，但我以为浓度变大平衡也该不变。',
  },
  {
    id: 'SIM-14',
    recallBasis: '压强增大，平衡移动。',
    variantChoice: 'A',
    variantBasis: '压强增大，平衡移动。',
  },
  {
    id: 'SIM-15',
    recallBasis: '氩气不反应，但压强变大，所以右移。',
    variantChoice: 'B',
    variantBasis: '压强变大，平衡逆向移动。',
  },
  {
    id: 'SIM-16',
    recallBasis: '记不清了。',
    variantChoice: 'C',
    variantBasis: '压缩体积浓度变大，我判断不移动。',
  },
  {
    id: 'SIM-17',
    recallBasis: '选 C，因为答案是 C。',
    variantChoice: 'A',
    variantBasis: '因为答案是 A。',
  },
  {
    id: 'SIM-18',
    recallBasis: '恒容充氩气，各组分浓度不变，平衡不移动。',
    variantChoice: 'A',
    variantBasis: '压缩体积，浓度增大，向右。',
  },
  {
    id: 'SIM-19',
    recallBasis: '浓度不变，所以平衡不移动。',
    variantChoice: 'A',
    variantBasis: '浓度变大，向右移动。',
  },
  {
    id: 'SIM-20',
    recallBasis: '氩气不参与反应，各组分浓度没变化，平衡不移动。',
    variantChoice: 'A',
    variantBasis: '各组分浓度都增大，正反应方向。',
  },
  {
    id: 'SIM-21',
    recallBasis: '压强变大，我觉得会向右移动，但选了 C。',
    variantChoice: 'C',
    variantBasis: '浓度增大，但我觉得不移动。',
  },
  {
    id: 'SIM-22',
    recallBasis: '当时觉得压强大了就是右移。',
    variantChoice: 'A',
    variantBasis: '压强大了就右移。',
  },
  {
    id: 'SIM-23',
    recallBasis: '不确定，随便选的。',
    variantChoice: 'A',
    variantBasis: '浓度变大，向右。',
  },
  {
    id: 'SIM-24',
    recallBasis: '恒容，浓度不变，不移动。',
    variantChoice: 'A',
    variantBasis: '浓度变大，平衡右移。',
  },
];

export interface CohortStats {
  participants: number;
  missedCondition: number;
  keptWrongReason: number;
  directionCorrect: number;
  explainsConcentration: number;
  /** 既自报漏读条件、变式里又只说压强的人数（两组重叠部分） */
  missedAndKeptWrong: number;
  quotes: { id: string; text: string }[];
}

/** 全部数字都由原始文字实时算出，页面不写死任何结论 */
export function cohortStats(): CohortStats {
  const participants = COHORT.length;
  const missed = (c: CohortRecord) => missedCondition(c.recallBasis);
  const kept = (c: CohortRecord) => !explainsConcentration(c.variantBasis);
  return {
    participants,
    missedCondition: COHORT.filter(missed).length,
    keptWrongReason: COHORT.filter(kept).length,
    directionCorrect: COHORT.filter((c) => c.variantChoice === 'A').length,
    explainsConcentration: COHORT.filter((c) => explainsConcentration(c.variantBasis)).length,
    missedAndKeptWrong: COHORT.filter((c) => missed(c) && kept(c)).length,
    quotes: COHORT.filter((c) => !!c.quote).map((c) => ({ id: c.id, text: c.quote as string })),
  };
}