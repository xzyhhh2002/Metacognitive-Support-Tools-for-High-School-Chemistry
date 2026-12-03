import { getUnit } from './index';

/**
 * 「讲评后错题复盘」案例定义。
 *
 * 只借用题库中已有的一道题（eq-c7），不改动原题与判分逻辑；
 * 新增的是“讲评之后”这一段：先还原学生当时的想法，再用一道变式检验。
 */

/** 原题：恒温恒容充入氩气 */
export const REVIEW_SOURCE_ID = 'eq-c7';

/** 变式：同温压缩容器体积（已预先核对） */
export const REVIEW_VARIANT = {
  id: 'rv-variant-compress',
  verified: true,
  stem: '同温下，把上述已达平衡的容器体积压缩为原来的一半，其他条件不变，平衡将',
  options: [
    { key: 'A', text: '向正反应方向移动' },
    { key: 'B', text: '向逆反应方向移动' },
    { key: 'C', text: '不移动' },
    { key: 'D', text: '先向正反应方向移动，后向逆反应方向移动' },
  ],
  answer: 'A',
  /** 提交后才展示 */
  explanation:
    '体积减半后，N₂、H₂、NH₃ 的浓度同时增大，Q 变小、Q < K，平衡向气体分子数减少的方向（正反应方向）移动。',
  contrast:
    '两题的共同点是“总压强都变大”；区别在于：充氩气时各组分浓度不变，压缩体积时各组分浓度同倍增大。',
};

/** 解题步骤清单，用于“哪一步最没把握”和“核对步骤” */
export const REVIEW_STEPS = [
  { id: 's1', label: '读懂条件：恒温、恒容（体积不变）' },
  { id: 's2', label: '判断充入氩气后各组分浓度是否变化' },
  { id: 's3', label: '由浓度变化判断平衡移动方向' },
  { id: 's4', label: '排除“总压变大就一定移动”的直觉' },
];

/** 本题涉及的知识点（沿用单元题库中的定义） */
export function reviewKcs() {
  const unit = getUnit('equilibrium');
  return unit ? unit.kcs : [];
}

/** 本案例默认被认为相关的知识点，用于核对时的“参考答案”提示（不判对错） */
export const REVIEW_KEY_KCS = ['eq-shift', 'eq-rate-vs-shift'];

export const REVIEW_SCENARIO =
  '老师今天课上已经讲评过这道题。现在晚自习，你自己把它翻出来再看一遍——不用重做，先把当时是怎么想的说清楚。';

export const REVIEW_CASE_ID = 'eq-c7-argon';