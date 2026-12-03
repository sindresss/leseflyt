import { useMemo, useState } from 'react';
import { useAutosave } from '../../shared/lib/useAutosave';
import { AutosaveStatus } from '../../shared/ui/AutosaveStatus';
import { Download, LockKeyhole, Search } from 'lucide-react';
import { useApp } from '../../app/AppContext';
import type { ReflectionPrompt } from '../../domain/types';
import { Button, EmptyState, PageHeader } from '../../shared/ui';
import { formatDate, getBook } from '../view-helpers';

export function ReflectionsPage() {
  const app = useApp();
  const [query, setQuery] = useState('');
  const prompts = useMemo(() => {
    const writtenDates = new Map(
      app.snapshot.reflectionEntries
        .filter((entry) => entry.value.trim())
        .map((entry) => [entry.promptId, entry.writtenDate]),
    );
    return app.snapshot.reflectionPrompts
      .filter((prompt) => prompt.kind === 'reflection')
      .filter((prompt) => {
        if (!query.trim()) return true;
        const books = prompt.bookIds.map((id) => getBook(app.snapshot, id).shortTitle).join(' ');
        return `${prompt.text} ${prompt.label ?? ''} ${books}`
          .toLowerCase()
          .includes(query.toLowerCase());
      })
      .sort((a, b) =>
        (writtenDates.get(a.id) ?? a.scheduledDate).localeCompare(
          writtenDates.get(b.id) ?? b.scheduledDate,
        ),
      );
  }, [app.snapshot, query]);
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
  const stored = useMemo(
    () => ({ text: entry?.value ?? '', hidden: entry?.hiddenFromToday ?? false }),
    [entry?.value, entry?.hiddenFromToday],
  );
  const editor = useAutosave(stored, (next) =>
    app.saveReflection(prompt.id, next.text, next.hidden),
  );
  const value = editor.value.text;

  return (
    <article className={`reflection-card ${value.trim() ? 'reflection-card--written' : ''}`}>
      <header>
        <div>
          <time>
            {formatDate(
              entry?.value.trim() ? entry.writtenDate : prompt.scheduledDate,
              'd. MMMM yyyy',
            )}
          </time>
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
          maxLength={20000}
          onChange={(event) => editor.change({ ...editor.value, text: event.target.value })}
          onBlur={editor.flush}
        />
      </label>
      <footer>
        <AutosaveStatus status={editor.status} empty={!value.trim()} retry={editor.flush} />
        {value.trim() && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={editor.value.hidden}
              onChange={(event) =>
                editor.change({ ...editor.value, hidden: event.target.checked }, true)
              }
            />{' '}
            Skjul fra I dag
          </label>
        )}
      </footer>
    </article>
  );
}
