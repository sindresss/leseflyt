import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '../../shared/ui';

interface SettingsFormProps {
  children: ReactNode;
  label: string;
  success: string;
  onSave: (data: FormData) => Promise<void>;
}

export function SettingsForm({ children, label, success, onSave }: SettingsFormProps) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'saving') return;
    const data = new FormData(event.currentTarget);
    setState('saving');
    try {
      await onSave(data);
      setState('saved');
    } catch {
      setState('error');
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} onChange={() => setState('idle')}>
      <fieldset className="settings-fields" disabled={state === 'saving'} aria-label={label}>
        {children}
        <div className="settings-save-row">
          {state === 'error' && <p role="alert">Kunne ikke lagre endringene. Prøv igjen.</p>}
          <span role="status">{state === 'saved' ? success : ''}</span>
          <Button type="submit" loading={state === 'saving'}>
            {label}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
