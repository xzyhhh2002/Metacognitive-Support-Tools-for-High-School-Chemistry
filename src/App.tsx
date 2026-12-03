import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppSettings, Session, StepId, UnitId } from './types';
import { allQuestions, units } from './data';
import {
  createSession,
  getCurrentSessionId,
  loadSessions,
  loadSettings,
  saveSessions,
  saveSettings as persistSettings,
  setCurrentSessionId,
  STEP_ORDER,
  upsertSession,
} from './lib/storage';
import { nowIso } from './lib/id';
import { STATIC_DEMO } from './config';
import { Stepper } from './components/Stepper';
import { Badge, cn } from './components/ui';
import { IconFlask, IconSettings } from './components/icons';
import { Home } from './pages/Home';
import { SelfAssessmentPage } from './pages/SelfAssessment';
import { VerificationPage } from './pages/Verification';
import { SocraticPage } from './pages/Socratic';
import { ReflectionPage } from './pages/Reflection';
import { ReportPage } from './pages/Report';
import { TransferPage } from './pages/Transfer';
import { ReviewPage } from './pages/Review';
import { ReviewTeacherPage } from './pages/ReviewTeacher';
import { SettingsPage } from './pages/Settings';
import { ReviewStartPage } from './pages/ReviewStart';
import { ReviewUploadPage } from './pages/ReviewUpload';
import { ReviewPaperPage } from './pages/ReviewPaper';

type Route =
  | { name: 'home' }
  | { name: 'learn'; step: StepId }
  | { name: 'transfer' }
  | { name: 'review' }
  | { name: 'review-start' }
  | { name: 'review-upload' }
  | { name: 'review-paper' }
  | { name: 'review-bank'; questionId: string }
  | { name: 'review-teacher' }
  | { name: 'settings' };

function parseHash(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts[0] === 'learn') {
    const step = parts[1] as StepId | undefined;
    if (step === 'self' || step === 'verify' || step === 'chat' || step === 'reflect' || step === 'report') {
      return { name: 'learn', step };
    }
  }
  if (parts[0] === 'transfer') return { name: 'transfer' };
  if (parts[0] === 'review') {
    if (parts[1] === 'teacher') return { name: 'review-teacher' };
    if (parts[1] === 'start') return { name: 'review-start' };
    if (parts[1] === 'upload') return { name: 'review-upload' };
    if (parts[1] === 'paper') return { name: 'review-paper' };
    if (parts[1] === 'bank' && parts[2]) return { name: 'review-bank', questionId: parts[2] };
    return { name: 'review' };
  }
  if (parts[0] === 'settings') return { name: 'settings' };
  return { name: 'home' };
}

const STEP_LABEL: Record<StepId, string> = {
  self: '自我评价',
  verify: '知识验证',
  chat: 'AI 反思',
  reflect: '独立总结',
  report: '学习报告',
};

/** 判断某个步骤的前置条件是否满足 */
function stepAllowed(session: Session, step: StepId): boolean {
  switch (step) {
    case 'self':
      return true;
    case 'verify':
      return !!session.selfAssessment;
    case 'chat':
      return !!session.verification?.completedAt;
    case 'reflect':
      return !!session.chat?.finishedAt || session.chat?.currentStage === 'done';
    case 'report':
      return !!session.reflection?.submittedAt;
    default:
      return false;
  }
}

function fallbackStep(session: Session): StepId {
  if (!session.selfAssessment) return 'self';
  if (!session.verification?.completedAt) return 'verify';
  if (!(session.chat?.finishedAt || session.chat?.currentStage === 'done')) return 'chat';
  if (!session.reflection?.submittedAt) return 'reflect';
  return 'report';
}

