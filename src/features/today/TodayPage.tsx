import { useEffect, useId, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  Clock3,
  Feather,
  MoreHorizontal,
  Moon,
  Sunrise,
  MoveRight,
  PenLine,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../app/AppContext';
import { ReflowModal } from '../plan/ReflowModal';
import { differenceInCalendarDays, flexSuggestion, isRhythmComplete } from '../../domain';
import { useAutosave } from '../../shared/lib/useAutosave';
import { AutosaveStatus } from '../../shared/ui/AutosaveStatus';
import type { ReadingTask, ReflectionPrompt } from '../../domain/types';
import {
  BookCover,
  Button,
  Divider,
  EmptyState,
  Modal,
  PageHeader,
  ProgressBar,
  StatusLabel,
} from '../../shared/ui';
import {
  currentBookmark,
  dynamicRange,
  flexDateForWeek,
  formatDate,
  formatMinutes,
  formatProgressPercent,
  getGreeting,
  getBook,
  statusLabels,
  taskDisplayRange,
  taskStatusTone,
  taskLabel,
  upcomingReading,
  sessionRangeLabel,
  readingRangeLabel,
} from '../view-helpers';

export function TodayPage() {
  const app = useApp();
  const { snapshot, today } = app;
  const navigate = useNavigate();
  const [manualTask, setManualTask] = useState<ReadingTask | null>(null);
  const [moveTask, setMoveTask] = useState<ReadingTask | null>(null);
  const [busy, setBusy] = useState('');
  const [actionError, setActionError] = useState('');
  const [resumeOpen, setResumeOpen] = useState(false);

  const tasks = useMemo(
    () =>
      snapshot.tasks
        .filter((task) => task.scheduledDate === today)
        .sort((a, b) =>
          a.timeSlot === b.timeSlot
            ? a.bookId.localeCompare(b.bookId)
            : a.timeSlot === 'morning'
              ? -1
              : 1,
        ),
    [snapshot.tasks, today],
  );
  const activeSession = snapshot.sessions.find(
    (session) => session.state === 'active' || session.state === 'paused',
  );
  const dayOffset = differenceInCalendarDays(today, snapshot.plan.currentStartDate);
  const nextTask = upcomingReading(snapshot, today)[0];
  const planElapsed = dayOffset > 76;
  const booksFinished =
    planElapsed &&
    snapshot.books.every((book) => currentBookmark(snapshot, book.id) >= book.totalUnits);
  const canResume =
    planElapsed &&
    !booksFinished &&
    !nextTask &&
    !activeSession &&
    !!app.previewReflow(today)?.taskChanges.length;
  const readings = snapshot.sessions
    .filter((s) => s.state === 'completed' && s.activityDate === today)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const flexWeek = Array.from({ length: 7 }, (_, index) => index + 1).find(
    (week) => flexDateForWeek(snapshot, week) === today,
  );
  const isFlexDay = flexWeek !== undefined;
  const flexFreeChosen = snapshot.taskEvents.some(
    (event) => event.type === 'flexFree' && event.date === today,
  );
  const planWeek =
    tasks[0]?.week ??
    flexWeek ??
    (dayOffset >= 0 && dayOffset < 77 ? Math.floor(dayOffset / 7) + 1 : undefined);
  const flexCandidate =
    flexWeek !== undefined && !flexFreeChosen && !activeSession && tasks.length === 0
      ? flexSuggestion(
          snapshot.tasks.filter((task) => !dynamicRange(snapshot, task).finished),
          flexWeek,
          today,
          readings,
        )
      : undefined;
  const prompts = snapshot.reflectionPrompts.filter((prompt) => {
    if (prompt.kind !== 'reflection' || prompt.scheduledDate !== today) return false;
    return !snapshot.reflectionEntries.some(
      (entry) => entry.promptId === prompt.id && entry.value.trim() && entry.hiddenFromToday,
    );
  });
  const observations = snapshot.reflectionPrompts.filter(
    (prompt) => prompt.kind === 'observation' && prompt.scheduledDate === today,
  );
  const greeting = getGreeting(snapshot.settings.timeZone);
  const allDone =
    tasks.length > 0 &&
    tasks.every((task) => isRhythmComplete(task.status) || dynamicRange(snapshot, task).finished);
  const showReceipt = !activeSession && readings.length > 0;
  const flexReadingFinished =
    isFlexDay && tasks.length === 0 && !flexCandidate && readings.length > 0;
  const showNext =
    !activeSession && nextTask && nextTask.scheduledDate > today && (!isFlexDay || !flexCandidate);
  const phase =
    tasks[0]?.phase ?? (dayOffset >= 0 ? (dayOffset < 21 ? 1 : dayOffset < 49 ? 2 : 3) : undefined);

  const run = async (key: string, action: () => Promise<void>) => {
    setBusy(key);
    setActionError('');
    try {
      await action();
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : 'Endringen ble ikke lagret. Prøv igjen.',
      );
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="page-stack today-page">
      <PageHeader
        eyebrow={formatDate(today)}
        title={
          snapshot.settings.name.trim() ? `${greeting}, ${snapshot.settings.name.trim()}` : greeting
        }
        description={
          phase && planWeek
            ? `Uke ${planWeek} · Fase ${phase}`
            : dayOffset < 0
              ? 'Planen har ikke startet ennå'
              : 'Les videre i ditt eget tempo'
        }
      />

      {actionError && (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      )}
      {dayOffset < 0 && tasks.length > 0 && (
        <p className="calm-note">
          Planens nye dag 1 er{' '}
          {formatDate(snapshot.plan.currentStartDate, 'EEEE d. MMMM', 'inline')}. Registrert lesing
          blir stående på faktisk dato.
        </p>
      )}

      {activeSession && (
        <section className="active-session-banner" aria-label="Pågående leseøkt">
          <div>
            <span className="eyebrow">
              Økten er {activeSession.state === 'paused' ? 'satt på pause' : 'i gang'}
            </span>
            <strong>{getBook(snapshot, activeSession.bookId).shortTitle}</strong>
          </div>
          <Button onClick={() => navigate(`/okt/${activeSession.taskId}`)}>
            Fortsett økten <ArrowRight size={18} aria-hidden="true" />
          </Button>
        </section>
      )}

      {showReceipt && (
        <section className="completion-message reading-receipt" aria-labelledby="receipt-title">
          <span className="completion-mark" aria-hidden="true">
            <Check />
          </span>
          <div>
            <p className="eyebrow">Lest i dag</p>
            <h2 id="receipt-title">
              {allDone || flexReadingFinished ? 'Du er ferdig for i dag.' : 'Bokmerket er lagret.'}
            </h2>
            <ul className="receipt-lines">
              {readings.map((s) => {
                const book = getBook(snapshot, s.bookId);
                const result = snapshot.taskEvents.find(
                  (event) => event.sessionId === s.id && event.type === 'completed',
                );
                return (
                  <li key={s.id}>
                    <strong>{book.shortTitle}</strong>
                    <span>
                      <span>{sessionRangeLabel(s, book)}</span> · {formatMinutes(s.activeSeconds)}
                    </span>
                    {s.endPosition === book.totalUnits ? (
                      <small>Boken er ferdiglest</small>
                    ) : (
                      result?.status === 'shortCompleted' && (
                        <small>{statusLabels.shortCompleted}</small>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {tasks.length > 0 && !(allDone && showReceipt) ? (
        <section aria-labelledby="today-reading-title" className="today-tasks">
          <h2 id="today-reading-title" className="reading-section-title">
            {tasks.length === 2 ? 'Dagens to økter' : 'Dagens lesing'}
          </h2>
          <div className="task-card-group">
            {tasks.map((task) => (
              <TodayTaskCard
                key={task.id}
                task={task}
                onStart={() => navigate(`/okt/${task.id}`)}
                onShort={() => navigate(`/okt/${task.id}?mode=short`)}
                onManual={() => setManualTask(task)}
                onMove={() => setMoveTask(task)}
                onSkip={() => void run(`skip-${task.id}`, () => app.skipTask(task.id))}
                busy={busy === `skip-${task.id}`}
                sessionOpen={!!activeSession}
              />
            ))}
          </div>
        </section>
      ) : tasks.length > 0 ||
        activeSession ||
        flexReadingFinished ||
        (dayOffset < 0 && showNext) ? null : isFlexDay ? (
        <FlexDay
          candidate={flexCandidate}
          onStart={(task) => navigate(`/okt/${task.id}`)}
          onFree={() => void run('flex-free', () => app.chooseFlexFree(today))}
          busy={busy === 'flex-free'}
          freeChosen={flexFreeChosen}
        />
      ) : (
        <EmptyState
          icon={<Feather aria-hidden="true" />}
          title={
            booksFinished
              ? 'Alle fem bøkene er ferdigleste'
              : canResume
                ? 'Vil du lese videre?'
                : dayOffset < 0
                  ? 'Planen begynner snart'
                  : 'Ingen økt planlagt i dag'
          }
          description={
            dayOffset < 0
              ? 'Du finner den opprinnelige rytmen i planen.'
              : booksFinished
                ? 'Du finner fortsatt notatene og refleksjonene dine i appen.'
                : canResume
                  ? 'Bokmerkene dine er her. Legg resten av lesingen inn fra en dato som passer deg.'
                  : planElapsed
                    ? 'De elleve ukene er over. Du kan fortsatt lese i ditt eget tempo.'
                    : 'En fri dag er også en del av rytmen.'
          }
          action={
            canResume ? (
              <Button onClick={() => setResumeOpen(true)}>
                Fortsett leseplanen <ArrowRight aria-hidden="true" />
              </Button>
            ) : dayOffset < 0 ? (
              <Button variant="secondary" onClick={() => navigate('/plan')}>
                Se første uke <ArrowRight aria-hidden="true" />
              </Button>
            ) : undefined
          }
        />
      )}

      {resumeOpen && <ReflowModal onClose={() => setResumeOpen(false)} />}
      {showNext && <NextBookmark task={nextTask} first={dayOffset < 0 && !readings.length} />}

      {prompts.length > 0 && (
        <section className="reflection-section" aria-labelledby="today-reflection-title">
          <div className="section-heading-row">
            <div>
              <p className="eyebrow">Etter økten</p>
              <h2 id="today-reflection-title">Dagens refleksjon</h2>
            </div>
            <PenLine aria-hidden="true" />
          </div>
          <p className="privacy-inline">Privat på denne enheten</p>
          <div className="reflection-fields">
            {prompts.map((prompt) => (
              <ReflectionEditor key={prompt.id} prompt={prompt} />
            ))}
          </div>
        </section>
      )}

      {observations.map((observation) => (
        <aside className="reading-observation" key={observation.id}>
          <Feather aria-hidden="true" />
          <div>
            <strong>En liten observasjon</strong>
            <p>{observation.text}</p>
          </div>
        </aside>
      ))}

      {manualTask && (
        <ManualSessionModal
          key={manualTask.id}
          task={manualTask}
          onClose={() => setManualTask(null)}
        />
      )}
      <MoveTaskModal task={moveTask} onClose={() => setMoveTask(null)} />
    </div>
  );
}

function NextBookmark({ task, first }: { task: ReadingTask; first: boolean }) {
  const { snapshot } = useApp();
  const book = getBook(snapshot, task.bookId);
  return (
    <section
      className="next-bookmark"
      aria-label={first ? 'Din første lesestund' : 'Neste lesestund'}
    >
      <p className="eyebrow">{first ? 'Din første lesestund' : 'Neste lesestund'}</p>
      <Link className="next-bookmark__link" to={`/boker/${book.id}`}>
        <BookCover bookId={book.id} title={book.shortTitle} size="small" decorative />
        <div>
          <h2>{book.shortTitle}</h2>
          <p>{taskLabel(snapshot, task)}</p>
          <span className="next-bookmark__action">
            Åpne boken <ArrowRight size={16} aria-hidden="true" />
          </span>
        </div>
      </Link>
      <p className="next-bookmark__date">
        Neste planlagte økt er {formatDate(task.scheduledDate, 'EEEE d. MMMM', 'inline')}.
      </p>
    </section>
  );
}

function TodayTaskCard({
  task,
  onStart,
  onShort,
  onManual,
  onMove,
  onSkip,
  busy,
  sessionOpen,
}: {
  task: ReadingTask;
  onStart: () => void;
  onShort: () => void;
  onManual: () => void;
  onMove: () => void;
  onSkip: () => void;
  busy: boolean;
  sessionOpen: boolean;
}) {
  const { snapshot } = useApp();
  const book = getBook(snapshot, task.bookId);
  const range = taskDisplayRange(snapshot, task);
  const position = currentBookmark(snapshot, task.bookId);
  const done = isRhythmComplete(task.status) || task.status === 'skipped' || range.finished;
  const SlotIcon = task.timeSlot === 'morning' ? Sunrise : Moon;
  const [moreOpen, setMoreOpen] = useState(false);
  const actionsId = useId();

  return (
    <article className={`today-task today-task--${task.timeSlot}`}>
      <div className="today-task__topline">
        <span className="reading-slot">
          <SlotIcon aria-hidden="true" />
          {task.timeSlot === 'morning' ? 'Morgen' : 'Kveld'}
        </span>
        {snapshot.settings.showTimeEstimates && !done && (
          <span className="reading-duration">
            Omtrent {snapshot.settings.preferredDurationMinutes} min
          </span>
        )}
        {task.status !== 'notStarted' && (
          <StatusLabel tone={taskStatusTone(task.status)}>{statusLabels[task.status]}</StatusLabel>
        )}
        {task.status === 'notStarted' && (
          <span className="visually-hidden">{statusLabels[task.status]}</span>
        )}
      </div>
      <div className="today-task__body">
        <div className="today-task__book">
          <BookCover bookId={book.id} title={book.shortTitle} size="small" decorative />
          <div>
            <h3>{book.shortTitle}</h3>
            <p className="reading-byline">{book.authors.join(' og ')}</p>
            <p className="today-task__range">
              {task.status === 'shortCompleted' && range.targetUnits === 0 && book.unit === 'page'
                ? 'Ingen sider registrert'
                : range.finished
                  ? 'Boken er ferdig'
                  : book.unit === 'day'
                    ? `Dagens tekst · dag ${range.start}`
                    : readingRangeLabel(book.unit, range.start, range.end)}
            </p>
          </div>
        </div>
        <ProgressBar
          label={`Bokmerke ${position} av ${book.totalUnits}`}
          value={position}
          max={book.totalUnits}
          valueLabel={formatProgressPercent(position, book.totalUnits)}
          showValue
          size="small"
        />
      </div>
      {!done && !sessionOpen && (
        <div className="today-task__actions">
          <Button size="large" onClick={onStart} leadingIcon={<BookOpen aria-hidden="true" />}>
            Start leseøkt
          </Button>
          <button
            type="button"
            className="reading-more"
            aria-expanded={moreOpen}
            aria-controls={actionsId}
            onClick={() => setMoreOpen((open) => !open)}
          >
            <MoreHorizontal aria-hidden="true" /> Flere valg
          </button>
          <div id={actionsId} hidden={!moreOpen} className="reading-choices">
            <button type="button" onClick={onManual}>
              <PenLine aria-hidden="true" /> Registrer uten timer
            </button>
            <button type="button" onClick={onShort}>
              <Clock3 aria-hidden="true" /> Kort økt · 8 minutter
            </button>
            <button type="button" onClick={onMove}>
              <MoveRight aria-hidden="true" /> Flytt økten
            </button>
            <button type="button" onClick={onSkip} disabled={busy}>
              <CalendarClock aria-hidden="true" /> Hopp over i dag
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

function FlexDay({
  candidate,
  onStart,
  onFree,
  busy,
  freeChosen,
}: {
  candidate?: ReadingTask;
  onStart: (task: ReadingTask) => void;
  onFree: () => void;
  busy: boolean;
  freeChosen: boolean;
}) {
  const { snapshot } = useApp();
  if (!candidate) {
    return (
      <EmptyState
        icon={<Feather aria-hidden="true" />}
        title="Fleksdag – fri med god samvittighet"
        description={
          freeChosen
            ? 'Du har valgt fri i dag. Resten av planen er uendret.'
            : 'Ingen økt fra denne uken trenger oppmerksomhet.'
        }
      />
    );
  }
  const book = getBook(snapshot, candidate.bookId);
  return (
    <section className="flex-day">
      <p className="eyebrow">Fleksdag</p>
      <h2>Én økt kan få plass i dag</h2>
      <p>
        {book.shortTitle} ble ikke helt tatt tidligere i uken. Du kan ta en rolig økt nå – eller
        velge fri.
      </p>
      <div className="button-row">
        <Button onClick={() => onStart(candidate)}>Ta økten</Button>
        <Button variant="ghost" onClick={onFree} loading={busy}>
          Velg fri
        </Button>
      </div>
    </section>
  );
}

function ReflectionEditor({ prompt }: { prompt: ReflectionPrompt }) {
  const { snapshot, saveReflection } = useApp();
  const existing = snapshot.reflectionEntries.find((entry) => entry.promptId === prompt.id);
  const editor = useAutosave(existing?.value ?? '', (text) => saveReflection(prompt.id, text));

  return (
    <div className="reflection-editor">
      <label htmlFor={prompt.id}>{prompt.label ?? prompt.text}</label>
      <textarea
        id={prompt.id}
        maxLength={20000}
        rows={3}
        value={editor.value}
        placeholder={prompt.label ? prompt.text : 'Skriv noen få ord …'}
        onChange={(event) => editor.change(event.target.value)}
        onBlur={editor.flush}
      />
      <AutosaveStatus status={editor.status} retry={editor.flush} empty={!editor.value.trim()} />
    </div>
  );
}

function ManualSessionModal({ task, onClose }: { task: ReadingTask; onClose: () => void }) {
  const { snapshot, recordManualSession } = useApp();
  const bookmark = currentBookmark(snapshot, task.bookId);
  const [startInput, setStartInput] = useState(String(bookmark));
  const [endInput, setEndInput] = useState(String(dynamicRange(snapshot, task).end));
  const [minutesInput, setMinutesInput] = useState('8');
  const startPosition = Number(startInput);
  const endPosition = Number(endInput);
  const minutes = Number(minutesInput);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const book = getBook(snapshot, task.bookId);

  const submit = async () => {
    setSaving(true);
    try {
      await recordManualSession(task.id, {
        startPosition,
        endPosition,
        minutes,
        note: note.trim() || undefined,
      });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Kunne ikke lagre økten. Prøv igjen.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title="Registrer leseøkt"
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <form
        className="modal-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!saving) void submit();
        }}
      >
        <p>
          {book.shortTitle} · bokmerke {bookmark} av {book.totalUnits}
        </p>
        <label className="field-label">
          {book.unit === 'day' ? 'Startdag' : 'Faktisk startside'}
          <input
            type="number"
            min="0"
            max={bookmark}
            required
            value={startInput}
            onChange={(event) => setStartInput(event.target.value)}
          />
        </label>
        <label className="field-label">
          {book.unit === 'day' ? 'Sluttdag' : 'Faktisk sluttside'}
          <input
            type="number"
            min={Math.max(startPosition, bookmark)}
            max={book.totalUnits}
            required
            value={endInput}
            onChange={(event) => setEndInput(event.target.value)}
          />
        </label>
        <label className="field-label">
          Faktisk tid i minutter
          <input
            type="number"
            min="1"
            max="600"
            required
            value={minutesInput}
            onChange={(event) => setMinutesInput(event.target.value)}
          />
        </label>
        <label className="field-label">
          Valgfri énlinjesnotis
          <input maxLength={240} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        <p className="calculation-note">
          {book.unit === 'day'
            ? 'Dagens tekst markeres ferdig.'
            : `${Math.max(0, endPosition - startPosition)} sider lest.`}
        </p>
        <Divider />
        <div className="button-row button-row--end">
          <Button variant="ghost" disabled={saving} onClick={onClose}>
            Avbryt
          </Button>
          <Button
            type="submit"
            loading={saving}
            disabled={
              startPosition < 0 ||
              startPosition > bookmark ||
              endPosition < Math.max(startPosition, bookmark) ||
              endPosition > book.totalUnits
            }
          >
            Lagre økten
          </Button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
    </Modal>
  );
}

function MoveTaskModal({ task, onClose }: { task: ReadingTask | null; onClose: () => void }) {
  const { moveTask, previewTaskMove, today } = useApp();
  const [date, setDate] = useState('');
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState('');
  useEffect(() => {
    setDate(task?.scheduledDate ?? '');
    setError('');
  }, [task?.id, task?.scheduledDate]);
  if (!task) return null;
  const preview = date ? previewTaskMove(task.id, date) : null;
  const collisionCount = preview?.collisionTaskIds?.length ?? 0;

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      await moveTask(task.id, date);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Økten ble ikke flyttet. Prøv igjen.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal open title="Flytt økten" onClose={onClose}>
      <div className="modal-form">
        <p>Historikken beholdes. Bare denne fremtidige økten får ny dato.</p>
        <label className="field-label">
          Ny dato
          <input
            type="date"
            min={today}
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setError('');
            }}
          />
        </label>
        <div className="date-preview">
          <span>{formatDate(task.scheduledDate, 'd. MMMM')}</span>
          <MoveRight aria-hidden="true" />
          <strong>{date ? formatDate(date, 'd. MMMM') : 'Velg dato'}</strong>
        </div>
        {date && date < today && <p className="field-hint">Velg i dag eller en senere dato.</p>}
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        {collisionCount > 0 && (
          <p className="field-hint" role="status">
            Den valgte tidsluken har allerede {collisionCount}{' '}
            {collisionCount === 1 ? 'annen oppgave' : 'andre oppgaver'}. De vises sammen i planen.
          </p>
        )}
        <div className="button-row button-row--end">
          <Button variant="ghost" onClick={onClose}>
            Avbryt
          </Button>
          <Button
            onClick={() => void submit()}
            loading={saving}
            disabled={!preview || preview.taskChanges.length === 0}
          >
            Flytt økten
          </Button>
        </div>
      </div>
    </Modal>
  );
}
