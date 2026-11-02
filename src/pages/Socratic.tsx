import { useEffect, useMemo, useRef, useState } from 'react';
import type { AiMode, ChatTurn, ScaffoldLevel, SocraticStage } from '../types';
import { SOCRATIC_STAGES } from '../types';
import { getUnit, getUnitQuestions } from '../data';
import { createId } from '../lib/id';
import { cn, Badge, Button, Callout, Card, Modal, SectionHeading } from '../components/ui';
import { IconAlert, IconArrow, IconBulb, IconChat, IconSpark } from '../components/icons';
import {
  alignStage,
  buildDialogueContext,
  finishTurn,
  helpTurn,
  openingTurn,
  replyTurn,
  stagePlan,
  type TurnDraft,
} from '../ai/socratic';
import { LiveAiError, buildPromptContext, streamSocraticReply } from '../ai/client';
import { STATIC_DEMO } from '../config';
import type { PageProps } from './types';

const SCAFFOLD_LABELS: Record<ScaffoldLevel, string> = {
  1: '完整引导',
  2: '适度引导',
  3: '最小干预',
};

function mkTurn(
  role: ChatTurn['role'],
  text: string,
  stage: SocraticStage,
  kind?: ChatTurn['kind'],
  branch?: string,
): ChatTurn {
  return { id: createId(role), role, text, stage, at: new Date().toISOString(), kind, branch };
}

