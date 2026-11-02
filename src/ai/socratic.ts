import type {
  CalibrationSummary,
  ChatTurn,
  KcStat,
  Question,
  ScaffoldLevel,
  SelfAssessment,
  SocraticStage,
  Unit,
  VerificationResult,
} from '../types';
import {
  computeCalibration,
  computeKcStats,
  pickFocusPoints,
  type FocusPoint,
} from '../lib/scoring';

/* ------------------------------------------------------------------ */
/* 上下文                                                              */
/* ------------------------------------------------------------------ */

export interface DialogueContext {
  unit: Unit;
  questions: Question[];
  self?: SelfAssessment;
  verification?: VerificationResult;
  kcStats: KcStat[];
  calibration: CalibrationSummary;
  focus: FocusPoint[];
  scaffold: ScaffoldLevel;
  turns: ChatTurn[];
  stage: SocraticStage;
  probesInStage: number;
  hintRequests: number;
}

export function buildDialogueContext(
  unit: Unit,
  questions: Question[],
  self: SelfAssessment | undefined,
  verification: VerificationResult | undefined,
  scaffold: ScaffoldLevel,
  chat: { turns: ChatTurn[]; currentStage: SocraticStage; probesInStage: number; hintRequests: number },
): DialogueContext {
  const unitQuestions = questions.filter((q) => q.unitId === unit.id);
  const kcStats = computeKcStats(unit, questions, verification, self);
  const calibration = computeCalibration(unitQuestions, verification, self);
  const focus = pickFocusPoints(unit, questions, kcStats, verification, 2);
  return {
    unit,
    questions,
    self,
    verification,
    kcStats,
    calibration,
    focus,
    scaffold,
    turns: chat.turns,
    stage: chat.currentStage,
    probesInStage: chat.probesInStage,
    hintRequests: chat.hintRequests,
  };
}

/* ------------------------------------------------------------------ */
/* 文本分析                                                            */
/* ------------------------------------------------------------------ */

const VAGUE_RE =
  /^(嗯+|哦+|啊+|额+|好|是的|还行|差不多|不知道|不清楚|不确定|不会|没想过|说不上来|没什么|随便|都行)/;
const HEDGE_RE = /差不多|大概|可能吧|应该是|反正|感觉|好像|估计/;
const REASON_RE = /因为|所以|由于|导致|说明|意味着|如果|当.*时|才|就会|因此|结果/;
const ATTRIBUTE_RE =
  /概念|理解|混淆|混了|记错|记混|忘了|公式|计算|粗心|审题|看错|没看清|时间|紧张|凭感觉|想当然|套用|生搬|忽略|没考虑|习惯|背|死记|没有联系|不会用/;
const STRATEGY_RE =
  /复习|重做|整理|错题|对比|练习|总结|标注|请教|问老师|笔记|检查|先.*再|画|列|背|验算|限时|条件|关键词|每一步|步骤/;

export interface ReplyFeatures {
  raw: string;
  length: number;
  isEmpty: boolean;
  isVague: boolean;
  isHedged: boolean;
  hasReasoning: boolean;
  hasAttribution: boolean;
  hasStrategy: boolean;
}

export function analyzeReply(text: string): ReplyFeatures {
  const raw = (text || '').trim();
  const length = raw.replace(/\s/g, '').length;
  return {
    raw,
    length,
    isEmpty: length === 0,
    isVague: length < 8 || VAGUE_RE.test(raw),
    isHedged: HEDGE_RE.test(raw),
    hasReasoning: REASON_RE.test(raw),
    hasAttribution: ATTRIBUTE_RE.test(raw),
    hasStrategy: STRATEGY_RE.test(raw),
  };
}

