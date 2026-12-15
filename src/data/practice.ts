import type { ReviewCause } from '../types';
import type { ReviewTopic } from '../ai/subject';

/**
 * 变式练习库。
 *
 * 每个变式都带自己的「判定依据」（judgement），不再用一套关键词规则套所有情境：
 *   - kind='direction'：判断体积 / 浓度 / 平衡方向等变量的变化方向
 *   - kind='reasoning'：判断题（平衡状态、K 计算、工业条件）看必要推理要点
 *
 * 练习在首次提交前只展示题干与选项，解析与反馈在提交后才出现。
 */

export type Dir = 'up' | 'down' | 'same' | 'forward' | 'reverse' | 'none';

export interface DirectionSpec {
  volume?: Dir;
  concentration?: Dir;
  shift?: Dir;
  temperature?: Dir;
  color?: Dir;
  pressure?: Dir;
  k?: Dir;
}

export interface Misconception {
  /** 命中即视为“与事实相反”的表达 */
  re: RegExp;
  label: string;
}

export interface JudgementSpec {
  kind: 'direction' | 'reasoning';
  /** 方向类：每个变量的预期方向 */
  expected?: DirectionSpec;
  /** 至少要点到这些变量中的几个，才算把链子说完整 */
  minLinked?: number;
  /** 推理类：每组任一词命中算一组，至少命中 minGroups 组 */
  mustMention?: string[][];
  minGroups?: number;
  /** 明确的典型错误表达 */
  misconceptions?: Misconception[];
  /** 与必要推理直接矛盾的说法（命中即 opposite） */
  contradictions?: Misconception[];
  /** 计算题中不允许出现的数值（与正确答案冲突） */
  forbiddenNumbers?: string[];
  /** 必须命中的 mustMention 组下标（只命中结论不算完整依据） */
  coreGroups?: number[];
  /** 计算题的预期结果；只在文本给出了 K/结果数值时比较 */
  expectedResult?: { value: number; tolerance: number; label: string };
}

export interface PracticeItem {
  id: string;
  topic: Exclude<ReviewTopic, 'unknown' | 'dilution'>;
  /** 针对的卡点；同一题可按卡点给不同变式 */
  forCause: ReviewCause;
  kcIds: string[];
  tag: string;
  reason: string;
  stem: string;
  options: { key: string; text: string }[];
  answer: string;
  explanation: string;
  contrast: string;
  judgement: JudgementSpec;
  verified: true;
  origin: string;
}

const N2H2 = 'N₂(g) + 3H₂(g) ⇌ 2NH₃(g)';

