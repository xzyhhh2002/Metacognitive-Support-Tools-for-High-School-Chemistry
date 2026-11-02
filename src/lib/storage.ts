import type { AppSettings, Session, StepId, UnitId } from '../types';
import { createSessionId, nowIso } from './id';

const SESSIONS_KEY = 'chem-meta.sessions.v1';
const CURRENT_KEY = 'chem-meta.current.v1';
const SETTINGS_KEY = 'chem-meta.settings.v1';

export const STORAGE_KEYS = { SESSIONS_KEY, CURRENT_KEY, SETTINGS_KEY };

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function canUseStorage(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.localStorage;
  } catch {
    return false;
  }
}

export function loadSessions(): Session[] {
  if (!canUseStorage()) return [];
  const list = safeParse<Session[]>(localStorage.getItem(SESSIONS_KEY), []);
  if (!Array.isArray(list)) return [];
  return list.filter((s) => s && typeof s.id === 'string');
}

export function saveSessions(sessions: Session[]): void {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  } catch (err) {
    // 配额溢出时不静默失败：把错误抛给 UI 层提示学生导出后清理。
    throw new Error(
      `本地存储写入失败：${err instanceof Error ? err.message : String(err)}。请先在学习报告页导出数据，再清除历史会话。`,
    );
  }
}

/**
 * 保存单个会话。
 * 关键约束：selfAssessment 一旦 locked，任何后续写入都不能修改其中的原始回答，
 * 只能保留旧值。这样“AI 介入前的自我评价”在数据层面就不可能被覆盖。
 */
export function upsertSession(sessions: Session[], next: Session): Session[] {
  const idx = sessions.findIndex((s) => s.id === next.id);
  if (idx === -1) return [...sessions, next];
  const prev = sessions[idx];
  const merged: Session = { ...next };
  if (prev.selfAssessment?.locked) {
    merged.selfAssessment = prev.selfAssessment;
  }
  merged.createdAt = prev.createdAt;
  merged.updatedAt = nowIso();
  const copy = sessions.slice();
  copy[idx] = merged;
  return copy;
}

export function getCurrentSessionId(): string | null {
  if (!canUseStorage()) return null;
  return localStorage.getItem(CURRENT_KEY);
}

export function setCurrentSessionId(id: string | null): void {
  if (!canUseStorage()) return;
  if (id) localStorage.setItem(CURRENT_KEY, id);
  else localStorage.removeItem(CURRENT_KEY);
}

export function clearAllData(): void {
  if (!canUseStorage()) return;
  localStorage.removeItem(SESSIONS_KEY);
  localStorage.removeItem(CURRENT_KEY);
}

export function createSession(unitId: UnitId, unitName: string, scaffold: 1 | 2 | 3, aiMode: 'demo' | 'live'): Session {
  const prefix = unitId === 'equilibrium' ? 'EQ' : unitId === 'rate' ? 'RT' : unitId === 'ionization' ? 'ION' : 'RDX';
  const ts = nowIso();
  return {
    id: createSessionId(prefix),
    createdAt: ts,
    updatedAt: ts,
    unitId,
    unitName,
    currentStep: 'self',
    completedSteps: [],
    scaffold,
    aiMode,
  };
}

export const DEFAULT_SETTINGS: AppSettings = {
  aiMode: 'demo',
  scaffold: 1,
  live: {
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
};

export function loadSettings(): AppSettings {
  if (!canUseStorage()) return { ...DEFAULT_SETTINGS };
  const raw = safeParse<Partial<AppSettings>>(localStorage.getItem(SETTINGS_KEY), {});
  return {
    aiMode: raw.aiMode === 'live' ? 'live' : 'demo',
    scaffold: raw.scaffold === 2 || raw.scaffold === 3 ? raw.scaffold : 1,
    live: {
      baseUrl: raw.live?.baseUrl || DEFAULT_SETTINGS.live.baseUrl,
      model: raw.live?.model || DEFAULT_SETTINGS.live.model,
    },
  };
}

export function saveSettings(settings: AppSettings): void {
  if (!canUseStorage()) return;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

/** 步骤顺序，用于进度计算 */
export const STEP_ORDER: StepId[] = ['self', 'verify', 'chat', 'reflect', 'report'];

export function stepIndex(step: StepId): number {
  const i = STEP_ORDER.indexOf(step);
  return i < 0 ? 0 : i;
}