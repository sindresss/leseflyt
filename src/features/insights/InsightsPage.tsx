import { ArrowRight, BookOpen, ChevronDown, Clock3, Feather, TimerReset } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../../app/AppContext';
import { calculateInsights } from '../../domain';
import { PageHeader, ProgressBar } from '../../shared/ui';
import { formatDate, formatMinutes, orderedBooks } from '../view-helpers';

export function InsightsPage() {
  const { snapshot, today } = useApp();
  const sideBooks = snapshot.books.filter((book) => book.unit === 'page');
  const meditation = snapshot.books.find((book) => book.unit === 'day')!;
  const insights = calculateInsights({
    books: snapshot.books,
    tasks: snapshot.tasks,
    sessions: snapshot.sessions,
    bookmarks: snapshot.bookmarks,
    plan: snapshot.plan,
    today,
  });
  const pagesProgress = insights.totalPagesProgress;
  const pagesTotal = insights.totalPagesConfigured;
  const meditationProgress = insights.meditationsProgress;
  const pagesReadInApp = insights.books
    .filter((item) => sideBooks.some((book) => book.id === item.bookId))
    .reduce((sum, item) => sum + item.unitsReadInApp, 0);
  const totalSeconds = insights.totalMinutes * 60;

  return (
    <div className="page-stack insights-page">
      <PageHeader
        eyebrow="Oversikt, ikke vurdering"
        title="Innsikt"
        description="Det du faktisk har lest, og rytmen som har fått plass."
        action={
          <Link to="/refleksjoner" className="page-header-link">
            Refleksjoner <ArrowRight aria-hidden="true" />
          </Link>
        }
      />

      <section className="insight-progress" aria-labelledby="content-progress-title">
        <p className="eyebrow">Innholdsprogresjon</p>
        <h2 id="content-progress-title">
          {pagesProgress} av {pagesTotal} sider
        </h2>
        <ProgressBar
          value={(pagesProgress / pagesTotal) * 100}
          label="Samlet progresjon i de fire sidebøkene"
        />
        <div className="meditation-progress">
          <Feather aria-hidden="true" />
          <div>
            <strong>
              {meditationProgress} av {meditation.totalUnits} dagstekster
            </strong>
            <ProgressBar
              value={(meditationProgress / meditation.totalUnits) * 100}
              label="Meditations for Mortals"
              hideValue
            />
          </div>
        </div>
      </section>

      <section className="insight-numbers" aria-labelledby="reading-in-numbers-title">
        <p className="eyebrow">Faktisk lesing</p>
        <h2 id="reading-in-numbers-title">Lesingen i tall</h2>
        <dl className="insight-number-list">
          <div>
            <dt>
              <BookOpen aria-hidden="true" /> Sider lest med Leseflyt
            </dt>
            <dd>{pagesReadInApp}</dd>
          </div>
          <div>
            <dt>
              <Clock3 aria-hidden="true" /> Samlet lesetid
            </dt>
            <dd>{formatMinutes(totalSeconds)}</dd>
          </div>
          <div>
            <dt>
              <TimerReset aria-hidden="true" /> Leseøkter
            </dt>
            <dd>{insights.sessionCount}</dd>
          </div>
          <div>
            <dt>Aktive lesedager · 30 dager</dt>
            <dd>{insights.activeDays30}</dd>
          </div>
        </dl>
        <details className="insight-more">
          <summary>
            Flere tall <ChevronDown aria-hidden="true" />
          </summary>
          <dl className="insight-number-list insight-number-list--secondary">
            <div>
              <dt>Korte økter</dt>
              <dd>{insights.shortSessionCount}</dd>
            </div>
            <div>
              <dt>Aktive lesedager · 7 dager</dt>
              <dd>{insights.activeDays7}</dd>
            </div>
            <div>
              <dt>Snitt per sideøkt</dt>
              <dd>
                {insights.averagePagesPerSession
                  ? `${insights.averagePagesPerSession.toFixed(1).replace('.', ',')} sider`
                  : 'Beregnes etter en økt'}
              </dd>
            </div>
            <div>
              <dt>Gjennomsnittlig økt</dt>
              <dd>
                {insights.averageSessionMinutes
                  ? `${Math.round(insights.averageSessionMinutes)} min`
                  : 'Beregnes etter en økt'}
              </dd>
            </div>
          </dl>
        </details>
      </section>

      <section className="book-progress-list" aria-labelledby="progress-per-book-title">
        <p className="eyebrow">Bok for bok</p>
        <h2 id="progress-per-book-title">Progresjon</h2>
        {orderedBooks(snapshot).map((book) => {
          const bookInsight = insights.books.find((item) => item.bookId === book.id)!;
          return (
            <Link to={`/boker/${book.id}`} key={book.id}>
              <div>
                <strong>{book.shortTitle}</strong>
                <small>
                  {bookInsight.sessionCount} økter · {bookInsight.minutes} min
                </small>
              </div>
              <div className="book-progress-list__bar">
                <ProgressBar
                  value={bookInsight.percent}
                  label={`${bookInsight.position} av ${bookInsight.total}`}
                />
              </div>
              <ArrowRight aria-hidden="true" />
            </Link>
          );
        })}
      </section>

      <section className="weekly-rhythm" aria-labelledby="weekly-rhythm-title">
        <p className="eyebrow">Uke for uke</p>
        <h2 id="weekly-rhythm-title">Leserytme</h2>
        <div className="rhythm-summary">
          <strong>
            {insights.rhythmCompleted} av {insights.rhythmEligible} økter i rytmen
          </strong>
          <ProgressBar value={insights.rhythmPercent} label="Rytmeprogresjon" />
          <small>
            Korte økter teller her. Sideprogresjonen over viser bare det du faktisk har lest.
          </small>
        </div>
        <div className="rhythm-bars" role="list" aria-label="Aktive lesedager per planuke">
          {insights.weeklyRhythm.map(({ week, activeDays, plannedDays }) => {
            return (
              <div
                key={week}
                role="listitem"
                aria-label={`Uke ${week}: ${activeDays} aktive dager av ${plannedDays} planlagte`}
              >
                <span
                  aria-hidden="true"
                  className={activeDays === 0 ? 'is-empty' : undefined}
                  style={{
                    height:
                      activeDays === 0
                        ? '0'
                        : `${Math.min(100, (activeDays / Math.max(1, plannedDays)) * 100)}%`,
                  }}
                />
                <small aria-hidden="true">{week}</small>
              </div>
            );
          })}
        </div>
        <p>Høyden viser aktive lesedager, ikke prestasjon.</p>
      </section>

      <section className="completion-estimate" aria-labelledby="completion-estimate-title">
        <p className="eyebrow">Tidshorisont</p>
        <h2 id="completion-estimate-title">Planens sluttdato</h2>
        <dl>
          <div>
            <dt>Opprinnelig planlagt</dt>
            <dd>{formatDate(insights.originalEndDate, 'd. MMMM yyyy')}</dd>
          </div>
          <div>
            <dt>Gjeldende estimat</dt>
            <dd>
              {insights.books.every((book) => book.position >= book.total)
                ? 'Alle bøkene er ferdiglest'
                : insights.estimatedEndDate
                  ? formatDate(insights.estimatedEndDate, 'd. MMMM yyyy')
                  : 'Ingen sluttdato ennå'}
            </dd>
          </div>
          {insights.planShiftDays !== 0 && (
            <div>
              <dt>Gjeldende planforskyvning</dt>
              <dd>
                {Math.abs(insights.planShiftDays)}{' '}
                {Math.abs(insights.planShiftDays) === 1 ? 'dag' : 'dager'}{' '}
                {insights.planShiftDays > 0 ? 'senere' : 'tidligere'}
              </dd>
            </div>
          )}
        </dl>
        <p>
          {insights.sessionCount < 3
            ? 'Estimatet følger gjeldende plan til tre økter er registrert.'
            : 'Estimatet bruker medianen fra faktiske økter og den fremtidige rytmen.'}{' '}
          Planen kan flyttes. Lesingen er ikke ødelagt.
        </p>
      </section>

      <Link to="/refleksjoner" className="reflection-link-card">
        <PenMark />
        <div>
          <strong>Les refleksjonene dine</strong>
          <span>Alle spørsmål og svar i kronologisk rekkefølge</span>
        </div>
        <ArrowRight aria-hidden="true" />
      </Link>
    </div>
  );
}

function PenMark() {
  return (
    <span aria-hidden="true" className="pen-mark">
      ✦
    </span>
  );
}
