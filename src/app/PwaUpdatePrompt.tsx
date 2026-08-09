import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '../shared/ui';
import { useApp } from './AppContext';

export function PwaUpdatePrompt() {
  const { snapshot } = useApp();
  const activeSession = snapshot.sessions.some(
    (session) => session.state === 'active' || session.state === 'paused',
  );
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div className="update-toast" role="status" aria-label="Ny versjon tilgjengelig">
      <div>
        <strong>Ny versjon er klar</strong>
        <p>{activeSession ? 'Fullfør økten før du oppdaterer.' : 'Oppdater når det passer.'}</p>
      </div>
      <div className="update-toast__actions">
        <Button variant="ghost" size="small" onClick={() => setNeedRefresh(false)}>
          Senere
        </Button>
        <Button
          size="small"
          disabled={activeSession}
          onClick={() => void updateServiceWorker(true)}
        >
          Oppdater
        </Button>
      </div>
    </div>
  );
}
