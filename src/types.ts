/**
 * 全系统的数据契约。
 *
 * 设计原则：
 * 1. 学生“AI 介入前”的原始自我评价一旦锁定，任何后续流程都不可改写（SelfAssessment.locked）。
 * 2. 答题记录只存原始作答（答案、信心、用时），掌握度等派生指标在需要时实时计算，
 *    避免出现“存储的结论”和“真实证据”不一致。
 * 3. 所有面向研究的数据都挂在匿名 Session 上，不含姓名、学号等身份信息。
 */

export type UnitId = 'rate' | 'equilibrium' | 'ionization' | 'redox';

/** 主流程五步（无 AI 迁移测试在报告页单独进入） */
export type StepId = 'self' | 'verify' | 'chat' | 'reflect' | 'report';

export type ItemType = 'single' | 'multiple' | 'truefalse' | 'short';
export type ItemKind = 'concept' | 'example';

/** 1 = 完整引导，2 = 适度引导，3 = 最小干预 */
export type ScaffoldLevel = 1 | 2 | 3;

export type AiMode = 'demo' | 'live';

/** 苏格拉底对话的五个环节 */
export type SocraticStage = 'gap' | 'locate' | 'attribute' | 'deep' | 'strategy' | 'done';

export const SOCRATIC_STAGES: { id: SocraticStage; label: string; intent: string }[] = [
  { id: 'gap', label: '认识差异', intent: '把“我以为”和“实际表现”放在一起看' },
  { id: 'locate', label: '定位问题', intent: '找到具体卡住的知识环节' },
  { id: 'attribute', label: '错误归因', intent: '自己说出错误是怎么发生的' },
  { id: 'deep', label: '深度反思', intent: '回看原来的理解方式和它的局限' },
  { id: 'strategy', label: '策略调整', intent: '形成可执行的下一步与验证方式' },
];

/** 某一知识点的“掌握证据”状态。证据不足时不做结论。 */
export type MasteryVerdict = 'mastered' | 'partial' | 'weak' | 'insufficient';

/** 自我判断与实际表现的差异方向 */
export type CalibrationGap = 'over' | 'under' | 'aligned' | 'unknown';

export interface KnowledgeComponent {
  id: string;
  name: string;
  /** 一句话考点说明，用于报告与对话中的“人话”表述 */
  summary: string;
}

export interface Unit {
  id: UnitId;
  name: string;
  subtitle: string;
  /** 是否为本版完整演示单元 */
  fullDemo: boolean;
  description: string;
  kcs: KnowledgeComponent[];
}

export interface QuestionOption {
  key: string;
  text: string;
}

export interface Question {
  id: string;
  unitId: UnitId;
  kcId: string;
  kind: ItemKind;
  type: ItemType;
  stem: string;
  options?: QuestionOption[];
  /** single/multiple 为选项字母（多选按字母升序拼接）；truefalse 为 'T' | 'F'；short 为参考答案 */
  answer: string;
  /** 简答题采分要点，用于初步判定（命中要点数 / 总要点数） */
  keywords?: string[];
  explanation: string;
  difficulty: 1 | 2 | 3;
  /** 该题针对的典型迷思概念，用于对话追问与报告 */
  trap?: string;
}

export interface SelfAssessmentAnswers {
  /** 我认为自己已经掌握的知识点 */
  mastered: string;
  /** 我认为自己还不太熟悉的知识点 */
  unfamiliar: string;
  /** 我最不确定的内容 */
  uncertain: string;
  /** 结构化勾选：自认为已掌握的知识点 id */
  claimedMasteredKcs: string[];
  /** 结构化勾选：自认为薄弱 / 不确定的知识点 id */
  claimedWeakKcs: string[];
  /** 整体掌握程度自评 0—100；null 表示“不确定 / 不知道” */
  selfScore: number | null;
  /** 对自评的信心 1—5 */
  confidence: number;
  /** 三个文本框中，学生是否主动选择了“不确定 / 不知道” */
  unknownFlags: { mastered: boolean; unfamiliar: boolean; uncertain: boolean };
}

