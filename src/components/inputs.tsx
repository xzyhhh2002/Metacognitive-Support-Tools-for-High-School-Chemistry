import { cn } from './ui';

const CONF_LABELS = ['完全在猜', '很不确定', '说不准', '比较确定', '非常确定'];

export function ConfidenceScale({
  value,
  onChange,
  label = '作答信心',
  disabled,
  compact,
}: {
  value: number;
  onChange: (v: number) => void;
  label?: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-ink-600">{label}</span>
        <span className="text-xs text-ink-500">
          {value > 0 ? `${value}/5 · ${CONF_LABELS[value - 1]}` : '请先选择信心程度'}
        </span>
      </div>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onClick={() => onChange(n)}
            aria-pressed={value === n}
            aria-label={`信心 ${n} 分：${CONF_LABELS[n - 1]}`}
            className={cn(
              'h-9 flex-1 rounded-lg border text-sm font-medium transition-all',
              value === n
                ? 'border-brand-500 bg-brand-500 text-white shadow-[0_4px_12px_-6px_rgba(26,100,224,0.9)]'
                : 'border-line bg-white text-ink-600 hover:border-brand-300 hover:text-brand-700',
              disabled && 'cursor-not-allowed opacity-60',
            )}
          >
            {n}
          </button>
        ))}
      </div>
      {!compact && (
        <div className="mt-1.5 flex justify-between text-[10px] text-ink-500/80">
          <span>凭感觉</span>
          <span>有把握</span>
        </div>
      )}
    </div>
  );
}

export function ScoreInput({
  value,
  onChange,
  disabled,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[132px] rounded-xl border border-line bg-white px-4 py-2 text-center">
          {value === null ? (
            <div className="text-sm font-medium text-ink-500">不确定 / 不知道</div>
          ) : (
            <div className="flex items-baseline justify-center gap-1">
              <span className="text-3xl font-semibold tracking-tight text-brand-700">{value}</span>
              <span className="text-xs text-ink-500">/ 100</span>
            </div>
          )}
        </div>
        <div className="min-w-[200px] flex-1">
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={value ?? 50}
            disabled={disabled || value === null}
            onChange={(e) => onChange(Number(e.target.value))}
            aria-label="整体掌握程度自评分数"
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-brand-100 accent-brand-600 disabled:cursor-not-allowed disabled:opacity-40"
          />
          <div className="mt-1 flex justify-between text-[10px] text-ink-500/80">
            <span>0 · 完全没底</span>
            <span>50 · 一半</span>
            <span>100 · 很有把握</span>
          </div>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(value === null ? 50 : null)}
          className={cn(
            'h-9 rounded-lg border px-3 text-xs font-medium transition-colors',
            value === null
              ? 'border-brand-300 bg-brand-50 text-brand-700'
              : 'border-line bg-white text-ink-500 hover:border-brand-300 hover:text-brand-700',
            disabled && 'cursor-not-allowed opacity-50',
          )}
        >
          {value === null ? '改为打分' : '我选不确定'}
        </button>
      </div>
    </div>
  );
}

export { CONF_LABELS };