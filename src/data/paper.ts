/**
 * 预置试卷：经过校对的高二化学「化学平衡」单元测验。
 *
 * ⚠️ 这是**预置试卷**，不是教师当场上传的：本轮先保证单题复盘可用，
 * 整卷上传 / 拆题核对 / 跨设备发布仍是待完成项（界面上也有标注）。
 *
 * 每题带题号，学生可以按“老师课上讲的第 N 题”直接选到。
 * linkedQuestionId 指向题库里已核对的题；没有对应的题则只有题干快照。
 */

export interface PaperQuestion {
  /** 卷面题号，例如 7 */
  no: number;
  /** 题干（学生看到的原文） */
  stem: string;
  options: { key: string; text: string }[];
  /** 题干中的关键条件，用于“条件识别”练习的对比 */
  conditions: string[];
  /** 对应题库题号；没有则说明这道题只能做“复盘”，暂无匹配练习 */
  linkedQuestionId?: string;
  /** 本题按卡点显式派发的变式 id；列表图例与实际派题共用这一份数据 */
  practices?: Partial<Record<'condition' | 'concentration' | 'concept' | 'reasoning', string>>;
  /** 该题涉及的知识点 */
  kcIds: string[];
  /** 阅卷答案，仅在教师端与本轮验收中使用，学生端提交前不展示 */
  answer: string;
  /** 一句话考点 */
  focus: string;
}

export const PRESET_PAPER = {
  id: 'paper-eq-2026-autumn',
  title: '化学平衡 · 单元测验（预置试卷）',
  subtitle: '共 8 题 · 用于期末演示',
  verifiedAt: '2026-12-03',
  note: '本卷为预置试卷，学生可按题号选择老师讲过的原题，进入与拍照上传相同的复盘流程。',
  questions: [
    {
      no: 1,
      stem: '一定温度下，在密闭的恒容容器中进行反应 N₂(g) + 3H₂(g) ⇌ 2NH₃(g)。下列叙述中能说明反应已达到平衡状态的是',
      options: [
        { key: 'A', text: '容器内 N₂、H₂、NH₃ 的浓度之比为 1∶3∶2' },
        { key: 'B', text: '单位时间内生成 1 mol N₂ 的同时生成 3 mol H₂' },
        { key: 'C', text: '容器内混合气体的平均相对分子质量不再改变' },
        { key: 'D', text: '正反应速率与逆反应速率均为零' },
      ],
      conditions: ['一定温度', '密闭', '恒容容器'],
      linkedQuestionId: 'eq-c1',
      kcIds: ['eq-state'],
      answer: 'C',
      focus: '平衡判据：变量不再改变；该反应 Δn≠0，平均相对分子质量不变可作判据',
      practices: {
        concept: 'p-state-judge',
        condition: 'p-state-judge',
        reasoning: 'p-state-judge',
        concentration: 'p-state-judge',
      },
    },
    {
      no: 2,
      stem: '一定温度下，反应 N₂(g) + 3H₂(g) ⇌ 2NH₃(g) 的平衡常数 K 的表达式是',
      options: [
        { key: 'A', text: 'K = c(NH₃) / [c(N₂)·c(H₂)]' },
        { key: 'B', text: 'K = c²(NH₃) / [c(N₂)·c³(H₂)]' },
        { key: 'C', text: 'K = [c(N₂)·c³(H₂)] / c²(NH₃)' },
        { key: 'D', text: 'K = c²(NH₃) · c(N₂) · c³(H₂)' },
      ],
      conditions: ['一定温度', '已达平衡'],
      linkedQuestionId: 'eq-c2',
      kcIds: ['eq-k-meaning'],
      answer: 'B',
      focus: '平衡常数表达式：生成物在分子、系数作指数',
      practices: {
        concept: 'p-kexpr',
        condition: 'p-kexpr',
        reasoning: 'p-kexpr',
        concentration: 'p-kexpr',
      },
    },
    {
      no: 3,
      stem: '一定温度下，在恒容密闭容器中，反应 N₂(g) + 3H₂(g) ⇌ 2NH₃(g) 已达平衡。现向容器中充入少量氩气（Ar，不参与反应），平衡将',
      options: [
        { key: 'A', text: '向正反应方向移动' },
        { key: 'B', text: '向逆反应方向移动' },
        { key: 'C', text: '不移动' },
        { key: 'D', text: '先向正反应方向移动，后向逆反应方向移动' },
      ],
      conditions: ['一定温度', '恒容密闭容器', '充入少量氩气'],
      linkedQuestionId: 'eq-c7',
      kcIds: ['eq-shift', 'eq-rate-vs-shift'],
      answer: 'C',
      focus: '恒容充惰性气体：参与反应的各气体浓度不变，平衡不移动',
      practices: {
        condition: 'p-condition-compare',
        concentration: 'p-concentration-judge',
        concept: 'p-concept-basics',
        reasoning: 'p-reasoning-chain',
      },
    },
    {
      no: 4,
      stem: '一定温度下，在恒压密闭容器中进行反应 N₂(g) + 3H₂(g) ⇌ 2NH₃(g)，反应已达平衡。现向容器中充入少量氩气（Ar，不参与反应），平衡将',
      options: [
        { key: 'A', text: '向正反应方向移动' },
        { key: 'B', text: '向逆反应方向移动' },
        { key: 'C', text: '不移动' },
        { key: 'D', text: '无法判断' },
      ],
      conditions: ['一定温度', '恒压容器', '充入少量氩气'],
      kcIds: ['eq-shift', 'eq-rate-vs-shift'],
      answer: 'B',
      focus: '恒压充惰性气体：体积增大、浓度减小，向气体分子数增多方向移动',
      practices: {
        condition: 'p-condition-reverse',
        concentration: 'p-concentration-judge',
        concept: 'p-concept-basics',
        reasoning: 'p-reasoning-chain',
      },
    },
    {
      no: 5,
      stem: '在恒容密闭容器中，反应 2NO₂(g) ⇌ N₂O₄(g)（ΔH < 0）已达平衡。其他条件不变，降低温度，重新达到平衡后，混合气体颜色',
      options: [
        { key: 'A', text: '变深' },
        { key: 'B', text: '变浅' },
        { key: 'C', text: '不变' },
        { key: 'D', text: '无法判断' },
      ],
      conditions: ['恒容', 'ΔH < 0', '降低温度'],
      kcIds: ['eq-shift'],
      answer: 'B',
      focus: '降温向放热方向移动，NO₂ 减少，颜色变浅',
      practices: {
        concept: 'p-temperature-color',
        condition: 'p-temperature-color',
        reasoning: 'p-temperature-color',
        concentration: 'p-temperature-color',
      },
    },
    {
      no: 6,
      stem: '反应 H₂(g) + I₂(g) ⇌ 2HI(g) 已达平衡。升高温度后 HI 的体积分数减小，由此可以判断',
      options: [
        { key: 'A', text: '正反应为吸热反应' },
        { key: 'B', text: '正反应为放热反应' },
        { key: 'C', text: '该反应平衡常数随温度升高而增大' },
        { key: 'D', text: '无法判断反应热效应' },
      ],
      conditions: ['已达平衡', '升高温度'],
      kcIds: ['eq-shift', 'eq-k-meaning'],
      answer: 'B',
      focus: '由现象反推反应热：升温向吸热方向移动',
      practices: {
        concept: 'p-reaction-heat',
        condition: 'p-reaction-heat',
        reasoning: 'p-reaction-heat',
        concentration: 'p-reaction-heat',
      },
    },
    {
      no: 7,
      stem: '一定温度下，在恒容密闭容器中进行反应 H₂(g) + I₂(g) ⇌ 2HI(g)。起始时 c(H₂) = c(I₂) = 0.10 mol·L⁻¹，起始时无 HI，平衡时 c(HI) = 0.14 mol·L⁻¹。该温度下的平衡常数 K 约为',
      options: [
        { key: 'A', text: '1.4' },
        { key: 'B', text: '11.7' },
        { key: 'C', text: '21.8' },
        { key: 'D', text: '0.085' },
      ],
      conditions: ['一定温度', '恒容', '起始浓度已知', '起始无 HI'],
      linkedQuestionId: 'eq-e3',
      kcIds: ['eq-kcalc', 'eq-conversion'],
      answer: 'C',
      focus: '三段式与 K 的计算',
      practices: {
        concept: 'p-kcalc',
        condition: 'p-kcalc',
        reasoning: 'p-kcalc',
        concentration: 'p-kcalc',
      },
    },
    {
      no: 8,
      stem: '工业合成氨 N₂(g) + 3H₂(g) ⇌ 2NH₃(g) ΔH < 0。某研究在同一压强下比较了两个温度：500℃ 达到平衡所需时间比 400℃ 短，但平衡时 NH₃ 的体积分数比 400℃ 低。据此，下列说法正确的是',
      options: [
        { key: 'A', text: '500℃ 时 NH₃ 的平衡转化率更高' },
        { key: 'B', text: '工业生产常选 500℃ 左右，主要是为了缩短达到平衡的时间' },
        { key: 'C', text: '升高温度使该反应的平衡常数增大' },
        { key: 'D', text: '温度对该反应的平衡没有影响' },
      ],
      conditions: ['ΔH < 0', '工业合成氨', '两组温度数据'],
      kcIds: ['eq-shift', 'eq-conversion'],
      answer: 'B',
      focus: '速率与平衡的权衡：升温缩短达平衡时间，但降低平衡产率',
      practices: {
        concept: 'p-industry',
        condition: 'p-industry',
        reasoning: 'p-industry',
        concentration: 'p-industry',
      },
    },
  ] as PaperQuestion[],
};

