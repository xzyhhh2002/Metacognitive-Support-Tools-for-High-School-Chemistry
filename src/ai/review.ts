import type { ReviewBranch, ReviewCause, ReviewDiagnosis, ReviewRecall } from '../types';
import type { ReviewTopic, SubjectProfile } from './subject';
import { subjectNoun, subjectPair } from './subject';
import { parseStatements } from './basisJudge';

/**
 * 讲评后复盘的演示分支引擎。
 *
 * 与主流程的苏格拉底对话一致的三条硬约束：
 * 1. 每条 AI 消息最多一个问句；
 * 2. 不给出答案、不评价对错，只把学生的话指向具体条件与依据；
 * 3. 分支只看学生自己写的原话，不做能力推断。
 *
 * 追问不再写死“氮气/氩气”：先由 analyzeSubject 取出这道题的物质与条件，
 * 再按题型套模板；题型未知时退回通用问法。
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
  'condition-missed': '分支 B · 你提到漏读了条件，先验证一下',
  clear: '分支 C · 判断和理由都成立',
  unclear: '分支 D · 按你的原话接着问',
};

/** 学生主动选了「记不清」时才用这句；规则分不出来时不能用它 */
export const UNSure_LABEL = '分支 D · 你当时记不清';

/**
 * 规则能否把这段话归类。
 * 注意：不能只看 classifyBranch 的返回值——它把“学生选了记不清”和“规则分不出来”
 * 都归到 unclear。这里单独判断，避免系统把自己的无能说成学生记不清。
 */
export function isUnclassified(recall: ReviewRecall): boolean {
  return !recall.basisUnknown && recall.basis.trim().length >= 4 && classifyBranch(recall) === 'unclear';
}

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

/**
 * 预设追问：每个分支最多 3 问，每问只有一个问号；按题型与本题物质生成。
 *
 * basis 是学生原话：当规则分不出类别（unclear 且学生没选“记不清”）时，
 * 追问必须先复述他的原话再往下问，不能装作他“记不清”。
 */
export function probesFor(
  topic: ReviewTopic,
  branch: ReviewBranch,
  profile: SubjectProfile,
  basis = '',
): string[] {
  const noun = subjectNoun(profile);
  const pair = subjectPair(profile);
  const quote = basis.trim();
  const hasQuote = quote.length >= 4;

  // 规则未能分类：承接原话，问“这一步和题目条件怎么对上”
  if (branch === 'unclear' && hasQuote) {
    return [
      `你说“${quote.slice(0, 40)}”。这一步和题目给的条件是怎么对上的？`,
      '按你刚才的说法，最后应该得出什么结论？',
    ];
  }

  if (topic === 'dilution') {
    return branch === 'unclear'
      ? ['先回忆一下：你当时用的是哪一个公式？', '公式里的体积，你代的是稀释前还是稀释后的？']
      : [
          '你当时用的是哪一个公式或关系式？',
          '题目里的“浓度”指稀释前还是稀释后？',
          `算 ${noun} 的物质的量时，你确认过它没有变吗？`,
        ];
  }

  if (topic === 'temperature') {
    return branch === 'unclear'
      ? ['回忆一下：你当时盯住的是温度，还是浓度？', '那个判断之后，你紧接着用了哪条规律？']
      : [
          `你判断的时候，看的是 ${noun} 的浓度变化，还是平衡常数随温度的变化？`,
          '这道题是直接给了 ΔH，还是要由现象反推反应热？',
          '升温时正逆反应速率都变大，为什么平衡还会移动？',
        ];
  }

  if (topic === 'qk') {
    return branch === 'unclear'
      ? ['回忆一下：你当时先算的是 Q 还是 K？', '算出来之后，你拿它和什么比较？']
      : [
          `你算 Q 的时候，代入的是哪几个物质的浓度？`,
          `题给的 K 对应的是平衡状态，这一点你当时确认了吗？`,
          `Q 和 K 比完之后，你判断 ${noun} 的变化用的是哪条规则？`,
        ];
  }

  if (topic === 'volume') {
    return branch === 'unclear'
      ? ['回忆一下：你当时先看的是体积还是压强？', '看完之后，你想到了哪条规律？']
      : [
          `压缩体积以后，${noun} 的浓度变了吗？`,
          '你先比较的是浓度商，还是总压强？',
          `体积变化和 ${pair} 的浓度变化，你是怎么联系起来的？`,
        ];
  }

  if (topic === 'inert-p') {
    return branch === 'condition-missed'
      ? ['你漏掉的是题干里的哪个词？把它原样写下来。', '下次拿到这类题，你会先检查什么？', '这个检查，你打算放在读题的哪一步之前？']
      : branch === 'unclear'
        ? ['回忆一下：你当时在题干里盯住的第一个词是什么？', '那个词之后，你紧接着想了什么？']
        : [
            '恒压容器充入惰性气体以后，容器体积会怎么变？',
            `体积这样变，${noun} 的浓度是变大还是变小？`,
            `浓度这样变，平衡该往哪边移动？`,
          ];
  }

  if (topic === 'inert-v') {
    return branch === 'reason-error'
      ? [
          `你是根据题目里的哪一处，判断${noun}浓度变大了？`,
          '题目给的条件是恒容还是恒压？',
          `容器体积始终没变的时候，充入惰性气体会让${noun}的浓度变大吗？`,
        ]
      : branch === 'condition-missed'
        ? ['你漏掉的是题干里的哪个词？把它原样写下来。', '下次拿到这类题，你会先检查什么？', '这个检查，你打算放在读题的哪一步之前？']
        : branch === 'clear'
          ? [
              '你能用一句话说清“恒容”和“恒压”在这道题里的区别吗？',
              '今晚回看，你觉得这道题最容易被忽略的一步是什么？',
            ]
          : ['先不看答案，回忆一下：你当时在题干里盯住的第一个词是什么？', '那个词之后，你紧接着想了什么？'];
  }

  // 题型未知：通用问法，只依赖题干，不假装懂题意
  return branch === 'condition-missed'
    ? ['你漏掉的是题干里的哪个词？把它原样写下来。', '下次拿到这类题，你会先检查什么？']
    : branch === 'reason-error'
      ? [
          '你是根据题干里的哪一处，得出这个判断的？',
          `这道题的条件是“${profile.condition}”，你当时注意到了吗？`,
          '如果要向同学解释你的判断，你会先说什么？',
        ]
      : ['先不看答案，回忆一下：你当时最先看题干里的哪一句？', '那句话之后，你紧接着做了什么判断？'];
}