export const PRACTICES: PracticeItem[] = [
  /* ---------------- 第 3 题：恒容充氩 ---------------- */
  {
    id: 'p-condition-compare',
    topic: 'inert-p',
    forCause: 'condition',
    kcIds: ['eq-shift', 'eq-rate-vs-shift'],
    tag: '只改一个条件',
    reason: '你自报漏读了容器条件，所以先练「只改一个条件，结论会不会变」。',
    stem: `一定温度下，反应 ${N2H2} 在恒压容器中已达平衡。现向容器中充入少量氩气（Ar，不参与反应），平衡将`,
    options: [
      { key: 'A', text: '向正反应方向移动' },
      { key: 'B', text: '向逆反应方向移动' },
      { key: 'C', text: '不移动' },
      { key: 'D', text: '无法判断' },
    ],
    answer: 'B',
    explanation:
      '恒温恒压下充入氩气：为维持压强不变，容器体积必然增大，参与反应的各气体浓度同比例减小，相当于减压。平衡向气体分子数增多的方向（逆反应方向）移动。',
    contrast:
      '与第 3 题对比：两题都在恒温下充入氩气，但压强条件不同——恒容时总压强变大、各组分浓度不变（不移动）；恒压时总压强不变、体积变大，各组分浓度变小（逆向移动）。判断依据始终是浓度。',
    judgement: {
      kind: 'direction',
      expected: { volume: 'up', concentration: 'down', shift: 'reverse', pressure: 'same' },
      minLinked: 2,
      misconceptions: [
        { re: /体积(变小|减小|缩小)|压缩/, label: '恒压充氩时体积是增大的，不是减小' },
        { re: /浓度(增大|变大|升高)/, label: '体积变大，各组分浓度是减小的' },
        { re: /正向|向右|正反应方向/, label: '浓度减小相当于减压，平衡向逆反应方向移动' },
      ],
    },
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
    stem: `一定温度下，在恒容密闭容器中进行反应 ${N2H2}，反应已达平衡。现将容器体积压缩为原来的一半，其他条件不变，平衡将`,
    options: [
      { key: 'A', text: '向正反应方向移动' },
      { key: 'B', text: '向逆反应方向移动' },
      { key: 'C', text: '不移动' },
      { key: 'D', text: '先向正反应方向移动，后向逆反应方向移动' },
    ],
    answer: 'A',
    explanation:
      '体积减半后，参与反应的各气体浓度同时增大；正反应方向气体分子数减少（4 → 2），浓度商 Q 变小、Q < K，平衡向正反应方向移动。',
    contrast:
      '与第 3 题对比：两题都在恒温下、总压强都变大；区别在“浓度变没变”——恒容充氩气时各组分浓度不变（不移动），压缩体积时各组分浓度同倍增大（正向移动）。判断依据是浓度，不是总压强。',
    judgement: {
      kind: 'direction',
      expected: { volume: 'down', concentration: 'up', shift: 'forward', pressure: 'up' },
      minLinked: 2,
      misconceptions: [
        { re: /浓度(并没有?|没有?)(增大|变大|升高)|浓度(不变|没变)/, label: '压缩体积时参与反应的各气体浓度是增大的' },
        { re: /逆向|向左|逆反应方向/, label: '浓度增大后 Q < K，平衡向正反应方向移动' },
      ],
    },
    verified: true,
    origin: '题库 eq-c7 的已核对变式',
  },
  {
    id: 'p-concept-basics',
    topic: 'inert-v',
    forCause: 'concept',
    kcIds: ['eq-shift'],
    tag: '判断依据是浓度',
    reason: '你把困难定在概念上，所以先练「判断依据是浓度，还是总压强」。',
    stem: '一定温度下，某已达平衡的反应，若保持容器体积不变、只充入不参与反应的氦气，下列说法正确的是',
    options: [
      { key: 'A', text: '各组分浓度增大，平衡正向移动' },
      { key: 'B', text: '参与反应的各气体浓度不变，平衡不移动' },
      { key: 'C', text: '总压强增大，平衡一定移动' },
      { key: 'D', text: '正反应速率增大，平衡正向移动' },
    ],
    answer: 'B',
    explanation:
      '恒容容器中充入氦气，参与反应的气体物质的量与体积都没变，所以它们的浓度不变，正逆反应速率都不变，平衡不移动。总压强变大只是“氦气贡献的分压”，与平衡移动无关。',
    contrast: '这道题把“总压强”和“参与反应气体的分压”分开：能答对，说明你抓住的是浓度，不是总压。',
    judgement: {
      kind: 'direction',
      expected: { volume: 'same', concentration: 'same', shift: 'none', pressure: 'up' },
      minLinked: 2,
      misconceptions: [
        { re: /(浓度|速率).*(增大|变大|升高)/, label: '恒容充惰性气体时，参与反应气体的浓度和速率都不变' },
        { re: /(正向|向右|逆反应方向|向左|逆向)/, label: '各组分浓度不变，平衡不移动' },
      ],
    },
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
      '三步：①体积减半 → 各组分浓度都增大；②正反应方向气体分子数少（3 → 2），浓度商 Q < K；③平衡向正反应方向移动。',
    contrast: '思路与原题一致：先看条件改变的是体积还是物质的量，再落到浓度，最后比较 Q 与 K。',
    judgement: {
      kind: 'direction',
      expected: { volume: 'down', concentration: 'up', shift: 'forward' },
      minLinked: 2,
      misconceptions: [
        { re: /浓度(不变|没变|并没有?增大)/, label: '体积减半，各组分浓度是增大的' },
        { re: /逆向|向左/, label: 'Q < K，平衡向正反应方向移动' },
      ],
    },
    verified: true,
    origin: '题库 eq-shift 知识点的已核对变式',
  },

  /* ---------------- 第 4 题：恒压充氩 → 变式改为恒容 ---------------- */
  {
    id: 'p-condition-reverse',
    topic: 'inert-v',
    forCause: 'condition',
    kcIds: ['eq-shift', 'eq-rate-vs-shift'],
    tag: '只改一个条件（反向）',
    reason: '原题是恒压，这次把条件改成恒容，检查你是不是真的在看条件。',
    stem: `一定温度下，反应 ${N2H2} 在恒容容器中已达平衡。现向容器中充入少量氩气（Ar，不参与反应），平衡将`,
    options: [
      { key: 'A', text: '向正反应方向移动' },
      { key: 'B', text: '向逆反应方向移动' },
      { key: 'C', text: '不移动' },
      { key: 'D', text: '无法判断' },
    ],
    answer: 'C',
    explanation:
      '恒温恒容下充入氩气：容器体积不变，参与反应的气体物质的量也不变，所以它们的浓度不变，正逆反应速率都不变，平衡不移动。总压强变大只是氩气贡献的分压。',
    contrast:
      '与原题对比：原题是恒压，体积会随充气增大，浓度变小、平衡逆向移动；这道题是恒容，体积不变，浓度不变、平衡不移动。',
    judgement: {
      kind: 'direction',
      expected: { volume: 'same', concentration: 'same', shift: 'none', pressure: 'up' },
      minLinked: 2,
      misconceptions: [
        { re: /(浓度).*(增大|变大|减小|变小)|(体积).*(增大|变大|减小|变小)/, label: '恒容充氩气时体积不变，参与反应气体的浓度不变' },
        { re: /(正向|向右|逆向|向左)/, label: '各组分浓度不变，平衡不移动' },
      ],
    },
    verified: true,
    origin: '预置试卷第 4 题的反向变式',
  },

  /* ---------------- 第 5 题：温度与颜色 ---------------- */
  {
    id: 'p-temperature-color',
    topic: 'temperature',
    forCause: 'concept',
    kcIds: ['eq-shift'],
    tag: '温度与颜色',
    reason: '题目考的是温度改变后颜色怎么变，所以练「升温 → 平衡移动 → NO₂ 浓度 → 颜色」。',
    stem:
      '在恒容密闭容器中，反应 2NO₂(g) ⇌ N₂O₄(g)（ΔH < 0）已达平衡。其他条件不变，升高温度，重新达到平衡后，混合气体颜色',
    options: [
      { key: 'A', text: '变深' },
      { key: 'B', text: '变浅' },
      { key: 'C', text: '不变' },
      { key: 'D', text: '无法判断' },
    ],
    answer: 'A',
    explanation:
      '该反应正反应放热，升高温度平衡向吸热方向（逆反应方向）移动，NO₂ 的物质的量增大、浓度增大，所以颜色变深。注意这里比较的是“重新达到平衡后”，不是升温瞬间。',
    contrast:
      '与“压缩体积颜色变深”区分：压缩是体积变小让浓度变大；升温是平衡移动让 NO₂ 变多。两者都能变深，但原因不同。',
    judgement: {
      kind: 'direction',
      expected: { temperature: 'up', color: 'up' },
      minLinked: 2,
      misconceptions: [
        { re: /(变浅|颜色变浅)/, label: '升温使平衡逆向移动，NO₂ 增多，颜色变深' },
        { re: /(正向|向右|正反应方向)/, label: '正反应放热，升温应向吸热方向（逆反应）移动' },
        { re: /(变深).*(压缩|体积)/, label: '这道题没有改变体积，颜色变化来自温度引起的平衡移动' },
      ],
    },
    verified: true,
    origin: '预置试卷第 5 题的同型变式',
  },

  /* ---------------- 第 6 题：温度与反应热（不泄露 ΔH） ---------------- */
  {
    id: 'p-reaction-heat',
    topic: 'temperature',
    forCause: 'reasoning',
    kcIds: ['eq-shift', 'eq-k-meaning'],
    tag: '现象反推反应热',
    reason: '题目只给现象、不给 ΔH，所以练「由移动方向反推哪一边吸热」。',
    stem:
      '一定温度下，反应 A(g) + B(g) ⇌ 2C(g) 已达平衡。其他条件不变，升高温度后，C 的体积分数增大。由此可以判断',
    options: [
      { key: 'A', text: '正反应为吸热反应' },
      { key: 'B', text: '正反应为放热反应' },
      { key: 'C', text: '该反应的平衡常数随温度升高而减小' },
      { key: 'D', text: '无法判断反应的热效应' },
    ],
    answer: 'A',
    explanation:
      '升温后 C 的体积分数增大，说明平衡向正反应方向移动；升温使平衡向吸热方向移动，所以正反应吸热，K 随温度升高而增大。题目没有给 ΔH，结论只能由现象反推。',
    contrast:
      '与第 6 题对比：原题是“HI 体积分数减小”，这道题是“C 体积分数增大”，现象相反，结论也相反。不要背结论，要看现象指向哪一侧。',
    judgement: {
      kind: 'reasoning',
      mustMention: [
        ['体积分数', '含量', '比例', 'C 增多', '生成物增多'],
        ['吸热', '放热', 'ΔH', '反应热'],
        ['升温', '温度升高', '温度'],
      ],
      minGroups: 2,
      misconceptions: [
        { re: /正反应(为)?放热/, label: '生成物含量增大说明平衡正移，正反应吸热' },
      ],
    },
    verified: true,
    origin: '预置试卷第 6 题的换体系变式',
  },

  /* ---------------- 第 7 题：K 的计算 ---------------- */
  {
    id: 'p-kcalc',
    topic: 'qk',
    forCause: 'reasoning',
    kcIds: ['eq-kcalc'],
    tag: '三段式与 K',
    reason: '这道题要算 K，所以练同一套三段式：先求平衡浓度，再代入表达式。',
    stem:
      '一定温度下，在恒容密闭容器中进行反应 H₂(g) + I₂(g) ⇌ 2HI(g)。起始时 c(H₂) = c(I₂) = 0.20 mol·L⁻¹，起始时无 HI。平衡时 c(HI) = 0.20 mol·L⁻¹。该温度下的平衡常数 K 约为',
    options: [
      { key: 'A', text: '2.0' },
      { key: 'B', text: '4.0' },
      { key: 'C', text: '8.0' },
      { key: 'D', text: '0.25' },
    ],
    answer: 'B',
    explanation:
      '三段式：HI 生成 0.20，则 H₂、I₂ 各消耗 0.10；平衡时 c(H₂)=c(I₂)=0.20−0.10=0.10。K = c²(HI)/[c(H₂)·c(I₂)] = 0.20²/(0.10×0.10) = 4.0。',
    contrast: '常见错误是忘记除以 2，直接拿 0.20 减 0.20 得 0，或误用初始浓度代入。先把“消耗量”算对，再代入。',
    judgement: {
      kind: 'reasoning',
      mustMention: [
        ['0.10', '消耗 0.10', '各消耗'],
        ['4.0', '=4', 'K=4'],
        ['K', '平衡常数'],
      ],
      minGroups: 2,
      coreGroups: [0, 1],
      expectedResult: { value: 4.0, tolerance: 0.15, label: '4.0' },
      misconceptions: [
        { re: /21\.8|11\.7|1\.96/, label: '先算平衡浓度 0.10，再代入 K，结果约 4.0' },
      ],
    },
    verified: true,
    origin: '预置试卷第 7 题的同型变式（数值不同）',
  },
  {
    /* 旧数值版本保留为回归样例，不再派题 */
    id: 'p-kcalc-legacy',
    topic: 'qk',
    forCause: 'reasoning',
    kcIds: ['eq-kcalc'],
    tag: '三段式与 K（旧样例）',
    reason: '历史样例，仅用于回归测试。',
    stem:
      '一定温度下，在恒容密闭容器中进行反应 H₂(g) + I₂(g) ⇌ 2HI(g)。起始时 c(H₂) = c(I₂) = 0.10 mol·L⁻¹，起始时无 HI。平衡时 c(HI) = 0.14 mol·L⁻¹。该温度下的平衡常数 K 约为',
    options: [
      { key: 'A', text: '1.4' },
      { key: 'B', text: '11.7' },
      { key: 'C', text: '21.8' },
      { key: 'D', text: '0.085' },
    ],
    answer: 'C',
    explanation:
      '三段式：HI 生成 0.14，则 H₂、I₂ 各消耗 0.07；平衡时 c(H₂)=c(I₂)=0.10−0.07=0.03。K = 0.14²/(0.03×0.03) ≈ 21.8。',
    contrast: '先把“消耗量”算对，再代入。',
    judgement: {
      kind: 'reasoning',
      mustMention: [
        ['0.03', '消耗 0.07', '各消耗', '减 0.07'],
        ['21.8', '21.78', '0.0196/0.0009', '0.14²', '0.14^2'],
        ['K', '平衡常数'],
      ],
      minGroups: 2,
      coreGroups: [0, 1],
      expectedResult: { value: 21.8, tolerance: 0.6, label: '21.8' },
      misconceptions: [{ re: /11\.7|49|1\.4/, label: '先算平衡浓度 0.03，再代入 K 表达式，结果约 21.8' }],
    },
    verified: true,
    origin: '旧版第 7 题（保留回归）',
  },

  /* ---------------- 第 1 题：平衡状态判断 ---------------- */
  {
    id: 'p-state-judge',
    topic: 'qk',
    forCause: 'concept',
    kcIds: ['eq-state'],
    tag: '平衡状态的判据',
    reason: '这道题考“什么现象才能说明达到平衡”，所以练判据本身。',
    stem: '一定温度下，在恒容密闭容器中进行反应 H₂(g) + I₂(g) ⇌ 2HI(g)。下列叙述中能说明反应已达到平衡状态的是',
    options: [
      { key: 'A', text: '容器内压强不再随时间改变' },
      { key: 'B', text: '混合气体的平均摩尔质量不再改变' },
      { key: 'C', text: '各组分浓度不再随时间改变' },
      { key: 'D', text: '单位时间内消耗 1 mol H₂ 的同时消耗 1 mol I₂' },
    ],
    answer: 'C',
    explanation:
      '反应前后气体分子数不变，所以压强、平均摩尔质量始终不变，不能用来判断平衡。能说明达到平衡的是“各组分浓度不再随时间改变”。D 中消耗 H₂ 与消耗 I₂ 都反映正反应，不能判断正逆速率相等。',
    contrast: '先看反应前后气体分子数是否改变：Δn=0 时，压强和平均摩尔质量恒不变，不能作判据。',
    judgement: {
      kind: 'reasoning',
      mustMention: [
        ['浓度'],
        ['不再', '不变'],
        ['压强', '摩尔质量', '气体分子数', 'Δn'],
      ],
      minGroups: 2,
      misconceptions: [
        { re: /1\s*[:∶]\s*3\s*[:∶]\s*2/, label: '浓度比等于系数比不能说明达到平衡，要看变量是否不再改变' },
        {
          re: /^(?!.*不能)(?=.*(压强|摩尔质量|平均摩尔质量))(?=.*(说明|表明|所以|因此|可见)).*平衡/,
          label: 'Δn=0 的反应，压强和平均摩尔质量始终不变，不能作判据',
        },
      ],
      contradictions: [
        { re: /(反应速率|速率)[^。；，]{0,8}(为零|是零|都是\s*0|均为\s*0|为\s*0|等于\s*0|=+\s*0(?![\d.]))/, label: '动态平衡时正逆反应速率相等但不为零' },
      ],
    },
    verified: true,
    origin: '预置试卷第 1 题（平衡状态判断）',
  },

  /* ---------------- 第 2 题：K 表达式 ---------------- */
  {
    id: 'p-kexpr',
    topic: 'qk',
    forCause: 'concept',
    kcIds: ['eq-k-meaning'],
    tag: 'K 的表达式',
    reason: '这道题考 K 的表达式怎么写。',
    stem: '一定温度下，反应 3Fe(s) + 4H₂O(g) ⇌ Fe₃O₄(s) + 4H₂(g) 的平衡常数表达式是',
    options: [
      { key: 'A', text: 'K = c⁴(H₂) / c⁴(H₂O)' },
      { key: 'B', text: 'K = [c(Fe₃O₄)·c⁴(H₂)] / [c(Fe)·c⁴(H₂O)]' },
      { key: 'C', text: 'K = c⁴(H₂O) / c⁴(H₂)' },
      { key: 'D', text: 'K = c(Fe₃O₄) / c(Fe)' },
    ],
    answer: 'A',
    explanation:
      '固体 Fe 与 Fe₃O₄ 的浓度视为常数，不写入 K 的表达式；气态生成物 H₂ 在分子，气态反应物 H₂O 在分母，系数作指数。',
    contrast: '判断要点：先看哪些是气体，再把生成物放分子、反应物放分母。',
    judgement: {
      kind: 'reasoning',
      mustMention: [
        ['固体', '纯液体', 'Fe', 'Fe₃O₄'],
        ['气体', 'H₂', 'H₂O'],
        ['分子', '分母', '指数'],
      ],
      minGroups: 2,
      misconceptions: [{ re: /Fe₃O₄.*Fe|Fe.*Fe₃O₄.*K/, label: '固体不写入 K 的表达式' }],
    },
    verified: true,
    origin: '预置试卷第 2 题同源（K 表达式）',
  },

  /* ---------------- 第 8 题：工业条件 ---------------- */
  {
    id: 'p-industry',
    topic: 'qk',
    forCause: 'reasoning',
    kcIds: ['eq-shift', 'eq-conversion'],
    tag: '工业条件权衡',
    reason: '工业生产要同时考虑平衡转化率、反应速率与成本，所以练“哪条说法成立”。',
    stem: '工业合成氨 N₂(g) + 3H₂(g) ⇌ 2NH₃(g) ΔH < 0。下列关于工业生产条件选择的说法，正确的是',
    options: [
      { key: 'A', text: '温度越高，平衡转化率越高' },
      { key: 'B', text: '增大压强有利于提高 NH₃ 的产率' },
      { key: 'C', text: '使用催化剂可以改变平衡常数' },
      { key: 'D', text: '及时分离出 NH₃ 会使平衡逆向移动' },
    ],
    answer: 'B',
    explanation:
      '正反应气体分子数减少，增大压强使平衡正向移动，NH₃ 产率提高。升温平衡逆向移动、转化率降低；催化剂只改变速率不改变 K；分离 NH₃ 使平衡正向移动。',
    contrast: '工业条件不是“越有利于平衡越好”，还要看速率与成本；但本题只判断平衡与 K 的说法。',
    judgement: {
      kind: 'reasoning',
      mustMention: [
        ['压强', '气体分子数', '体积'],
        ['正向', '产率', '转化率'],
        ['温度', '催化剂', '分离'],
      ],
      minGroups: 2,
      misconceptions: [
        { re: /温度越高.*(转化率|产率).*(越高|增大)/, label: '正反应放热，升温平衡逆向移动，转化率降低' },
        { re: /催化剂.*(改变|增大|减小).*K|K.*催化剂/, label: '催化剂只改变反应速率，不改变平衡常数' },
      ],
      contradictions: [
        { re: /(压强|加压|压缩|加压|增大压强)[^。；，]{0,14}(气体(的)?(分子数|物质的量)|气体)[^。；，]{0,6}(更多|增多|多的一边|多的一侧)|向气体(的)?(分子数|物质的量)(增多|更多|多)的(方向|一边|一侧)/, label: '加压时平衡向气体分子数减少的方向移动' },
      ],
    },
    verified: true,
    origin: '预置试卷第 8 题同源（工业条件）',
  },
];

