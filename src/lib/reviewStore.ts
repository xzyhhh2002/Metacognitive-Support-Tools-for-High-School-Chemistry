import type { ReviewRecord } from '../types';
import { createSessionId, nowIso } from './id';

/**
 * 复盘的存储：与六模块会话分开一个键，互不影响。
 * 仍然只存匿名编号，不含姓名与学号。
 */
const REVIEWS_KEY = 'chem-meta.reviews.v1';

export const REVIEW_STORAGE_KEY = REVIEWS_KEY;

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

export function createReview(caseId: string): ReviewRecord {
  const ts = nowIso();
  return {
    id: createSessionId('RV'),
    createdAt: ts,
    updatedAt: ts,
    caseId,
    stage: 'recall',
  };
}

export function clearReviews(): void {
  if (!canUseStorage()) return;
  localStorage.removeItem(REVIEWS_KEY);
}