import type { ReviewRecord, ReviewSubject } from '../types';
import { createSessionId, nowIso } from './id';

/**
 * 复盘的存储：与六模块会话分开一个键，互不影响。
 * 仍然只存匿名编号，不含姓名与学号。
 *
 * 注意：图片以 data URL 存在本条记录里，只在本机浏览器；
 * 数据量大时由 UI 层提示导出/清理。
 */
const REVIEWS_KEY = 'chem-meta.reviews.v1';
const DRAFT_KEY = 'chem-meta.review.draft.v1';
/** 当前正在做的复盘 id：避免“上一份没做完的复盘”抢走新选的题 */
const CURRENT_REVIEW_KEY = 'chem-meta.review.current.v1';

export const REVIEW_STORAGE_KEY = REVIEWS_KEY;
export const REVIEW_DRAFT_KEY = DRAFT_KEY;
export const REVIEW_CURRENT_KEY = CURRENT_REVIEW_KEY;

function canUseStorage(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.localStorage;
  } catch {
    return false;
  }
}

export function loadReviews(): ReviewRecord[] {
  if (!canUseStorage()) return [];
  try {
    const raw = localStorage.getItem(REVIEWS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as ReviewRecord[];
    if (!Array.isArray(list)) return [];
    return list.filter((r) => r && typeof r.id === 'string');
  } catch {
    return [];
  }
}

export function saveReviews(list: ReviewRecord[]): void {
  if (!canUseStorage()) return;
  localStorage.setItem(REVIEWS_KEY, JSON.stringify(list));
}

export function upsertReview(record: ReviewRecord): ReviewRecord[] {
  const list = loadReviews();
  const idx = list.findIndex((r) => r.id === record.id);
  const next = { ...record, updatedAt: nowIso() };
  if (idx === -1) list.push(next);
  else list[idx] = next;
  saveReviews(list);
  return list;
}

export function getReview(id: string): ReviewRecord | undefined {
  return loadReviews().find((r) => r.id === id);
}

export function createReview(caseId: string, subject?: ReviewSubject): ReviewRecord {
  const ts = nowIso();
  return {
    id: createSessionId('RV'),
    createdAt: ts,
    updatedAt: ts,
    caseId,
    stage: subject ? 'recall' : 'capture',
    subject,
  };
}

/** 学生端进入复盘时用：优先续做「当前」这一条，否则按兜底题目新开一份 */
export function openOrCreate(caseId: string, fallbackSubject: ReviewSubject): ReviewRecord {
  const currentId = canUseStorage() ? localStorage.getItem(CURRENT_REVIEW_KEY) : null;
  if (currentId) {
    const current = loadReviews().find((r) => r.id === currentId);
    // 已完成的也返回：刷新后应看到刚做完的结果，而不是被重置成新复盘
    if (current) return current;
  }
  const fresh = createReview(caseId, fallbackSubject);
  setCurrentReview(fresh.id);
  upsertReview(fresh);
  return fresh;
}

export function setCurrentReview(id: string | null): void {
  if (!canUseStorage()) return;
  if (id) localStorage.setItem(CURRENT_REVIEW_KEY, id);
  else localStorage.removeItem(CURRENT_REVIEW_KEY);
}

export function getCurrentReviewId(): string | null {
  if (!canUseStorage()) return null;
  return localStorage.getItem(CURRENT_REVIEW_KEY);
}

/** 拍照/试卷页确认题目后，创建一条新记录并交给 `#/review` 继续 */
export function startReviewWithSubject(caseId: string, subject: ReviewSubject): ReviewRecord {
  const record = createReview(caseId, subject);
  upsertReview(record);
  setCurrentReview(record.id);
  return record;
}

export function clearReviews(): void {
  if (!canUseStorage()) return;
  localStorage.removeItem(REVIEWS_KEY);
  localStorage.removeItem(DRAFT_KEY);
  localStorage.removeItem(CURRENT_REVIEW_KEY);
}