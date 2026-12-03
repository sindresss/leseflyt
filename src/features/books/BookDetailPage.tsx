import { useEffect, useState } from 'react';
import { ArrowLeft, Clock3, Edit3, PenLine, Trash2 } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useApp } from '../../app/AppContext';
import type { Book, ReadingSession } from '../../domain/types';
import { AutosaveStatus } from '../../shared/ui/AutosaveStatus';
import { useAutosave } from '../../shared/lib/useAutosave';
import { projectDynamicRanges } from '../../domain';
import { BookCover, Button, Divider, Modal, ProgressBar, StatusLabel } from '../../shared/ui';
import {
  currentBookmark,
  formatDate,
  formatMinutes,
  formatProgressPercent,
  formatShortDate,
  planRangeLabel,
  upcomingReading,
  sessionRangeLabel,
  sessionsForBook,
  statusLabels,
  taskStatusTone,
} from '../view-helpers';
import './book-detail.css';

export function BookDetailPage() {
  const { bookId } = useParams();
  const app = useApp();
  const { snapshot, today } = app;
  const book = snapshot.books.find((item) => item.id === bookId);
  const [editOpen, setEditOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<ReadingSession | null>(null);

  if (!book) return <Navigate to="/boker" replace />;
  const position = currentBookmark(snapshot, book.id);
  const percentLabel = formatProgressPercent(position, book.totalUnits);
  const sessions = sessionsForBook(snapshot, book.id);
  const seconds = sessions.reduce((sum, session) => sum + (session.activeSeconds ?? 0), 0);
  const units = sessions.reduce(
    (sum, session) =>
      sum + Math.max(0, (session.endPosition ?? session.startPosition) - session.startPosition),
    0,
  );
  const remaining = upcomingReading(snapshot, today, book.id);
  const projections = new Map(
    projectDynamicRanges(remaining, book, position).map((item) => [item.taskId, item.range]),
  );
  const prompts = snapshot.reflectionPrompts.filter(
    (prompt) => prompt.bookIds.includes(book.id) && prompt.kind === 'reflection',
  );

  return (
    <div className="page-stack book-detail-page">
      <div className="book-detail-bar">
        <Link to="/boker" className="back-link">
          <ArrowLeft aria-hidden="true" /> Alle bøker
        </Link>
        <Button
          variant="quiet"
          size="small"
          aria-label="Rediger bok og bokmerke"
          leadingIcon={<Edit3 aria-hidden="true" />}
          onClick={() => setEditOpen(true)}
        >
          Rediger
        </Button>
      </div>
      <header className="book-titlepage">
        <BookCover
          bookId={book.id}
          title={book.shortTitle}
          author={book.authors.join(' og ')}
          size="hero"
          decorative
        />
        <div className="book-titlepage__identity">
          <p className="book-titlepage__role">{book.role}</p>
          <h1 tabIndex={-1}>{book.title}</h1>
          <p className="book-titlepage__author">{book.authors.join(' og ')}</p>
        </div>
      </header>

      <section className="book-progress-section" aria-labelledby="book-progress-title">
        <div className="book-bookmark">
          <div className="book-bookmark__heading">
            <h2 id="book-progress-title">
              {position} av {book.totalUnits} {book.unit === 'day' ? 'dagstekster' : 'sider'}
            </h2>
            <span>{percentLabel} fullført</span>
          </div>
          <ProgressBar
            value={position}
            max={book.totalUnits}
            label="Bokprogresjon"
            valueLabel={`${percentLabel} fullført`}
            size="small"
          />
        </div>
        <dl className="book-detail-stats">
          <div>
            <dt>{book.unit === 'day' ? 'Tekster lest i appen' : 'Sider lest i appen'}</dt>
            <dd>{units}</dd>
          </div>
          <div>
            <dt>Antall økter</dt>
            <dd>{sessions.length}</dd>
          </div>
          <div>
            <dt>Faktisk lesetid</dt>
            <dd>{formatMinutes(seconds)}</dd>
          </div>
        </dl>
        <dl className="book-detail-dates">
          <div>
            <dt>Neste planlagte økt</dt>
            <dd>
              {remaining[0]
                ? formatDate(remaining[0].scheduledDate, 'd. MMMM')
                : position >= book.totalUnits
                  ? 'Boken er ferdig'
                  : 'Ingen økt planlagt'}
            </dd>
          </div>
          <div>
            <dt>Siste planlagte økt</dt>
            <dd>
              {remaining.at(-1)
                ? formatDate(remaining.at(-1)!.scheduledDate, 'd. MMMM yyyy')
                : position >= book.totalUnits
                  ? 'Fullført'
                  : 'Ikke planlagt'}
            </dd>
          </div>
        </dl>
      </section>

      <section className="book-section" aria-labelledby="book-notes-title">
        <div className="section-heading-row">
          <div>
            <p className="eyebrow">Dine ord</p>
            <h2 id="book-notes-title">Notater</h2>
          </div>
          <PenLine aria-hidden="true" />
        </div>
        <BookNotesEditor key={book.id} book={book} />
      </section>

      <section className="book-section" aria-labelledby="session-history-title">
        <div className="section-heading-row">
          <div>
            <p className="eyebrow">Faktisk lesing</p>
            <h2 id="session-history-title">Økthistorikk</h2>
          </div>
          <Clock3 aria-hidden="true" />
        </div>
        {sessions.length ? (
          <div className="session-list">
            {sessions.map((session) => (
              <button type="button" key={session.id} onClick={() => setEditingSession(session)}>
                <span>
                  <strong>{formatDate(session.activityDate, 'd. MMMM yyyy')}</strong>
                  <small>{session.note || 'Ingen notis'}</small>
                </span>
                <span>
                  <strong>{sessionRangeLabel(session, book)}</strong>
                  <small>{formatMinutes(session.activeSeconds)}</small>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="empty-copy">Ingen økter registrert ennå.</p>
        )}
      </section>

      <section className="book-section" aria-labelledby="book-reflections-title">
        <div className="section-heading-row">
          <div>
            <p className="eyebrow">Planens spørsmål</p>
            <h2 id="book-reflections-title">Refleksjoner</h2>
          </div>
          <PenLine aria-hidden="true" />
        </div>
        <div className="compact-list">
          {prompts.map((prompt) => {
            const entry = snapshot.reflectionEntries.find((item) => item.promptId === prompt.id);
            return (
              <Link to="/refleksjoner" key={prompt.id}>
                <span>
                  <strong>
                    {formatShortDate(
                      entry?.value.trim() ? entry.writtenDate : prompt.scheduledDate,
                    )}
                  </strong>
                  <small>{prompt.label ?? prompt.text}</small>
                </span>
                <span>{entry?.value.trim() ? 'Skrevet' : 'Ikke tatt ennå'}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="book-section" aria-labelledby="remaining-plan-title">
        <div className="section-heading-row">
          <div>
            <p className="eyebrow">Veien videre</p>
            <h2 id="remaining-plan-title">Gjenværende plan</h2>
          </div>
        </div>
        {remaining.length ? (
          <div className="compact-list">
            {remaining.map((task) => (
              <div key={task.id}>
                <span>
                  <strong>{formatShortDate(task.scheduledDate)}</strong>
                  <small>
                    {task.kind === 'continuation' && 'Fortsettelse · '}
                    {planRangeLabel(snapshot, task, 'current', projections.get(task.id))}
                  </small>
                </span>
                <StatusLabel tone={taskStatusTone(task.status)}>
                  {statusLabels[task.status]}
                </StatusLabel>
              </div>
            ))}
          </div>
        ) : (
          <p className="empty-copy">Ingen gjenværende økter.</p>
        )}
      </section>

      <EditBookModal open={editOpen} onClose={() => setEditOpen(false)} />
      <EditSessionModal session={editingSession} onClose={() => setEditingSession(null)} />
    </div>
  );
}

function BookNotesEditor({ book }: { book: Book }) {
  const { updateBook } = useApp();
  const editor = useAutosave(book.personalNotes, (text) =>
    updateBook(book.id, { personalNotes: text }),
  );
  return (
    <div className="reflection-editor">
      <label className="sr-only" htmlFor="book-notes">
        Notater om {book.shortTitle}
      </label>
      <textarea
        id="book-notes"
        rows={4}
        maxLength={20000}
        value={editor.value}
        placeholder="Skriv noe du vil huske fra boken …"
        onChange={(event) => editor.change(event.target.value)}
        onBlur={editor.flush}
      />
      <AutosaveStatus status={editor.status} retry={editor.flush} />
    </div>
  );
}

function EditBookModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { bookId } = useParams();
  const app = useApp();
  const book = app.snapshot.books.find((item) => item.id === bookId);
  const current = book ? currentBookmark(app.snapshot, book.id) : 0;
  const [shortTitle, setShortTitle] = useState(book?.shortTitle ?? '');
  const [total, setTotal] = useState(String(book?.totalUnits ?? 0));
  const [bookmark, setBookmark] = useState(String(current));
  const [baseline, setBaseline] = useState({
    title: book?.shortTitle,
    total: book?.totalUnits,
    position: current,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open && book) {
      setShortTitle(book.shortTitle);
      setTotal(String(book.totalUnits));
      setBookmark(String(current));
      setBaseline({ title: book.shortTitle, total: book.totalUnits, position: current });
      setError('');
    }
  }, [book, current, open]);
  if (!book) return null;

  const submit = async () => {
    if (Number(total) < Number(bookmark)) return;
    setSaving(true);
    setError('');
    try {
      await app.updateBook(book.id, {
        ...(shortTitle.trim() !== baseline.title ? { shortTitle: shortTitle.trim() } : {}),
        ...(Number(total) !== baseline.total ? { totalUnits: Number(total) } : {}),
        ...(Number(bookmark) !== baseline.position ? { bookmarkPosition: Number(bookmark) } : {}),
      });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Kunne ikke lagre boken. Prøv igjen.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} title={`Rediger ${book.shortTitle}`} onClose={onClose}>
      <form
        className="modal-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label className="field-label">
          Kortnavn
          <input
            required
            maxLength={100}
            value={shortTitle}
            onChange={(event) => setShortTitle(event.target.value)}
          />
        </label>
        <label className="field-label">
          Totalt {book.unit === 'day' ? 'antall dager' : 'sidetall'}
          <input
            type="number"
            min="1"
            value={total}
            required
            onChange={(event) => setTotal(event.target.value)}
          />
        </label>
        <label className="field-label">
          Nåværende {book.unit === 'day' ? 'dag' : 'side'}
          <input
            type="number"
            min="0"
            max={total}
            value={bookmark}
            required
            onChange={(event) => setBookmark(event.target.value)}
          />
        </label>
        {Number(total) < Number(bookmark) && (
          <p className="form-error" role="alert">
            Totalen kan ikke være lavere enn bokmerket.
          </p>
        )}
        <p className="field-hint">
          En bokmerkekorreksjon endrer veien videre, men omskriver ikke økthistorikken.
        </p>
        <Divider />
        <div className="button-row button-row--end">
          <Button variant="ghost" onClick={onClose}>
            Avbryt
          </Button>
          <Button
            type="submit"
            loading={saving}
            disabled={!shortTitle.trim() || Number(total) < Number(bookmark)}
          >
            Lagre
          </Button>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

function EditSessionModal({
  session,
  onClose,
}: {
  session: ReadingSession | null;
  onClose: () => void;
}) {
  const app = useApp();
  const book = session ? app.snapshot.books.find((item) => item.id === session.bookId) : undefined;
  const [end, setEnd] = useState('');
  const [minutes, setMinutes] = useState('');
  const originalMinutes = Math.round((session?.activeSeconds ?? 0) / 60);
  const [error, setError] = useState('');
  const [note, setNote] = useState(session?.note ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (session) {
      setEnd(String(session.endPosition ?? session.startPosition));
      setMinutes(String(originalMinutes));
      setNote(session.note ?? '');
      setError('');
      setConfirmDelete(false);
    }
  }, [session, originalMinutes]);
  if (!session || !book) return null;
  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await app.editSession(session.id, {
        endPosition: Number(end),
        ...(Number(minutes) === originalMinutes ? {} : { minutes: Number(minutes) }),
        note: note.trim(),
      });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Endringen kunne ikke lagres. Prøv igjen.');
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    setSaving(true);
    setError('');
    try {
      await app.deleteSession(session.id);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Økten kunne ikke slettes. Prøv igjen.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal open title="Korriger registrering" onClose={onClose}>
      <form
        className="modal-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <p>
          {formatDate(session.activityDate)} · start {session.startPosition}
        </p>
        <label className="field-label">
          Slutt{book.unit === 'page' ? 'side' : 'dag'}
          <input
            type="number"
            min={session.startPosition}
            max={book.totalUnits}
            value={end}
            required
            onChange={(event) => setEnd(event.target.value)}
          />
        </label>
        <label className="field-label">
          Minutter
          <input
            type="number"
            required
            min="0"
            max={Math.max(1440, originalMinutes)}
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
          />
        </label>
        <label className="field-label">
          Notis
          <input maxLength={240} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        <div className="button-row button-row--between">
          <Button
            variant="danger"
            onClick={() => (confirmDelete ? void remove() : setConfirmDelete(true))}
            loading={saving}
          >
            <Trash2 aria-hidden="true" /> {confirmDelete ? 'Bekreft sletting' : 'Slett økten'}
          </Button>
          <Button type="submit" loading={saving}>
            Lagre endring
          </Button>
        </div>
        {confirmDelete && (
          <p className="form-error">
            Økten og dens bokmerkehendelse fjernes. Senere økter beholdes.
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
