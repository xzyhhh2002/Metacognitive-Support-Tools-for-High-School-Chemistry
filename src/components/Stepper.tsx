import type { StepId } from '../types';
import { IconCheck } from './icons';
import { cn } from './ui';

const STEPS: { id: StepId; label: string; short: string }[] = [
  { id: 'self', label: '自我评价', short: '自评' },
  { id: 'verify', label: '知识验证', short: '验证' },
  { id: 'chat', label: 'AI 反思', short: '对话' },
  { id: 'reflect', label: '独立总结', short: '总结' },
  { id: 'report', label: '学习报告', short: '报告' },
];

export function Stepper({
  current,
  completed,
  reachable: reachableSteps,
  onNavigate,
  className,
}: {
  current: StepId;
  completed: StepId[];
  reachable?: StepId[];
  onNavigate?: (step: StepId) => void;
  className?: string;
}) {
  const currentIdx = STEPS.findIndex((s) => s.id === current);
  const progress = (currentIdx / (STEPS.length - 1)) * 100;

  return (
    <div className={cn('no-print', className)}>
      <div className="relative">
        <div className="absolute left-[10%] right-[10%] top-[15px] h-[2px] rounded-full bg-line" />
        <div
          className="absolute left-[10%] top-[15px] h-[2px] rounded-full bg-brand-500 transition-[width] duration-500"
          style={{ width: `calc(${progress}% * 0.8)` }}
        />
        <ol className="relative grid grid-cols-5">
          {STEPS.map((step, i) => {
            const isCurrent = step.id === current;
            const isDone = completed.includes(step.id) && !isCurrent;
            const reachable = reachableSteps
              ? reachableSteps.includes(step.id)
              : i <= currentIdx || completed.includes(step.id);
            return (
              <li key={step.id} className="flex justify-center">
                <button
                  type="button"
                  disabled={!reachable || !onNavigate}
                  onClick={() => reachable && onNavigate?.(step.id)}
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-label={`第 ${i + 1} 步：${step.label}${isDone ? '（已完成）' : ''}`}
                  className={cn(
                    'group flex w-full flex-col items-center gap-2 rounded-lg py-0.5',
                    !reachable && 'cursor-not-allowed',
                  )}
                >
                  <span
                    className={cn(
                      'z-10 grid h-8 w-8 place-items-center rounded-full border text-xs font-semibold transition-all',
                      isCurrent && 'border-brand-600 bg-brand-600 text-white ring-4 ring-brand-100',
                      isDone && 'border-brand-200 bg-brand-50 text-brand-600',
                      !isCurrent && !isDone && 'border-line bg-white text-ink-500/70',
                      reachable && !isCurrent && 'group-hover:border-brand-300 group-hover:text-brand-600',
                    )}
                  >
                    {isDone ? <IconCheck width={14} height={14} strokeWidth={2.6} /> : i + 1}
                  </span>
                  <span
                    className={cn(
                      'text-center text-[11px] leading-tight sm:text-xs',
                      isCurrent ? 'font-semibold text-brand-700' : isDone ? 'text-ink-600' : 'text-ink-500/70',
                    )}
                  >
                    <span className="hidden sm:inline">{step.label}</span>
                    <span className="sm:hidden">{step.short}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export { STEPS };