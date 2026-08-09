import {
  Circle,
  CircleCheck,
  CircleDashed,
  Clock3,
  Forward,
  Minus,
  Pause,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export type ReadingStatus =
  | 'notStarted'
  | 'inProgress'
  | 'completed'
  | 'shortCompleted'
  | 'partial'
  | 'skipped'
  | 'moved'
  | 'free'
  | 'flex'
  | 'unneeded'
  | 'notNeeded';

const statusConfig: Record<ReadingStatus, { label: string; icon: LucideIcon }> = {
  notStarted: { label: 'Ikke startet', icon: Circle },
  inProgress: { label: 'Påbegynt', icon: Clock3 },
  completed: { label: 'Gjennomført', icon: CircleCheck },
  shortCompleted: { label: 'Kort økt', icon: CircleCheck },
  partial: { label: 'Delvis lest', icon: Pause },
  skipped: { label: 'Hoppet over', icon: Minus },
  moved: { label: 'Flyttet', icon: Forward },
  free: { label: 'Fridag', icon: CircleDashed },
  flex: { label: 'Fleksdag', icon: RotateCcw },
  unneeded: { label: 'Ikke nødvendig – boken er ferdig', icon: CircleCheck },
  notNeeded: { label: 'Ikke nødvendig – boken er ferdig', icon: CircleCheck },
};

export interface StatusLabelProps {
  status?: ReadingStatus;
  tone?: 'neutral' | 'active' | 'success' | 'quiet';
  label?: string;
  children?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function StatusLabel({
  status = 'notStarted',
  tone,
  label,
  children,
  compact = false,
  className,
}: StatusLabelProps) {
  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <span
      className={cn(
        'ui-status',
        `ui-status--${status}`,
        tone && `ui-status--tone-${tone}`,
        compact && 'ui-status--compact',
        className,
      )}
    >
      <Icon aria-hidden="true" />
      <span>{children ?? label ?? config.label}</span>
    </span>
  );
}
