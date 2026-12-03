import { useEffect, useState } from 'react';
import {
  CalendarPlus,
  ChevronRight,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../app/AppContext';
import type { ThemePreference } from '../../domain/types';
import { Button, Divider, Modal, PageHeader } from '../../shared/ui';
import { currentBookmark, formatDate, orderedBooks } from '../view-helpers';

export function SettingsPage() {
  const app = useApp();
  const { snapshot } = app;
  const [name, setName] = useState(snapshot.settings.name);
  const [timeZone, setTimeZone] = useState(snapshot.settings.timeZone);
  const [eveningTime, setEveningTime] = useState(snapshot.settings.preferredEveningTime);
  const [morningTime, setMorningTime] = useState(snapshot.settings.preferredMorningTime);
  const [duration, setDuration] = useState(snapshot.settings.preferredDurationMinutes);
  const [saved, setSaved] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const timeZones = getSupportedTimeZones(timeZone);

  useEffect(() => {
    setName(snapshot.settings.name);
    setTimeZone(snapshot.settings.timeZone);
    setEveningTime(snapshot.settings.preferredEveningTime);
    setMorningTime(snapshot.settings.preferredMorningTime);
    setDuration(snapshot.settings.preferredDurationMinutes);
  }, [snapshot.settings]);

  const saveProfile = async () => {
    await app.updateSettings({
      name: name.trim(),
      timeZone,
      preferredEveningTime: eveningTime,
      preferredMorningTime: morningTime,
      preferredDurationMinutes: duration,
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  const setTheme = (theme: ThemePreference) => void app.updateSettings({ theme });

  return (
    <div className="page-stack settings-page">
      <PageHeader
        eyebrow="Tilpass din rytme"
        title="Innstillinger"
        description="Planen, utseendet og dataene dine."
      />

      <SettingsSection eyebrow="Profil" title="Om deg og planen">
        <div className="settings-form-grid">
          <label className="field-label">
            Navn
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="field-label">
            Språk
            <input value="Norsk bokmål" disabled />
          </label>
          <label className="field-label">
            Tidssone
            <select value={timeZone} onChange={(event) => setTimeZone(event.target.value)}>
              {timeZones.map((zone) => (
                <option value={zone} key={zone}>
                  {zone.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </label>
          <label className="field-label">
            Uken starter
            <select
              value={snapshot.settings.weekStartsOn}
              onChange={(event) =>
                void app.updateSettings({ weekStartsOn: Number(event.target.value) as 0 | 1 })
              }
            >
              <option value="1">Mandag</option>
              <option value="0">Søndag</option>
            </select>
          </label>
        </div>
        <div className="settings-save-row">
          <span role="status">{saved ? 'Endringene er lagret' : ''}</span>
          <Button onClick={() => void saveProfile()} disabled={!name.trim()}>
            Lagre profil
          </Button>
        </div>
      </SettingsSection>

      <SettingsSection eyebrow="Lesetider" title="Når du helst leser">
        <div className="settings-form-grid">
          <label className="field-label">
            Vanlig kveldsøkt
            <input
              type="time"
              value={eveningTime}
              onChange={(event) => setEveningTime(event.target.value)}
            />
          </label>
          <label className="field-label">
            Meditations om morgenen
            <input
              type="time"
              value={morningTime}
              onChange={(event) => setMorningTime(event.target.value)}
            />
          </label>
          <label className="field-label">
            Foretrukket varighet
            <span className="field-with-suffix">
              <input
                type="number"
                min="5"
                max="180"
                value={duration}
                onChange={(event) => setDuration(Number(event.target.value))}
              />
              <span>minutter</span>
            </span>
          </label>
        </div>
        <div className="switch-row">
          <label htmlFor="show-time-estimates">
            <strong>Vis tidsestimater</strong>
            <small>Vis omtrent tid på dagens oppgaver.</small>
          </label>
          <input
            id="show-time-estimates"
            type="checkbox"
            role="switch"
            checked={snapshot.settings.showTimeEstimates}
            onChange={(event) =>
              void app.updateSettings({ showTimeEstimates: event.target.checked })
            }
          />
        </div>
        <div className="settings-save-row">
          <span />
          <Button onClick={() => void saveProfile()}>Lagre lesetider</Button>
        </div>
      </SettingsSection>

      <SettingsSection eyebrow="Utseende" title="Lys og ro">
        <div className="theme-options" role="radiogroup" aria-label="Fargemodus">
          <button
            type="button"
            role="radio"
            aria-checked={snapshot.settings.theme === 'light'}
            onClick={() => setTheme('light')}
          >
            <Sun aria-hidden="true" />
            <span>
              <strong>Lys</strong>
              <small>Varmt papir</small>
            </span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={snapshot.settings.theme === 'dark'}
            onClick={() => setTheme('dark')}
          >
            <Moon aria-hidden="true" />
            <span>
              <strong>Mørk</strong>
              <small>Rolig om kvelden</small>
            </span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={snapshot.settings.theme === 'system'}
            onClick={() => setTheme('system')}
          >
            <span className="system-theme-icon" aria-hidden="true">
              ◐
            </span>
            <span>
              <strong>System</strong>
              <small>Følg enheten</small>
            </span>
          </button>
        </div>
      </SettingsSection>

      <SettingsSection eyebrow="Plan og bøker" title="Juster uten å miste historikk">
        <StartDateSetting key={snapshot.settings.planStartDate} />
        <div className="settings-link-list">
          <Link to="/plan">
            <span>
              <strong>Juster resten av planen</strong>
              <small>Flytt gjenværende økter med forhåndsvisning.</small>
            </span>
            <ChevronRight aria-hidden="true" />
          </Link>
          {orderedBooks(snapshot).map((book) => (
            <Link to={`/boker/${book.id}`} key={book.id}>
              <span>
                <strong>{book.shortTitle}</strong>
                <small>
                  Bokmerke {currentBookmark(snapshot, book.id)} av {book.totalUnits} · rediger total
                  og notater
                </small>
              </span>
              <ChevronRight aria-hidden="true" />
            </Link>
          ))}
        </div>
      </SettingsSection>

      <SettingsSection eyebrow="Data og personvern" title="Dine data, på din enhet">
        <div className="privacy-banner">
          <ShieldCheck aria-hidden="true" />
          <div>
            <strong>Ingen tracking eller skytjeneste</strong>
            <span>Lesedata og refleksjoner blir i denne nettleseren.</span>
          </div>
        </div>
        <div className="export-grid">
          <button type="button" onClick={() => void app.exportBackup()}>
            <FileJson aria-hidden="true" />
            <span>
              <strong>Last ned sikkerhetskopi</strong>
              <small>Komplett JSON</small>
            </span>
            <Download aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setImportOpen(true)}>
            <Upload aria-hidden="true" />
            <span>
              <strong>Importer sikkerhetskopi</strong>
              <small>Valider før erstatning</small>
            </span>
            <ChevronRight aria-hidden="true" />
          </button>
          <button type="button" onClick={() => void app.exportCsv()}>
            <FileSpreadsheet aria-hidden="true" />
            <span>
              <strong>Eksporter lesehistorikk</strong>
              <small>Norsk CSV</small>
            </span>
            <Download aria-hidden="true" />
          </button>
          <button type="button" onClick={() => void app.exportReflections()}>
            <span className="file-mark" aria-hidden="true">
              M↓
            </span>
            <span>
              <strong>Eksporter refleksjoner</strong>
              <small>Lesbar Markdown</small>
            </span>
            <Download aria-hidden="true" />
          </button>
          <button type="button" onClick={() => void app.exportCalendar()}>
            <CalendarPlus aria-hidden="true" />
            <span>
              <strong>Eksporter kalender</strong>
              <small>Valgfri ICS-fil, ingen varsler</small>
            </span>
            <Download aria-hidden="true" />
          </button>
        </div>
        <div className="pwa-install-note">
          <Database aria-hidden="true" />
          <div>
            <strong>Installer som app</strong>
            <p>
              På iPhone: Del → Legg til på Hjem-skjermen. På Mac: bruk nettleserens
              installeringsvalg.
            </p>
            <small>
              Offline fungerer etter én vellykket innlasting. En JSON-backup beskytter mot at
              nettleseren rydder nettsteddata.
            </small>
          </div>
        </div>
        <Divider />
        <div className="reset-actions">
          <button type="button" onClick={() => void app.resetOnboarding()}>
            <RotateCcw aria-hidden="true" />
            <span>
              <strong>Vis onboarding på nytt</strong>
              <small>Lesedataene beholdes.</small>
            </span>
          </button>
          <button type="button" className="danger-row" onClick={() => setDeleteOpen(true)}>
            <Trash2 aria-hidden="true" />
            <span>
              <strong>Slett alle lokale data</strong>
              <small>Dette kan ikke angres uten en backup.</small>
            </span>
          </button>
        </div>
      </SettingsSection>

      <p className="app-version">LESERFLYT · Lokal PWA · dataskjema 1</p>
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      <DeleteAllModal open={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </div>
  );
}

function SettingsSection({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="settings-section">
      <header>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </header>
      {children}
    </section>
  );
}

function StartDateSetting() {
  const app = useApp();
  const [date, setDate] = useState(app.snapshot.settings.planStartDate);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const preview = app.previewStartDateChange(date);
  const changed = date !== app.snapshot.settings.planStartDate;
  const hasDateChanges = !!preview && preview.taskChanges.length + preview.promptChanges.length > 0;
  const hasActiveSession = app.snapshot.sessions.some((session) => session.state !== 'completed');
  const apply = async () => {
    if (!preview) return;
    setSaving(true);
    setError('');
    try {
      await app.applyReflow(preview, date);
      setPreviewOpen(false);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Startdatoen kunne ikke lagres. Prøv igjen.',
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="start-date-setting">
      <label className="field-label">
        Planens startdato
        <input
          type="date"
          value={date}
          onChange={(event) => {
            setDate(event.target.value);
            setError('');
          }}
        />
      </label>
      {changed && (
        <p className="field-hint" role="status">
          Gjeldende startdato er {formatDate(app.snapshot.settings.planStartDate, 'd. MMMM yyyy')}.
        </p>
      )}
      {(changed || hasDateChanges) && (
        <Button
          variant="secondary"
          size="small"
          disabled={!preview}
          onClick={() => setPreviewOpen(true)}
        >
          Forhåndsvis endring
        </Button>
      )}
      {!changed && hasDateChanges && (
        <p className="muted">
          Du kan også tilpasse gjenværende oppgaver til den lagrede startdatoen. Forhåndsvisningen
          viser hvilke individuelle flyttinger som erstattes.
        </p>
      )}
      {changed && !preview && (
        <p role="status">
          {hasActiveSession
            ? 'Avslutt den aktive leseøkten før du flytter planen.'
            : 'Velg en gyldig dato. Planen må ha ufullførte oppgaver å flytte.'}
        </p>
      )}
      <Modal
        open={previewOpen}
        title="Endre planens startdato"
        onClose={() => {
          if (!saving) setPreviewOpen(false);
        }}
      >
        <div className="modal-form">
          <p>
            Den valgte datoen blir dag 1. Gjenværende oppgaver følger planens ukerytme. Økter og
            refleksjoner du har registrert, beholder datoene sine.
          </p>
          <div className="reflow-preview">
            <strong>{preview?.taskChanges.length ?? 0} oppgaver berøres</strong>
            <p>
              {formatDate(app.snapshot.settings.planStartDate, 'd. MMMM')} →{' '}
              {preview ? formatDate(date, 'd. MMMM') : 'Velg dato'}
            </p>
            <details className="start-date-changes">
              <summary>Se alle datoendringer</summary>
              <ul>
                {preview?.taskChanges.map((change) => (
                  <li key={change.taskId}>
                    <strong>
                      {
                        app.snapshot.books.find(
                          (book) =>
                            book.id ===
                            app.snapshot.tasks.find((task) => task.id === change.taskId)?.bookId,
                        )?.shortTitle
                      }
                    </strong>
                    <span>
                      {formatDate(change.fromDate, 'd. MMM yyyy')} →{' '}
                      {formatDate(change.toDate, 'd. MMM yyyy')}
                    </span>
                  </li>
                ))}
              </ul>
              <p>{preview?.promptChanges.length ?? 0} ubesvarte refleksjonsfelt følger planen.</p>
            </details>
            {!!preview?.collisionTaskIds?.length && (
              <p>
                Merk: {preview.collisionTaskIds.length} eksisterende oppgaver deler tidsluke med
                flyttede oppgaver.
              </p>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="button-row button-row--end">
            <Button variant="ghost" disabled={saving} onClick={() => setPreviewOpen(false)}>
              Avbryt
            </Button>
            <Button onClick={() => void apply()} loading={saving} disabled={!preview}>
              Lagre ny startdato
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const app = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [summary, setSummary] = useState<{
    books: number;
    sessions: number;
    tasks: number;
    schema: number;
    reflections: number;
    appVersion: string;
    exportedAt: string;
  } | null>(null);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) return;
    setFile(null);
    setSummary(null);
    setError('');
    setConfirm(false);
    setBusy(false);
  }, [open]);

  const choose = async (selected?: File) => {
    setError('');
    setConfirm(false);
    setFile(selected ?? null);
    if (!selected) {
      setSummary(null);
      return;
    }
    try {
      setSummary(await app.previewBackup(selected));
    } catch (cause) {
      setSummary(null);
      setError(
        cause instanceof Error
          ? cause.message
          : 'Filen kunne ikke valideres. Ingen data er endret.',
      );
    }
  };
  const runImport = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      await app.importBackup(file);
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Importen ble avvist uten at data ble endret.',
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} title="Importer sikkerhetskopi" onClose={onClose}>
      <div className="modal-form">
        <p>Filen fullvalideres før du får bekrefte at noe skal erstattes.</p>
        <label className="file-picker">
          <Upload aria-hidden="true" />
          <span>{file ? file.name : 'Velg en Leseflyt-backup'}</span>
          <input
            type="file"
            accept="application/json,.json"
            onChange={(event) => void choose(event.target.files?.[0])}
          />
        </label>
        {summary && (
          <div className="import-summary">
            <strong>schemaVersion {summary.schema}</strong>
            <dl>
              <div>
                <dt>Bøker</dt>
                <dd>{summary.books}</dd>
              </div>
              <div>
                <dt>Planoppgaver</dt>
                <dd>{summary.tasks}</dd>
              </div>
              <div>
                <dt>Økter</dt>
                <dd>{summary.sessions}</dd>
              </div>
              <div>
                <dt>Refleksjoner</dt>
                <dd>{summary.reflections}</dd>
              </div>
            </dl>
            <small>
              Appversjon {summary.appVersion} · eksportert{' '}
              {new Date(summary.exportedAt).toLocaleString('nb-NO')}
            </small>
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {summary && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={confirm}
              onChange={(event) => setConfirm(event.target.checked)}
            />{' '}
            Jeg forstår at nåværende data erstattes
          </label>
        )}
        <div className="button-row button-row--end">
          <Button variant="ghost" onClick={onClose}>
            Avbryt
          </Button>
          <Button onClick={() => void runImport()} loading={busy} disabled={!summary || !confirm}>
            Importer og erstatt
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function DeleteAllModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const app = useApp();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const { register, control, reset, handleSubmit } = useForm<{ phrase: string }>({
    defaultValues: { phrase: '' },
  });
  const phrase = useWatch({ control, name: 'phrase' }) ?? '';

  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  const remove = async () => {
    setBusy(true);
    try {
      await app.deleteAllData();
      void navigate('/onboarding', { replace: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} title="Slett alle lokale data" onClose={onClose}>
      <form className="modal-form" onSubmit={(event) => void handleSubmit(remove)(event)}>
        <p>Dette sletter bøker, plan, økter, bokmerker og refleksjoner fra denne nettleseren.</p>
        <label className="field-label">
          Skriv SLETT for å bekrefte
          <input autoComplete="off" {...register('phrase')} />
        </label>
        <div className="button-row button-row--end">
          <Button variant="ghost" onClick={onClose}>
            Avbryt
          </Button>
          <Button type="submit" variant="danger" loading={busy} disabled={phrase !== 'SLETT'}>
            Slett alt
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function getSupportedTimeZones(current: string): string[] {
  const getValues = (Intl as unknown as { supportedValuesOf?: (key: 'timeZone') => string[] })
    .supportedValuesOf;
  const values = getValues?.('timeZone') ?? [
    'Europe/Oslo',
    'Europe/Stockholm',
    'Europe/Copenhagen',
    'Europe/London',
    'America/New_York',
  ];
  return values.includes(current) ? values : [current, ...values];
}
