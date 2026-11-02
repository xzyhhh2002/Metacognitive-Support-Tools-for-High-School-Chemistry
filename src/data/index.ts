import type { Question, Unit, UnitId } from '../types';
import { equilibriumQuestions, equilibriumUnit } from './equilibrium';
import { extraQuestions, extraUnits } from './extraUnits';
import { transferQuestions } from './transfer';

/** 首页展示顺序：把完整演示单元放在第二个，方便教师直接进入 */
const UNIT_ORDER: UnitId[] = ['rate', 'equilibrium', 'ionization', 'redox'];

export const units: Unit[] = [...extraUnits, equilibriumUnit].sort(
  (a, b) => UNIT_ORDER.indexOf(a.id) - UNIT_ORDER.indexOf(b.id),
);

export const allQuestions: Question[] = [...extraQuestions, ...equilibriumQuestions];

export { transferQuestions };

export function getUnit(id: UnitId): Unit | undefined {
  return units.find((u) => u.id === id);
}

export function getUnitQuestions(unitId: UnitId): Question[] {
  return allQuestions.filter((q) => q.unitId === unitId);
}

export function getConceptQuestions(unitId: UnitId): Question[] {
  return getUnitQuestions(unitId).filter((q) => q.kind === 'concept');
}

export function getExampleQuestions(unitId: UnitId): Question[] {
  return getUnitQuestions(unitId).filter((q) => q.kind === 'example');
}

export function getQuestion(id: string): Question | undefined {
  return allQuestions.find((q) => q.id === id) || transferQuestions.find((q) => q.id === id);
}

export function questionsByIds(ids: string[]): Question[] {
  return ids.map((id) => getQuestion(id)).filter((q): q is Question => !!q);
}

export const ALL_QUESTIONS = [...allQuestions, ...transferQuestions];