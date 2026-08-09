import { cn } from '../lib/cn';

export interface ProgressBarProps {
  value: number;
  max?: number;
  label: string;
  valueLabel?: string;
  showValue?: boolean;
  hideValue?: boolean;
  size?: 'small' | 'medium';
  tone?: 'accent' | 'quiet';
  className?: string;
}

export function ProgressBar({
  value,
  max = 100,
  label,
  valueLabel,
  showValue = false,
  hideValue = false,
  size = 'medium',
  tone = 'accent',
  className,
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 1;
  const clamped = Math.min(Math.max(value, 0), safeMax);
  const percentage = (clamped / safeMax) * 100;
  const readableValue = valueLabel ?? `${Math.round(percentage)} %`;

  return (
    <div className={cn('ui-progress', className)}>
      <div className="ui-progress__labels">
        <span>{label}</span>
        {showValue && !hideValue ? (
          <span className="ui-progress__value">{readableValue}</span>
        ) : null}
      </div>
      <div
        className={cn('ui-progress__track', `ui-progress__track--${size}`)}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={clamped}
        aria-valuetext={readableValue}
      >
        <span
          className={cn('ui-progress__fill', `ui-progress__fill--${tone}`)}
          style={{ inlineSize: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
