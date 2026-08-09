import type { Book } from '../../domain/types';
import { cn } from '../lib/cn';

export type BookVisualKey = Book['visualKey'];

export interface BookSpineProps {
  title: string;
  author?: string;
  visualKey: BookVisualKey;
  size?: 'small' | 'medium' | 'large';
  large?: boolean;
  decorative?: boolean;
  className?: string;
}

export function BookSpine({
  title,
  author,
  visualKey,
  size = 'medium',
  large = false,
  decorative = false,
  className,
}: BookSpineProps) {
  return (
    <div
      className={cn(
        'book-spine',
        `book-spine--${visualKey}`,
        `book-spine--${large ? 'large' : size}`,
        className,
      )}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `${title}${author ? ` av ${author}` : ''}`}
    >
      <span className="book-spine__headband" aria-hidden="true" />
      <span className="book-spine__ornament" aria-hidden="true" />
      <span className="book-spine__title">{title}</span>
      {author ? <span className="book-spine__author">{author}</span> : null}
      <span className="book-spine__tail" aria-hidden="true" />
    </div>
  );
}

export interface BookStackProps {
  className?: string;
  decorative?: boolean;
}

export function BookStack({ className, decorative = true }: BookStackProps) {
  return (
    <div
      className={cn('book-stack', className)}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : 'En liten stabel bøker'}
    >
      <span className="book-stack__book book-stack__book--one" />
      <span className="book-stack__book book-stack__book--two" />
      <span className="book-stack__book book-stack__book--three" />
      <span className="book-stack__bookmark" />
    </div>
  );
}
