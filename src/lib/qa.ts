import { judgeBasis, explainsConcentration, explainsCondition, nextProbe, classifyAnswer } from '../ai/review';
import { judgePracticeBasis } from '../ai/basisJudge';
import { kcsFor, stepsFor, analyzeSubject } from '../ai/subject';
import { cohortStats, COHORT } from '../data/reviewCohort';
import { PRACTICES, practiceById } from '../data/practice';
import { PRESET_PAPER, findPresetByContent } from '../data/paper';
import { relationToOriginal } from '../data/practice';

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
    judgePracticeBasis,
    explainsConcentration,
    explainsCondition,
    classifyAnswer,
    nextProbe,
    kcsFor,
    stepsFor,
    analyzeSubject,
    cohortStats,
    cohortRows: COHORT.map((c) => ({
      id: c.id,
      recallBasis: c.recallBasis,
      variantBasis: c.variantBasis,
    })),
    practices: PRACTICES,
    practiceById,
    paper: PRESET_PAPER,
    findPresetByContent,
    relationToOriginal,
  };
}