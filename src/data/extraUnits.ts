import type { Question, Unit } from '../types';

/**
 * 精简单元题库：化学反应速率、电离平衡、氧化还原反应。
 *
 * 三个单元都按“可诊断”原则拆分知识点：每个知识点至少对应一道能区分理解水平的题目，
 * 不做“整章一个大知识点”的笼统划分。题目难度对标高考基础题，干扰项对应真实的学生错误。
 */
export const extraUnits: Unit[] = [
  /* ---------------- 化学反应速率 ---------------- */
  {
    id: 'rate',
    name: '化学反应速率',
    subtitle: '浓度变化、有效碰撞与速率定量',
    fullDemo: false,
    description:
      '精简单元：4 个知识点、5 道题，用于体验“自评—验证—反思”流程，重点诊断速率表示、条件影响与定量计算。',
    kcs: [
      {
        id: 'rate-express',
        name: '反应速率的表示与换算',
        summary:
          '用单位时间内浓度的变化表示速率；同一反应用不同物质表示时，数值之比等于化学计量数之比；固体、纯液体不用于表示速率。',
      },
      {
        id: 'rate-factor',
        name: '影响反应速率的条件',
        summary:
          '浓度、压强、温度、催化剂、接触面积如何改变速率；改变压强本质上是改变气体浓度。',
      },
      {
        id: 'rate-collision',
        name: '碰撞理论与活化能',
        summary:
          '活化分子与有效碰撞；升温提高活化分子百分数，增大浓度只提高单位体积内的活化分子数。',
      },
      {
        id: 'rate-calc',
        name: '速率的定量计算与图像',
        summary: '用 Δc/Δt 求平均速率，先除以体积、再按系数换算；图像斜率表示速率。',
      },
    ],
  },

  /* ---------------- 电离平衡 ---------------- */
  {
    id: 'ionization',
    name: '电离平衡',
    subtitle: '弱电解质、水的电离与沉淀平衡',
    fullDemo: false,
    description:
      '精简单元：4 个知识点、5 道题，用于体验“自评—验证—反思”流程，覆盖弱电解质电离、水的电离与 pH、盐类水解和沉淀溶解平衡。',
    kcs: [
      {
        id: 'ion-weak',
        name: '弱电解质的电离平衡',
        summary:
          '弱电解质部分电离、电离可逆；稀释促进电离，电离度增大而 c(H⁺) 减小；电离常数只与温度有关。',
      },
      {
        id: 'ion-water',
        name: '水的电离与 pH',
        summary:
          'Kw 只与温度有关；酸、碱抑制水的电离，能水解的盐促进水的电离；混合溶液先判断过量的一方再算 pH。',
      },
      {
        id: 'ion-salt',
        name: '盐类水解与离子浓度比较',
        summary:
          '谁弱谁水解、越弱越水解；水解程度通常很小；用电荷守恒、物料守恒排出离子浓度顺序。',
      },
      {
        id: 'ion-ksp',
        name: '沉淀溶解平衡与 Ksp',
        summary:
          'Ksp 只与温度有关；同类型难溶物 Ksp 越小越难溶；比较开始沉淀所需的离子浓度，判断沉淀生成与转化。',
      },
    ],
  },

  /* ---------------- 氧化还原反应 ---------------- */
  {
    id: 'redox',
    name: '氧化还原反应',
    subtitle: '化合价升降、电子守恒与电极反应',
    fullDemo: false,
    description:
      '精简单元：4 个知识点、5 道题，用于体验“自评—验证—反思”流程，覆盖氧化还原判断、电子转移数目、配平与原电池电极反应。',
    kcs: [
      {
        id: 'redox-identify',
        name: '氧化还原反应的判断与基本概念',
        summary:
          '判断依据是有无元素化合价升降（电子转移）；氧化剂被还原、还原剂被氧化；置换反应一定是，复分解反应一定不是。',
      },
      {
        id: 'redox-transfer',
        name: '电子转移的方向与数目',
        summary:
          '用双线桥或单线桥表示电子转移；转移电子数 = 每个原子得失电子数 × 变价原子个数；歧化反应中同一元素既升价又降价。',
      },
      {
        id: 'redox-balance',
        name: '氧化还原方程式的配平',
        summary:
          '得失电子守恒、电荷守恒、原子守恒；酸性条件补 H⁺，碱性条件补 OH⁻，缺氢缺氧时补 H₂O。',
      },
      {
        id: 'redox-cell',
        name: '原电池与电解中的电子得失',
        summary:
          '负极失电子、正极得电子；电子只走外电路，内电路靠离子定向移动；电解池阳极失电子、阴极得电子。',
      },
    ],
  },
];

