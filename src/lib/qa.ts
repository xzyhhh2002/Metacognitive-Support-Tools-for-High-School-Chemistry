import { judgeBasis, explainsConcentration, explainsCondition } from '../ai/review';
import { kcsFor, stepsFor } from '../ai/subject';
import { cohortStats, COHORT } from '../data/reviewCohort';

/**
 * 仅供验收使用的调试钩子。
 *
 * 只在两种构建里存在：
 *   1. 本地开发（`npm run dev`，import.meta.env.DEV === true）
 *   2. 显式打开 VITE_QA_HOOKS=1 的测试构建（见 `.env.test` / `npm run build:test`）
 * 生产构建里这段代码会被静态替换成 `if (true) return;` 并被摇树掉，
 * 因此线上不会暴露任何内部函数。
 *
 * 即使存在，也必须带 `?debug=1` 才会挂载。
 */
const QA_ENABLED = import.meta.env.DEV || import.meta.env.VITE_QA_HOOKS === '1';

export function installQaHooks(): void {
  if (!QA_ENABLED) return;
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