export interface SelfAssessment {
  answers: SelfAssessmentAnswers;
  submittedAt: string;
  /** 进入知识验证后锁定，此后只读；AI 的任何输出都不会覆盖它 */
  locked: boolean;
  lockedAt?: string;
}

export interface ItemResponse {
  questionId: string;
  /** 选择题为字母，多选为字母数组，判断题为 'T' / 'F'，简答题为文本 */
  answer: string | string[];
  /** 作答前填写的信心程度 1—5 */
  confidence: number;
  /** 客观判分结果；简答题为按要点命中的初判，可被学生复核修正 */
  correct: boolean;
  /** 简答题：命中要点占比 0—1 */
  keywordHit?: number;
  /** 简答题命中要点 */
  matchedKeywords?: string[];
  /** 学生是否对简答题的初判做过人工复核 */
  reviewed?: boolean;
  elapsedMs: number;
  answeredAt: string;
}

export interface VerificationResult {
  responses: Record<string, ItemResponse>;
  startedAt: string;
  completedAt?: string;
}

export interface ChatTurn {
  id: string;
  role: 'ai' | 'student' | 'system';
  text: string;
  stage: SocraticStage;
  at: string;
  /** 该轮 AI 消息的类型，便于报告里标注“追问 / 提示 / 过渡” */
  kind?: 'opening' | 'probe' | 'hint' | 'transition' | 'closing' | 'error';
  /** 演示模式下记录本轮命中的分支，便于研究分析 */
  branch?: string;
}

export interface SocraticChat {
  turns: ChatTurn[];
  currentStage: SocraticStage;
  /** 当前环节已追问次数，用于控制“不过度追问” */
  probesInStage: number;
  mode: AiMode;
  scaffold: ScaffoldLevel;
  startedAt: string;
  finishedAt?: string;
  /** 学生在对话中点过“我需要一点提示”的次数 */
  hintRequests: number;
}

export interface IndependentReflection {
  mastered: string;
  notMastered: string;
  cause: string;
  habitGap: string;
  nextPlan: string;
  submittedAt: string;
  /** AI 只做点评，不改写学生原文 */
  aiFeedback?: { text: string; at: string; mode: AiMode };
}

export interface TransferResponse {
  questionId: string;
  answer: string | string[];
  correct: boolean;
  keywordHit?: number;
  /** 答完后对“我是否真的掌握了”的判断 0—100 */
  selfJudgement: number;
  /** 若答错（或不确定），要求学生自己分析错误原因 */
  errorAnalysis?: string;
  elapsedMs: number;
  answeredAt: string;
}

export interface TransferTest {
  /** 本次抽到的题目 id */
  questionIds: string[];
  responses: Record<string, TransferResponse>;
  /** 后续改进策略（独立完成，无 AI 提示） */
  nextPlan?: string;
  startedAt: string;
  completedAt?: string;
}

export interface Session {
  id: string;
  createdAt: string;
  updatedAt: string;
  unitId: UnitId;
  unitName: string;
  currentStep: StepId;
  /** 每一步是否已完成，用于进度指示 */
  completedSteps: StepId[];
  scaffold: ScaffoldLevel;
  aiMode: AiMode;
  selfAssessment?: SelfAssessment;
  verification?: VerificationResult;
  chat?: SocraticChat;
  reflection?: IndependentReflection;
  transfer?: TransferTest;
  /** 结束时间 */
  finishedAt?: string;
}

export interface LiveProviderConfig {
  /** 形如 https://api.deepseek.com/v1 的 OpenAI 兼容地址 */
  baseUrl: string;
  model: string;
}