const CLOSING: Record<ReviewBranch, string> = {
  'reason-error': '先不下结论。你刚才说的这几句已经留在下面，等下对照练习题再看。',
  'condition-missed': '记下来。这句话会出现在你的复盘小结里。',
  clear: '好，把这两句留着，等会儿用练习题检验。',
  // 只有在学生主动选“记不清”时才会用到这句（见 closingFor）
  unclear: '没关系，记不清本身也是一种信息。先把它放在这里。',
};

/**
 * 收束语：不能对“说清了理由”的学生说“记不清”。
 * 系统分不出类但学生写了内容时，改用中性承接，并把判断交还给学生。
 */
export function closingFor(branch: ReviewBranch, basisUnknown: boolean, basis = ''): string {
  if (branch === 'unclear' && !basisUnknown && basis.trim().length >= 4) {
    return '这句已经留下了。下面由你自己判断：这次的困难主要出在哪里？';
  }
  return CLOSING[branch];
}

export function probeCount(
  topic: ReviewTopic,
  branch: ReviewBranch,
  profile: SubjectProfile,
  basis = '',
): number {
  return probesFor(topic, branch, profile, basis).length;
}

/** 第 index 条追问（0 起）；越界时返回收束语 */
export function probeAt(
  topic: ReviewTopic,
  branch: ReviewBranch,
  profile: SubjectProfile,
  index: number,
  basis = '',
): { text: string; closing: boolean } {
  const list = probesFor(topic, branch, profile, basis);
  if (index < list.length) return { text: list[index], closing: false };
  // 收束语要看学生是“真记不清”还是“系统没分类”，见 closingFor
  return { text: closingFor(branch, false, basis), closing: true };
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

/**
 * 依据判定的三档结果。
 *
 * 旧的 explainsConcentration 只看“有没有出现增大”，会把
 * 「各反应物的浓度并没有增大」判成“说清了浓度变化”——这是错的。
 * 这里显式区分否定、矛盾与说不准，界面据此给不同反馈。
 */
export type BasisVerdict = 'clear' | 'opposite' | 'vague' | 'empty';

export interface BasisJudgement {
  verdict: BasisVerdict;
  /** 给学生看的一句话，不评价对错人格，只说这句话是否足以支撑判断 */
  label: string;
  /** 是否需要学生再检查一步 */
  needsCheck: boolean;
}

const NEGATED_INCREASE =
  /并没有?(增大|变大|升高|增加)|没有(增大|变大|升高|增加)|不(会)?(增大|变大|升高|增加)|未(增大|变大|升高|增加)|反而(减小|变小|降低|减少)|浓度(不变|没有变|未变)/;

const HEDGE = /只知道|不确定|说不好|大概|可能|也许|反正|应该是|好像是|不清楚/;

/** 判断“浓度会怎样变”这类依据是否真的说清了 */
export function judgeConcentrationBasis(text: string): BasisJudgement {
  const t = text.trim();
  if (!t) return { verdict: 'empty', label: '还没有写依据', needsCheck: true };
  if (!CONCENTRATION_RE.test(t)) {
    if (HEDGE.test(t) || PRESSURE_RE.test(t)) {
      return {
        verdict: 'vague',
        label: '还没说到各组分浓度，只凭压强不足以判断',
        needsCheck: true,
      };
    }
    return { verdict: 'vague', label: '还没说到各组分浓度', needsCheck: true };
  }
  if (NEGATED_INCREASE.test(t)) {
    return {
      verdict: 'opposite',
      label: '这句话和事实相反：压缩体积时反应物浓度是增大的',
      needsCheck: true,
    };
  }
  if (HEDGE.test(t)) {
    return { verdict: 'vague', label: '还不太确定，再想一想浓度到底怎么变', needsCheck: true };
  }
  if (/增大|变大|升高|增加|翻倍|加倍|同倍/.test(t)) {
    return { verdict: 'clear', label: '说清了浓度变化', needsCheck: false };
  }
  return { verdict: 'vague', label: '提到了浓度，但没说清变大还是变小', needsCheck: true };
}

/** 判断“条件差异（恒容 / 恒压）”这类依据是否说清 */
export function judgeConditionBasis(text: string): BasisJudgement {
  const t = text.trim();
  if (!t) return { verdict: 'empty', label: '还没有写依据', needsCheck: true };
  const mentionsCondition = /恒容|恒压|体积不变|体积增大|体积变大|容积/.test(t);
  const mentionsChange = /不变|增大|减小|变大|变小|同倍/.test(t);
  if (mentionsCondition && mentionsChange) {
    return { verdict: 'clear', label: '说清了条件差异', needsCheck: false };
  }
  if (HEDGE.test(t)) return { verdict: 'vague', label: '还不太确定，再对一下两个条件的差别', needsCheck: true };
  if (mentionsCondition) return { verdict: 'vague', label: '提到了条件，但没说清它对浓度的影响', needsCheck: true };
  return { verdict: 'vague', label: '还没说清恒容和恒压的差别', needsCheck: true };
}

export function judgeBasis(text: string, check: 'concentration' | 'condition'): BasisJudgement {
  return check === 'concentration' ? judgeConcentrationBasis(text) : judgeConditionBasis(text);
}

/** 变式是否说明了“条件如何影响反应物浓度”，师生两侧用同一套规则 */
export function explainsConcentration(text: string): boolean {
  return judgeConcentrationBasis(text).verdict === 'clear';
}

export function directionCorrect(choice: string, expected: string): boolean {
  return choice === expected;
}

/** 变式/练习依据里是否说清了“条件差异”（恒容 vs 恒压） */
export function explainsCondition(text: string): boolean {
  return judgeConditionBasis(text).verdict === 'clear';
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
  verified?: 'consistent' | 'contradicted' | 'unclear',
): ReviewCause {
  // 学生明确选择的困难优先，不被规则改写。
  // 只有「还没想清楚」时，才用后续回答的证据给建议。
  if (diagnosis === 'condition') return 'condition';
  if (diagnosis === 'reasoning') return 'reasoning';
  if (diagnosis === 'concept') return 'concept';
  if (verified === 'consistent') return 'condition';
  if (verified === 'contradicted') return 'concentration';
  if (verified === 'unclear') return 'concept';
  if (branch === 'condition-missed' || missedCondition(basis)) return 'condition';
  if (branch === 'reason-error') return 'concentration';
  return 'concept';
}

/** 系统根据追问证据给出的建议，用于在界面上与学生选择并列显示 */
export function suggestCause(
  verified: 'consistent' | 'contradicted' | 'unclear' | undefined,
): ReviewCause | null {
  if (verified === 'consistent') return 'condition';
  if (verified === 'contradicted') return 'concentration';
  if (verified === 'unclear') return 'concept';
  return null;
}

export const CAUSE_LABEL: Record<ReviewCause, string> = {
  condition: '条件识别',
  concentration: '浓度判断',
  concept: '概念理解',
  reasoning: '推理步骤',
};
/* ------------------------------------------------------------------ */
/* 追问的动态调整（P1-02）                                              */
/* ------------------------------------------------------------------ */


export type AnswerSignal =
  | 'consistent' // 新回答支持“条件不变时浓度不变”等正确判断
  | 'contradicts' // 新回答给出与题目事实相反的变化
  | 'mixed' // 前后说法互相矛盾，或既有对齐又有冲突
  | 'pressure-only' // 只谈总压，没落到浓度
  | 'hedge' // 明确表示不确定
  | 'other';

export interface EvidenceState {
  verified?: 'consistent' | 'contradicted' | 'unclear';
  statements?: { variable: string; dir: string }[];
  /** 已连续说「不知道」的次数；第二次起允许跳过 */
  hedges?: number;
}

const HEDGE_RE = /不确定|不清楚|说不好|不知道|记不清|可能|大概|也许/;
const PRESSURE_ONLY_RE = /压强|总压|压力/;

/** 各情境的预期方向；没有列出的情境只做通用处理 */
const EXPECT_BY_TOPIC: Record<string, Record<string, string>> = {
  'inert-v': { volume: 'same', concentration: 'same', amount: 'same', shift: 'none' },
  'inert-p': { volume: 'up', concentration: 'down', amount: 'same', shift: 'reverse' },
  volume: { volume: 'down', concentration: 'up', amount: 'same', shift: 'forward' },
};

function normDir(dir: string): string {
  return dir === 'none' ? 'same' : dir;
}

function sameDir(expected: string, actual: string): boolean {
  return normDir(expected) === normDir(actual);
}

interface Analysis {
  matched: string[];
  mismatched: string[];
  conflicts: string[];
  statements: { variable: string; dir: string }[];
}

function analyzeStatements(topic: ReviewTopic, statements: { variable: string; dir: string }[]): Analysis {
  const expected = EXPECT_BY_TOPIC[topic];
  const matched: string[] = [];
  const mismatched: string[] = [];
  const conflicts: string[] = [];
  if (!expected) return { matched, mismatched, conflicts, statements };

  const byVar = new Map<string, Set<string>>();
  for (const s of statements) {
    if (!byVar.has(s.variable)) byVar.set(s.variable, new Set());
    byVar.get(s.variable)!.add(s.dir);
  }
  for (const [v, dirs] of byVar) {
    if (dirs.size > 1) conflicts.push(v);
    const exp = expected[v];
    if (!exp) continue;
    for (const d of dirs) {
      if (sameDir(exp, d)) {
        if (!matched.includes(v)) matched.push(v);
      } else if (!mismatched.includes(v)) {
        mismatched.push(v);
      }
    }
  }
  return { matched, mismatched, conflicts, statements };
}

function mergeStatements(
  prior: { variable: string; dir: string }[],
  next: { variable: string; dir: string }[],
): { variable: string; dir: string }[] {
  const out = [...prior];
  for (const s of next) {
    if (!out.some((p) => p.variable === s.variable && p.dir === s.dir)) out.push(s);
  }
  return out;
}

/** 兼容旧调用：只看这句话本身落在哪一类 */
export function classifyAnswer(text: string, topic?: ReviewTopic): AnswerSignal {
  const t = text.trim();
  if (!t) return 'hedge';
  const stmts = parseStatements(t);
  if (HEDGE_RE.test(t) && stmts.length === 0) return 'hedge';
  if (topic && EXPECT_BY_TOPIC[topic]) {
    const a = analyzeStatements(topic, stmts);
    if (a.conflicts.length) return 'mixed';
    if (a.mismatched.length && a.matched.length) return 'mixed';
    if (a.mismatched.length) return 'contradicts';
    if (a.matched.length) return 'consistent';
    if (stmts.some((s) => s.variable === 'pressure')) return 'pressure-only';
    return 'other';
  }
  if (/不变|没有变|没变|不移动/.test(t) && /体积|浓度|物质的量/.test(t)) return 'consistent';
  if (PRESSURE_ONLY_RE.test(t) && !CONCENTRATION_RE.test(t)) return 'pressure-only';
  return 'other';
}

interface VerifiedResult {
  text: string;
  closing: boolean;
  signal: AnswerSignal;
  verified: 'consistent' | 'contradicted' | 'unclear';
  statements: { variable: string; dir: string }[];
}

function verifyFrom(analysis: Analysis): 'consistent' | 'contradicted' | 'unclear' {
  if (analysis.conflicts.length) return 'unclear';
  if (analysis.matched.length && analysis.mismatched.length) return 'unclear';
  if (analysis.matched.length) return 'consistent';
  if (analysis.mismatched.length) return 'contradicted';
  return 'unclear';
}

/**
 * 下一问：把前几轮的说法与新回答合在一起看。
 * - 新回答无法解释为明确证据时，保留上一轮结论，不用「other」抹掉已有依据；
 * - 发现同一变量前后矛盾时，请学生澄清，不直接肯定；
 * - 「体积不变但浓度增大」这类混合说法，不判为「说清了」。
 */
export function nextProbe(
  topic: ReviewTopic,
  branch: ReviewBranch,
  profile: SubjectProfile,
  studentText: string,
  index: number,
  basis = '',
  state: EvidenceState = {},
): VerifiedResult {
  const noun = subjectNoun(profile);
  const newStmts = parseStatements(studentText);
  const merged = mergeStatements(state.statements ?? [], newStmts);
  const analysis = analyzeStatements(topic, merged);
  const verified = verifyFrom(analysis);

  let signal: AnswerSignal;
  if (HEDGE_RE.test(studentText) && newStmts.length === 0) signal = 'hedge';
  else if (newStmts.length === 0) signal = 'other';
  else if (analysis.conflicts.length || (analysis.matched.length && analysis.mismatched.length)) signal = 'mixed';
  else if (analysis.mismatched.length) signal = 'contradicts';
  else if (analysis.matched.length) signal = 'consistent';
  else if (newStmts.some((s) => s.variable === 'pressure')) signal = 'pressure-only';
  else signal = 'other';

  const done = (text: string, closing = false): VerifiedResult => ({ text, closing, signal, verified, statements: merged });

  if (index >= 3) {
    return done('先停在这里。把你这几轮的说法和练习题放在一起看，比我继续问更有用。', true);
  }
  if (signal === 'hedge' && (state.hedges ?? 0) >= 1) {
    return done('没关系，这里可以先跳过。直接进入下一步，按你现在的判断选一个困难类型。', true);
  }

  if (branch === 'condition-missed') {
    if (analysis.conflicts.length) {
      return done('你前后对同一个量给了两种说法，先别改结论：按体积和浓度的关系，哪一句需要再检查？');
    }
    if (signal === 'mixed') {
      return done('你写的两句对不上——体积和浓度是连着的。先想一下：体积不变时，参与反应气体的浓度会变吗？');
    }
    if (signal === 'contradicts') {
      const wrong = analysis.mismatched[0];
      const fact =
        topic === 'inert-p'
          ? '恒压充入惰性气体时体积会变大，参与反应气体的浓度会变小'
          : topic === 'volume'
            ? '压缩体积时各组分浓度同倍增大'
            : '恒容充入惰性气体时体积不变，参与反应气体的浓度也不变';
      return done(`你写的「${wrong}」和这一步对不上：${fact}。再核对一次，这个量到底怎么变？`);
    }
    if (signal === 'consistent') {
      return done(
        topic === 'inert-p'
          ? `这一步对上了。保持压强不变、充入惰性气体后，${noun} 的物质的量和容器体积分别怎样变？`
          : `这一步对上了。保持体积不变、充入惰性气体后，${noun} 的物质的量和容器体积分别怎样变？`,
      );
    }
    if (signal === 'pressure-only') {
      return done(
        `总压确实变了。要判断平衡，需要落到 ${noun} 的浓度上：它的物质的量和体积各变了吗？`,
      );
    }
    if (signal === 'hedge') {
      return done(`没关系。先看一个更小的点：保持体积不变，充入惰性气体后，${noun} 的物质的量变了吗？`);
    }
    // 新回答没有可解释的证据（例如只答「体积。」）：沿用上一轮结论，不再追问同一个问题
    if (verified === 'consistent') {
      return done(`再看下一步：保持容器条件不变后，${noun} 的浓度会跟着变吗？还是你想要再核对哪个量？`);
    }
    return done(`回到题干：这次改变的是容器条件，还是参与反应气体的量？${noun} 的浓度跟着变了吗？`);
  }

  if (signal === 'hedge') {
    return done('说不清也可以。先挑一个你比较有把握的量：体积、浓度、还是平衡方向？');
  }
  if (signal === 'contradicts' || signal === 'mixed') {
    return done(`你刚才说的变化方向和题目条件对不上。再核对一次：${noun} 的浓度到底是变大还是变小？`);
  }
  const delegate = probeAt(topic, branch, profile, index, basis);
  return done(delegate.text, delegate.closing);
}
