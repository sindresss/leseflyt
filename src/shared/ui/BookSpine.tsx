import { useEffect, useState } from 'react';
import goodEnoughJobCover from '../../assets/covers/good-enough-job.jpg';
import meditationsCover from '../../assets/covers/meditations.jpg';
import restOfDayCover from '../../assets/covers/rest-of-day.jpg';
import transitionsCover from '../../assets/covers/transitions.jpg';
import wineRouteCover from '../../assets/covers/wine-route.jpg';
import type { BookId } from '../../domain/types';
import { cn } from '../lib/cn';

const coverByBook: Record<BookId, { src: string; width: number; height: number }> = {
  transitions: { src: transitionsCover, width: 720, height: 1080 },
  'wine-route': { src: wineRouteCover, width: 717, height: 1080 },
  'good-enough-job': { src: goodEnoughJobCover, width: 704, height: 1080 },
  'rest-of-day': { src: restOfDayCover, width: 650, height: 1080 },
  meditations: { src: meditationsCover, width: 704, height: 1080 },
};

export interface BookCoverProps {
  bookId: BookId;
  title: string;
  author?: string;
  size?: 'small' | 'list' | 'hero';
  decorative?: boolean;
  className?: string;
}

export function BookCover({
  bookId,
  title,
  author,
  size = 'list',
  decorative = false,
  className,
}: BookCoverProps) {
  const cover = coverByBook[bookId];
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => setImageFailed(false), [bookId]);

  return (
    <figure
      className={cn(
        'book-cover',
        `book-cover--${bookId}`,
        `book-cover--${size}`,
        imageFailed && 'book-cover--fallback',
        className,
      )}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `Omslaget til ${title}${author ? ` av ${author}` : ''}`}
    >
      {imageFailed ? (
        <span className="book-cover__fallback" aria-hidden="true">
          <strong>{title}</strong>
          {author ? <small>{author}</small> : null}
        </span>
      ) : (
        <img
          src={cover.src}
          alt=""
          width={cover.width}
          height={cover.height}
          loading={size === 'hero' ? 'eager' : 'lazy'}
          fetchPriority={size === 'hero' ? 'high' : 'auto'}
          decoding="async"
          onError={() => setImageFailed(true)}
        />
      )}
    </figure>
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
