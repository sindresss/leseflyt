import { ArrowRight, Clock3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../../app/AppContext';
import { BookSpine, PageHeader, ProgressBar } from '../../shared/ui';
import {
  currentBookmark,
  formatMinutes,
  formatShortDate,
  orderedBooks,
  sessionsForBook,
} from '../view-helpers';

export function BooksPage() {
  const { snapshot, today } = useApp();
  return (
    <div className="page-stack books-page">
      <PageHeader
        eyebrow="Fem bøker · én sammenheng"
        title="Bøker"
        description="Faktisk progresjon, notater og neste lille økt."
      />
      <div className="book-list">
        {orderedBooks(snapshot).map((book) => {
          const position = currentBookmark(snapshot, book.id);
          const percent = Math.min(100, Math.round((position / book.totalUnits) * 100));
          const sessions = sessionsForBook(snapshot, book.id);
          const minutes = sessions.reduce((sum, session) => sum + (session.activeSeconds ?? 0), 0);
          const nextTask = snapshot.tasks
            .filter(
              (task) =>
                task.bookId === book.id &&
                task.scheduledDate >= today &&
                ['notStarted', 'partial'].includes(task.status),
            )
            .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
          return (
            <Link to={`/boker/${book.id}`} className="book-list-item" key={book.id}>
              <BookSpine visualKey={book.visualKey} title={book.shortTitle} />
              <div className="book-list-item__content">
                <div className="book-list-item__title">
                  <div>
                    <h2>{book.shortTitle}</h2>
                    <p>{book.authors.join(' og ')}</p>
                  </div>
                  <ArrowRight aria-hidden="true" />
                </div>
                <ProgressBar
                  value={percent}
                  label={`${position} av ${book.totalUnits} ${book.unit === 'day' ? 'dagstekster' : 'sider'}`}
                />
                <dl className="book-list-item__meta">
                  <div>
                    <dt>Økter</dt>
                    <dd>{sessions.length}</dd>
                  </div>
                  <div>
                    <dt>Lesetid</dt>
                    <dd>
                      <Clock3 size={15} aria-hidden="true" /> {formatMinutes(minutes)}
                    </dd>
                  </div>
                  <div>
                    <dt>Neste økt</dt>
                    <dd>
                      {nextTask
                        ? formatShortDate(nextTask.scheduledDate)
                        : position >= book.totalUnits
                          ? 'Ferdig'
                          : 'Ikke planlagt'}
                    </dd>
                  </div>
                </dl>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