const stripPunct = (s: string) => s.replace(/\s+/g, '').replace(/[，。、；：,.;:！？!?"“”‘’（）()]/g, '');

export type PracticeRelation = '原题重做' | '换题迁移';

/** 用题干与选项内容（不是 ID）判断变式是否与原题相同，用于分开统计 */
export function relationToOriginal(
  subject: { stem: string; options: { key: string; text: string }[] },
  practice: { stem: string; options: { key: string; text: string }[] },
): PracticeRelation {
  const sameStem = stripPunct(subject.stem) === stripPunct(practice.stem);
  const sameOptions =
    subject.options.map((o) => stripPunct(o.text)).join('|') ===
    practice.options.map((o) => stripPunct(o.text)).join('|');
  return sameStem && sameOptions ? '原题重做' : '换题迁移';
}

export function practiceById(id: string | undefined | null): PracticeItem | null {
  if (!id) return null;
  return PRACTICES.find((p) => p.id === id) ?? null;
}

/* ------------------------------------------------------------------ */
/* 题型 → 卡点 → 练习（通用回退；有明确 practiceId 时优先用显式映射）   */
/* ------------------------------------------------------------------ */

const TOPIC_PRACTICE: Record<Exclude<ReviewTopic, 'unknown'>, Partial<Record<ReviewCause, string>>> = {
  'inert-v': {
    condition: 'p-condition-reverse',
    concentration: 'p-concentration-judge',
    concept: 'p-concept-basics',
    reasoning: 'p-reasoning-chain',
  },
  'inert-p': {
    condition: 'p-condition-compare',
    concentration: 'p-concentration-judge',
    concept: 'p-concept-basics',
    reasoning: 'p-reasoning-chain',
  },
  volume: {
    condition: 'p-condition-compare',
    concept: 'p-concept-basics',
    reasoning: 'p-reasoning-chain',
    concentration: 'p-concentration-judge',
  },
  temperature: {
    concept: 'p-temperature-color',
    reasoning: 'p-reaction-heat',
    condition: 'p-temperature-color',
    concentration: 'p-temperature-color',
  },
  qk: {
    concept: 'p-kexpr',
    reasoning: 'p-kcalc',
    condition: 'p-state-judge',
    concentration: 'p-kcalc',
  },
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
  return practiceById(id);
}

/** 显式映射优先：预置试卷每题自带 practiceByCause，保证列表图例与实际派题同源 */
export function pickPracticeFor(
  topic: ReviewTopic,
  cause: ReviewCause,
  explicit?: Record<string, string>,
): PracticeItem | null {
  if (explicit) {
    const id = explicit[cause] ?? Object.values(explicit)[0];
    const hit = practiceById(id);
    if (hit) return hit;
  }
  return pickPractice(topic, cause);
}

/** 这道题（按题型或显式映射）是否有可用的变式 */
export function topicHasPractice(topic: ReviewTopic, explicit?: Record<string, string>): boolean {
  if (explicit) return Object.keys(explicit).length > 0;
  return pickPractice(topic, 'concept') !== null || pickPractice(topic, 'reasoning') !== null;
}