export default function App() {
  const [sessions, setSessions] = useState<Session[]>(() => loadSessions());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [currentId, setCurrentId] = useState<string | null>(() => getCurrentSessionId());
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  /* ------------------------- 路由 ------------------------- */
  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((path: string) => {
    const target = path.startsWith('#') ? path : `#${path.startsWith('/') ? path : `/${path}`}`;
    if (window.location.hash === target) {
      setRoute(parseHash(target));
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    window.location.hash = target;
  }, []);

  /* ------------------------- 持久化 ------------------------- */
  useEffect(() => {
    try {
      saveSessions(sessions);
      setStorageWarning(null);
    } catch (err) {
      setStorageWarning(err instanceof Error ? err.message : String(err));
    }
  }, [sessions]);

  useEffect(() => {
    setCurrentSessionId(currentId);
  }, [currentId]);

  const session = useMemo(() => sessions.find((s) => s.id === currentId) ?? null, [sessions, currentId]);

  const update = useCallback(
    (patch: Partial<Session> | ((s: Session) => Partial<Session>)) => {
      if (!currentId) return;
      setSessions((prev) => {
        const cur = prev.find((s) => s.id === currentId);
        if (!cur) return prev;
        const p = typeof patch === 'function' ? patch(cur) : patch;
        const next: Session = { ...cur, ...p, updatedAt: nowIso() };
        return upsertSession(prev, next);
      });
      setStorageWarning(null);
    },
    [currentId],
  );

  const startSession = (unitId: UnitId, scaffold: 1 | 2 | 3, mode: 'demo' | 'live') => {
    const unit = units.find((u) => u.id === unitId)!;
    const s = createSession(unitId, unit.name, scaffold, mode);
    setSessions((prev) => [...prev, s]);
    setCurrentId(s.id);
    navigate('#/learn/self');
  };

  const openSession = (id: string) => {
    const s = sessions.find((x) => x.id === id);
    if (!s) return;
    setCurrentId(id);
    navigate(`#/learn/${fallbackStep(s)}`);
  };

  const resumeSession = (id: string) => openSession(id);

  const deleteSession = (id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (currentId === id) setCurrentId(null);
  };

  const clearAll = () => {
    setSessions([]);
    setCurrentId(null);
    navigate('#/');
  };

  const saveSettingsPartial = (patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch, live: { ...prev.live, ...(patch.live ?? {}) } };
      persistSettings(next);
      return next;
    });
  };

  /* ------------------------- 学习流程守卫 ------------------------- */
  const learnStep = route.name === 'learn' && session ? route.step : null;
  const allowedStep =
    session && route.name === 'learn' && !stepAllowed(session, route.step) ? fallbackStep(session) : learnStep;

  useEffect(() => {
    if (!session || route.name !== 'learn') return;
    if (!stepAllowed(session, route.step)) {
      navigate(`#/learn/${fallbackStep(session)}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id, route.name, route.name === 'learn' ? route.step : '']);

  const pageProps = session
    ? { session, update, navigate, settings, saveSettings: saveSettingsPartial, questions: allQuestions }
    : null;

  const completed = session?.completedSteps ?? [];
  const reachableSteps = session ? STEP_ORDER.filter((s) => stepAllowed(session, s)) : [];

  /* ------------------------- 渲染 ------------------------- */
  let body: React.ReactNode = null;

  if (route.name === 'home' || (!session && (route.name === 'learn' || route.name === 'transfer'))) {
    body = (
      <Home
        sessions={sessions}
        settings={settings}
        saveSettings={saveSettingsPartial}
        onStart={startSession}
        onResume={resumeSession}
        navigate={navigate}
      />
    );
  } else if (route.name === 'review') {
    body = <ReviewPage navigate={navigate} />;
  } else if (route.name === 'review-start') {
    body = <ReviewStartPage navigate={navigate} />;
  } else if (route.name === 'review-upload') {
    body = <ReviewUploadPage navigate={navigate} />;
  } else if (route.name === 'review-paper') {
    body = <ReviewPaperPage navigate={navigate} />;
  } else if (route.name === 'review-bank') {
    // key 必须带题号：否则同一组件实例不会重新初始化，会残留上一份复盘
    body = <ReviewPage key={route.questionId} navigate={navigate} bankId={route.questionId} />;
  } else if (route.name === 'review-teacher') {
    body = <ReviewTeacherPage navigate={navigate} />;
  } else if (route.name === 'settings') {
    body = (
      <SettingsPage
        sessions={sessions}
        settings={settings}
        saveSettings={saveSettingsPartial}
        navigate={navigate}
        onOpenSession={openSession}
        onDeleteSession={deleteSession}
        onClearAll={clearAll}
        questions={allQuestions}
        storageWarning={storageWarning}
      />
    );
  } else if (route.name === 'transfer' && session && pageProps) {
    body = <TransferPage {...pageProps} />;
  } else if (route.name === 'learn' && session && pageProps) {
    const step = allowedStep ?? 'self';
    const page =
      step === 'self' ? (
        <SelfAssessmentPage {...pageProps} />
      ) : step === 'verify' ? (
        <VerificationPage {...pageProps} />
      ) : step === 'chat' ? (
        <SocraticPage {...pageProps} />
      ) : step === 'reflect' ? (
        <ReflectionPage {...pageProps} />
      ) : (
        <ReportPage {...pageProps} />
      );

    body = (
      <div>
        <div className="no-print border-b border-line bg-white/80 backdrop-blur">
          <div className="mx-auto w-full max-w-4xl px-4 py-3 sm:px-6">
            <Stepper
              current={step}
              completed={completed}
              reachable={reachableSteps}
              onNavigate={(s) => navigate(`#/learn/${s}`)}
            />
          </div>
        </div>
        <div className="mx-auto w-full max-w-4xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-[11px] text-ink-500">
            <span className="font-medium text-ink-600">{session.unitName}</span>
            <span className="text-ink-500/50">·</span>
            <span>{STEP_LABEL[step]}</span>
            <span className="text-ink-500/50">·</span>
            <span className="font-mono">{session.id}</span>
            <button
              type="button"
              onClick={() => navigate('#/settings')}
              className="ml-auto text-brand-600 hover:underline"
            >
              数据与设置
            </button>
          </div>
        </div>
        {page}
      </div>
    );
  } else {
    body = (
      <Home
        sessions={sessions}
        settings={settings}
        saveSettings={saveSettingsPartial}
        onStart={startSession}
        onResume={resumeSession}
        navigate={navigate}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-mist">
      <header className="no-print sticky top-0 z-40 border-b border-line/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate('#/')}
            className="flex items-center gap-2.5 rounded-lg py-1 pr-1 transition-opacity hover:opacity-80"
          >
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand-950 text-white">
              <IconFlask className="h-4 w-4" />
            </span>
            <span className="text-left leading-tight">
              <span className="block text-[13px] font-semibold tracking-tight text-ink-900">化学元认知</span>
              <span className="hidden text-[10px] text-ink-500 sm:block">AI 学习反思系统</span>
            </span>
          </button>

          <nav className="ml-2 flex items-center gap-0.5 text-[12.5px] sm:ml-4 sm:gap-1">
            <button
              type="button"
              onClick={() => navigate('#/')}
              className={cn(
                'rounded-lg px-2 py-1.5 transition-colors sm:px-2.5',
                route.name === 'home' ? 'bg-brand-50 text-brand-700' : 'text-ink-500 hover:text-ink-800',
              )}
            >
              首页
            </button>
            {/* 手机上首页已提供「复盘」入口，这里只保留教师入口，避免顶栏挤成一排 */}
            <button
              type="button"
              data-role="nav-review"
              onClick={() => navigate('#/review/start')}
              className={cn(
                'hidden rounded-lg px-2.5 py-1.5 transition-colors sm:inline-block',
                route.name.startsWith('review') && route.name !== 'review-teacher'
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-ink-500 hover:text-ink-800',
              )}
            >
              复盘错题
            </button>
            <button
              type="button"
              data-role="nav-teacher"
              onClick={() => navigate('#/review/teacher')}
              className={cn(
                'rounded-lg px-2 py-1.5 transition-colors sm:px-2.5',
                route.name === 'review-teacher' ? 'bg-brand-50 text-brand-700' : 'text-ink-500 hover:text-ink-800',
              )}
            >
              教师入口
            </button>
            <button
              type="button"
              data-role="nav-settings"
              onClick={() => navigate('#/settings')}
              className={cn(
                'hidden rounded-lg px-2.5 py-1.5 transition-colors sm:inline-block',
                route.name === 'settings' ? 'bg-brand-50 text-brand-700' : 'text-ink-500 hover:text-ink-800',
              )}
            >
              数据与设置
            </button>
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {route.name !== 'home' && (
              <Badge
                tone={!STATIC_DEMO && settings.aiMode === 'live' ? 'good' : 'info'}
                className="hidden sm:inline-flex"
              >
                {!STATIC_DEMO && settings.aiMode === 'live' ? '真实 AI' : '演示模式'}
              </Badge>
            )}
            <button
              type="button"
              onClick={() => navigate('#/settings')}
              aria-label="设置"
              className="grid h-9 w-9 place-items-center rounded-lg text-ink-500 transition-colors hover:bg-brand-50 hover:text-brand-700"
            >
              <IconSettings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">{body}</main>

      <footer className="no-print border-t border-line bg-white/60 py-6">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 text-[11px] text-ink-500 sm:px-6">
          <span>
            化学元认知 · 高中化学 AI 学习反思系统 · 数据仅保存在本机浏览器
          </span>
          <span className="flex items-center gap-3">
            <button type="button" onClick={() => navigate('#/settings')} className="hover:text-brand-700">
              数据导出
            </button>
            <span className="text-ink-500/40">|</span>
            <span>v1.0 · 教学原型</span>
          </span>
        </div>
      </footer>
    </div>
  );
}