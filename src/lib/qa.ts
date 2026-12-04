import { judgeBasis, explainsConcentration, explainsCondition } from '../ai/review';
import { kcsFor, stepsFor } from '../ai/subject';
import { cohortStats } from '../data/reviewCohort';
import { COHORT } from '../data/reviewCohort';

/**
 * 仅供验收使用的调试钩子：只有 URL 带 `?debug=1` 时才挂到 window 上。
 *
 * 用途：证明「学生端的结果反馈」和「教师端的统计」用的是同一套判定函数，
 * 而不是两份长得像的规则。正式使用不会暴露任何东西。
 */
export function installQaHooks(): void {
  if (typeof window === 'undefined') return;
  if (!window.location.search.includes('debug=1')) return;
  (window as unknown as Record<string, unknown>).__chemMeta = {
    judgeBasis,
    explainsConcentration,
    explainsCondition,
    kcsFor,
    stepsFor,
    cohortStats,
    cohortRows: COHORT.map((c) => ({
      id: c.id,
      recallBasis: c.recallBasis,
      variantBasis: c.variantBasis,
    })),
  };
}