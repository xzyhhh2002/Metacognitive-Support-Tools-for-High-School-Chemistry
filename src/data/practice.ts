import type { ReviewCause } from '../types';
import type { ReviewTopic } from '../ai/subject';

/**
 * 练习库：按「题型（物质与条件）× 卡点」挑选，而不是只按知识点。
 *
 * 为什么：两个学生可能选了同一个选项，但卡点不同——
 * 一个漏读了“恒容”，一个读到了“恒容”却把总压强当成反应物浓度变大。
 * 前者练条件识别与比较，后者练浓度变化判断。
 *
 * 题型没有对应练习时（例如盐酸稀释计算题），pickPractice 返回 null，
 * 界面必须明确显示“暂无匹配练习”，而不是硬塞一道不相干的题。
 *
 * 所有练习均已预先核对（verified: true），提交前不展示答案与提示。
 */

export interface PracticeItem {
  id: string;
  /** 针对的题型 */
  topic: Exclude<ReviewTopic, 'unknown' | 'dilution'>;
  /** 针对的卡点 */
  forCause: ReviewCause;
  kcIds: string[];
  tag: string;
  reason: string;
  stem: string;
  options: { key: string; text: string }[];
  answer: string;
  explanation: string;
  contrast: string;
  basisCheck: 'concentration' | 'condition';
  verified: true;
  origin: string;
}

export const PRACTICES: PracticeItem[] = [
  {
    id: 'p-condition-compare',
    topic: 'inert-p',
    forCause: 'condition',
    kcIds: ['eq-shift', 'eq-rate-vs-shift'],
    tag: '条件识别与比较',
    reason: '你自报漏读了容器条件，所以先练「只改一个条件，结论会不会变」。',
    stem: '一定温度下，反应 N₂(g) + 3H₂(g) ⇌ 2NH₃(g) 在恒压容器中已达平衡。现向容器中充入少量氩气（Ar，不参与反应），平衡将',
    options: [
      { key: 'A', text: '向正反应方向移动' },
      { key: 'B', text: '向逆反应方向移动' },
      { key: 'C', text: '不移动' },
      { key: 'D', text: '无法判断' },
    ],
    answer: 'B',
    explanation:
      '恒温恒压下充入氩气：为维持压强不变，容器体积必然增大，各组分浓度同比例减小，相当于减压。平衡向气体分子数增多的方向（逆反应方向）移动。',
    contrast:
      '与第 3 题对比：两题都在恒温下充入氩气，但压强条件不同——恒容时总压强变大、各组分浓度不变（不移动），恒压时总压强不变、体积变大，各组分浓度变小（逆向移动）。判断依据始终是浓度。',
    basisCheck: 'condition',
    verified: true,
    origin: '预置试卷第 4 题（与第 3 题只改一个条件）',
  },
  {
    id: 'p-concentration-judge',
    topic: 'volume',
    forCause: 'concentration',
    kcIds: ['eq-shift', 'eq-rate-vs-shift'],
    tag: '浓度变化判断',
    reason: '你读到了「恒容」，但把总压强当成了反应物浓度变大，所以先练「体积变了，浓度怎么变」。',
    stem: '一定温度下，在恒容密闭容器中进行反应 N₂(g) + 3H₂(g) ⇌ 2NH₃(g)，反应已达平衡。现将容器体积压缩为原来的一半，其他条件不变，平衡将',
    options: [
      { key: 'A', text: '向正反应方向移动' },
      { key: 'B', text: '向逆反应方向移动' },
      { key: 'C', text: '不移动' },
      { key: 'D', text: '先向正反应方向移动，后向逆反应方向移动' },
    ],
    answer: 'A',
    explanation:
      '体积减半后，N₂、H₂、NH₃ 的浓度同时增大；正反应方向气体分子数减少（4 → 2），浓度商 Q 变小、Q < K，平衡向正反应方向移动。',
    contrast:
      '与第 3 题对比：两题都在恒温下、总压强都变大；区别在“浓度变没变”——恒容充氩气时各组分浓度不变（不移动），压缩体积时各组分浓度同倍增大（正向移动）。判断依据始终是浓度，不是总压强。',
    basisCheck: 'concentration',
    verified: true,
    origin: '题库 eq-c7 的已核对变式',
  },
  {
    id: 'p-concept-basics',
    topic: 'inert-v',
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
    contrast: '这道题把“总压强”和“反应物分压”分开：能答对，说明你已经抓住“看浓度、不看总压”这个本质。',
    basisCheck: 'concentration',
    verified: true,
    origin: '题库 eq-c7 的同型变式（改为氦气）',
  },
  {
    id: 'p-reasoning-chain',
    topic: 'volume',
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
    contrast: '思路与原题一致：先看条件改变的是体积还是物质的量，再落到浓度，最后比较 Q 与 K。',
    basisCheck: 'concentration',
    verified: true,
    origin: '题库 eq-shift 知识点的已核对变式',
  },
  {
    id: 'p-temperature-shift',
    topic: 'temperature',
    forCause: 'reasoning',
    kcIds: ['eq-shift', 'eq-k-meaning'],
    tag: '温度与平衡常数',
    reason: '这道题改变的是温度，所以练「温度变了，K 和浓度各自怎么变」。',
    stem: '一定温度下，反应 H₂(g) + I₂(g) ⇌ 2HI(g) ΔH < 0 已达平衡。升高温度后，HI 的体积分数减小，由此可以判断',
    options: [
      { key: 'A', text: '正反应为吸热反应' },
      { key: 'B', text: '正反应为放热反应' },
      { key: 'C', text: '该反应的平衡常数随温度升高而增大' },
      { key: 'D', text: '无法判断反应的热效应' },
    ],
    answer: 'B',
    explanation:
      '升温后 HI 的体积分数减小，说明平衡向逆反应方向移动；升温使平衡向吸热方向移动，所以逆反应吸热、正反应放热（ΔH < 0）。同时 K 随温度升高而减小。',
    contrast:
      '与“升温使速率都变快”区分开：速率变快不等于平衡移动；平衡往哪边走，只看温度改变让哪一侧更“有利”，依据是 ΔH 的符号。',
    basisCheck: 'concentration',
    verified: true,
    origin: '题库 eq-c8 的同型变式（换成 H₂/I₂ 体系）',
  },
];

