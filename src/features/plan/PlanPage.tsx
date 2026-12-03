import { useState } from 'react';
import { addDays } from 'date-fns/addDays';
import { eachDayOfInterval } from 'date-fns/eachDayOfInterval';
import { endOfMonth } from 'date-fns/endOfMonth';
import { endOfWeek } from 'date-fns/endOfWeek';
import { format } from 'date-fns/format';
import { nb } from 'date-fns/locale/nb';
import { parseISO } from 'date-fns/parseISO';
import { startOfMonth } from 'date-fns/startOfMonth';
import { startOfWeek } from 'date-fns/startOfWeek';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  History,
  List,
  MoveRight,
  PenLine,
} from 'lucide-react';
import { useApp } from '../../app/AppContext';
import { differenceInCalendarDays } from '../../domain';
import type { ReadingTask } from '../../domain/types';
import { Button, Modal, PageHeader, StatusLabel } from '../../shared/ui';
import {
  formatDate,
  formatShortDate,
  flexDateForWeek,
  getBook,
  projectedTaskRanges,
  statusLabels,
  taskStatusTone,
} from '../view-helpers';

type View = 'timeline' | 'calendar';
type ScheduleMode = 'current' | 'original';

export function PlanPage() {
  const app = useApp();
  const { snapshot, today } = app;
  const [view, setView] = useState<View>('timeline');
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('current');
  const initialWeek = Math.min(
    11,
    Math.max(
      1,
      Math.floor(differenceInCalendarDays(today, snapshot.plan.currentStartDate) / 7) + 1,
    ),
  );
  const [selectedWeek, setSelectedWeek] = useState(initialWeek);
  const [selectedDate, setSelectedDate] = useState(today);
  const [reflowOpen, setReflowOpen] = useState(false);
  const [dayOpen, setDayOpen] = useState(false);
  const [undoMessage, setUndoMessage] = useState('');

  const lastAdjustment = snapshot.planAdjustments.at(-1);
  const planStart =
    scheduleMode === 'original' ? snapshot.plan.originalStartDate : snapshot.plan.currentStartDate;
  const lastScheduledDate = snapshot.tasks
    .map((task) => task.scheduledDate)
    .sort()
    .at(-1);
  const nominalEnd = format(addDays(parseISO(planStart), 76), 'yyyy-MM-dd');
  const planEnd =
    scheduleMode === 'current' && lastScheduledDate && lastScheduledDate > nominalEnd
      ? lastScheduledDate
      : nominalEnd;
  const undoLast = async () => {
    setUndoMessage('');
    try {
      await app.undoLastAdjustment();
    } catch (cause) {
      setUndoMessage(
        cause instanceof Error
          ? cause.message
          : 'Planendringen kan ikke angres etter ny aktivitet.',
      );
    }
  };

  return (
    <div className="page-stack plan-page">
      <PageHeader
        eyebrow="Din leseplan"
        title="Plan"
        description={`${formatDate(planStart, 'd. MMMM')}–${formatDate(planEnd, 'd. MMMM yyyy')}`}
        actions={
          <Button variant="secondary" size="small" onClick={() => setReflowOpen(true)}>
            <MoveRight aria-hidden="true" /> Juster resten
          </Button>
        }
      />

      <div className="plan-toolbar" aria-label="Planvisning">
        <div className="segmented-control">
          <button
            type="button"
            aria-pressed={view === 'timeline'}
            onClick={() => setView('timeline')}
          >
            <List aria-hidden="true" /> Tidslinje
          </button>
          <button
            type="button"
            aria-pressed={view === 'calendar'}
            onClick={() => setView('calendar')}
          >
            <CalendarDays aria-hidden="true" /> Kalender
          </button>
        </div>
        <label className="compact-select">
          <span className="sr-only">Velg planversjon</span>
          <select
            value={scheduleMode}
            onChange={(event) => setScheduleMode(event.target.value as ScheduleMode)}
          >
            <option value="current">Gjeldende plan</option>
            <option value="original">Original plan</option>
          </select>
        </label>
      </div>

      {scheduleMode === 'original' && (
        <p className="plan-mode-note">
          Du ser den opprinnelige planen. Registreringer og historikk er uendret.
        </p>
      )}

      {view === 'timeline' ? (
        <Timeline
          selectedWeek={selectedWeek}
          setSelectedWeek={setSelectedWeek}
          scheduleMode={scheduleMode}
          onSelectDate={(date) => {
            setSelectedDate(date);
            setDayOpen(true);
          }}
        />
      ) : (
        <CalendarView
          selectedDate={selectedDate}
          onSelectDate={(date) => {
            setSelectedDate(date);
            setDayOpen(true);
          }}
          scheduleMode={scheduleMode}
        />
      )}

      <section className="adjustment-history" aria-labelledby="adjustment-history-title">
        <div className="section-heading-row">
          <div>
            <p className="eyebrow">Planendringer</p>
            <h2 id="adjustment-history-title">Historikk</h2>
          </div>
          <History aria-hidden="true" />
        </div>
        {snapshot.planAdjustments.length ? (
          <div className="history-list">
            {snapshot.planAdjustments
              .slice()
              .reverse()
              .map((adjustment) => (
                <div key={adjustment.id}>
                  <span>
                    {adjustment.type === 'single'
                      ? 'Én økt flyttet'
                      : adjustment.type === 'undo'
                        ? 'Planendring angret'
                        : 'Resten av planen justert'}
                  </span>
                  <small>
                    {formatDate(adjustment.createdAt.slice(0, 10), 'd. MMM yyyy')} ·{' '}
                    {adjustment.taskChanges.length} oppgaver
                  </small>
                </div>
              ))}
          </div>
        ) : (
          <p>Ingen endringer ennå. Originalplanen ligger urørt.</p>
        )}
        {lastAdjustment && lastAdjustment.type !== 'undo' && (
          <Button variant="ghost" size="small" onClick={() => void undoLast()}>
            Angre siste planendring
          </Button>
        )}
        {undoMessage && (
          <p role="status" className="field-hint">
            {undoMessage}
          </p>
        )}
      </section>

      <ReflowModal open={reflowOpen} onClose={() => setReflowOpen(false)} />
      <DayDetailModal
        date={selectedDate}
        open={dayOpen}
        scheduleMode={scheduleMode}
        onClose={() => setDayOpen(false)}
      />
    </div>
  );
}