export interface LiveProviderStatus {
  configured: boolean;
  source: 'server-env' | 'runtime' | 'none';
  baseUrl?: string;
  model?: string;
  /** 是否支持流式（当前一律使用 SSE） */
  streaming: boolean;
  /** 服务端是否允许在页面上修改模型配置（公网部署时通常为 false） */
  canConfigure?: boolean;
  /** 服务端视觉识别能力（错题拍照）；静态部署时为 undefined */
  vision?: { configured: boolean; model: string; message: string };
}

export interface AppSettings {
  aiMode: AiMode;
  scaffold: ScaffoldLevel;
  live: LiveProviderConfig;
}

/* ------------------------------------------------------------------ */
/* 派生数据（实时计算，不落盘）                                          */
/* ------------------------------------------------------------------ */

export interface KcStat {
  kcId: string;
  kcName: string;
  /** 该知识点对应的有效题目数量 */
  evidence: number;
  correct: number;
  accuracy: number;
  /** 平均信心（1—5） */
  avgConfidence: number;
  /** 学生在自评中对这个知识点的态度 */
  selfClaim: 'mastered' | 'weak' | 'unsure' | 'none';
  verdict: MasteryVerdict;
  /** 自我判断与实际表现的差异方向 */
  gap: CalibrationGap;
  /** 高信心但答错的题数，是“过度自信”的直接证据 */
  overconfidentWrong: number;
}

export interface CalibrationSummary {
  /** 自评分数 0—100（null 表示学生选了不确定） */
  selfScore: number | null;
  /** 实际正确率 0—100 */
  actualScore: number;
  /** 自评分 - 实际分（正 = 高估） */
  delta: number;
  direction: 'over' | 'under' | 'aligned' | 'unknown';
  /** 高信心（>=4）题目的正确率 */
  highConfAccuracy: number;
  /** 低信心（<=2）题目的正确率 */
  lowConfAccuracy: number;
  /** 答错题目中的平均信心 */
  wrongAvgConfidence: number;
  /** 过度自信题数（信心 >= 4 且答错） */
  overconfidentWrong: number;
  selfConfidence: number;
}

/* ------------------------------------------------------------------ */
/* 讲评后错题复盘（独立于六模块主流程的演示案例）                        */
/* ------------------------------------------------------------------ */

/** 学生自述的处境，决定演示模式走哪条预设分支 */
export type ReviewBranch = 'reason-error' | 'condition-missed' | 'clear' | 'unclear';

/** 学生自己确认的困难位置，不做自动推断 */
export type ReviewDiagnosis = 'concept' | 'condition' | 'reasoning' | 'undecided';

/** 练习匹配用的卡点（比 diagnosis 更具体：区分“漏读条件”和“浓度判断”两种） */
export type ReviewCause = 'condition' | 'concentration' | 'concept' | 'reasoning';

export type ReviewStage = 'capture' | 'recall' | 'recap' | 'dialogue' | 'summary' | 'variant' | 'done';

/** 复盘对象：可能来自拍照上传、预置试卷或题库 */
export interface ReviewSubject {
  /** bank = 题库原题；paper = 预置试卷；photo = 拍照/上传 */
  source: 'bank' | 'paper' | 'photo';
  /** 题库题号 / 卷面题号 */
  sourceId?: string;
  paperNo?: number;
  stem: string;
  options: { key: string; text: string }[];
  /** 题干里的关键条件 */
  conditions: string[];
  /** 原图（data URL），仅上传来源有；保留以便学生随时对照 */
  imageDataUrl?: string;
  /** 识别结果中需要学生核对的部分 */
  ocr?: {
    model: string;
    elapsedMs: number;
    uncertain: string[];
    notes: string;
    /** 学生是否手动改过识别结果 */
    corrected: boolean;
    correctedFields: string[];
  };
  /** 该题在题库中是否有匹配练习 */
  hasPractice: boolean;
  /** 预置试卷按卡点显式派发的变式；列表图例与实际派题共用 */
  practices?: Record<string, string>;
}

