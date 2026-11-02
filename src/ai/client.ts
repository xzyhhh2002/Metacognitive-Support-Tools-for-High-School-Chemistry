import type { LiveProviderStatus, Session, SocraticStage, Unit } from '../types';
import type { Question } from '../types';
import { computeCalibration, computeKcStats, pickFocusPoints, verdictLabel } from '../lib/scoring';

/** 发送给服务端的学生数据摘要：只包含诊断所需的匿名信息，不含身份字段 */
export interface StudentPromptContext {
  unitName: string;
  selfScore: number | null;
  selfConfidence: number;
  claimedMastered: string[];
  claimedWeak: string[];
  selfText: { mastered: string; unfamiliar: string; uncertain: string };
  actualAccuracy: number;
  calibration: {
    delta: number;
    direction: string;
    highConfAccuracy: number;
    wrongAvgConfidence: number;
    overconfidentWrong: number;
  };
  items: {
    index: number;
    kcName: string;
    type: string;
    stem: string;
    studentAnswer: string;
    correctAnswer: string;
    confidence: number;
    correct: boolean;
  }[];
  kcSummary: { name: string; evidence: number; correct: number; verdict: string; selfClaim: string }[];
  focusKc: string | null;
  stage: SocraticStage;
  scaffold: number;
  /** 已发生的对话（由服务端拼接为 messages） */
  turns: { role: 'ai' | 'student'; text: string }[];
}

export function buildPromptContext(
  session: Session,
  unit: Unit,
  questions: Question[],
  stage: SocraticStage,
): StudentPromptContext {
  const unitQuestions = questions.filter((q) => q.unitId === unit.id);
  const kcStats = computeKcStats(unit, questions, session.verification, session.selfAssessment);
  const cal = computeCalibration(unitQuestions, session.verification, session.selfAssessment);
  const focus = pickFocusPoints(unit, questions, kcStats, session.verification, 1)[0];
  const self = session.selfAssessment?.answers;

  return {
    unitName: unit.name,
    selfScore: self?.selfScore ?? null,
    selfConfidence: self?.confidence ?? 0,
    claimedMastered: (self?.claimedMasteredKcs ?? [])
      .map((id) => unit.kcs.find((k) => k.id === id)?.name ?? id)
      .filter(Boolean),
    claimedWeak: (self?.claimedWeakKcs ?? [])
      .map((id) => unit.kcs.find((k) => k.id === id)?.name ?? id)
      .filter(Boolean),
    selfText: {
      mastered: self?.mastered ?? '',
      unfamiliar: self?.unfamiliar ?? '',
      uncertain: self?.uncertain ?? '',
    },
    actualAccuracy: cal.actualScore,
    calibration: {
      delta: cal.delta,
      direction: cal.direction,
      highConfAccuracy: cal.highConfAccuracy,
      wrongAvgConfidence: cal.wrongAvgConfidence,
      overconfidentWrong: cal.overconfidentWrong,
    },
    items: unitQuestions.map((q, i) => {
      const r = session.verification?.responses[q.id];
      return {
        index: i + 1,
        kcName: unit.kcs.find((k) => k.id === q.kcId)?.name ?? q.kcId,
        type: q.kind === 'concept' ? '概念辨析' : '典型例题',
        stem: q.stem,
        studentAnswer: r ? (Array.isArray(r.answer) ? r.answer.join('') : r.answer) : '（未作答）',
        correctAnswer: q.answer,
        confidence: r?.confidence ?? 0,
        correct: r?.correct ?? false,
      };
    }),
    kcSummary: kcStats.map((k) => ({
      name: k.kcName,
      evidence: k.evidence,
      correct: k.correct,
      verdict: verdictLabel(k.verdict),
      selfClaim: k.selfClaim,
    })),
    focusKc: focus?.kcName ?? null,
    stage,
    scaffold: session.scaffold,
    turns: (session.chat?.turns ?? [])
      .filter((t) => t.role !== 'system')
      .map((t) => ({ role: t.role as 'ai' | 'student', text: t.text })),
  };
}

export interface StreamHandlers {
  onStage?: (stage: SocraticStage) => void;
  onDelta: (chunk: string) => void;
}

export class LiveAiError extends Error {
  code: string;
  constructor(message: string, code = 'unknown') {
    super(message);
    this.code = code;
  }
}

export async function fetchProviderStatus(): Promise<LiveProviderStatus> {
  try {
    const res = await fetch('/api/provider', { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as LiveProviderStatus;
  } catch {
    return { configured: false, source: 'none', streaming: false };
  }
}

export async function configureProvider(input: {
  baseUrl: string;
  model: string;
  apiKey: string;
}): Promise<LiveProviderStatus> {
  const res = await fetch('/api/provider', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new LiveAiError(data?.message || `配置失败（HTTP ${res.status}）`, data?.code || 'config_failed');
  }
  return data as LiveProviderStatus;
}

export async function resetProvider(): Promise<void> {
  await fetch('/api/provider', { method: 'DELETE' });
}

export async function streamSocraticReply(
  ctx: StudentPromptContext,
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<{ text: string; stage: SocraticStage }> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
    body: JSON.stringify({ context: ctx }),
    signal,
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new LiveAiError(
      data?.message || `模型服务返回 HTTP ${res.status}`,
      data?.code || `http_${res.status}`,
    );
  }
  if (!res.body) throw new LiveAiError('浏览器不支持流式响应', 'no_stream');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let stage: SocraticStage = ctx.stage;
  let finished = false;

  const handleEvent = (payload: string) => {
    let obj: { type?: string; delta?: string; stage?: SocraticStage; message?: string; code?: string } | null = null;
    try {
      obj = JSON.parse(payload);
    } catch {
      return;
    }
    if (!obj) return;
    if (obj.type === 'meta' && obj.stage) {
      stage = obj.stage;
      handlers.onStage?.(obj.stage);
    } else if (obj.type === 'delta' && obj.delta) {
      text += obj.delta;
      handlers.onDelta(obj.delta);
    } else if (obj.type === 'error') {
      throw new LiveAiError(obj.message || '模型调用失败', obj.code || 'upstream_error');
    } else if (obj.type === 'done') {
      finished = true;
    }
  };

  while (!finished) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sep = buffer.indexOf('\n\n');
    while (sep !== -1) {
      const chunk = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      const line = chunk
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('');
      if (line) handleEvent(line);
      sep = buffer.indexOf('\n\n');
    }
  }

  if (!text.trim()) {
    throw new LiveAiError('模型没有返回内容，可能被内容策略拦截，或接口不兼容。', 'empty_reply');
  }
  return { text, stage };
}