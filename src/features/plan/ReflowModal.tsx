import { useState } from 'react';
import { useApp } from '../../app/AppContext';
import { Button, Modal } from '../../shared/ui';
import { getBook, formatDate } from '../view-helpers';

export function ReflowModal({ onClose }: { onClose: () => void }) {
  const app = useApp();
  const [newDate, setNewDate] = useState(app.today);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const preview = newDate >= app.today ? app.previewReflow(newDate) : null;
  const hasChanges = !!preview && preview.taskChanges.length + preview.promptChanges.length > 0;
  const hasActiveSession = app.snapshot.sessions.some((session) => session.state !== 'completed');

  const submit = async () => {
    if (!preview || !hasChanges || saving) return;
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
    <Modal
      open
      title="Juster resten av planen"
      onClose={() => {
        if (!saving) onClose();
      }}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Avbryt
          </Button>
          <Button onClick={() => void submit()} disabled={!hasChanges} loading={saving}>
            Lagre justeringen
          </Button>
        </>
      }
    >
      <div className="modal-form">
        <p>
          Gjenværende økter følger planens opprinnelige rekkefølge fra datoen du velger. Registrerte
          økter og refleksjoner beholder datoene sine.
        </p>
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
            {hasChanges ? (
              <>
                <strong>
                  {preview.taskChanges.length}{' '}
                  {preview.taskChanges.length === 1 ? 'oppgave' : 'oppgaver'} får ny dato
                </strong>
                <p>{preview.promptChanges.length} ubesvarte skrivefelt følger planen.</p>
                <details className="start-date-changes">
                  <summary>Se alle datoendringer</summary>
                  <ul aria-label="Datoendringer for leseoppgaver">
                    {preview.taskChanges.map((change) => {
                      const task = app.snapshot.tasks.find((item) => item.id === change.taskId);
                      return (
                        <li key={change.taskId}>
                          <strong>
                            {task ? getBook(app.snapshot, task.bookId).shortTitle : 'Leseoppgave'}
                          </strong>
                          <span>
                            {formatDate(change.fromDate, 'd. MMM yyyy')} →{' '}
                            {formatDate(change.toDate, 'd. MMM yyyy')}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  <ul aria-label="Datoendringer for skrivefelt">
                    {preview.promptChanges.map((change) => (
                      <li key={change.promptId}>
                        <strong>
                          {app.snapshot.reflectionPrompts.find(
                            (item) => item.id === change.promptId,
                          )?.text ?? 'Skrivefelt'}
                        </strong>
                        <span>
                          {formatDate(change.fromDate, 'd. MMM yyyy')} →{' '}
                          {formatDate(change.toDate, 'd. MMM yyyy')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              </>
            ) : (
              <p>Datoene er allerede som valgt.</p>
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
      </div>
    </Modal>
  );
}
