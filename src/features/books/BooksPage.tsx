import { Check, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../../app/AppContext';
import { BookCover, PageHeader, ProgressBar } from '../../shared/ui';
import {
  currentBookmark,
  formatProgressPercent,
  formatShortDate,
  orderedBooks,
  upcomingReading,
} from '../view-helpers';
import './library.css';

export function BooksPage() {
  const { snapshot, today } = useApp();
  const books = orderedBooks(snapshot).map((book) => ({
    book,
    position: currentBookmark(snapshot, book.id),
    nextTask: upcomingReading(snapshot, today, book.id)[0],
  }));
  const finished = books.filter(({ book, position }) => position >= book.totalUnits).length;
  return (
    <div className="page-stack books-page library-page">
      <PageHeader
        title="Bøker"
        description={
          finished === 0
            ? `${books.length} bøker i leseplanen`
            : `${finished} av ${books.length} bøker lest`
        }
      />
      <ul className="library-shelf" aria-label="Bøker i leseplanen">
        {books.map(({ book, position, nextTask }) => {
          const percentLabel = formatProgressPercent(position, book.totalUnits);
          const isFinished = position >= book.totalUnits;
          const title = book.shortTitle;
          return (
            <li key={book.id}>
              <Link
                to={`/boker/${book.id}`}
                className="book-list-item library-volume"
                aria-label={`${title} – ${percentLabel} fullført`}
                aria-describedby={`author-${book.id} schedule-${book.id}`}
              >
                <BookCover bookId={book.id} title={book.title} decorative />
                <div className="library-volume__title">
                  <h2>{title}</h2>
                  {!book.title.startsWith(title) && (
                    <p className="library-volume__original">{book.title}</p>
                  )}
                  <p id={`author-${book.id}`}>{book.authors.join(' og ')}</p>
                </div>
                <div className="library-volume__reading">
                  <ProgressBar
                    value={position}
                    max={book.totalUnits}
                    size="small"
                    label={`${position} av ${book.totalUnits} ${book.unit === 'day' ? 'dagstekster' : 'sider'}`}
                    valueLabel={`${percentLabel} fullført`}
                    showValue
                  />
                  <p className="library-volume__schedule" id={`schedule-${book.id}`}>
                    {isFinished ? (
                      <>
                        <Check size={14} aria-hidden="true" /> Ferdiglest
                      </>
                    ) : nextTask ? (
                      <>
                        Neste økt{' '}
                        <time dateTime={nextTask.scheduledDate}>
                          {formatShortDate(nextTask.scheduledDate)}
                        </time>
                      </>
                    ) : (
                      'Ingen planlagt økt'
                    )}
                  </p>
                </div>
                <ChevronRight className="library-volume__disclosure" size={16} aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
