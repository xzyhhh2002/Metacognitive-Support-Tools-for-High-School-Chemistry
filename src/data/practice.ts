import type { ReviewCause } from '../types';
import { PRESET_PAPER } from './paper';

/**
 * 练习库：按「出错步骤 × 知识点」挑选，而不是只按知识点。
 *
 * 为什么：两个学生可能选了同一个错误选项，但卡点不同——
 * 一个漏读了“恒容”，一个读到了“恒容”却把总压强当成反应物浓度变大。
 * 前者要练「条件识别与比较」，后者要练「浓度变化判断」。
 *
 * 所有练习均已预先核对（verified: true），提交前不展示答案与提示。
 */

export interface PracticeItem {
  id: string;
  /** 针对的卡点 */
  forCause: ReviewCause;
  /** 针对的知识点 */
  kcIds: string[];
  /** 展示用的标签 */
  tag: string;
  /** 为什么给你这道题（学生可见） */
  reason: string;
  stem: string;
  options: { key: string; text: string }[];
  answer: string;
  /** 提交后展示 */
  explanation: string;
  /** 提交后展示：和原题的关系 */
  contrast: string;
  /** 依据合格的标准：说清浓度变化，或说清条件差异 */
  basisCheck: 'concentration' | 'condition';
  verified: true;
  /** 来源：题库变式 / 预置试卷 */
  origin: string;
}

export const PRACTICES: PracticeItem[] = [
  {
    id: 'p-condition-compare',
    basisCheck: 'condition',
    forCause: 'condition',
    kcIds: ['eq-shift', 'eq-rate-vs-shift'],
    tag: '条件识别与比较',
    reason: '你自报漏读了容器条件，所以先练「只改一个条件，结论会不会变」。',
    stem: '一定温度下，反应 N₂(g) + 3H₂(g) ⇌ 2NH₃(g) 已达平衡。改为在**恒压**容器中充入少量氩气（Ar，不参与反应），平衡将',
    options: [
      { key: 'A', text: '向正反应方向移动' },
      { key: 'B', text: '向逆反应方向移动' },
      { key: 'C', text: '不移动' },
      { key: 'D', text: '无法判断' },
    ],
    answer: 'B',
    explanation:
      '恒压容器充入氩气后，为维持压强不变，容器体积必然增大，各组分浓度同比例减小，相当于减压。平衡向气体分子数增多的方向（逆反应方向）移动。',
    contrast:
      '与恒容充氩气对比：同样是“充入氩气、总压强变大”，恒容时浓度不变（不移动），恒压时体积变大、浓度变小（逆向移动）。区别只在“容器条件是恒容还是恒压”。',
    verified: true,
    origin: '预置试卷第 4 题（与第 3 题只改一个条件）',
  },
  {
    id: 'p-concentration-judge',
    basisCheck: 'concentration',
    forCause: 'concentration',
    kcIds: ['eq-shift', 'eq-rate-vs-shift'],
    tag: '浓度变化判断',
    reason: '你读到了「恒容」，但把总压强当成了反应物浓度变大，所以先练「体积变了，浓度怎么变」。',
    stem: '同温下，把上述已达平衡的容器体积压缩为原来的一半，其他条件不变，平衡将',
    options: [
      { key: 'A', text: '向正反应方向移动' },
      { key: 'B', text: '向逆反应方向移动' },
      { key: 'C', text: '不移动' },
      { key: 'D', text: '先向正反应方向移动，后向逆反应方向移动' },
    ],
    answer: 'A',
    explanation:
      '体积减半后，N₂、H₂、NH₃ 的浓度同时增大，但生成物侧气体分子数多，浓度商 Q 变小、Q < K，平衡向气体分子数减少的方向（正反应方向）移动。',
    contrast:
      '与充氩气对比：两题总压强都变大；但充氩气时各组分浓度不变，压缩体积时各组分浓度同倍增大。判断依据始终是“浓度变没变”，不是“压强变没变”。',
    verified: true,
    origin: '题库 eq-c7 的已核对变式',
  },
  {
    id: 'p-concept-basics',
    basisCheck: 'concentration',
    forCause: 'concept',
    kcIds: ['eq-shift'],
    tag: '平衡移动的本质',
    reason: '你把困难定在概念上，所以先练「判断依据是浓度还是压强」。',
    stem: '一定温度下，某已达平衡的反应，若保持容器体积不变、只充入不参与反应的氦气，下列说法正确的是',
    options: [
      { key: 'A', text: '各组分浓度增大，平衡正向移动' },
      { key: 'B', text: '各组分浓度不变，平衡不移动' },
      { key: 'C', text: '总压强增大，平衡一定移动' },
      { key: 'D', text: '正反应速率增大，平衡正向移动' },
    ],
    answer: 'B',
    explanation:
      '恒容容器中充入惰性气体，各反应物与生成物的物质的量、体积都没变，所以浓度不变，正逆反应速率都不变，平衡不移动。总压强变大只是“惰性气体贡献的分压”，与平衡无关。',
    contrast:
      '这道题把“总压强”和“反应物分压”分开：能答对，说明你已经抓住“看浓度、不看总压”这个本质。',
    verified: true,
    origin: '题库 eq-c7 的同型变式（改为氦气）',
  },
  {
    id: 'p-reasoning-chain',
    basisCheck: 'concentration',
    forCause: 'reasoning',
    kcIds: ['eq-shift', 'eq-qk'],
    tag: '三步推理链',
    reason: '你把困难定在推理步骤上，所以用一道需要完整链条的题来练。',
    stem: '一定温度下，反应 2SO₂(g) + O₂(g) ⇌ 2SO₃(g) 已达平衡。保持温度不变，将容器体积压缩为原来的一半，平衡将',
    options: [
      { key: 'A', text: '向正反应方向移动' },
      { key: 'B', text: '向逆反应方向移动' },
      { key: 'C', text: '不移动' },
      { key: 'D', text: '无法判断' },
    ],
    answer: 'A',
    explanation:
      '三步：①体积减半 → 各组分浓度都增大；②生成物侧气体分子数少（3 → 2），浓度商 Q < K；③平衡向正反应方向移动。',
    contrast:
      '思路与原题一致：先看条件改变的是体积还是物质的量，再落到浓度，最后比较 Q 与 K。',
    verified: true,
    origin: '题库 eq-shift 知识点的已核对变式',
  },
];

/** 按卡点 + 知识点选练习；没有匹配时返回 null，由页面明确告知 */
export function pickPractice(cause: ReviewCause, kcIds: string[]): PracticeItem | null {
  const byCause = PRACTICES.filter((p) => p.forCause === cause);
  if (!byCause.length) return null;
  const byKc = byCause.find((p) => p.kcIds.some((k) => kcIds.includes(k)));
  return byKc ?? byCause[0];
}

/** 预置试卷里可选的“有匹配练习”的题号，用于学生端提示 */
export const PAPER_LINKED_NUMBERS = PRESET_PAPER.questions
  .filter((q) => !!q.linkedQuestionId)
  .map((q) => q.no);