export const extraQuestions: Question[] = [
  /* ================= 化学反应速率 · 概念辨析 ================= */
  {
    id: 'rate-c1',
    unitId: 'rate',
    kcId: 'rate-express',
    kind: 'concept',
    type: 'truefalse',
    difficulty: 1,
    stem: '判断：在反应 N₂(g) + 3H₂(g) ⇌ 2NH₃(g) 中，用 N₂ 和 NH₃ 表示的反应速率数值不同，但换算成同一种物质后可以比较反应的快慢。',
    answer: 'T',
    explanation:
      '同一段时间内，各物质浓度变化之比等于化学计量数之比，即 Δc(N₂) : Δc(H₂) : Δc(NH₃) = 1 : 3 : 2，所以 v(NH₃) = 2v(N₂)，数值确实不同。速率是用某一种物质来“代表”反应快慢，换算成同一种物质后就能比较；说“同一个反应”指的是反应本身，而不是要求各物质的速率数值相同。',
    trap: '把“同一个反应”当成“同一个速率数值”，看到 v(N₂) 与 v(NH₃) 不等就以为算错了，或比较速率大小时不换算。',
  },
  {
    id: 'rate-c2',
    unitId: 'rate',
    kcId: 'rate-factor',
    kind: 'concept',
    type: 'multiple',
    difficulty: 2,
    stem: '向盛有过量锌粒和 1 mol·L⁻¹ 稀硫酸的试管中分别采取下列措施，能使产生 H₂ 的速率明显加快的是（多选）',
    options: [
      { key: 'A', text: '将锌粒改为等质量的锌粉' },
      { key: 'B', text: '滴入几滴 CuSO₄ 溶液' },
      { key: 'C', text: '加入少量 NaCl 溶液' },
      { key: 'D', text: '将稀硫酸换成等体积 2 mol·L⁻¹ 的稀硫酸' },
    ],
    answer: 'ABD',
    explanation:
      'A 对：锌粉表面积大，与 H⁺ 的接触面积增大，速率加快。B 对：锌置换出铜并附着在锌表面，形成锌铜原电池，电子转移更快，析氢速率明显加快。D 对：c(H⁺) 由 1 mol·L⁻¹ 增大到 2 mol·L⁻¹，单位体积内活化分子数增多，速率加快。C 错：加入 NaCl 溶液相当于稀释硫酸，c(H⁺) 减小，速率减慢，Na⁺、Cl⁻ 并不起催化作用。',
    trap: '认为“加入电解质溶液总能加快反应”，把稀释造成的浓度下降忽略掉。',
  },
  {
    id: 'rate-c3',
    unitId: 'rate',
    kcId: 'rate-collision',
    kind: 'concept',
    type: 'single',
    difficulty: 3,
    stem: '对于反应 2SO₂(g) + O₂(g) ⇌ 2SO₃(g)，下列叙述正确的是',
    options: [
      { key: 'A', text: '升高温度，活化分子百分数增大，单位时间内有效碰撞次数增多' },
      { key: 'B', text: '缩小容器体积（增大压强），活化分子百分数增大，反应速率加快' },
      { key: 'C', text: '使用催化剂，降低正反应活化能，同时提高平衡常数' },
      { key: 'D', text: '增大 c(SO₂)，活化分子百分数增大，反应速率加快' },
    ],
    answer: 'A',
    explanation:
      'A 对：升温使分子平均动能增大，活化分子所占比例增大，有效碰撞次数增多，速率加快。B 错：缩小体积使单位体积内分子数增多，单位体积的活化分子数增多，但活化分子百分数不变。C 错：催化剂同等程度地降低正、逆反应活化能，不改变平衡常数。D 错：增大浓度只增加单位体积内的活化分子数，活化分子百分数不变。',
    trap: '分不清“活化分子百分数”与“单位体积活化分子数”，用浓度增大去解释百分数增大。',
  },

  /* ================= 化学反应速率 · 典型例题 ================= */
  {
    id: 'rate-e1',
    unitId: 'rate',
    kcId: 'rate-calc',
    kind: 'example',
    type: 'single',
    difficulty: 2,
    stem: '在 2 L 密闭容器中发生反应 2A(g) + B(g) ⇌ 2C(g)。起始时加入 4 mol A 和 2 mol B，2 s 后测得 A 剩余 2.4 mol。0—2 s 内用 B 表示的平均反应速率为',
    options: [
      { key: 'A', text: '0.1 mol·L⁻¹·s⁻¹' },
      { key: 'B', text: '0.2 mol·L⁻¹·s⁻¹' },
      { key: 'C', text: '0.4 mol·L⁻¹·s⁻¹' },
      { key: 'D', text: '0.8 mol·L⁻¹·s⁻¹' },
    ],
    answer: 'B',
    explanation:
      '先算浓度变化：Δc(A) = (4 − 2.4) mol ÷ 2 L = 0.8 mol·L⁻¹，所以 v(A) = 0.8 mol·L⁻¹ ÷ 2 s = 0.4 mol·L⁻¹·s⁻¹。再由计量数之比 v(A) : v(B) = 2 : 1，得 v(B) = 0.2 mol·L⁻¹·s⁻¹。',
    trap: '拿物质的量之差 1.6 mol 直接除以时间得到 0.8（漏掉体积和系数），或把 v(A) 当成答案。',
  },
  {
    id: 'rate-e2',
    unitId: 'rate',
    kcId: 'rate-collision',
    kind: 'example',
    type: 'short',
    difficulty: 3,
    stem: '常温下，H₂ 与 O₂ 的混合气体可以长时间共存；但点燃混合气体或加入铂石棉后，反应立即剧烈进行。请从活化分子与有效碰撞的角度解释上述现象，并说明催化剂的作用。',
    answer:
      '常温下分子平均动能低，活化分子很少，单位时间内有效碰撞次数极少，反应速率极慢，因此可以共存。点燃使温度升高，分子平均动能增大，活化分子百分数增大，有效碰撞次数剧增，反应剧烈进行。铂石棉作催化剂，降低了反应的活化能，使更多分子成为活化分子，单位时间内有效碰撞次数增多，速率显著加快；催化剂只改变反应路径，不改变反应热，也不改变平衡状态。',
    keywords: ['活化能|活化分子', '有效碰撞', '温度升高|升温|点燃', '催化剂|铂'],
    explanation:
      '关键是把“反应剧烈”落到有效碰撞频率上：升温改变分子的能量分布，使活化分子百分数增大；催化剂降低活化能门槛，使活化分子数量增多。两条路径都提高了单位时间内的有效碰撞次数，但都不改变反应物与生成物的能量差。',
    trap: '认为“点燃是把能量直接给了反应物分子，让它们变成产物”，或认为“催化剂提高了反应物分子的能量”。',
  },

  /* ================= 电离平衡 · 概念辨析 ================= */
  {
    id: 'ion-c1',
    unitId: 'ionization',
    kcId: 'ion-weak',
    kind: 'concept',
    type: 'truefalse',
    difficulty: 2,
    stem: '判断：将 0.1 mol·L⁻¹ 的 CH₃COOH 溶液加水稀释 10 倍，溶液中 c(H⁺) 变为原来的 1/10。',
    answer: 'F',
    explanation:
      '稀释使 CH₃COOH 的电离程度增大，n(H⁺) 增多；但溶液体积增大 10 倍，c(H⁺) 仍然减小，只是减小的倍数小于 10。由 c(H⁺) ≈ √(Ka·c) 可知，稀释 10 倍后 c(H⁺) 约为原来的 1/√10 ≈ 0.32 倍。只有强酸（如 HCl）稀释 10 倍，c(H⁺) 才是原来的 1/10。',
    trap: '把弱电解质当强电解质，见“稀释 10 倍”就直接把 c(H⁺) 除以 10，忽略稀释促进电离。',
  },
  {
    id: 'ion-c2',
    unitId: 'ionization',
    kcId: 'ion-water',
    kind: 'concept',
    type: 'multiple',
    difficulty: 2,
    stem: '25 ℃ 时，下列溶液中水的电离程度大于纯水的是（多选）',
    options: [
      { key: 'A', text: 'pH = 3 的 CH₃COOH 溶液' },
      { key: 'B', text: '0.1 mol·L⁻¹ 的 NH₄Cl 溶液' },
      { key: 'C', text: '0.1 mol·L⁻¹ 的 Na₂CO₃ 溶液' },
      { key: 'D', text: 'pH = 11 的 NaOH 溶液' },
    ],
    answer: 'BC',
    explanation:
      '酸、碱抑制水的电离，能水解的盐促进水的电离。A 中 H⁺ 主要由醋酸电离提供，水的电离被抑制；D 中 OH⁻ 主要由 NaOH 提供，同样被抑制。B 中 NH₄⁺ 水解结合 OH⁻，C 中 CO₃²⁻ 水解结合 H⁺，都使水的电离平衡右移，水的电离程度大于纯水。',
    trap: '只看 pH 或酸碱性，把“pH 相同的溶液”当成“水的电离程度相同”；实际要看溶质是酸、碱还是能水解的盐。',
  },
  {
    id: 'ion-c3',
    unitId: 'ionization',
    kcId: 'ion-salt',
    kind: 'concept',
    type: 'single',
    difficulty: 3,
    stem: '常温下，0.1 mol·L⁻¹ CH₃COONa 溶液中，下列离子浓度关系正确的是',
    options: [
      { key: 'A', text: 'c(Na⁺) > c(CH₃COO⁻) > c(CH₃COOH) > c(OH⁻)' },
      { key: 'B', text: 'c(Na⁺) > c(CH₃COO⁻) > c(OH⁻) > c(CH₃COOH)' },
      { key: 'C', text: 'c(CH₃COO⁻) > c(Na⁺) > c(OH⁻) > c(CH₃COOH)' },
      { key: 'D', text: 'c(Na⁺) > c(OH⁻) > c(CH₃COO⁻) > c(CH₃COOH)' },
    ],
    answer: 'B',
    explanation:
      'CH₃COO⁻ 水解程度很小，绝大部分仍以离子形式存在，故 c(Na⁺) > c(CH₃COO⁻)，且二者都远大于水解产物。水解生成的 CH₃COOH 与 OH⁻ 物质的量相等，此外水还会电离出少量 OH⁻，所以 c(OH⁻) 略大于 c(CH₃COOH)；溶液显碱性，c(OH⁻) > c(H⁺)。C 违反电荷守恒（c(Na⁺) 应大于 c(CH₃COO⁻)），D 把水解程度夸大了。',
    trap: '认为“水解产生的 CH₃COOH 与 OH⁻ 浓度相等”，或以为水解程度很大、c(CH₃COO⁻) 会小于 c(OH⁻)。',
  },

  /* ================= 电离平衡 · 典型例题 ================= */
  {
    id: 'ion-e1',
    unitId: 'ionization',
    kcId: 'ion-water',
    kind: 'example',
    type: 'single',
    difficulty: 2,
    stem: '25 ℃ 时，将 pH = 1 的盐酸与 pH = 12 的 NaOH 溶液按体积比 1 : 9 混合，所得溶液的 pH 约为',
    options: [
      { key: 'A', text: '2' },
      { key: 'B', text: '3' },
      { key: 'C', text: '7' },
      { key: 'D', text: '11' },
    ],
    answer: 'B',
    explanation:
      'pH = 1 的盐酸 c(H⁺) = 0.1 mol·L⁻¹；pH = 12 的 NaOH 溶液中 c(OH⁻) = Kw / c(H⁺) = 10⁻¹⁴ / 10⁻¹² = 0.01 mol·L⁻¹。设盐酸体积为 V，则碱体积为 9V：n(H⁺) = 0.1V mol，n(OH⁻) = 0.09V mol，酸过量 0.01V mol。混合后 c(H⁺) = 0.01V ÷ 10V = 1×10⁻³ mol·L⁻¹，pH = 3。',
    trap: '把两种溶液的 pH 直接相加除以 2，或按等体积混合处理，忽略体积比与过量计算。',
  },
  {
    id: 'ion-e2',
    unitId: 'ionization',
    kcId: 'ion-ksp',
    kind: 'example',
    type: 'short',
    difficulty: 3,
    stem: '25 ℃ 时，Ksp(AgCl) = 1.8×10⁻¹⁰，Ksp(AgI) = 8.5×10⁻¹⁷。向 c(Cl⁻) = c(I⁻) = 0.010 mol·L⁻¹ 的混合溶液中逐滴加入 AgNO₃ 溶液。请通过计算判断哪种离子先沉淀，并说明用 KI 溶液能把 AgCl 沉淀转化为 AgI 沉淀的原因。',
    answer:
      'I⁻ 先沉淀。AgCl 与 AgI 都是 1 : 1 型难溶物，Ksp 越小越难溶：使 I⁻ 开始沉淀所需 c(Ag⁺) = Ksp(AgI) / c(I⁻) = 8.5×10⁻¹⁷ ÷ 0.010 = 8.5×10⁻¹⁵ mol·L⁻¹，使 Cl⁻ 开始沉淀所需 c(Ag⁺) = Ksp(AgCl) / c(Cl⁻) = 1.8×10⁻¹⁰ ÷ 0.010 = 1.8×10⁻⁸ mol·L⁻¹，前者小得多，所以滴加 AgNO₃ 时 AgI 先析出。向 AgCl 沉淀中加入 KI 溶液，I⁻ 与溶解出的少量 Ag⁺ 结合生成更难溶的 AgI，使 AgCl 的沉淀溶解平衡不断向右移动，AgCl 逐渐转化为 AgI。',
    keywords: ['I⁻|碘离子', 'Ksp|溶度积', '先沉淀', '右移|溶解平衡|转化'],
    explanation:
      '判断谁先沉淀，要比较“开始沉淀所需的 Ag⁺ 浓度”，不能只比较 Ksp；只有当被沉淀离子浓度相同时，才可以由 Ksp 直接得出结论。沉淀转化的本质是生成溶解度更小的沉淀，使原沉淀的溶解平衡持续右移。',
    trap: '笼统地说“Ksp 小的先沉淀”而不交代离子浓度相同这一前提；或认为沉淀转化与溶解平衡无关，是“直接反应”。',
  },

  /* ================= 氧化还原反应 · 概念辨析 ================= */
  {
    id: 'redox-c1',
    unitId: 'redox',
    kcId: 'redox-identify',
    kind: 'concept',
    type: 'truefalse',
    difficulty: 1,
    stem: '判断：有单质参加的反应一定是氧化还原反应。',
    answer: 'F',
    explanation:
      '反例：3O₂ = 2O₃（或石墨转化为金刚石）。这类反应中只有同种元素的不同单质之间的转化，元素化合价没有改变，属于非氧化还原反应。判断依据只能是“有无元素化合价升降”，不能看有没有单质参加。',
    trap: '用“有没有单质”代替“有没有化合价变化”；同理“有单质生成的反应一定是氧化还原反应”也不成立。',
  },
  {
    id: 'redox-c2',
    unitId: 'redox',
    kcId: 'redox-transfer',
    kind: 'concept',
    type: 'multiple',
    difficulty: 3,
    stem: '在反应 3Cl₂ + 6KOH = 5KCl + KClO₃ + 3H₂O 中，下列说法正确的是（多选）',
    options: [
      { key: 'A', text: 'Cl₂ 既是氧化剂又是还原剂' },
      { key: 'B', text: '每消耗 3 mol Cl₂，转移电子 5 mol' },
      { key: 'C', text: '氧化产物与还原产物的物质的量之比为 1 : 5' },
      { key: 'D', text: '被氧化的氯原子与被还原的氯原子个数比为 5 : 1' },
    ],
    answer: 'ABC',
    explanation:
      '6 个氯原子中，1 个由 0 价升到 +5 价（生成 KClO₃），5 个由 0 价降到 −1 价（生成 KCl）。升价总数 1×5 = 5，降价总数 5×1 = 5，所以每消耗 3 mol Cl₂ 转移 5 mol 电子；Cl₂ 既作氧化剂又作还原剂，属于歧化反应；KClO₃ 是氧化产物、KCl 是还原产物，物质的量之比为 1 : 5。D 把两个比例说反了。',
    trap: '认为“3 mol Cl₂ 中 6 个氯原子都变价，所以转移 6 mol 电子”，或把氧化产物与还原产物的比例记反。',
  },
  {
    id: 'redox-c3',
    unitId: 'redox',
    kcId: 'redox-identify',
    kind: 'concept',
    type: 'single',
    difficulty: 2,
    stem: '在反应 2KMnO₄ + 16HCl(浓) = 2KCl + 2MnCl₂ + 5Cl₂↑ + 8H₂O 中，被氧化的元素和被还原的元素分别是',
    options: [
      { key: 'A', text: '氯元素、锰元素' },
      { key: 'B', text: '锰元素、氯元素' },
      { key: 'C', text: '氯元素、氯元素' },
      { key: 'D', text: '锰元素、氧元素' },
    ],
    answer: 'A',
    explanation:
      'Mn 由 +7 价降到 +2 价，被还原；Cl 由 −1 价升到 0 价，被氧化。注意 16 mol HCl 中只有 10 mol 的氯被氧化成 5 mol Cl₂，另外 6 mol 氯仍以 −1 价进入 KCl 和 MnCl₂，这部分 HCl 只起酸的作用。氧元素全程为 −2 价，没有变化。',
    trap: '认为“HCl 中的氯全部被氧化”，或看到 KMnO₄ 就以为氧被氧化；也常把“被氧化”与“作氧化剂”对应错。',
  },

  /* ================= 氧化还原反应 · 典型例题 ================= */
  {
    id: 'redox-e1',
    unitId: 'redox',
    kcId: 'redox-balance',
    kind: 'example',
    type: 'single',
    difficulty: 2,
    stem: '配平离子方程式：__MnO₄⁻ + __Fe²⁺ + __H⁺ = __Mn²⁺ + __Fe³⁺ + __H₂O，其中 H⁺ 的化学计量数是',
    options: [
      { key: 'A', text: '4' },
      { key: 'B', text: '5' },
      { key: 'C', text: '8' },
      { key: 'D', text: '16' },
    ],
    answer: 'C',
    explanation:
      'MnO₄⁻ 中 Mn 由 +7 价降到 +2 价，得 5 个电子；每个 Fe²⁺ 由 +2 价升到 +3 价，失 1 个电子，故 Fe²⁺ 的系数为 5。由电荷守恒：左边 −1 + 5×2 + x = 9 + x，右边 2 + 5×3 = 17，得 x = 8。再由氢、氧守恒补 4H₂O，配平结果为 MnO₄⁻ + 5Fe²⁺ + 8H⁺ = Mn²⁺ + 5Fe³⁺ + 4H₂O。',
    trap: '只按原子个数凑系数、不做电荷守恒，或把 Fe²⁺ 的系数当成 1，从而把 H⁺ 算成 16。',
  },
  {
    id: 'redox-e2',
    unitId: 'redox',
    kcId: 'redox-cell',
    kind: 'example',
    type: 'short',
    difficulty: 3,
    stem: '以锌片和铜片为电极、稀硫酸为电解质溶液组成原电池。请写出负极和正极的电极反应式，说明电子在外电路中的流向，并指出溶液中 H⁺ 的移动方向。',
    answer:
      '负极（Zn）：Zn - 2e⁻ = Zn²⁺；正极（Cu）：2H⁺ + 2e⁻ = H₂↑。电子由锌片经外电路流向铜片，电流方向与电子流向相反。溶液中 H⁺ 向正极（铜片）移动，在铜片表面得电子生成 H₂。',
    keywords: ['Zn-2e|锌失去电子', '2H++2e|H+得电子', '由锌|流向铜|锌到铜', '正极|铜片'],
    explanation:
      '原电池中负极发生氧化反应（失电子），正极发生还原反应（得电子）。电子只在外电路中移动，不能进入电解质溶液；内电路靠离子定向移动导电，阳离子移向正极。锌比铜活泼，所以锌是负极。',
    trap: '把负极写成“得电子”、正极写成“失电子”；或认为电子通过溶液从锌片流向铜片，忽略溶液靠离子导电。',
  },
];