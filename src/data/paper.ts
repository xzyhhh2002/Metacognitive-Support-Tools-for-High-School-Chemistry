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
      stem: '一定温度下，在恒容密闭容器中进行反应 H₂(g) + I₂(g) ⇌ 2HI(g)。下列叙述中能说明反应已达到平衡状态的是',
      options: [
        { key: 'A', text: '容器内压强不再随时间改变' },
        { key: 'B', text: '混合气体的平均摩尔质量不再改变' },
        { key: 'C', text: '各组分浓度不再随时间改变' },
        { key: 'D', text: '单位时间内生成 1 mol H₂ 的同时消耗 1 mol I₂' },
      ],
      conditions: ['一定温度', '恒容密闭容器', '反应前后气体分子数不变'],
      linkedQuestionId: 'eq-c1',
      kcIds: ['eq-state'],
      answer: 'C',
      focus: '平衡判据：变量不再改变；Δn=0 时压强与平均摩尔质量不能作判据',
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
      stem: '在恒容密闭容器中，反应 2NO₂(g) ⇌ N₂O₄(g)（ΔH < 0）已达平衡。其他条件不变，升高温度，重新达到平衡后，混合气体颜色',
      options: [
        { key: 'A', text: '变深' },
        { key: 'B', text: '变浅' },
        { key: 'C', text: '不变' },
        { key: 'D', text: '无法判断' },
      ],
      conditions: ['恒容', 'ΔH < 0', '升高温度'],
      kcIds: ['eq-shift'],
      answer: 'A',
      focus: '升温向吸热方向移动，NO₂ 增多，颜色变深',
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
      stem: '一定温度下，在恒容密闭容器中进行反应 H₂(g) + I₂(g) ⇌ 2HI(g)。起始时 c(H₂) = c(I₂) = 0.20 mol·L⁻¹，起始时无 HI，平衡时 c(HI) = 0.20 mol·L⁻¹。该温度下的平衡常数 K 约为',
      options: [
        { key: 'A', text: '2.0' },
        { key: 'B', text: '4.0' },
        { key: 'C', text: '8.0' },
        { key: 'D', text: '0.25' },
      ],
      conditions: ['一定温度', '恒容', '起始浓度已知', '起始无 HI'],
      linkedQuestionId: 'eq-e3',
      kcIds: ['eq-kcalc', 'eq-conversion'],
      answer: 'B',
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
      stem: '工业合成氨 N₂(g) + 3H₂(g) ⇌ 2NH₃(g) ΔH < 0。下列关于工业生产条件选择的说法，正确的是',
      options: [
        { key: 'A', text: '温度越高，平衡转化率越高' },
        { key: 'B', text: '增大压强有利于提高 NH₃ 的产率' },
        { key: 'C', text: '使用催化剂可以改变平衡常数' },
        { key: 'D', text: '及时分离出 NH₃ 会使平衡逆向移动' },
      ],
      conditions: ['ΔH < 0', '工业合成氨'],
      kcIds: ['eq-shift', 'eq-conversion'],
      answer: 'B',
      focus: '平衡移动原理的工业应用',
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

export function paperQuestion(no: number): PaperQuestion | undefined {
  return PRESET_PAPER.questions.find((q) => q.no === no);
}

/** 卷面上有多少题能在题库里找到匹配练习 */
export function paperCoverage() {
  const total = PRESET_PAPER.questions.length;
  const linked = PRESET_PAPER.questions.filter((q) => !!q.practices && Object.keys(q.practices).length > 0).length;
  return { total, linked, unlinked: total - linked };
}