/** 一、我当时怎么选 */
export interface ReviewRecall {
  /** 选择题选项字母；null 表示选了「记不清」或本题无选项 */
  choice: string | null;
  choiceUnknown: boolean;
  /** 无选项题（计算题等）：学生当时写的原答案或算式 */
  answerText?: string;
  /** 学生原话，任何环节都不改写 */
  basis: string;
  basisUnknown: boolean;
  /** 最没把握的一步（步骤 id，或 'custom' 表示自己填写） */
  hardestStep: string;
  hardestNote: string;
  hardestUnknown: boolean;
  savedAt: string;
}

/** 一（续）核对知识点与解题步骤 */
export interface ReviewRecap {
  kcs: string[];
  /** 学生自己补充的知识点（题库未覆盖时） */
  kcsCustom?: string[];
  steps: string[];
  savedAt: string;
}

export interface ReviewTurn {
  role: 'ai' | 'student' | 'system';
  text: string;
  at: string;
  /** 演示模式下命中的预设分支，便于研究分析 */
  branch?: string;
  kind?: 'opening' | 'probe' | 'closing';
}

export interface ReviewDialogue {
  branch: ReviewBranch;
  turns: ReviewTurn[];
  /** 已经回答的学生轮数，用于推进预设追问 */
  answers: number;
  /** 自报错因的验证结果：与学生回答是否一致 */
  verified?: 'consistent' | 'contradicted' | 'unclear';
  /** 追问中累积的变量判断（用于跨轮合并证据） */
  evidence?: { variable: string; dir: string }[];
  /** 连续说「不知道」的次数 */
  hedges?: number;
  finishedAt?: string;
}

/** 三、无提示变式 */
export interface ReviewVariantResult {
  choice: string;
  basis: string;
  /** 平衡移动方向是否判断正确 */
  directionCorrect: boolean;
  /** 是否说明了条件如何影响反应物浓度（而不是只重复“压强变大”） */
  explainsConcentration: boolean;
  submittedAt: string;
}

/** 一次练习作答。首次独立作答与“看提示后改写”分别留档，互不覆盖。 */
export interface ReviewPracticeAttempt {
  choice: string;
  basis: string;
  correct: boolean;
  /** 理由判定：clear / opposite / incomplete / uncertain */
  basisVerdict: 'clear' | 'opposite' | 'incomplete' | 'uncertain';
  /** 作答前的信心判断 */
  confidence?: 'sure' | 'maybe' | 'unsure';
  /** 这次作答实际用的变式 id，教师端按它取答案与判定规则 */
  practiceId?: string;
  /** 判定规则版本；缺少版本的旧记录在教师端标为「历史判定」 */
  judgeVersion?: number;
  /** 是否为看过“再提示一步”之后的改写 */
  afterHint: boolean;
  submittedAt: string;
}

export interface ReviewRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  caseId: string;
  stage: ReviewStage;
  /** 本轮复盘的题目（拍照 / 试卷 / 题库） */
  subject?: ReviewSubject;
  recall?: ReviewRecall;
  recap?: ReviewRecap;
  dialogue?: ReviewDialogue;
  diagnosis?: ReviewDiagnosis;
  variant?: ReviewVariantResult;
  /** 学生确认后的小结（原话、卡点、练习建议） */
  summary?: { stuckStep: string; practice: string; confirmedAt: string };
  /** 这次实际派发的练习与作答（保留最新一次，供结果页对照） */
  practice?: {
    id: string;
    tag: string;
    answer: string;
    correct: boolean;
    basis: string;
    submittedAt: string;
  };
  /** 全部作答留档：首次独立作答 + 提示后的改写。教师端取第一条作为独立表现。 */
  practiceAttempts?: ReviewPracticeAttempt[];
  /** 学生看完对照后写下的下一次检查策略 */
  strategy?: string;
}

/** 模拟班级的一条匿名记录：只存原始文字与选项，结论由同一个规则实时算出 */
export interface CohortRecord {
  id: string;
  recallBasis: string;
  variantChoice: string;
  variantBasis: string;
  quote?: string;
}