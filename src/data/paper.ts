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
      stem: '对于已达平衡的可逆反应，下列叙述中能说明反应一定达到平衡状态的是',
      options: [
        { key: 'A', text: '反应物与生成物的浓度相等' },
        { key: 'B', text: '正、逆反应速率都为零' },
        { key: 'C', text: '各物质的浓度不再随时间改变' },
        { key: 'D', text: '容器内总压强不再改变' },
      ],
      conditions: ['已达平衡', '可逆反应'],
      linkedQuestionId: 'eq-c1',
      kcIds: ['eq-state'],
      answer: 'C',
      focus: '平衡状态的判据',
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
      focus: '平衡常数表达式',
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
      focus: '恒容充惰性气体：浓度不变，平衡不移动',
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
      focus: '恒压充惰性气体：相当于减压，向气体分子数增多方向移动',
    },
    {
      no: 5,
      stem: '一定温度下，在恒容密闭容器中发生反应 2NO₂(g) ⇌ N₂O₄(g)（ΔH < 0）。达到平衡后，下列操作能使混合气体颜色变深的是',
      options: [
        { key: 'A', text: '压缩容器体积' },
        { key: 'B', text: '升高温度' },
        { key: 'C', text: '充入少量 N₂O₄' },
        { key: 'D', text: '加入催化剂' },
      ],
      conditions: ['一定温度', '恒容', 'ΔH < 0'],
      kcIds: ['eq-shift', 'eq-rate-vs-shift'],
      answer: 'A',
      focus: '浓度与温度对平衡的影响方向',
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
      focus: '温度对平衡的影响与反应热',
    },
    {
      no: 7,
      stem: '一定温度下，在恒容密闭容器中进行反应 H₂(g) + I₂(g) ⇌ 2HI(g)。起始时 c(H₂) = c(I₂) = 0.10 mol·L⁻¹，平衡时 c(HI) = 0.14 mol·L⁻¹。该温度下的平衡常数 K 约为',
      options: [
        { key: 'A', text: '1.4' },
        { key: 'B', text: '11.7' },
        { key: 'C', text: '49' },
        { key: 'D', text: '0.085' },
      ],
      conditions: ['一定温度', '恒容', '起始浓度已知'],
      linkedQuestionId: 'eq-e3',
      kcIds: ['eq-kcalc', 'eq-conversion'],
      answer: 'B',
      focus: '三段式与 K 的计算',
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
    },
  ] as PaperQuestion[],
};

export function paperQuestion(no: number): PaperQuestion | undefined {
  return PRESET_PAPER.questions.find((q) => q.no === no);
}

/** 卷面上有多少题能在题库里找到匹配练习 */
export function paperCoverage() {
  const total = PRESET_PAPER.questions.length;
  const linked = PRESET_PAPER.questions.filter((q) => !!q.linkedQuestionId).length;
  return { total, linked, unlinked: total - linked };
}