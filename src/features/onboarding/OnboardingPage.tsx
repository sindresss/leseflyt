import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useApp } from '../../app/AppContext';
import type { BookId } from '../../domain/types';
import { BookStack, Button } from '../../shared/ui';
import { currentBookmark, orderedBooks } from '../view-helpers';
import { draftKey, readHint, writeHint } from '../../shared/lib/local-preferences';
import { parseLocalDate } from '../../domain/dates';

interface Draft {
  startDate: string;
  eveningTime: string;
  morningTime: string;
  duration: number;
  positions: Partial<Record<BookId, number>>;
}

export function OnboardingPage() {
  const { snapshot, completeOnboarding } = useApp();
  const navigate = useNavigate();
  const initial = useMemo(() => loadOnboardingDraft(snapshot), [snapshot]);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(initial.step);
  const [draft, setDraft] = useState<Draft>(initial.draft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const isReplay =
    snapshot.sessions.length > 0 ||
    snapshot.taskEvents.length > 0 ||
    snapshot.reflectionEntries.some((entry) => entry.value.trim()) ||
    snapshot.planAdjustments.length > 0 ||
    snapshot.bookmarks.some((event) => event.source !== 'initial');

  const selectedWeekday = useMemo(() => {
    if (!draft.startDate) return '';
    try {
      parseLocalDate(draft.startDate);
      return new Intl.DateTimeFormat('nb-NO', { weekday: 'long' }).format(
        new Date(`${draft.startDate}T12:00:00`),
      );
    } catch {
      return '';
    }
  }, [draft.startDate]);

  useEffect(() => {
    writeHint(draftKey, JSON.stringify({ step, draft }));
  }, [draft, step]);

  if (snapshot.settings.onboardingCompleted) return <Navigate to="/i-dag" replace />;

  const badBook = isReplay
    ? undefined
    : orderedBooks(snapshot).find((book) => {
        const value = draft.positions[book.id] ?? 0;
        return !Number.isInteger(value) || value < 0 || value > book.totalUnits;
      });
  const validTime = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const timingError =
    !validTime(draft.eveningTime) || !validTime(draft.morningTime)
      ? 'Velg både morgen- og kveldstid.'
      : !Number.isInteger(draft.duration) || draft.duration < 5 || draft.duration > 180
        ? 'Velg en varighet på mellom 5 og 180 hele minutter.'
        : '';
  const next = () => {
    setError('');
    setStep((value) => Math.min(4, value + 1) as 1 | 2 | 3 | 4);
  };
  const back = () => {
    setError('');
    setStep((value) => Math.max(1, value - 1) as 1 | 2 | 3 | 4);
  };

  const finish = async () => {
    if (!isReplay && !selectedWeekday) {
      setStep(2);
      return;
    }
    if (badBook) {
      setStep(3);
      return;
    }
    if (timingError) return;
    setSaving(true);
    setError('');
    try {
      await completeOnboarding({
        startDate: draft.startDate,
        eveningTime: draft.eveningTime,
        morningTime: draft.morningTime,
        preferredDurationMinutes: draft.duration,
        bookPositions: draft.positions,
      });
      writeHint(draftKey, null);
      void navigate('/i-dag', { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Kunne ikke starte planen. Prøv igjen.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="onboarding-shell" id="main-content">
      <div className="onboarding-progress" aria-label={`Steg ${step} av 4`}>
        <span>Steg {step} av 4</span>
        <div className="onboarding-progress__track" aria-hidden="true">
          <span style={{ width: `${step * 25}%` }} />
        </div>
      </div>

      <section className="onboarding-stage" aria-live="polite">
        {step === 1 && (
          <div className="onboarding-welcome">
            <div className="onboarding-welcome__art" aria-hidden="true">
              <BookStack />
            </div>
            <p className="eyebrow">En rolig leseplan</p>
            <h1 tabIndex={-1}>LESERFLYT</h1>
            <p className="onboarding-lede">Én økt av gangen, gjennom fem bøker og elleve uker.</p>
            <blockquote>
              «Målet er ikke å lese perfekt. Målet er å holde en levende tråd.»
            </blockquote>
          </div>
        )}

        {step === 2 && (
          <div className="onboarding-form">
            <p className="eyebrow">Når vil du begynne?</p>
            <h1 tabIndex={-1}>Velg startdato</h1>
            <p>
              {isReplay
                ? 'Du ser onboarding på nytt. Den eksisterende planstarten beholdes.'
                : 'En mandag gir den opprinnelige ukerytmen, men alle datoer fungerer.'}
            </p>
            <label className="field-label" htmlFor="start-date">
              Startdato
              <input
                id="start-date"
                type="date"
                value={draft.startDate}
                disabled={isReplay}
                onChange={(event) =>
                  setDraft((value) => ({ ...value, startDate: event.target.value }))
                }
                required
              />
            </label>
            {selectedWeekday && (
              <p className="field-hint">
                Planen starter {selectedWeekday}. Hele rytmen følger datoen du velger.
              </p>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="onboarding-form onboarding-books">
            <p className="eyebrow">Dine fem bøker</p>
            <h1 tabIndex={-1}>Hvor langt har du kommet?</h1>
            <p>
              {isReplay
                ? 'Her ser du hvor langt du har lest. Bokmerkene og øktene dine beholdes.'
                : '0 betyr ikke begynt. Har du lest side 20, skriver du 20. Du kan endre dette senere.'}
            </p>
            <div className="book-position-list">
              {orderedBooks(snapshot).map((book) => (
                <label className="book-position-row" key={book.id}>
                  <span>
                    <strong>{book.shortTitle}</strong>
                    <small>
                      {book.unit === 'day'
                        ? `${book.totalUnits} dagstekster`
                        : `${book.totalUnits} sider`}
                    </small>
                  </span>
                  <span className="compact-number">
                    <span>{book.unit === 'day' ? 'Dag' : 'Side'}</span>
                    <input
                      aria-label={`Sist leste ${book.unit === 'day' ? 'dagstekst' : 'side'} for ${book.shortTitle}`}
                      type="number"
                      min="0"
                      max={book.totalUnits}
                      inputMode="numeric"
                      value={
                        isReplay
                          ? currentBookmark(snapshot, book.id)
                          : (draft.positions[book.id] ?? 0)
                      }
                      aria-invalid={badBook?.id === book.id || undefined}
                      aria-describedby={badBook?.id === book.id ? 'book-position-error' : undefined}
                      disabled={isReplay}
                      onChange={(event) =>
                        setDraft((value) => ({
                          ...value,
                          positions: {
                            ...value.positions,
                            [book.id]: Number(event.target.value),
                          },
                        }))
                      }
                    />
                  </span>
                </label>
              ))}
            </div>
            {badBook && (
              <p id="book-position-error" className="form-error" role="status">
                {badBook.shortTitle}: Velg et heltall fra 0 til {badBook.totalUnits}.
              </p>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="onboarding-form">
            <p className="eyebrow">Din rytme</p>
            <h1 tabIndex={-1}>Velg lesetider</h1>
            <p>Tidene brukes i planen og ved valgfri kalender-eksport.</p>
            <div className="time-grid">
              <label className="field-label" htmlFor="evening-time">
                Vanlig kveldsøkt
                <input
                  id="evening-time"
                  type="time"
                  value={draft.eveningTime}
                  onChange={(event) =>
                    setDraft((value) => ({ ...value, eveningTime: event.target.value }))
                  }
                />
              </label>
              <label className="field-label" htmlFor="morning-time">
                Morgenøkt for Meditations
                <input
                  id="morning-time"
                  type="time"
                  value={draft.morningTime}
                  onChange={(event) =>
                    setDraft((value) => ({ ...value, morningTime: event.target.value }))
                  }
                />
              </label>
              <label className="field-label" htmlFor="duration">
                Vanlig varighet
                <span className="field-with-suffix">
                  <input
                    id="duration"
                    type="number"
                    min="5"
                    max="180"
                    value={draft.duration}
                    onChange={(event) =>
                      setDraft((value) => ({ ...value, duration: Number(event.target.value) }))
                    }
                  />
                  <span>minutter</span>
                </span>
              </label>
            </div>
            <div className="privacy-note">
              <Check size={18} aria-hidden="true" />
              <span>Alt lagres privat i nettleseren på denne enheten.</span>
            </div>
            {timingError && (
              <p className="form-error" role="status">
                {timingError}
              </p>
            )}
          </div>
        )}
      </section>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <footer className="onboarding-actions">
        {step > 1 ? (
          <Button variant="ghost" onClick={back}>
            <ArrowLeft size={18} aria-hidden="true" /> Tilbake
          </Button>
        ) : (
          <span />
        )}
        {step < 4 ? (
          <Button
            onClick={next}
            disabled={(step === 2 && !selectedWeekday) || (step === 3 && !!badBook)}
          >
            Fortsett <ArrowRight size={18} aria-hidden="true" />
          </Button>
        ) : (
          <Button onClick={() => void finish()} loading={saving} disabled={!!timingError}>
            Start leseplanen <ArrowRight size={18} aria-hidden="true" />
          </Button>
        )}
      </footer>
    </main>
  );
}

function loadOnboardingDraft(snapshot: ReturnType<typeof useApp>['snapshot']): {
  step: 1 | 2 | 3 | 4;
  draft: Draft;
} {
  const fallback: Draft = {
    startDate: snapshot.settings.planStartDate,
    eveningTime: snapshot.settings.preferredEveningTime,
    morningTime: snapshot.settings.preferredMorningTime,
    duration: snapshot.settings.preferredDurationMinutes,
    positions: Object.fromEntries(
      orderedBooks(snapshot).map((book) => [book.id, book.initialPosition]),
    ),
  };
  try {
    const parsed = JSON.parse(readHint(draftKey) ?? 'null') as {
      step?: number;
      draft?: Partial<Draft>;
    } | null;
    const storedStep = parsed?.step;
    const step = storedStep === 2 || storedStep === 3 || storedStep === 4 ? storedStep : 1;
    return {
      step,
      draft: {
        ...fallback,
        ...parsed?.draft,
        positions: { ...fallback.positions, ...parsed?.draft?.positions },
      },
    };
  } catch {
    return { step: 1, draft: fallback };
  }
}