function excerpt(text: string, max = 22): string {
  const t = (text || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/**
 * 找出学生真正在“说原因”的那句话，用来在进入深度反思时引用。
 * 跳过明显是“下一步做法”的句子，避免把策略当成归因来复述。
 */
function attributionSource(turns: { role: string; text: string }[]): string | null {
  const students = turns.filter((t) => t.role === 'student');
  for (let i = students.length - 1; i >= 0; i -= 1) {
    const text = students[i].text;
    if (/下次|以后|今后|准备|打算/.test(text)) continue;
    if (/因为|原因|为什么|以为|觉得|原来|习惯|混淆|记成|当成|没想|只记|忽略/.test(text)) return text;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* 脚手架：环节计划与追问次数                                           */
/* ------------------------------------------------------------------ */

const STAGE_PLAN: Record<ScaffoldLevel, SocraticStage[]> = {
  1: ['gap', 'locate', 'attribute', 'deep', 'strategy'],
  2: ['gap', 'locate', 'attribute', 'deep', 'strategy'],
  3: ['gap', 'strategy'],
};

const MAX_PROBES: Record<ScaffoldLevel, number> = { 1: 2, 2: 1, 3: 1 };

export function stagePlan(scaffold: ScaffoldLevel): SocraticStage[] {
  return STAGE_PLAN[scaffold];
}

/* ------------------------------------------------------------------ */
/* 数据引用小工具                                                       */
/* ------------------------------------------------------------------ */

export function describeAnswer(q: Question, answer: string | string[]): string {
  if (q.type === 'truefalse') {
    const v = Array.isArray(answer) ? answer.join('') : answer;
    return v === 'T' ? '“正确”' : v === 'F' ? '“错误”' : '未作答';
  }
  if (q.type === 'multiple') {
    const v = Array.isArray(answer) ? answer : String(answer).split('');
    return v.length ? v.join('、') : '未作答';
  }
  if (q.type === 'short') {
    const v = Array.isArray(answer) ? answer.join(' ') : answer;
    return `“${excerpt(v, 28)}”`;
  }
  return Array.isArray(answer) ? answer.join('') : answer;
}

function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

function focusQuestion(ctx: DialogueContext): Question | undefined {
  const f = ctx.focus[0];
  if (!f) return undefined;
  const wrong = f.wrongQuestions[0];
  if (wrong) return wrong;
  return ctx.questions.find((q) => q.unitId === ctx.unit.id && q.kcId === f.kcId);
}

function focusResponse(ctx: DialogueContext) {
  const q = focusQuestion(ctx);
  if (!q) return undefined;
  return { question: q, response: ctx.verification?.responses[q.id] };
}

function claimedName(ctx: DialogueContext): string {
  const kcId = ctx.focus[0]?.kcId ?? ctx.self?.answers.claimedMasteredKcs[0];
  const kc = ctx.unit.kcs.find((k) => k.id === kcId);
  return kc?.name ?? '这个单元的重点内容';
}

function selfScoreText(ctx: DialogueContext): string {
  const s = ctx.self?.answers.selfScore;
  return s === null || s === undefined ? '没有给自己打分（当时选的是“不确定”）' : `${s} 分`;
}

function highConfidenceText(ctx: DialogueContext): string {
  const f = ctx.focus[0];
  if (!f || f.avgConfidence < 3.5) return '';
  return `值得注意的是，你在这一部分的平均信心是 ${f.avgConfidence.toFixed(1)}/5 —— 也就是说，当时你并不觉得自己在猜。`;
}

function overconfidenceLine(ctx: DialogueContext): string {
  const f = ctx.focus[0];
  if (!f) return '';
  if (f.reason === 'overconfident') {
    return `你在这些题上给出的信心并不低，但结果和信心之间出现了落差。`;
  }
  if (f.reason === 'claimed-but-failed') {
    return `这部分恰好是你在自评里划进“已经掌握”的范围。`;
  }
  if (f.reason === 'misjudged-weak') {
    return `这部分你在自评里觉得自己不熟，但实际做得比你以为的好。`;
  }
  return '';
}

/* ------------------------------------------------------------------ */
/* 各环节的问题模板                                                     */
/* ------------------------------------------------------------------ */

interface TurnDraft {
  text: string;
  kind: ChatTurn['kind'];
  stage: SocraticStage;
  branch: string;
  advance: boolean;
  done: boolean;
}

function openingL1(ctx: DialogueContext): TurnDraft {
  const f = ctx.focus[0];
  const fr = focusResponse(ctx);
  const cal = ctx.calibration;
  const answered = Object.keys(ctx.verification?.responses ?? {}).length;

  if (!f || !fr?.response) {
    return {
      text: `我们先看一组数据：这一单元你做了 ${answered} 道题，实际正确率约 ${cal.actualScore}%，而你在开始前给自己打的是 ${selfScoreText(
        ctx,
      )}。\n\n分数先放在一边。我更想知道：在你做对的那些题里，有没有哪一道其实是“有点蒙对”的，或者哪一道你到现在还觉得不太踏实？`,
      kind: 'opening',
      stage: 'gap',
      branch: 'opening:no-focus',
      advance: false,
      done: false,
    };
  }

  const q = fr.question;
  const r = fr.response;
  const stem = excerpt(q.stem, 46);

  return {
    text: `我们从一份对照开始，不做评价。\n\n你在开始前给自己打的是 ${selfScoreText(
      ctx,
    )}，并把「${claimedName(ctx)}」划在了“我基本掌握”的那一边。而在这一部分的 ${f.evidence} 道题里，你答对了 ${Math.round(
      f.accuracy * f.evidence,
    )} 道。${overconfidenceLine(ctx)}\n\n具体一点：第 ${indexOfQuestion(ctx, q)} 题——${stem}——你当时选的是 ${describeAnswer(
      q,
      r.answer,
    )}，作答时给自己的信心是 ${r.confidence}/5。\n\n现在回看，你当时是怎么一步步走到这个答案的？`,
    kind: 'opening',
    stage: 'gap',
    branch: `opening:${f.reason}`,
    advance: false,
    done: false,
  };
}

function indexOfQuestion(ctx: DialogueContext, q: Question): number {
  const list = ctx.questions.filter((x) => x.unitId === ctx.unit.id);
  const i = list.findIndex((x) => x.id === q.id);
  return i < 0 ? 1 : i + 1;
}

function openingL2(ctx: DialogueContext): TurnDraft {
  const f = ctx.focus[0];
  const cal = ctx.calibration;
  const lead = f
    ? `你自评 ${selfScoreText(ctx)}，实际正确率 ${cal.actualScore}%，差距主要落在「${f.kcName}」这一块。`
    : `你自评 ${selfScoreText(ctx)}，实际正确率 ${cal.actualScore}%。`;
  return {
    text: `${lead}\n\n我不打算先替你解释这是为什么。你自己看这组数据，最先想到的是什么？`,
    kind: 'opening',
    stage: 'gap',
    branch: 'opening:L2',
    advance: false,
    done: false,
  };
}

function openingL3(ctx: DialogueContext): TurnDraft {
  const f = ctx.focus[0];
  const lead = f
    ? `这次我只留一句提醒：你自评 ${selfScoreText(ctx)}，实际正确率 ${ctx.calibration.actualScore}%，差别主要在「${f.kcName}」。`
    : `这次我只留一句提醒：你的自评是 ${selfScoreText(ctx)}，实际正确率 ${ctx.calibration.actualScore}%。`;
  return {
    text: `${lead}\n\n如果只用一个词形容你现在对这部分的感觉，你会用哪个词？`,
    kind: 'opening',
    stage: 'gap',
    branch: 'opening:L3',
    advance: false,
    done: false,
  };
}

export function openingTurn(ctx: DialogueContext): TurnDraft {
  if (ctx.scaffold === 3) return openingL3(ctx);
  if (ctx.scaffold === 2) return openingL2(ctx);
  return openingL1(ctx);
}

/* ---------------- 追问（更具体，但仍不告诉答案） ---------------- */

function stageProbes(stage: SocraticStage, ctx: DialogueContext): string[] {
  const f = ctx.focus[0];
  const kc = f?.kcName ?? claimedName(ctx);
  switch (stage) {
    case 'gap':
      return [
        '换个更小的角度：那道题你当时最先注意到的是题目里的哪个条件？',
        '不用解释原因，说个细节也行：你是读完选项直接选的，还是心里先算了一下才选的？',
        '那我们只看一个点：你当时觉得这道题“考的是哪个知识点”？',
      ];
    case 'locate':
      return [
        '能举一道具体的题吗——最近哪道题让你有这种感觉？',
        `把范围缩小到「${kc}」，你觉得最容易出错的是哪一小步？`,
        '如果只能选一个最可能的卡点，你会选哪里？',
      ];
    case 'attribute':
      return [
        '设想一下当时答题的情形：你看到这道题，第一反应是什么？',
        '如果给这个错误找一个“起点”，你会指到哪一步？',
        '除了你刚说的这个，如果从读题、回忆、计算这三步里挑，你觉得哪一步更可能出问题？',
      ];
    case 'deep':
      return [
        `按你原来那种理解，遇到刚才那道题，是不是必然会得出那个答案？`,
        '有没有哪一次，你用这种理解做对过同类的题——那次和这次有什么不一样？',
        `「${kc}」这个说法，如果让你用自己的话重新讲一遍，你会怎么讲？`,
      ];
    case 'strategy':
      return [
        '这个打算具体到哪一个动作——是重做一遍，还是把条件列出来再判断？',
        '你准备把它安排在什么时候做，大概需要多长时间？',
        '如果下次还是错了，你打算怎么处理？',
      ];
    default:
      return ['你还有什么想补充的吗？'];
  }
}

function probeTurn(stage: SocraticStage, ctx: DialogueContext): TurnDraft {
  const probes = stageProbes(stage, ctx);
  const i = Math.min(ctx.probesInStage, probes.length - 1);
  return {
    text: probes[i],
    kind: 'probe',
    stage,
    branch: `${stage}:probe-${i}`,
    advance: false,
    done: false,
  };
}

/* ---------------- 提示（不涉及答案） ---------------- */

const KC_HINTS: Record<string, string> = {
  'eq-state':
    '提示（不给答案）：判断“是否达到平衡”，先问自己——这个量在反应进行的过程中本来会不会变？如果它从头到尾都不变，它就不能当标志。',
  'eq-k-meaning':
    '提示（不给答案）：K 的表达式里只写实际参与反应的气态或溶液中的物质，固体和纯液体不写。再想想：K 的大小是由哪一个外界条件决定的？',
  'eq-qk':
    '提示（不给答案）：别用“产物多不多”的直觉。先把这一时刻的浓度代进表达式算出 Q，再和 K 比大小，Q 与 K 的关系才决定方向。',
  'eq-shift':
    '提示（不给答案）：先分清这个条件改变的是“速率”还是“平衡”。在所有条件里，只有温度能改变 K 本身。',
  'eq-rate-vs-shift':
    '提示（不给答案）：把“反应变快了”和“平衡移动了”当成两件事。平衡移动要求正、逆速率增大的程度不一样。',
  'eq-conversion':
    '提示（不给答案）：转化率 = 已消耗的量 ÷ 起始的量。先写三段式，把“变化量”单独列一行，别把平衡量当起始量。',
  'eq-kcalc':
    '提示（不给答案）：代进 K 的必须是平衡浓度。先由生成物推出各物质的变化量，再写平衡那一行。',
};

function hintFor(ctx: DialogueContext, stage: SocraticStage): string {
  const f = ctx.focus[0];
  const kc = ctx.unit.kcs.find((k) => k.id === f?.kcId);
  const base = kc ? KC_HINTS[kc.id] : undefined;
  if (base) return base;
  if (kc) return `提示（不给答案）：回到「${kc.name}」最核心的那句话——${kc.summary}`;
  if (stage === 'gap') return '提示：先不用找原因。只要能说出“我当时的判断”和“实际结果”之间差在哪里，就已经够了。';
  return '提示：不用急着给结论，说一个具体的小细节就可以，比如当时你先看了题目的哪个部分。';
}

function hintTurn(stage: SocraticStage, ctx: DialogueContext): TurnDraft {
  const hint = hintFor(ctx, stage);
  const probes = stageProbes(stage, ctx);
  const follow = probes[Math.min(probes.length - 1, ctx.probesInStage)];
  return {
    text: `没关系，说不清楚也是一种信息。${hint}\n\n${follow}`,
    kind: 'hint',
    stage,
    branch: `${stage}:hint`,
    advance: false,
    done: false,
  };
}

/* ---------------- 过渡（进入下一环节） ---------------- */

function transitionTurn(stage: SocraticStage, next: SocraticStage, ctx: DialogueContext, text: string): TurnDraft {
  const f = ctx.focus[0];
  const kc = f?.kcName ?? claimedName(ctx);
  const q = excerpt(text);

  if (next === 'locate') {
    return {
      text: `你提到「${q}」。这和你在开始前把「${kc}」判为已掌握，确实是两件事。\n\n那我们把范围再缩一缩：在「${kc}」这一块里，你觉得最容易出问题的是哪一小步——是记不住结论，还是把结论用到具体条件上的时候？`,
      kind: 'transition',
      stage: next,
      branch: 'transition:locate',
      advance: true,
      done: false,
    };
  }
  if (next === 'attribute') {
    return {
      text: `好，位置大概清楚了。\n\n接下来的问题会难一点，我也不会替你回答：你觉得这个错误是怎么产生的——是知识本身没记清、几个相近的概念混在一起，还是解题时策略没跟上？如果都不是，也可以说你的版本。`,
      kind: 'transition',
      stage: next,
      branch: 'transition:attribute',
      advance: true,
      done: false,
    };
  }
  if (next === 'deep') {
    const cause = attributionSource(ctx.turns);
    return {
      text: cause
        ? `你把原因落在「${excerpt(cause)}」上。这个说法我先不评价对错，我们把它放到更长的时间里看一看。\n\n你还记得自己最初是怎么理解「${kc}」的吗？用你当时的话说。`
        : `这个问题可能不是一句话能说清的，我们先不急着给它下结论。\n\n你还记得自己最初是怎么理解「${kc}」的吗？用你当时的话说。`,
      kind: 'transition',
      stage: next,
      branch: 'transition:deep',
      advance: true,
      done: false,
    };
  }
  if (next === 'strategy') {
    return {
      text: `你刚才说「${q}」，这其实已经碰到你原来理解方式的边界了。\n\n那我们把话落到明天：下一次再遇到同类题，你准备在哪个具体动作上做出改变？`,
      kind: 'transition',
      stage: next,
      branch: 'transition:strategy',
      advance: true,
      done: false,
    };
  }
  return closingTurn(ctx, text);
}

function closingTurn(ctx: DialogueContext, lastText?: string): TurnDraft {
  const studentTurns = ctx.turns.filter((t) => t.role === 'student');
  const quotes = studentTurns.slice(-3).map((t) => `「${excerpt(t.text, 20)}」`);
  const bullet = quotes.length ? quotes.join('、') : '你刚才说的这些';
  return {
    text: `好，我们停在这里。这一轮你留下了几个线索：${bullet}${
      lastText ? `，还有刚刚这句「${excerpt(lastText, 20)}」` : ''
    }。\n\n我不会替你把这些整理成一段结论——真正有价值的部分要你自己写。下一页有五个空，按你刚才想到的写下来就好：写得越具体，越知道自己下次该看哪里。\n\n不需要写得漂亮，写具体就行。`,
    kind: 'closing',
    stage: 'done',
    branch: 'closing',
    advance: true,
    done: true,
  };
}

/* ------------------------------------------------------------------ */
/* 主入口：根据学生这句话决定下一步                                      */
/* ------------------------------------------------------------------ */

export function replyTurn(ctx: DialogueContext, studentText: string): TurnDraft {
  if (ctx.stage === 'done') {
    return {
      text: '这一段对话已经结束了。如果你的想法有变化，可以在后面的“独立反思”里补上——那段文字由你自己写。',
      kind: 'closing',
      stage: 'done',
      branch: 'already-done',
      advance: false,
      done: true,
    };
  }

  // 防止无限对话：超过 26 轮强制收束
  if (ctx.turns.length > 26) {
    return closingTurn(ctx, studentText);
  }

  const plan = STAGE_PLAN[ctx.scaffold];
  const idx = plan.indexOf(ctx.stage);
  const next = plan[idx + 1] ?? 'done';
  const f = analyzeReply(studentText);
  const maxProbes = MAX_PROBES[ctx.scaffold];

  const substantive =
    !f.isEmpty && (!f.isVague || f.length >= 20) && (f.length >= 10 || f.hasReasoning || f.hasAttribution);

  if (!substantive) {
    // 第一次含糊：换一个更具体的问法
    if (ctx.probesInStage < 1 && ctx.scaffold !== 3) {
      return probeTurn(ctx.stage, ctx);
    }
    // 第二次仍然含糊：给提示 + 缩小问题；若已达上限则带着提示进入下一环节
    if (ctx.probesInStage < maxProbes) {
      return hintTurn(ctx.stage, ctx);
    }
    const hint = hintFor(ctx, ctx.stage);
    if (next === 'done') {
      return closingTurn(ctx, studentText);
    }
    return {
      text: `没关系，可以先把它放在这里。${hint}\n\n${transitionQuestion(next, ctx)}`,
      kind: 'transition',
      stage: next,
      branch: `${ctx.stage}:stuck-transition`,
      advance: true,
      done: false,
    };
  }

  // 回答已经比较具体：完整引导模式下，只在真正需要的地方再深一层
  if (ctx.scaffold === 1 && ctx.probesInStage === 0) {
    if (ctx.stage === 'attribute' && !f.hasAttribution) {
      return probeTurn('attribute', ctx);
    }
    if (ctx.stage === 'strategy' && !f.hasStrategy) {
      return probeTurn('strategy', ctx);
    }
    if (ctx.stage === 'gap' && !f.hasReasoning && f.length < 26) {
      return probeTurn('gap', ctx);
    }
  }

  if (next === 'done') return closingTurn(ctx, studentText);
  return transitionTurn(ctx.stage, next, ctx, studentText);
}

/** 学生明确点“我需要一点提示”时的回应 */
export function helpTurn(ctx: DialogueContext): TurnDraft {
  const hint = hintFor(ctx, ctx.stage === 'done' ? 'strategy' : ctx.stage);
  return {
    text: `${hint}\n\n先不用急着答对，说说你看到这段话后想到的第一件事就行。`,
    kind: 'hint',
    stage: ctx.stage,
    branch: `${ctx.stage}:help-requested`,
    advance: false,
    done: false,
  };
}

function transitionQuestion(next: SocraticStage, ctx: DialogueContext): string {
  const f = ctx.focus[0];
  const kc = f?.kcName ?? claimedName(ctx);
  switch (next) {
    case 'locate':
      return `在「${kc}」里，你觉得最容易出问题的是哪一小步？`;
    case 'attribute':
      return '你觉得这个错误是怎么产生的？';
    case 'deep':
      return `你原来是怎么理解「${kc}」的？`;
    case 'strategy':
      return '下一次遇到同类题，你准备在哪个具体动作上做出改变？';
    default:
      return '';
  }
}

/** 学生点击“结束对话”时，由系统收束 */
export function finishTurn(ctx: DialogueContext): TurnDraft {
  return closingTurn(ctx);
}

/** 切换引导等级时，把当前环节对齐到新计划的合法位置 */
export function alignStage(stage: SocraticStage, scaffold: ScaffoldLevel): SocraticStage {
  if (stage === 'done') return 'done';
  const plan = STAGE_PLAN[scaffold];
  if (plan.includes(stage)) return stage;
  if (scaffold === 3) return stage === 'locate' ? 'gap' : 'strategy';
  return plan[0];
}

/** 开场消息也走同一套 TurnDraft 结构 */
export type { TurnDraft };

/* 让外部可以复用“自评 vs 实际”的措辞 */
export { highConfidenceText, pct };