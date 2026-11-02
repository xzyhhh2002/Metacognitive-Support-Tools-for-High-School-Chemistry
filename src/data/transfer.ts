import type { Question } from '../types';

/**
 * 无 AI 迁移测试题池。
 *
 * 与“知识验证”模块的题目不重复：学生没有见过这些题，也没有 AI 提示，
 * 因此可以初步观察他是否能把刚形成的反思习惯迁移到新问题上。
 */
export const transferQuestions: Question[] = [
  {
    id: 'tr-1',
    unitId: 'equilibrium',
    kcId: 'eq-kcalc',
    kind: 'example',
    type: 'single',
    difficulty: 3,
    stem: '一定温度下，在恒容密闭容器中发生反应 2NO₂(g) ⇌ N₂O₄(g)。起始时 c(NO₂) = 0.20 mol·L⁻¹，平衡时 c(N₂O₄) = 0.060 mol·L⁻¹。该温度下的平衡常数 K 为',
    options: [
      { key: 'A', text: '0.94' },
      { key: 'B', text: '3.75' },
      { key: 'C', text: '9.4' },
      { key: 'D', text: '18.8' },
    ],
    answer: 'C',
    explanation:
      '生成 0.060 mol·L⁻¹ N₂O₄ 消耗 0.12 mol·L⁻¹ NO₂，平衡时 c(NO₂) = 0.20 − 0.12 = 0.08 mol·L⁻¹。K = c(N₂O₄) / c²(NO₂) = 0.060 / 0.08² = 0.060 / 0.0064 ≈ 9.4。',
    trap: '平衡浓度仍用起始值 0.20，或把 c²(NO₂) 写成 2c(NO₂)。',
  },
  {
    id: 'tr-2',
    unitId: 'equilibrium',
    kcId: 'eq-shift',
    kind: 'example',
    type: 'single',
    difficulty: 2,
    stem: '对于已达平衡的反应 CO(g) + H₂O(g) ⇌ CO₂(g) + H₂(g) ΔH < 0，在恒容条件下升高温度，下列说法正确的是',
    options: [
      { key: 'A', text: '正、逆反应速率都增大，平衡向逆反应方向移动，K 减小' },
      { key: 'B', text: '正、逆反应速率都增大，平衡向正反应方向移动，K 增大' },
      { key: 'C', text: '正、逆反应速率都减小，平衡向正反应方向移动' },
      { key: 'D', text: '平衡不移动，因为反应前后气体分子数相等' },
    ],
    answer: 'A',
    explanation:
      '升温使正、逆速率都增大；该反应放热，逆反应是吸热方向，升温平衡逆向移动，K 减小。注意“反应前后气体分子数相等”只说明改变压强时平衡不移动，与温度无关。',
    trap: '用“气体分子数相等”去解释温度的影响，把不同条件的作用机制混在一起。',
  },
  {
    id: 'tr-3',
    unitId: 'equilibrium',
    kcId: 'eq-shift',
    kind: 'concept',
    type: 'short',
    difficulty: 3,
    stem: '工业合成氨反应 N₂(g) + 3H₂(g) ⇌ 2NH₃(g) ΔH < 0。从化学平衡的角度看，温度越低越有利于氨的生成，但实际生产中选择 400—500 ℃ 的中等温度。请解释这样选择的原因。',
    answer:
      '降温有利于平衡向正反应方向移动、提高氨的产率；但温度过低时反应速率太慢，达到平衡所需时间过长，而且铁触媒在较低温度下活性不足。因此实际选择 400—500 ℃，是在“平衡转化率”与“反应速率、催化剂活性”之间折中。',
    keywords: ['放热|正反应放热|降温有利', '速率|反应太慢|达到平衡', '催化剂|活性|触媒'],
    explanation:
      '这是“限度与速率折中”的经典案例：热力学最优不等于生产最优。回答时必须同时提到转化率、速率（或催化剂活性）两个方面。',
    trap: '只答“温度低有利于平衡”或只答“温度高速率快”，缺少折中意识。',
  },
];