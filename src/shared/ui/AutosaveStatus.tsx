export function AutosaveStatus({
  status,
  empty = false,
  retry,
}: {
  status: 'saved' | 'saving' | 'error';
  empty?: boolean;
  retry: () => void;
}) {
  return (
    <>
      <small role="status">
        {status === 'error'
          ? 'Ikke lagret. Teksten står fortsatt i feltet.'
          : status === 'saving'
            ? 'Lagrer …'
            : empty
              ? 'Valgfritt'
              : 'Lagret på denne enheten'}
      </small>
      {status === 'error' && (
        <button type="button" className="text-link" onClick={retry}>
          Prøv å lagre på nytt
        </button>
      )}
    </>
  );
}
