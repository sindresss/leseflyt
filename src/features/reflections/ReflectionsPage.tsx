import { useEffect, useMemo, useState } from 'react';
import { Download, LockKeyhole, Search } from 'lucide-react';
import { useApp } from '../../app/AppContext';
import type { ReflectionPrompt } from '../../domain/types';
import { Button, EmptyState, PageHeader } from '../../shared/ui';
import { formatDate, getBook } from '../view-helpers';

export function ReflectionsPage() {
  const app = useApp();
  const [query, setQuery] = useState('');
  const prompts = useMemo(
    () =>
      app.snapshot.reflectionPrompts
        .filter((prompt) => prompt.kind === 'reflection')
        .filter((prompt) => {
          if (!query.trim()) return true;
          const books = prompt.bookIds.map((id) => getBook(app.snapshot, id).shortTitle).join(' ');
          return `${prompt.text} ${prompt.label ?? ''} ${books}`
            .toLowerCase()
            .includes(query.toLowerCase());
        })
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate)),
    [app.snapshot, query],
  );
  const written = app.snapshot.reflectionEntries.filter((entry) => entry.value.trim()).length;

  return (
    <div className="page-stack reflections-page">
      <PageHeader
        eyebrow={`${written} av ${app.snapshot.reflectionPrompts.filter((prompt) => prompt.kind === 'reflection').length} felt skrevet`}
        title="Refleksjoner"
        description="Ord du har valgt å ta vare på. Ingen analyse, ingen vurdering."
        action={
          <Button variant="secondary" size="small" onClick={() => void app.exportReflections()}>
            <Download aria-hidden="true" /> Eksporter
          </Button>
        }
      />
      <div className="privacy-banner">
        <LockKeyhole aria-hidden="true" />
        <div>
          <strong>Privat på denne enheten</strong>
          <span>Refleksjonene sendes ingen steder.</span>
        </div>
      </div>
      <label className="search-field">
        <Search aria-hidden="true" />
        <span className="sr-only">Søk i refleksjoner</span>
        <input
          type="search"
          placeholder="Søk i spørsmål eller bøker"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {prompts.length ? (
        <div className="reflection-timeline">
          {prompts.map((prompt) => (
            <ReflectionCard key={prompt.id} prompt={prompt} />
          ))}
        </div>
      ) : (
        <EmptyState title="Ingen refleksjoner funnet" description="Prøv et annet søkeord." />
      )}
    </div>
  );
}

function ReflectionCard({ prompt }: { prompt: ReflectionPrompt }) {
  const app = useApp();
  const entry = app.snapshot.reflectionEntries.find((item) => item.promptId === prompt.id);
  const [value, setValue] = useState(entry?.value ?? '');
  const [saved, setSaved] = useState(true);

  useEffect(() => setValue(entry?.value ?? ''), [entry?.value]);
  useEffect(() => {
    if (value === (entry?.value ?? '')) return;
    setSaved(false);
    const timer = window.setTimeout(() => {
      void app.saveReflection(prompt.id, value, entry?.hiddenFromToday).then(() => setSaved(true));
    }, 500);
    return () => window.clearTimeout(timer);
  }, [app, entry?.hiddenFromToday, entry?.value, prompt.id, value]);
  useEffect(() => {
    const flush = () => {
      if (value !== (entry?.value ?? ''))
        void app.saveReflection(prompt.id, value, entry?.hiddenFromToday);
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [app, entry?.hiddenFromToday, entry?.value, prompt.id, value]);

  return (
    <article className={`reflection-card ${value.trim() ? 'reflection-card--written' : ''}`}>
      <header>
        <div>
          <time>{formatDate(prompt.scheduledDate, 'd. MMMM yyyy')}</time>
          <span>
            Uke {prompt.week} ·{' '}
            {prompt.bookIds.map((id) => getBook(app.snapshot, id).shortTitle).join(' + ')}
          </span>
        </div>
        <span>{value.trim() ? 'Skrevet' : 'Ikke tatt ennå'}</span>
      </header>
      <label>
        <strong>{prompt.label ?? prompt.text}</strong>
        {prompt.label && <small>{prompt.text}</small>}
        <textarea
          rows={4}
          value={value}
          placeholder="Skriv det som er sant akkurat nå …"
          onChange={(event) => setValue(event.target.value)}
          onBlur={() => {
            if (value !== (entry?.value ?? ''))
              void app
                .saveReflection(prompt.id, value, entry?.hiddenFromToday)
                .then(() => setSaved(true));
          }}
        />
      </label>
      <footer>
        <small role="status">
          {saved ? (value ? 'Lagret på denne enheten' : 'Valgfritt') : 'Lagrer …'}
        </small>
        {value.trim() && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={entry?.hiddenFromToday ?? false}
              onChange={(event) => void app.saveReflection(prompt.id, value, event.target.checked)}
            />{' '}
            Skjul fra I dag
          </label>
        )}
      </footer>
    </article>
  );
}