function Timeline({
  selectedWeek,
  setSelectedWeek,
  scheduleMode,
  onSelectDate,
}: {
  selectedWeek: number;
  setSelectedWeek: (week: number) => void;
  scheduleMode: ScheduleMode;
  onSelectDate: (date: string) => void;
}) {
  const { snapshot, today } = useApp();
  const weekTasks = snapshot.tasks.filter((task) => task.week === selectedWeek);
  const projections = projectedTaskRanges(snapshot);
  const phase = selectedWeek <= 3 ? 1 : selectedWeek <= 7 ? 2 : 3;
  const phaseTitle =
    phase === 1
      ? 'Overganger og lystlesing'
      : phase === 2
        ? 'Arbeid og et godt nok liv'
        : 'Plikt, tid og det som betyr noe';
  const dateKey = scheduleMode === 'current' ? 'scheduledDate' : 'originalDate';
  const dates = Array.from(new Set(weekTasks.map((task) => task[dateKey]))).sort();
  const flexDate = flexDateForWeek(snapshot, selectedWeek, scheduleMode);
  if (selectedWeek <= 7 && !dates.includes(flexDate)) dates.push(flexDate);
  dates.sort();

  return (
    <section className="timeline" aria-label={`Uke ${selectedWeek}`}>
      <div className="week-navigator">
        <Button
          variant="ghost"
          size="small"
          aria-label="Forrige uke"
          disabled={selectedWeek === 1}
          onClick={() => setSelectedWeek(selectedWeek - 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <label>
          <span>Uke</span>
          <select
            value={selectedWeek}
            onChange={(event) => setSelectedWeek(Number(event.target.value))}
          >
            {Array.from({ length: 11 }, (_, index) => (
              <option value={index + 1} key={index + 1}>
                Uke {index + 1}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant="ghost"
          size="small"
          aria-label="Neste uke"
          disabled={selectedWeek === 11}
          onClick={() => setSelectedWeek(selectedWeek + 1)}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <div className="timeline-phase-heading">
        <span>Fase {phase}</span>
        <h2>{phaseTitle}</h2>
      </div>
      <div className="timeline-days">
        {dates.map((date) => {
          const tasks = weekTasks.filter((task) => task[dateKey] === date);
          const prompts = snapshot.reflectionPrompts.filter(
            (prompt) => prompt.week === selectedWeek && prompt[dateKey] === date,
          );
          const isFlex = date === flexDate && tasks.length === 0;
          return (
            <button
              type="button"
              className={`timeline-day ${date === today ? 'timeline-day--today' : ''}`}
              key={date}
              onClick={() => onSelectDate(date)}
            >
              <span className="timeline-day__date">
                <strong>{format(parseISO(date), 'EEE', { locale: nb })}</strong>
                <span>{format(parseISO(date), 'd. MMM', { locale: nb })}</span>
                {date === today && <small>I dag</small>}
              </span>
              <span className="timeline-day__content">
                {isFlex ? (
                  <span className="timeline-task timeline-task--flex">
                    <em>Fleksdag eller fri</em>
                  </span>
                ) : (
                  tasks.map((task) => (
                    <TimelineTask
                      key={task.id}
                      task={task}
                      projected={scheduleMode === 'current' ? projections.get(task.id) : undefined}
                    />
                  ))
                )}
                {prompts.some((prompt) => prompt.kind === 'reflection') && (
                  <span className="timeline-reflection">
                    <PenLine aria-hidden="true" /> Refleksjon
                  </span>
                )}
              </span>
              <ChevronRight className="timeline-day__chevron" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
}

function TimelineTask({
  task,
  projected,
}: {
  task: ReadingTask;
  projected?: { start: number; end: number };
}) {
  const { snapshot } = useApp();
  const book = getBook(snapshot, task.bookId);
  const start = projected?.start ?? task.plannedStart;
  const end = projected?.end ?? task.plannedEnd;
  return (
    <span className="timeline-task">
      <span>
        <strong>{book.shortTitle}</strong>
        <small>{book.unit === 'day' ? `Dag ${start}` : `Side ${start}–${end}`}</small>
      </span>
      <StatusLabel tone={taskStatusTone(task.status)}>{statusLabels[task.status]}</StatusLabel>
    </span>
  );
}

function CalendarView({
  selectedDate,
  onSelectDate,
  scheduleMode,
}: {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  scheduleMode: ScheduleMode;
}) {
  const { snapshot, today } = useApp();
  const selected = parseISO(selectedDate);
  const weekStartsOn = snapshot.settings.weekStartsOn;
  const [monthDate, setMonthDate] = useState(startOfMonth(selected));
  const monthDays = eachDayOfInterval({
    start: startOfWeek(startOfMonth(monthDate), { weekStartsOn }),
    end: endOfWeek(endOfMonth(monthDate), { weekStartsOn }),
  });
  const weekStart = startOfWeek(selected, { weekStartsOn });
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const dateKey = scheduleMode === 'current' ? 'scheduledDate' : 'originalDate';
  const tasksAt = (date: string) => snapshot.tasks.filter((task) => task[dateKey] === date);

  return (
    <section className="calendar-view">
      <div className="calendar-mobile">
        <div className="week-strip">
          {weekDays.map((day) => {
            const date = format(day, 'yyyy-MM-dd');
            const tasks = tasksAt(date);
            return (
              <button
                type="button"
                key={date}
                className={date === selectedDate ? 'is-selected' : ''}
                aria-pressed={date === selectedDate}
                onClick={() => onSelectDate(date)}
              >
                <span>{format(day, 'EEEEE', { locale: nb })}</span>
                <strong>{format(day, 'd')}</strong>
                <i aria-label={`${tasks.length} leseoppgaver`}>
                  {tasks.slice(0, 2).map((task) => (
                    <b key={task.id} />
                  ))}
                </i>
              </button>
            );
          })}
        </div>
        <CalendarAgenda
          date={selectedDate}
          tasks={tasksAt(selectedDate)}
          scheduleMode={scheduleMode}
        />
      </div>
      <div className="calendar-desktop">
        <div className="month-header">
          <Button
            variant="ghost"
            size="small"
            aria-label="Forrige måned"
            onClick={() => setMonthDate(addDays(startOfMonth(monthDate), -1))}
          >
            <ChevronLeft />
          </Button>
          <h2>{format(monthDate, 'MMMM yyyy', { locale: nb })}</h2>
          <Button
            variant="ghost"
            size="small"
            aria-label="Neste måned"
            onClick={() => setMonthDate(addDays(endOfMonth(monthDate), 1))}
          >
            <ChevronRight />
          </Button>
        </div>
        <div className="month-weekdays" aria-hidden="true">
          {(weekStartsOn === 1
            ? ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn']
            : ['Søn', 'Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør']
          ).map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div
          className="month-grid"
          role="grid"
          aria-label={format(monthDate, 'MMMM yyyy', { locale: nb })}
        >
          {monthDays.map((day) => {
            const date = format(day, 'yyyy-MM-dd');
            const tasks = tasksAt(date);
            return (
              <button
                type="button"
                role="gridcell"
                key={date}
                className={`${day.getMonth() !== monthDate.getMonth() ? 'is-outside' : ''} ${date === today ? 'is-today' : ''}`}
                onClick={() => onSelectDate(date)}
                aria-label={`${formatDate(date)}, ${tasks.length} oppgaver`}
              >
                <span>{format(day, 'd')}</span>
                <span className="month-dots">
                  {tasks.map((task) => (
                    <i key={task.id} title={getBook(snapshot, task.bookId).shortTitle} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function CalendarAgenda({
  date,
  tasks,
  scheduleMode,
}: {
  date: string;
  tasks: ReadingTask[];
  scheduleMode: ScheduleMode;
}) {
  const { snapshot } = useApp();
  const projections = projectedTaskRanges(snapshot);
  return (
    <div className="calendar-agenda">
      <p className="eyebrow">{formatDate(date)}</p>
      {tasks.length ? (
        tasks.map((task) => {
          const projected = scheduleMode === 'current' ? projections.get(task.id) : undefined;
          const start = projected?.start ?? task.plannedStart;
          const end = projected?.end ?? task.plannedEnd;
          return (
            <div key={task.id}>
              <strong>{getBook(snapshot, task.bookId).shortTitle}</strong>
              <span>{start === end ? `Dag ${start}` : `Side ${start}–${end}`}</span>
            </div>
          );
        })
      ) : (
        <p>Ingen økt planlagt.</p>
      )}
    </div>
  );
}

function ReflowModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const app = useApp();
  const [newDate, setNewDate] = useState(app.today);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const preview = newDate >= app.today ? app.previewReflow(newDate) : null;
  const hasActiveSession = app.snapshot.sessions.some((session) => session.state !== 'completed');

  const submit = async () => {
    if (!preview) return;
    setSaving(true);
    setError('');
    try {
      await app.applyReflow(preview);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Kunne ikke lagre planendringen.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} title="Juster resten av planen" onClose={onClose}>
      <div className="modal-form">
        <p>Vi flytter de gjenværende øktene fremover og beholder rekkefølgen. Ingenting slettes.</p>
        <label className="field-label">
          Ny startdato for første ufullførte økt
          <input
            type="date"
            min={app.today}
            value={newDate}
            onChange={(event) => {
              setNewDate(event.target.value);
              setError('');
            }}
          />
        </label>
        {preview ? (
          <div className="reflow-preview">
            <strong>{preview.taskChanges.length} oppgaver får ny dato</strong>
            <ul>
              {preview.taskChanges.slice(0, 4).map((change) => (
                <li key={change.taskId}>
                  <span>{formatShortDate(change.fromDate)}</span>
                  <MoveRight aria-hidden="true" />
                  <span>{formatShortDate(change.toDate)}</span>
                </li>
              ))}
            </ul>
            {preview.taskChanges.length > 4 && (
              <small>… og {preview.taskChanges.length - 4} til</small>
            )}
            {!!preview.collisionTaskIds?.length && (
              <p>Etter flyttingen vil flere oppgaver dele samme tidsluke.</p>
            )}
          </div>
        ) : (
          <p className="field-hint">
            {newDate < app.today
              ? 'Velg dagens dato eller en senere dato.'
              : hasActiveSession
                ? 'Avslutt den aktive leseøkten før du flytter planen.'
                : 'Alle planoppgaver er allerede ferdige.'}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="button-row button-row--end">
          <Button variant="ghost" onClick={onClose}>
            Avbryt
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={!preview || preview.taskChanges.length === 0}
            loading={saving}
          >
            Lagre justeringen
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function DayDetailModal({
  date,
  open,
  scheduleMode,
  onClose,
}: {
  date: string;
  open: boolean;
  scheduleMode: ScheduleMode;
  onClose: () => void;
}) {
  const app = useApp();
  const key = scheduleMode === 'current' ? 'scheduledDate' : 'originalDate';
  const tasks = app.snapshot.tasks.filter((task) => task[key] === date);
  const projections = projectedTaskRanges(app.snapshot);
  const [moving, setMoving] = useState<ReadingTask | null>(null);
  const [newDate, setNewDate] = useState(date);
  const movePreview = moving && newDate ? app.previewTaskMove(moving.id, newDate) : null;
  const collisionCount = movePreview?.collisionTaskIds?.length ?? 0;

  return (
    <Modal open={open} title={formatDate(date)} onClose={onClose}>
      <div className="day-detail-list">
        {tasks.length ? (
          tasks.map((task) => {
            const book = getBook(app.snapshot, task.bookId);
            const projected = scheduleMode === 'current' ? projections.get(task.id) : undefined;
            const start = projected?.start ?? task.plannedStart;
            const end = projected?.end ?? task.plannedEnd;
            return (
              <div className="day-detail-task" key={task.id}>
                <div>
                  <strong>{book.shortTitle}</strong>
                  <span>{book.unit === 'day' ? `Dag ${start}` : `Side ${start}–${end}`}</span>
                </div>
                <StatusLabel tone={taskStatusTone(task.status)}>
                  {statusLabels[task.status]}
                </StatusLabel>
                {scheduleMode === 'current' &&
                  task.status === 'notStarted' &&
                  task.scheduledDate >= app.today && (
                    <Button
                      variant="ghost"
                      size="small"
                      onClick={() => {
                        setMoving(task);
                        setNewDate(task.scheduledDate);
                      }}
                    >
                      Flytt
                    </Button>
                  )}
              </div>
            );
          })
        ) : (
          <p>Ingen økt planlagt denne dagen.</p>
        )}
        {moving && (
          <div className="inline-move-form">
            <label className="field-label">
              Ny dato
              <input
                type="date"
                value={newDate}
                onChange={(event) => setNewDate(event.target.value)}
              />
            </label>
            <div className="date-preview">
              <span>{formatShortDate(moving.scheduledDate)}</span>
              <MoveRight aria-hidden="true" />
              <strong>{newDate ? formatShortDate(newDate) : 'Velg dato'}</strong>
            </div>
            {collisionCount > 0 && (
              <p className="field-hint" role="status">
                Den valgte tidsluken har allerede {collisionCount}{' '}
                {collisionCount === 1 ? 'annen oppgave' : 'andre oppgaver'}. De vises sammen i
                planen.
              </p>
            )}
            <div className="button-row">
              <Button variant="ghost" size="small" onClick={() => setMoving(null)}>
                Avbryt
              </Button>
              <Button
                size="small"
                disabled={!movePreview || movePreview.taskChanges.length === 0}
                onClick={() =>
                  void app.moveTask(moving.id, newDate).then(() => {
                    setMoving(null);
                    onClose();
                  })
                }
              >
                Flytt økten
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
