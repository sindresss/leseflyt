import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Clock3, Eye, EyeOff, Pause, Play, Square } from 'lucide-react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../../app/AppContext';
import { dynamicRange as rangeFromBookmark, unavailableReadingReason } from '../../domain/progress';
import type { SessionMode } from '../../domain/types';
import { Button, Modal, ProgressBar } from '../../shared/ui';
import {
  activeDurationSeconds,
  dynamicRange,
  formatMinutes,
  getBook,
  readingRangeLabel,
} from '../view-helpers';

export function FocusSessionPage() {
  const { taskId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const app = useApp();
  const { snapshot } = app;
  const task = snapshot.tasks.find((item) => item.id === taskId);
  const session = snapshot.sessions.find(
    (item) => item.taskId === taskId && (item.state === 'active' || item.state === 'paused'),
  );
  const otherSession = snapshot.sessions.find(
    (item) => item.taskId !== taskId && (item.state === 'active' || item.state === 'paused'),
  );
  const [finishing, setFinishing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const autostarted = useRef(false);
  const range = task ? dynamicRange(snapshot, task) : undefined;
  const unavailable =
    task && range ? unavailableReadingReason(task.status, range.finished) : undefined;

  useEffect(() => {
    const requestedMode = searchParams.get('mode');
    if (
      !session &&
      !otherSession &&
      !unavailable &&
      requestedMode === 'short' &&
      task &&
      !autostarted.current
    ) {
      autostarted.current = true;
      setStarting(true);
      void app
        .startSession(task.id, 'short')
        .catch((cause: unknown) =>
          setStartError(cause instanceof Error ? cause.message : 'Økten kunne ikke startes.'),
        )
        .finally(() => setStarting(false));
    }
  }, [app, otherSession, searchParams, session, task, unavailable]);

  if (!task || !range) return <Navigate to="/i-dag" replace />;
  const book = getBook(snapshot, task.bookId);

  const start = async (mode: SessionMode) => {
    setStarting(true);
    setStartError('');
    try {
      await app.startSession(task.id, mode);
    } catch (cause) {
      setStartError(cause instanceof Error ? cause.message : 'Økten kunne ikke startes.');
    } finally {
      setStarting(false);
    }
  };

  if (otherSession && !session) {
    return (
      <main className="focus-shell focus-shell--choice" id="main-content">
        <div className="focus-choice">
          <p className="eyebrow">
            {otherSession.state === 'paused'
              ? 'En annen økt er satt på pause'
              : 'En annen økt er i gang'}
          </p>
          <h1 tabIndex={-1}>{getBook(snapshot, otherSession.bookId).shortTitle}</h1>
          <p>Avslutt den åpne økten før du starter en ny.</p>
          <Button onClick={() => navigate(`/okt/${otherSession.taskId}`)}>Gå til økten</Button>
          <Link to="/i-dag" className="text-link">
            Tilbake til I dag
          </Link>
        </div>
      </main>
    );
  }

  if (!session) {
    if (unavailable)
      return (
        <main className="focus-shell focus-shell--choice" id="main-content">
          <div className="focus-choice">
            <p className="eyebrow">{book.shortTitle}</p>
            <h1 tabIndex={-1}>{unavailable}</h1>
            <Link to="/i-dag" className="text-link">
              Tilbake til I dag
            </Link>
          </div>
        </main>
      );
    return (
      <main className="focus-shell focus-shell--choice" id="main-content">
        <Link to="/i-dag" className="focus-back">
          <ArrowLeft aria-hidden="true" /> I dag
        </Link>
        <div className="focus-choice">
          <div className={`focus-book-mark book-mark--${book.visualKey}`} aria-hidden="true">
            <BookOpen />
          </div>
          <p className="eyebrow">{book.shortTitle}</p>
          <h1 tabIndex={-1}>
            {book.unit === 'day'
              ? `Dagens tekst · dag ${range.start}`
              : readingRangeLabel(book.unit, range.start, range.end)}
          </h1>
          <p>Velg den formen som passer akkurat nå.</p>
          {startError && (
            <p className="form-error" role="alert">
              {startError}
            </p>
          )}
          <div className="session-mode-list">
            <button type="button" onClick={() => void start('normal')} disabled={starting}>
              <span className="session-mode-list__icon">
                <Clock3 aria-hidden="true" />
              </span>
              <span>
                <strong>Normal økt</strong>
                <small>Les mot {snapshot.settings.preferredDurationMinutes} minutter</small>
              </span>
              <span aria-hidden="true">→</span>
            </button>
            <button type="button" onClick={() => void start('short')} disabled={starting}>
              <span className="session-mode-list__icon">
                <Play aria-hidden="true" />
              </span>
              <span>
                <strong>8 minutter</strong>
                <small>En kort økt teller også</small>
              </span>
              <span aria-hidden="true">→</span>
            </button>
            <button type="button" onClick={() => void start('untimed')} disabled={starting}>
              <span className="session-mode-list__icon">
                <EyeOff aria-hidden="true" />
              </span>
              <span>
                <strong>Uten timer</strong>
                <small>Tiden registreres, men vises ikke</small>
              </span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <ActiveSession
      sessionId={session.id}
      onFinish={() => setFinishing(true)}
      finishing={finishing}
      closeFinish={() => setFinishing(false)}
    />
  );
}

function ActiveSession({
  sessionId,
  onFinish,
  finishing,
  closeFinish,
}: {
  sessionId: string;
  onFinish: () => void;
  finishing: boolean;
  closeFinish: () => void;
}) {
  const app = useApp();
  const { snapshot } = app;
  const session = snapshot.sessions.find((item) => item.id === sessionId);
  const task = snapshot.tasks.find((item) => item.id === session?.taskId);
  const [tick, setTick] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!session || !task) return <Navigate to="/i-dag" replace />;
  const book = getBook(snapshot, task.bookId);
  const range = rangeFromBookmark(task, book, session.startPosition);
  const elapsed = activeDurationSeconds(session, tick);
  const targetSeconds =
    (session.mode === 'short' ? 8 : snapshot.settings.preferredDurationMinutes) * 60;
  const reached = elapsed >= targetSeconds;
  const display = `${Math.floor(elapsed / 60)
    .toString()
    .padStart(2, '0')}:${(elapsed % 60).toString().padStart(2, '0')}`;

  const togglePause = async () => {
    setBusy(true);
    try {
      if (session.state === 'paused') await app.resumeSession(session.id);
      else await app.pauseSession(session.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main
      className={`focus-shell focus-shell--active focus-theme--${book.visualKey}`}
      id="main-content"
    >
      <div className="focus-active__topbar">
        <button
          type="button"
          className="focus-visibility"
          onClick={() => void app.setTimerHidden(session.id, !session.timerHidden)}
        >
          {session.timerHidden ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
          {session.timerHidden ? 'Vis timer' : 'Skjul timer'}
        </button>
      </div>
      <section className="focus-active">
        <div>
          <p className="eyebrow">{book.shortTitle}</p>
          <h1 tabIndex={-1}>
            {book.unit === 'day' ? `Dag ${range.start}` : `Fra side ${range.start}`}
          </h1>
          <p className="focus-goal">
            {book.unit === 'day'
              ? 'Les dagens tekst i ditt eget tempo.'
              : `Dagens mål er ${range.targetUnits} ${range.targetUnits === 1 ? 'side' : 'sider'}.`}
          </p>
        </div>
        <div className="focus-clock">
          {session.timerHidden ? (
            <span className="focus-clock__hidden">
              Økten {session.state === 'paused' ? 'er satt på pause' : 'pågår'}
            </span>
          ) : (
            <time aria-label={`${Math.floor(elapsed / 60)} minutter lest`}>{display}</time>
          )}
          {!session.timerHidden && session.mode !== 'untimed' && (
            <>
              <ProgressBar
                value={Math.min(100, (elapsed / targetSeconds) * 100)}
                label="Tid mot øktmål"
                hideValue
              />
              <small>
                {reached
                  ? 'Du har nådd ønsket tid. Fortsett bare hvis du vil.'
                  : session.mode === 'short'
                    ? 'Fem sider teller også.'
                    : `Rolig mål: ${Math.round(targetSeconds / 60)} minutter`}
              </small>
            </>
          )}
        </div>
        <div className="focus-controls">
          <Button
            variant="secondary"
            size="large"
            onClick={() => void togglePause()}
            loading={busy}
          >
            {session.state === 'paused' ? (
              <Play aria-hidden="true" />
            ) : (
              <Pause aria-hidden="true" />
            )}
            {session.state === 'paused' ? 'Fortsett' : 'Pause'}
          </Button>
          <Button size="large" onClick={onFinish}>
            <Square aria-hidden="true" /> Avslutt økt
          </Button>
        </div>
      </section>
      {finishing && <FinishSessionModal sessionId={session.id} onClose={closeFinish} />}
    </main>
  );
}

function FinishSessionModal({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const app = useApp();
  const navigate = useNavigate();
  const session = app.snapshot.sessions.find((item) => item.id === sessionId);
  const task = app.snapshot.tasks.find((item) => item.id === session?.taskId);
  const book = task ? getBook(app.snapshot, task.bookId) : undefined;
  const endPositionRef = useRef<HTMLInputElement>(null);
  const [endPosition, setEndPosition] = useState<number | ''>(
    book?.unit === 'day' && session ? session.startPosition : '',
  );
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [elapsed] = useState(() => (session ? activeDurationSeconds(session) : 0));
  if (!session || !task || !book) return null;
  const units = endPosition === '' ? 0 : Math.max(0, endPosition - session.startPosition);

  const submit = async () => {
    if (endPosition === '') return;
    setSaving(true);
    setError('');
    try {
      await app.completeSession(session.id, {
        endPosition,
        note: note.trim() || undefined,
        activeSecondsOverride: elapsed,
      });
      void navigate('/i-dag', { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Økten kunne ikke lagres. Prøv igjen.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title="Avslutt leseøkten"
      onClose={onClose}
      initialFocusRef={book.unit === 'page' ? endPositionRef : undefined}
    >
      <div className="modal-form finish-session-form">
        {book.unit === 'day' ? (
          <label className="meditation-choice" htmlFor="meditation-read">
            <input
              id="meditation-read"
              type="checkbox"
              checked={units > 0}
              onChange={(event) =>
                setEndPosition(
                  event.target.checked
                    ? Math.min(book.totalUnits, session.startPosition + 1)
                    : session.startPosition,
                )
              }
            />
            <span>
              Jeg leste dagens tekst
              <small>
                Dag {Math.min(book.totalUnits, session.startPosition + 1)} av {book.totalUnits}
              </small>
            </span>
          </label>
        ) : (
          <label className="field-label">
            Faktisk sluttside
            <input
              ref={endPositionRef}
              type="number"
              min={session.startPosition}
              max={book.totalUnits}
              value={endPosition}
              inputMode="numeric"
              placeholder="Siste side du leste"
              onChange={(event) =>
                setEndPosition(event.target.value === '' ? '' : Number(event.target.value))
              }
              required
            />
          </label>
        )}
        <div className="session-summary-line">
          <span>
            {book.unit === 'day'
              ? units > 0
                ? 'Én tekst lest'
                : 'Bare lesetid registreres'
              : endPosition === ''
                ? 'Oppgi sluttside'
                : `${units} ${units === 1 ? 'side' : 'sider'}`}
          </span>
          <span>{formatMinutes(elapsed)}</span>
        </div>
        <label className="field-label">
          Valgfri énlinjesnotis
          <input
            maxLength={240}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Noe du vil huske …"
          />
        </label>
        <Button
          size="large"
          onClick={() => void submit()}
          loading={saving}
          disabled={
            endPosition === '' ||
            endPosition < session.startPosition ||
            endPosition > book.totalUnits ||
            !Number.isInteger(endPosition)
          }
        >
          Lagre økten
        </Button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
