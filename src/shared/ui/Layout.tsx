import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface SurfaceProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  interactive?: boolean;
  inset?: boolean;
}

export function Surface({
  as: Component = 'section',
  interactive = false,
  inset = false,
  className,
  ...props
}: SurfaceProps) {
  return (
    <Component
      className={cn(
        'ui-surface',
        interactive && 'ui-surface--interactive',
        inset && 'ui-surface--inset',
        className,
      )}
      {...props}
    />
  );
}

export const Card = Surface;

export interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn('ui-page-header', className)}>
      <div className="ui-page-header__copy">
        {eyebrow ? <p className="ui-eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {description ? <p className="ui-page-header__description">{description}</p> : null}
      </div>
      {action || actions ? <div className="ui-page-header__action">{action ?? actions}</div> : null}
    </header>
  );
}

export interface SectionHeaderProps {
  title: string;
  description?: string;
  action?: ReactNode;
  headingLevel?: 2 | 3;
}

export function SectionHeader({
  title,
  description,
  action,
  headingLevel = 2,
}: SectionHeaderProps) {
  const Heading: 'h2' | 'h3' = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <header className="ui-section-header">
      <div>
        <Heading>{title}</Heading>
        {description ? <p>{description}</p> : null}
      </div>
      {action ? <div className="ui-section-header__action">{action}</div> : null}
    </header>
  );
}

export function Divider({ className, ...props }: HTMLAttributes<HTMLHRElement>) {
  return <hr className={cn('ui-divider', className)} {...props} />;
}

export function VisuallyHidden({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('visually-hidden', className)} {...props} />;
}

export function Spinner({ label = 'Laster' }: { label?: string }) {
  return (
    <span className="ui-spinner" role="status">
      <span className="ui-spinner__mark" aria-hidden="true" />
      <span className="visually-hidden">{label}</span>
    </span>
  );
}

export interface InlineNoticeProps extends HTMLAttributes<HTMLDivElement> {
  title?: string;
  tone?: 'info' | 'success' | 'warning';
}

export function InlineNotice({
  title,
  tone = 'info',
  children,
  className,
  ...props
}: InlineNoticeProps) {
  return (
    <div className={cn('ui-notice', `ui-notice--${tone}`, className)} {...props}>
      {title ? <strong>{title}</strong> : null}
      <div>{children}</div>
    </div>
  );
}
