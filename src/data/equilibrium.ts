import type { KnowledgeComponent, Question, Unit } from '../types';

/**
 * 化学平衡（人教版《化学反应原理》第二章）—— 本版完整演示单元。
 * 知识点划分遵循“可诊断”原则：每个知识点都应有能区分理解水平的题目，
 * 而不是把整章笼统地当成一个知识点。
 */
export const equilibriumKcs: KnowledgeComponent[] = [
  {
    id: 'eq-state',
    name: '平衡状态的建立与标志',
    summary: '动态平衡：v(正)=v(逆)≠0，各组分浓度保持不变；会判断“哪些量不变”能作为平衡标志。',
  },
  {
    id: 'eq-k-meaning',
    name: '平衡常数的含义与表达式',
    summary: 'K 只与温度有关；固体、纯液体不写入表达式；K 表示反应进行的限度，不表示快慢。',
  },
  {
    id: 'eq-qk',
    name: '浓度商 Q 与 K 的比较',
    summary: '用 Q 与 K 的大小关系判断反应进行的方向，而不是凭“产物多少”直觉判断。',
  },
  {
    id: 'eq-shift',
    name: '勒夏特列原理与条件改变',
    summary: '浓度、温度、压强改变对平衡的影响；催化剂不影响平衡。',
  },
  {
    id: 'eq-rate-vs-shift',
    name: '速率变化与平衡移动的区分',
    summary: '“速率变快”不等于“平衡移动”；恒容充惰性气体既不改变速率也不移动平衡。',
  },
  {
    id: 'eq-conversion',
    name: '转化率与三段式',
    summary: '用起始—变化—平衡三段式求转化率，注意体积与物质的量的换算。',
  },
  {
    id: 'eq-kcalc',
    name: '平衡常数的计算',
    summary: '由平衡浓度求 K，或用 K 反推平衡组成；注意浓度要用平衡时的值。',
  },
];

export const equilibriumUnit: Unit = {
  id: 'equilibrium',
  name: '化学平衡',
  subtitle: '反应限度、平衡常数与条件控制',
  fullDemo: true,
  description:
    '本单元是完整演示单元：包含 7 个知识点、12 道题，覆盖概念辨析与典型例题，并配有分知识点掌握分析与完整的 AI 反思对话。',
  kcs: equilibriumKcs,
};

