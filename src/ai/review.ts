import type { ReviewBranch, ReviewCause, ReviewDiagnosis, ReviewRecall } from '../types';

/**
 * 讲评后复盘的演示分支引擎。
 *
 * 与主流程的苏格拉底对话一致的三条硬约束：
 * 1. 每条 AI 消息最多一个问句；
 * 2. 不给出答案、不评价对错，只把学生的话指向具体条件与依据；
 * 3. 分支只看学生自己写的原话，不做能力推断。
 */

const CONDITION_MISS_RE =
  /漏读|没读|没注意|没留意|没看到|没看清|看错|忽略|疏忽|没仔细|匆匆|急着|忘了看/;
const CONCENTRATION_RE = /浓度/;
const VOLUME_UNCHANGED_RE = /恒容|体积不变|体积没有变|容积不变|体积未变|体积始终没变/;
const PRESSURE_RE = /压强|压力|分压/;
const NO_SHIFT_RE = /不移动|没有移动|没移动/;
const DIRECTION_RE = /向右|右移|正向|正反应方向|向左|左移|逆向|逆反应方向/;

export const BRANCH_LABEL: Record<ReviewBranch, string> = {
  'reason-error': '分支 A · 记住了答案，理由对不上',
  'condition-missed': '分支 B · 概念清楚，原题漏读条件',
  clear: '分支 C · 判断和理由都成立',
  unclear: '分支 D · 记不清当时的想法',
};

/** 同一套“自报漏读条件”的判定：师生两侧、模拟数据都用它 */
export function missedCondition(basis: string): boolean {
  const t = basis.trim();
  return CONDITION_MISS_RE.test(t) && (CONCENTRATION_RE.test(t) || VOLUME_UNCHANGED_RE.test(t));
}

export function classifyBranch(recall: ReviewRecall): ReviewBranch {
  const basis = recall.basis.trim();
  if (recall.basisUnknown || basis.length < 4) return 'unclear';
  if (missedCondition(basis)) return 'condition-missed';
  if (PRESSURE_RE.test(basis) && !CONCENTRATION_RE.test(basis)) return 'reason-error';
  if (DIRECTION_RE.test(basis) && !CONCENTRATION_RE.test(basis)) return 'reason-error';
  if (NO_SHIFT_RE.test(basis) && CONCENTRATION_RE.test(basis)) return 'clear';
  return 'unclear';
}

/** 预设追问：每个分支最多 3 问，每问只有一个问号 */
const PROBES: Record<ReviewBranch, string[]> = {
  'reason-error': [
    '你是根据题目里的哪一处，判断氮气浓度变大了？',
    '题目给的条件是恒容还是恒压？',
    '容器体积始终没变的时候，充入氩气会让氮气的浓度变大吗？',
  ],
  'condition-missed': [
    '你漏掉的是题干里的哪个词？把它原样写下来。',
    '下次拿到这类题，你会先检查什么？',
    '这个检查，你打算放在读题的哪一步之前？',
  ],
  clear: [
    '你能用一句话说清“恒容”和“恒压”在这道题里的区别吗？',
    '今晚回看，你觉得这道题最容易被忽略的一步是什么？',
  ],
  unclear: [
    '先不看答案，回忆一下：你当时在题干里盯住的第一个词是什么？',
    '那个词之后，你紧接着想了什么？',
  ],
};

const CLOSING: Record<ReviewBranch, string> = {
  'reason-error': '先不下结论。你刚才说的这几句已经留在下面，等下对照变式题再看。',
  'condition-missed': '记下来。这句话会出现在你的复盘小结里。',
  clear: '好，把这两句留着，等会儿用变式题检验。',
  unclear: '没关系，记不清本身也是一种信息。先把它放在这里。',
};

export function probeCount(branch: ReviewBranch): number {
  return PROBES[branch].length;
}

/** 第 index 条追问（0 起）；越界时返回收束语 */
export function probeAt(branch: ReviewBranch, index: number): { text: string; closing: boolean } {
  const list = PROBES[branch];
  if (index < list.length) return { text: list[index], closing: false };
  return { text: CLOSING[branch], closing: true };
}

export const DIAGNOSIS_LABEL: Record<ReviewDiagnosis, string> = {
  concept: '概念理解',
  condition: '条件识别',
  reasoning: '推理步骤',
  undecided: '还没想清楚',
};

export const PRACTICE: Record<ReviewDiagnosis, string> = {
  concept: '重做一道「恒压容器充入氩气」的同类题，重点看平衡向哪边移动。',
  condition: '做 2 道只改条件的对比题：恒容充氩 vs 恒压充氩，先圈条件再判断。',
  reasoning: '按「条件 → 各组分浓度 → 平衡方向」写三步推理链，再对答案。',
  undecided: '把这道题的条件抄一遍，再补一句“这个条件改变了什么”。',
};

/** 变式是否说明了“条件如何影响反应物浓度”，师生两侧用同一套规则 */
export function explainsConcentration(text: string): boolean {
  const t = text.trim();
  if (!CONCENTRATION_RE.test(t)) return false;
  if (/浓度不变|浓度没有变|浓度未变/.test(t)) return false;
  return /增大|变大|升高|增加|翻倍|加倍|同倍|变大/.test(t);
}

export function directionCorrect(choice: string, expected: string): boolean {
  return choice === expected;
}

/** 变式/练习依据里是否说清了“条件差异”（恒容 vs 恒压） */
export function explainsCondition(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  const mentionsCondition = /恒容|恒压|体积不变|体积增大|体积变大|容积/.test(t);
  const mentionsChange = /不变|增大|减小|变大|变小|同倍|不变/.test(t);
  return mentionsCondition && mentionsChange;
}

/**
 * 由“学生自判的卡点”+“原话证据”决定练习方向。
 *
 * 学生自判优先（尊重他自己说的困难），但当他只说了笼统的“概念理解”时，
 * 用原话进一步区分两种典型情形：
 *   - 原话含“漏读/没注意恒容” → condition（练条件识别与比较）
 *   - 原话只在说“压强变大”     → concentration（练浓度变化判断）
 * 这样两个选了同一个错误选项的学生会拿到不同的练习。
 */
export function resolveCause(
  diagnosis: ReviewDiagnosis | undefined,
  branch: ReviewBranch | null,
  basis: string,
): ReviewCause {
  if (diagnosis === 'condition') return 'condition';
  if (diagnosis === 'reasoning') return 'reasoning';
  if (diagnosis === 'concept') {
    if (branch === 'condition-missed' || missedCondition(basis)) return 'condition';
    if (branch === 'reason-error') return 'concentration';
    return 'concept';
  }
  // undecided 或未作答：完全依据原话
  if (branch === 'condition-missed' || missedCondition(basis)) return 'condition';
  if (branch === 'reason-error') return 'concentration';
  return 'concept';
}

export const CAUSE_LABEL: Record<ReviewCause, string> = {
  condition: '条件识别',
  concentration: '浓度判断',
  concept: '概念理解',
  reasoning: '推理步骤',
};