import { useId, type ReactNode } from 'react';
import { BookStack } from './BookSpine';

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
  illustration?: ReactNode;
}

export function EmptyState({ title, description, action, icon, illustration }: EmptyStateProps) {
  const titleId = useId();

  return (
    <section className="ui-empty-state" aria-labelledby={titleId}>
      <div className={icon ? 'ui-empty-state__icon' : 'ui-empty-state__illustration'}>
        {icon ?? illustration ?? <BookStack />}
      </div>
      <div className="ui-empty-state__copy">
        <h2 id={titleId} className="ui-empty-state__title">
          {title}
        </h2>
        <p>{description}</p>
      </div>
      {action ? <div className="ui-empty-state__action">{action}</div> : null}
    </section>
  );
}