/** 这道题按卡点能派出的变式（列表图例与实际派题共用） */
export function paperPractices(no: number): Record<string, string> | undefined {
  return paperQuestion(no)?.practices as Record<string, string> | undefined;
}

/** 题干与选项的归一化：去空白与常见标点后比较，不用题号或 ID 猜 */
export function normalizeQuestionText(text: string): string {
  return text.replace(/\s+/g, '').replace(/[，。、；：,.;:！？!?"“”‘’（）()]/g, '');
}

/** 按内容指纹在预置卷里找同一道题；改动题干或选项后自然匹配不到 */
export function findPresetByContent(
  stem: string,
  options: { key: string; text: string }[],
): PaperQuestion | undefined {
  const s = normalizeQuestionText(stem);
  const o = options.map((x) => normalizeQuestionText(x.text)).join('|');
  return PRESET_PAPER.questions.find(
    (q) =>
      normalizeQuestionText(q.stem) === s &&
      q.options.map((x) => normalizeQuestionText(x.text)).join('|') === o,
  );
}

export function paperQuestion(no: number): PaperQuestion | undefined {
  return PRESET_PAPER.questions.find((q) => q.no === no);
}

/** 卷面上有多少题能在题库里找到匹配练习 */
export function paperCoverage() {
  const total = PRESET_PAPER.questions.length;
  const linked = PRESET_PAPER.questions.filter((q) => !!q.practices && Object.keys(q.practices).length > 0).length;
  return { total, linked, unlinked: total - linked };
}