export const equilibriumQuestions: Question[] = [
  /* ---------------- 概念辨析 ---------------- */
  {
    id: 'eq-c1',
    unitId: 'equilibrium',
    kcId: 'eq-state',
    kind: 'concept',
    type: 'truefalse',
    difficulty: 1,
    stem: '判断：对于已经达到化学平衡状态的可逆反应，正反应和逆反应都仍在进行，只是二者的速率相等。',
    answer: 'T',
    explanation:
      '化学平衡是动态平衡。达到平衡时 v(正)=v(逆)≠0，反应并没有停止，只是各物质的浓度不再改变。把“平衡”理解成“反应停止”是最常见的迷思之一。',
    trap: '把平衡当成反应停止，后续解释“平衡移动”时就会失去速率这一落脚点。',
  },
  {
    id: 'eq-c2',
    unitId: 'equilibrium',
    kcId: 'eq-state',
    kind: 'concept',
    type: 'multiple',
    difficulty: 2,
    stem: '一定温度下，在恒容密闭容器中进行反应 N₂(g) + 3H₂(g) ⇌ 2NH₃(g)。下列事实中，能说明该反应已达到平衡状态的是（多选）',
    options: [
      { key: 'A', text: '容器内气体的总压强不再变化' },
      { key: 'B', text: '容器内气体的密度不再变化' },
      { key: 'C', text: 'NH₃ 的体积分数不再变化' },
      { key: 'D', text: 'v(正, N₂) = 3v(逆, H₂)' },
    ],
    answer: 'AC',
    explanation:
      'A 对：该反应气体分子数减少，恒容下压强随反应进行而改变，压强不变说明组成不再变化。C 对：体积分数不变是组成不变的直接体现。B 错：恒容且全部是气体，密度始终不变，不能作为标志。D 错：平衡时应满足 v(正, N₂) : v(逆, H₂) = 1 : 3，即 3v(正, N₂) = v(逆, H₂)，题中关系反了。',
    trap: '“某个量不变”不一定是平衡标志，要先判断这个量在反应过程中到底变不变。',
  },
  {
    id: 'eq-c3',
    unitId: 'equilibrium',
    kcId: 'eq-k-meaning',
    kind: 'concept',
    type: 'single',
    difficulty: 2,
    stem: '关于化学平衡常数 K，下列说法正确的是',
    options: [
      { key: 'A', text: '升高温度，K 一定增大' },
      { key: 'B', text: 'K 只与温度有关，与浓度、压强无关' },
      { key: 'C', text: '加入催化剂可以使 K 增大，从而使平衡正向移动' },
      { key: 'D', text: '同一反应 K 越大，说明反应速率越快' },
    ],
    answer: 'B',
    explanation:
      'K 是温度的函数，浓度、压强、催化剂都不改变 K。A 错：放热反应升温 K 减小。C 错：催化剂同等程度加快正逆反应，不改变 K，也不移动平衡。D 错：K 反映的是反应的限度（热力学），速率是动力学问题，二者没有必然联系。',
    trap: '把“限度”和“快慢”混为一谈，是 K 相关错误的主要来源。',
  },
  {
    id: 'eq-c4',
    unitId: 'equilibrium',
    kcId: 'eq-k-meaning',
    kind: 'concept',
    type: 'single',
    difficulty: 2,
    stem: '反应 3Fe(s) + 4H₂O(g) ⇌ Fe₃O₄(s) + 4H₂(g) 的平衡常数表达式是',
    options: [
      { key: 'A', text: 'K = c⁴(H₂) / c⁴(H₂O)' },
      { key: 'B', text: 'K = [c(Fe₃O₄)·c⁴(H₂)] / [c(Fe)·c⁴(H₂O)]' },
      { key: 'C', text: 'K = c⁴(H₂O) / c⁴(H₂)' },
      { key: 'D', text: 'K = c⁴(H₂) / [c⁴(H₂O)·c(Fe)]' },
    ],
    answer: 'A',
    explanation:
      '固体（Fe、Fe₃O₄）的浓度视为常数，不写入平衡常数表达式。所以 K 只由气态的 H₂ 与 H₂O 决定，且生成物在分子上。',
    trap: '忘记“纯固体、纯液体不写入表达式”，把固相也当成可变浓度。',
  },
  {
    id: 'eq-c5',
    unitId: 'equilibrium',
    kcId: 'eq-qk',
    kind: 'concept',
    type: 'single',
    difficulty: 3,
    stem: '某温度下，反应 2SO₂(g) + O₂(g) ⇌ 2SO₃(g) 的平衡常数 K = 0.15。某一时刻测得容器中 c(SO₂) = 0.20 mol·L⁻¹、c(O₂) = 0.10 mol·L⁻¹、c(SO₃) = 0.020 mol·L⁻¹。此时该反应',
    options: [
      { key: 'A', text: '向正反应方向进行' },
      { key: 'B', text: '向逆反应方向进行' },
      { key: 'C', text: '已达到平衡状态' },
      { key: 'D', text: '无法判断进行方向' },
    ],
    answer: 'A',
    explanation:
      'Q = c²(SO₃) / [c²(SO₂)·c(O₂)] = (0.020)² / (0.20² × 0.10) = 0.10 < K = 0.15。Q < K，说明生成物还不够多，反应向正反应方向进行，直到 Q = K。',
    trap: '直接用“产物浓度低”下结论而不做 Q 与 K 的定量比较。',
  },
  {
    id: 'eq-c6',
    unitId: 'equilibrium',
    kcId: 'eq-rate-vs-shift',
    kind: 'concept',
    type: 'truefalse',
    difficulty: 2,
    stem: '判断：对于已达平衡的可逆反应，使用催化剂能提高正反应速率、降低逆反应速率，从而使平衡向正反应方向移动。',
    answer: 'F',
    explanation:
      '催化剂同等程度地加快正、逆反应速率（降低活化能），因此 v(正)、v(逆) 仍相等，平衡不移动，K 也不变。催化剂改变的是达到平衡所需的时间。',
    trap: '把“反应更快”误当成“平衡右移”，忽略了正逆速率要同步变化。',
  },
  {
    id: 'eq-c7',
    unitId: 'equilibrium',
    kcId: 'eq-rate-vs-shift',
    kind: 'concept',
    type: 'single',
    difficulty: 3,
    stem: '一定温度下，在恒容密闭容器中，反应 N₂(g) + 3H₂(g) ⇌ 2NH₃(g) 已达平衡。现向容器中充入少量氩气（Ar，不参与反应），平衡将',
    options: [
      { key: 'A', text: '向正反应方向移动' },
      { key: 'B', text: '向逆反应方向移动' },
      { key: 'C', text: '不移动' },
      { key: 'D', text: '先向正反应方向移动，后向逆反应方向移动' },
    ],
    answer: 'C',
    explanation:
      '恒容容器中充入惰性气体，各反应物、生成物的浓度都没有改变，因而 v(正)、v(逆) 均不变，平衡不移动。（若是恒压容器充惰性气体，则相当于减压，平衡会向气体分子数增多的方向移动。）',
    trap: '只记住“充入气体压强变大”，没有区分恒容与恒压，也没有回到浓度这一本质。',
  },
  {
    id: 'eq-c8',
    unitId: 'equilibrium',
    kcId: 'eq-shift',
    kind: 'concept',
    type: 'single',
    difficulty: 2,
    stem: '对于已达平衡的放热反应 A(g) + B(g) ⇌ C(g) ΔH < 0，升高温度后，下列说法正确的是',
    options: [
      { key: 'A', text: '正、逆反应速率都增大，平衡向逆反应方向移动，K 减小' },
      { key: 'B', text: '正反应速率增大，逆反应速率减小，平衡正向移动' },
      { key: 'C', text: '平衡不移动，K 不变' },
      { key: 'D', text: '正、逆反应速率都增大，平衡向正反应方向移动，K 增大' },
    ],
    answer: 'A',
    explanation:
      '升温使正、逆反应速率都增大，但吸热方向（逆反应）增大的倍数更多，因此平衡向逆反应方向移动；K 只与温度有关，放热反应升温 K 减小。',
    trap: '以为“升温只加快正反应”，没有意识到两个方向都被加快、只是程度不同。',
  },

  /* ---------------- 典型例题 ---------------- */
  {
    id: 'eq-e1',
    unitId: 'equilibrium',
    kcId: 'eq-k-meaning',
    kind: 'example',
    type: 'short',
    difficulty: 2,
    stem: '写出反应 C(s) + H₂O(g) ⇌ CO(g) + H₂(g) 的平衡常数表达式；并判断：在其他条件不变时，只增大 H₂O(g) 的浓度，K 是否改变？请简要说明。',
    answer:
      'K = c(CO)·c(H₂) / c(H₂O)。只增大 H₂O(g) 的浓度，K 不变，因为 K 只随温度改变；浓度改变会使 Q 变化、平衡移动，但平衡重新建立后 K 仍为原值。',
    keywords: ['c(CO)', 'c(H2)', 'c(H2O)', '不变|只与温度有关|只随温度'],
    explanation:
      '固体 C 不写入表达式；K 是温度的函数，改变浓度只会改变平衡时的组成，不会改变 K 的数值。',
    trap: '写成 K = c(CO)·c(H₂)/[c(H₂O)·c(C)]，或认为“加反应物使 K 变大”。',
  },
  {
    id: 'eq-e2',
    unitId: 'equilibrium',
    kcId: 'eq-conversion',
    kind: 'example',
    type: 'single',
    difficulty: 2,
    stem: '在 2 L 密闭容器中充入 4 mol SO₂ 和 2 mol O₂，一定温度下发生反应 2SO₂(g) + O₂(g) ⇌ 2SO₃(g)。达到平衡时测得 SO₃ 为 2.4 mol，则 SO₂ 的转化率为',
    options: [
      { key: 'A', text: '40%' },
      { key: 'B', text: '50%' },
      { key: 'C', text: '60%' },
      { key: 'D', text: '80%' },
    ],
    answer: 'C',
    explanation:
      '生成 2.4 mol SO₃ 需要消耗 2.4 mol SO₂，所以 SO₂ 转化率 = 2.4 / 4 × 100% = 60%。注意转化率用“消耗量 / 起始量”，与容器体积无关，不要被 2 L 干扰。',
    trap: '把浓度当成物质的量代入，或误用“平衡量 / 起始量”。',
  },
  {
    id: 'eq-e3',
    unitId: 'equilibrium',
    kcId: 'eq-kcalc',
    kind: 'example',
    type: 'single',
    difficulty: 3,
    stem: '一定温度下，在恒容容器中进行反应 H₂(g) + I₂(g) ⇌ 2HI(g)。起始时 c(H₂) = c(I₂) = 0.10 mol·L⁻¹，平衡时 c(HI) = 0.14 mol·L⁻¹。该温度下的平衡常数 K 约为',
    options: [
      { key: 'A', text: '2.2' },
      { key: 'B', text: '4.7' },
      { key: 'C', text: '21.8' },
      { key: 'D', text: '0.046' },
    ],
    answer: 'C',
    explanation:
      '三段式：c(H₂) 与 c(I₂) 各消耗 0.07 mol·L⁻¹，平衡时均为 0.10 − 0.07 = 0.03 mol·L⁻¹。K = c²(HI) / [c(H₂)·c(I₂)] = 0.14² / (0.03 × 0.03) ≈ 21.8。',
    trap: '把 0.10 直接当成平衡浓度，或分子漏掉平方。',
  },
  {
    id: 'eq-e4',
    unitId: 'equilibrium',
    kcId: 'eq-shift',
    kind: 'example',
    type: 'single',
    difficulty: 2,
    stem: '工业合成氨：N₂(g) + 3H₂(g) ⇌ 2NH₃(g) ΔH < 0。下列措施中，既能加快反应速率、又能提高 H₂ 转化率的是',
    options: [
      { key: 'A', text: '升高温度' },
      { key: 'B', text: '增大压强' },
      { key: 'C', text: '使用铁触媒' },
      { key: 'D', text: '及时分离出 NH₃' },
    ],
    answer: 'B',
    explanation:
      '增大压强：反应物浓度增大，速率加快；同时平衡向气体分子数减少的正方向移动，H₂ 转化率提高。A 升温速率加快但平衡逆向、转化率降低；C 催化剂只加快速率；D 移走产物提高转化率，但会使速率下降。',
    trap: '只看“平衡移动”而忘记题目同时要求“加快速率”，或误以为催化剂能提高转化率。',
  },
  {
    id: 'eq-e5',
    unitId: 'equilibrium',
    kcId: 'eq-k-meaning',
    kind: 'example',
    type: 'short',
    difficulty: 3,
    stem: '有同学说：“这个反应的平衡常数 K 很大，所以这个反应一定进行得很快。”请判断这种说法是否正确，并说明理由。',
    answer:
      '不正确。K 很大只说明平衡时生成物占的比例高，即反应进行的限度大（热力学趋势大）；而反应快慢由活化能、温度、浓度、催化剂等动力学因素决定。K 大的反应完全可能很慢（如常温下 H₂ 与 O₂ 混合），二者没有必然联系。',
    keywords: ['限度|进行的程度|趋势', '速率|快慢', '无关|没有必然|不一定|不表示'],
    explanation:
      '热力学解决“能不能、能到多彻底”，动力学解决“多快”。K 属于前者，速率属于后者。',
    trap: '用 K 的大小去解释反应快慢，混淆限度与速率。',
  },
];