export function SocraticPage({ session, update, navigate, settings, saveSettings, questions }: PageProps) {
  const unit = getUnit(session.unitId)!;
  const unitQuestions = useMemo(() => getUnitQuestions(session.unitId), [session.unitId]);
  const chat = session.chat;
  const turns = chat?.turns ?? [];

  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [error, setError] = useState<{ message: string; code: string } | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const [pendingScaffold, setPendingScaffold] = useState<ScaffoldLevel | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const initedRef = useRef(false);
  const sendingRef = useRef(false);
  const openingRef = useRef(false);
  const turnsCountRef = useRef(0);

  const finished = !!chat?.finishedAt || chat?.currentStage === 'done';
  const plan = stagePlan(chat?.scaffold ?? session.scaffold);
  const stageIdx = chat ? plan.indexOf(chat.currentStage === 'done' ? plan[plan.length - 1] : chat.currentStage) : 0;
  turnsCountRef.current = turns.length;

  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [turns.length, typing, streamText, error]);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      // 开场请求（还没有任何对话内容）不要中断：React 严格模式下组件会“卸载后立刻重挂”，
      // 一旦中断就会留下一个永远空白的对话。真正的对话进行中才需要停止流式输出。
      if (turnsCountRef.current > 0) abortRef.current?.abort();
    },
    [],
  );

  /* ------------------------- 开场 ------------------------- */
  useEffect(() => {
    if (initedRef.current) return;
    if (!session.selfAssessment || !session.verification?.completedAt) return;
    // 纯前端演示版没有 /api，历史遗留的 live 会话也拉回演示模式
    if (chat && STATIC_DEMO && chat.mode === 'live') {
      update({
        aiMode: 'demo',
        chat: {
          ...chat,
          mode: 'demo',
          turns: [...chat.turns, mkTurn('system', '当前为纯前端演示版，已切换到演示模式。', chat.currentStage)],
        },
      });
      return;
    }
    if (chat) {
      initedRef.current = true;
      return;
    }
    initedRef.current = true;

    const mode: AiMode = STATIC_DEMO ? 'demo' : session.aiMode;
    if (mode === 'demo') {
      const ctx = buildDialogueContext(
        unit,
        questions,
        session.selfAssessment,
        session.verification,
        session.scaffold,
        { turns: [], currentStage: 'gap', probesInStage: 0, hintRequests: 0 },
      );
      const open = openingTurn(ctx);
      const turn = mkTurn('ai', open.text, open.stage, open.kind, open.branch);
      update({
        chat: {
          turns: [turn],
          currentStage: open.stage,
          probesInStage: 0,
          mode,
          scaffold: session.scaffold,
          startedAt: new Date().toISOString(),
          hintRequests: 0,
        },
        currentStep: 'chat',
      });
    } else {
      update({
        chat: {
          turns: [],
          currentStage: 'gap',
          probesInStage: 0,
          mode,
          scaffold: session.scaffold,
          startedAt: new Date().toISOString(),
          hintRequests: 0,
        },
        currentStep: 'chat',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* 真实 AI 模式下主动请求开场；请求被中断或失败后不会留下空白对话 */
  useEffect(() => {
    if (!chat || chat.mode !== 'live') return;
    if (chat.turns.length > 0 || finished || error) return;
    if (openingRef.current) return;
    openingRef.current = true;
    void requestLive([], chat.currentStage === 'done' ? 'gap' : chat.currentStage).finally(() => {
      openingRef.current = false;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat?.mode, chat?.turns.length, finished, error]);

  /* ------------------------- 真实 AI 流式请求 ------------------------- */
  async function requestLive(turnsSoFar: ChatTurn[], stage: SocraticStage): Promise<void> {
    if (!session.selfAssessment) return;
    setBusy(true);
    setError(null);
    setStreamText('');
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const promptCtx = buildPromptContext(
        {
          ...session,
          scaffold: chat?.scaffold ?? session.scaffold,
          chat: {
            turns: turnsSoFar,
            currentStage: stage,
            probesInStage: 0,
            mode: 'live',
            scaffold: chat?.scaffold ?? session.scaffold,
            startedAt: chat?.startedAt ?? new Date().toISOString(),
            hintRequests: chat?.hintRequests ?? 0,
          },
        },
        unit,
        questions,
        stage,
      );
      promptCtx.scaffold = chat?.scaffold ?? session.scaffold;
      const result = await streamSocraticReply(
        promptCtx,
        { onDelta: (d) => setStreamText((prev) => prev + d) },
        controller.signal,
      );
      const turn = mkTurn('ai', result.text.trim(), result.stage, 'probe', `live:${result.stage}`);
      update((s) => ({
        chat: s.chat
          ? {
              ...s.chat,
              turns: [...s.chat.turns, turn],
              currentStage: result.stage,
              probesInStage: 0,
              finishedAt: result.stage === 'done' ? new Date().toISOString() : s.chat.finishedAt,
            }
          : s.chat,
        completedSteps:
          result.stage === 'done'
            ? Array.from(new Set([...s.completedSteps, 'chat' as const]))
            : s.completedSteps,
      }));
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      const message =
        err instanceof LiveAiError ? err.message : `调用真实模型失败：${(err as Error).message}`;
      setError({
        message,
        code: err instanceof LiveAiError ? err.code : 'unknown',
      });
    } finally {
      setBusy(false);
      setStreamText('');
      abortRef.current = null;
    }
  }

  /* ------------------------- 发送 ------------------------- */
  const send = () => {
    const text = input.trim();
    if (!text || busy || finished || sendingRef.current || !chat) return;
    sendingRef.current = true;
    setInput('');
    setError(null);

    const studentTurn = mkTurn('student', text, chat.currentStage);
    update((s) => ({
      chat: s.chat ? { ...s.chat, turns: [...s.chat.turns, studentTurn] } : s.chat,
    }));

    if (chat.mode === 'live') {
      const turnsSoFar = [...chat.turns, studentTurn];
      void requestLive(turnsSoFar, chat.currentStage).finally(() => {
        sendingRef.current = false;
      });
      return;
    }

    setTyping(true);
    const ctx = buildDialogueContext(
      unit,
      questions,
      session.selfAssessment,
      session.verification,
      chat.scaffold,
      { ...chat, turns: [...chat.turns, studentTurn] },
    );
    const reply = replyTurn(ctx, text);
    timerRef.current = window.setTimeout(() => {
      commitReply(reply);
      setTyping(false);
      sendingRef.current = false;
    }, 520);
  };

  const commitReply = (reply: TurnDraft) => {
    const turn = mkTurn('ai', reply.text, reply.stage, reply.kind, reply.branch);
    update((s) => {
      if (!s.chat) return {};
      return {
        chat: {
          ...s.chat,
          turns: [...s.chat.turns, turn],
          currentStage: reply.stage,
          probesInStage: reply.advance ? 0 : s.chat.probesInStage + 1,
          finishedAt: reply.done ? new Date().toISOString() : s.chat.finishedAt,
        },
        completedSteps: reply.done
          ? Array.from(new Set([...s.completedSteps, 'chat' as const]))
          : s.completedSteps,
      };
    });
  };

  const askHint = () => {
    if (!chat || busy || finished) return;
    if (chat.mode === 'live') {
      setInput('（我有点卡住了，能给一点提示吗？）');
      return;
    }
    const ctx = buildDialogueContext(
      unit,
      questions,
      session.selfAssessment,
      session.verification,
      chat.scaffold,
      chat,
    );
    const reply = helpTurn(ctx);
    const turn = mkTurn('ai', reply.text, reply.stage, 'hint', reply.branch);
    update((s) =>
      s.chat
        ? {
            chat: {
              ...s.chat,
              turns: [...s.chat.turns, turn],
              probesInStage: s.chat.probesInStage + 1,
              hintRequests: s.chat.hintRequests + 1,
            },
          }
        : {},
    );
  };

  const endConversation = () => {
    if (!chat) return;
    setConfirmEnd(false);
    if (chat.mode === 'demo') {
      const ctx = buildDialogueContext(
        unit,
        questions,
        session.selfAssessment,
        session.verification,
        chat.scaffold,
        chat,
      );
      const reply = finishTurn(ctx);
      update((s) =>
        s.chat
          ? {
              chat: {
                ...s.chat,
                turns: [
                  ...s.chat.turns,
                  mkTurn('system', '本轮对话已结束。', 'done'),
                  mkTurn('ai', reply.text, 'done', 'closing', 'manual-close'),
                ],
                currentStage: 'done',
                finishedAt: new Date().toISOString(),
              },
              completedSteps: Array.from(new Set([...s.completedSteps, 'chat' as const])),
            }
          : {},
      );
    } else {
      abortRef.current?.abort();
      update((s) =>
        s.chat
          ? {
              chat: {
                ...s.chat,
                turns: [...s.chat.turns, mkTurn('system', '本轮对话已结束。', 'done')],
                currentStage: 'done',
                finishedAt: new Date().toISOString(),
              },
              completedSteps: Array.from(new Set([...s.completedSteps, 'chat' as const])),
            }
          : {},
      );
    }
  };

  const changeScaffold = (level: ScaffoldLevel) => {
    if (!chat || level === chat.scaffold) return;
    if (chat.turns.length > 1) {
      setPendingScaffold(level);
      setConfirmSwitch(true);
      return;
    }
    applyScaffold(level);
  };

  const applyScaffold = (level: ScaffoldLevel) => {
    const aligned = alignStage(chat?.currentStage ?? 'gap', level);
    update((s) => ({
      scaffold: level,
      chat: s.chat
        ? {
            ...s.chat,
            scaffold: level,
            currentStage: aligned,
            probesInStage: 0,
            turns: [
              ...s.chat.turns,
              mkTurn('system', `引导强度切换为「${SCAFFOLD_LABELS[level]}」，对话从当前环节继续。`, aligned),
            ],
          }
        : s.chat,
    }));
    saveSettings({ scaffold: level });
    setConfirmSwitch(false);
  };

  const switchToDemo = () => {
    saveSettings({ aiMode: 'demo' });
    // 切换后不能留下一个“无人应答”的对话：如果没有 AI 发言，就补一个开场；
    // 如果最后一条是学生的话，就由演示引擎接着回答。
    let extra: ChatTurn[] = [];
    if (chat) {
      const base = { ...chat, mode: 'demo' as const };
      const last = base.turns[base.turns.length - 1];
      const ctx = buildDialogueContext(
        unit,
        questions,
        session.selfAssessment,
        session.verification,
        base.scaffold,
        base,
      );
      if (!base.turns.some((t) => t.role === 'ai')) {
        const open = openingTurn(ctx);
        extra = [mkTurn('ai', open.text, open.stage, open.kind, open.branch)];
      } else if (last?.role === 'student') {
        const reply = replyTurn(ctx, last.text);
        extra = [mkTurn('ai', reply.text, reply.stage, reply.kind, reply.branch)];
      }
    }
    update((s) => ({
      aiMode: 'demo',
      chat: s.chat
        ? {
            ...s.chat,
            mode: 'demo',
            turns: [
              ...s.chat.turns,
              mkTurn('system', '已切换到演示模式：接下来由内置的分支对话继续引导。', s.chat.currentStage),
              ...extra,
            ],
          }
        : s.chat,
    }));
    setError(null);
  };

  if (!session.selfAssessment || !session.verification?.completedAt) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 pt-10 sm:px-6">
        <Callout tone="warn" title="还缺少前面的数据">
          苏格拉底对话需要读取你的自评与答题结果。请先完成前面的步骤。
          <div className="mt-3">
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate(session.selfAssessment ? '#/learn/verify' : '#/learn/self')}
            >
              回到{session.selfAssessment ? '知识验证' : '自我评价'}
            </Button>
          </div>
        </Callout>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16 sm:px-6">
      <div className="pt-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <SectionHeading
            eyebrow="第 3 步 · AI 反思对话"
            title="它不会给你答案，只会问你问题"
            desc="对话会依据你的自评、答题结果和信心评分展开。你随时可以说“我不知道”，也可以要一点提示。"
          />
          <div className="mb-5 flex flex-col items-end gap-2">
            <Badge tone={chat?.mode === 'live' ? 'good' : 'info'}>
              <IconSpark className="h-3 w-3" />
              {chat?.mode === 'live' ? '真实 AI 模式' : '演示模式'}
            </Badge>
            <div className="flex items-center gap-1 rounded-lg border border-line bg-white p-0.5">
              {([1, 2, 3] as ScaffoldLevel[]).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => changeScaffold(lv)}
                  aria-pressed={chat?.scaffold === lv}
                  title={SCAFFOLD_LABELS[lv]}
                  className={cn(
                    'rounded-md px-2 py-1 text-[11px] transition-colors',
                    chat?.scaffold === lv
                      ? 'bg-brand-600 text-white'
                      : 'text-ink-500 hover:bg-brand-50 hover:text-brand-700',
                  )}
                >
                  {SCAFFOLD_LABELS[lv]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 环节指示 */}
        <div className="mb-4 rounded-xl border border-line bg-white px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {plan.map((st, i) => {
                const meta = SOCRATIC_STAGES.find((x) => x.id === st)!;
                const active = chat?.currentStage === st && !finished;
                const passed = finished || i < stageIdx;
                return (
                  <span key={st} className="inline-flex items-center gap-1.5">
                    {i > 0 && <span className="text-ink-500/40">›</span>}
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
                        active
                          ? 'bg-brand-600 text-white'
                          : passed
                            ? 'bg-brand-50 text-brand-700'
                            : 'bg-mist text-ink-500',
                      )}
                      title={meta.intent}
                    >
                      {meta.label}
                    </span>
                  </span>
                );
              })}
            </div>
            <span className="text-[11px] text-ink-500">
              {finished ? '对话已结束' : `第 ${Math.min(stageIdx + 1, plan.length)} / ${plan.length} 环节 · ${SCAFFOLD_LABELS[(chat?.scaffold ?? 1) as ScaffoldLevel]}`}
            </span>
          </div>
          {chat?.scaffold === 3 && (
            <p className="mt-2 text-[11px] text-ink-500">
              最小干预模式只保留两个环节：只给一句提醒，其余由你自己完成。
            </p>
          )}
        </div>
      </div>

      {/* 对话区 */}
      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line px-5 py-3">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-50 text-brand-600">
            <IconChat className="h-4 w-4" />
          </span>
          <div>
            <div className="text-sm font-medium text-ink-800">引导教师</div>
            <div className="text-[11px] text-ink-500">
              基于你的 {Object.keys(session.verification.responses).length} 道作答与自评展开
            </div>
          </div>
          <div className="ml-auto flex items-center gap-1.5 text-[11px] text-ink-500">
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                error ? 'bg-rose-400' : chat?.mode === 'live' ? 'bg-brand-400' : 'bg-emerald-400',
              )}
            />
            {chat?.mode === 'live'
              ? error
                ? '模型连接异常'
                : '真实模型 · 服务端代理'
              : '内置分支对话'}
          </div>
        </div>

        <div className="max-h-[58vh] min-h-[360px] space-y-4 overflow-y-auto bg-mist/40 px-4 py-5 sm:px-5">
          {turns.length === 0 && !busy && (
            <div className="py-10 text-center text-xs text-ink-500">还没有开始对话。</div>
          )}
          {turns.length === 0 && busy && (
            <div className="py-10 text-center text-xs text-ink-500">正在请求模型…</div>
          )}

          {turns.map((t) => {
            if (t.role === 'system') {
              return (
                <div key={t.id} className="flex justify-center">
                  <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] text-ink-500 shadow-sm">
                    {t.text}
                  </span>
                </div>
              );
            }
            if (t.role === 'student') {
              return (
                <div key={t.id} className="flex justify-end">
                  <div className="max-w-[82%] animate-fade-up rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-[13.5px] leading-relaxed text-white shadow-sm">
                    <p className="whitespace-pre-wrap">{t.text}</p>
                  </div>
                </div>
              );
            }
            return (
              <div key={t.id} className="flex gap-2.5">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-brand-600 shadow-sm">
                  <IconSpark className="h-3.5 w-3.5" />
                </span>
                <div className="max-w-[85%] animate-fade-up">
                  <div className="rounded-2xl rounded-tl-md border border-line bg-white px-4 py-3 text-[13.5px] leading-relaxed text-ink-800 shadow-sm">
                    <p className="whitespace-pre-wrap">{t.text}</p>
                  </div>
                  <div className="mt-1 flex items-center gap-2 pl-1 text-[10px] text-ink-500">
                    <span>{new Date(t.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</span>
                    {t.kind === 'hint' && <span className="text-amber-600">提示</span>}
                    {t.kind === 'closing' && <span>收束</span>}
                  </div>
                </div>
              </div>
            );
          })}

          {typing && <TypingRow />}
          {busy && !typing && <TypingRow label={streamText ? '' : '正在生成…'} text={streamText} />}
          <div ref={bottomRef} />
        </div>

        {/* 输入区 */}
        <div className="border-t border-line bg-white px-4 py-3.5 sm:px-5">
          {error && (
            <Callout tone="bad" title="真实模型调用失败" icon={<IconAlert className="h-4 w-4" />} className="mb-3">
              <p className="text-[12.5px]">{error.message}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (!chat) return;
                    void requestLive(chat.turns, chat.currentStage);
                  }}
                >
                  重试
                </Button>
                <Button size="sm" variant="primary" onClick={switchToDemo}>
                  切换到演示模式
                </Button>
              </div>
              <p className="mt-2 text-[11px] text-ink-500">
                演示模式不需要任何密钥，对话逻辑同样是分支式的，可以继续完成整轮学习。
              </p>
            </Callout>
          )}

          {finished ? (
            <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <div className="text-sm font-medium text-ink-800">对话已结束</div>
                <div className="text-[11px] text-ink-500">接下来这一段要由你自己写，AI 不会替你动笔。</div>
              </div>
              <Button
                variant="primary"
                onClick={() => {
                  update((s) => ({
                    currentStep: 'reflect',
                    completedSteps: Array.from(new Set([...s.completedSteps, 'chat' as const])),
                  }));
                  navigate('#/learn/reflect');
                }}
              >
                去写独立反思
                <IconArrow className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <>
              <div className="flex items-end gap-2">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value.slice(0, 600))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  rows={2}
                  placeholder="用自己的话说就行，不用写得完整。Enter 发送，Shift+Enter 换行。"
                  disabled={busy || typing}
                  className="min-h-[52px] flex-1 resize-none rounded-xl border border-line bg-white px-3.5 py-2.5 text-[13.5px] leading-relaxed text-ink-800 placeholder:text-ink-500/60 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100 disabled:opacity-60"
                />
                <Button variant="primary" size="md" onClick={send} disabled={busy || typing || !input.trim()}>
                  发送
                </Button>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={askHint}
                    disabled={busy || typing}
                    className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-[11px] text-ink-600 transition-colors hover:border-amber-300 hover:text-amber-700 disabled:opacity-50"
                  >
                    <IconBulb className="h-3.5 w-3.5" />
                    我需要一点提示
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmEnd(true)}
                    className="rounded-lg px-2.5 py-1 text-[11px] text-ink-500 transition-colors hover:bg-mist hover:text-ink-700"
                  >
                    结束本轮对话
                  </button>
                </div>
                <span className="text-[10.5px] text-ink-500">
                  AI 提供脚手架，不替代你思考 · 已请求提示 {chat?.hintRequests ?? 0} 次
                </span>
              </div>
            </>
          )}
        </div>
      </Card>

      <p className="mt-3 text-center text-[11px] leading-relaxed text-ink-500">
        如果 AI 直接给了你答案或替你下了结论，那它就越界了——你可以点“结束本轮对话”，在反思里写下你的判断。
      </p>

      {/* 切换确认 */}
      <Modal
        open={confirmSwitch}
        title="切换引导强度？"
        onClose={() => setConfirmSwitch(false)}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setConfirmSwitch(false)}>
              取消
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (pendingScaffold) applyScaffold(pendingScaffold);
                else setConfirmSwitch(false);
              }}
            >
              确认切换
            </Button>
          </>
        }
      >
        对话已经开始，切换后新的引导强度会从当前环节继续生效，这次切换也会被记录下来（用于研究分析）。
      </Modal>

      {/* 结束确认 */}
      <Modal
        open={confirmEnd}
        title="结束本轮对话？"
        onClose={() => setConfirmEnd(false)}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setConfirmEnd(false)}>
              继续对话
            </Button>
            <Button variant="primary" size="sm" onClick={endConversation}>
              结束并去写反思
            </Button>
          </>
        }
      >
        结束后，AI 不再提问，你需要自己完成下一页的五个反思问题。对话记录会完整保留在学习报告中。
      </Modal>
    </div>
  );
}

function TypingRow({ label, text }: { label?: string; text?: string }) {
  return (
    <div className="flex gap-2.5">
      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-brand-600 shadow-sm">
        <IconSpark className="h-3.5 w-3.5" />
      </span>
      <div className="max-w-[85%] rounded-2xl rounded-tl-md border border-line bg-white px-4 py-3 shadow-sm">
        {text ? (
          <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-800">{text}</p>
        ) : (
          <div className="flex items-center gap-2 text-[11px] text-ink-500">
            <span className="flex gap-1">
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-brand-400" />
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-brand-400 [animation-delay:0.2s]" />
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-brand-400 [animation-delay:0.4s]" />
            </span>
            {label || '正在组织下一个问题…'}
          </div>
        )}
      </div>
    </div>
  );
}

export { SCAFFOLD_LABELS };