/** 题型 → 卡点 → 练习 id；空对象表示该题型暂无匹配练习 */
const TOPIC_PRACTICE: Record<
  Exclude<ReviewTopic, 'unknown'>,
  Partial<Record<ReviewCause, string>>
> = {
  'inert-v': {
    condition: 'p-condition-compare',
    concept: 'p-concept-basics',
    reasoning: 'p-reasoning-chain',
    concentration: 'p-concentration-judge',
  },
  'inert-p': {
    condition: 'p-condition-compare',
    concept: 'p-concept-basics',
    reasoning: 'p-reasoning-chain',
    concentration: 'p-concentration-judge',
  },
  volume: {
    condition: 'p-condition-compare',
    concept: 'p-concept-basics',
    reasoning: 'p-reasoning-chain',
    concentration: 'p-concentration-judge',
  },
  temperature: {
    concept: 'p-temperature-shift',
    reasoning: 'p-temperature-shift',
    condition: 'p-temperature-shift',
    concentration: 'p-temperature-shift',
  },
  qk: {
    concept: 'p-reasoning-chain',
    reasoning: 'p-reasoning-chain',
    condition: 'p-condition-compare',
    concentration: 'p-concentration-judge',
  },
  // 溶液稀释不属于化学平衡：明确不给练习
  dilution: {},
};

/**
 * 按题型 + 卡点挑练习。
 * 题型没有对应练习（如盐酸稀释）时返回 null —— 调用方必须显示“暂无匹配练习”。
 */
export function pickPractice(topic: ReviewTopic, cause: ReviewCause): PracticeItem | null {
  if (topic === 'unknown' || topic === 'dilution') return null;
  const map = TOPIC_PRACTICE[topic];
  const id = map?.[cause] ?? Object.values(map ?? {})[0];
  if (!id) return null;
  return PRACTICES.find((p) => p.id === id) ?? null;
}

/** 供界面说明：这类题有没有练习可给 */
export function topicHasPractice(topic: ReviewTopic): boolean {
  return pickPractice(topic, 'concept') !== null || pickPractice(topic, 'reasoning') !== null;
}