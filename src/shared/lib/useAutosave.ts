import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

type SaveState = 'saved' | 'saving' | 'error';

/** One keyed editor owns one record. Keep a newer keystroke over an older database acknowledgement. */
export function useAutosave<T>(stored: T, save: (value: T) => Promise<void>) {
  const [value, setValue] = useState(stored);
  const [status, setStatus] = useState<SaveState>('saved');
  const saveRef = useRef(save);
  const draft = useRef({ value: stored, revision: 0, sent: 0, dirty: false });
  const timer = useRef<number | undefined>(undefined);
  const mounted = useRef(false);

  useLayoutEffect(() => {
    saveRef.current = save;
  }, [save]);
  useEffect(() => {
    if (!draft.current.dirty) {
      draft.current.value = stored;
      setValue(stored);
    }
  }, [stored]);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const buffer = draft.current;
    const { revision, value: next } = buffer;
    if (!buffer.dirty || revision === buffer.sent) return;
    buffer.sent = revision;
    if (mounted.current) setStatus('saving');
    void saveRef
      .current(next)
      .then(() => {
        if (revision !== buffer.revision) return;
        buffer.dirty = false;
        if (mounted.current) setStatus('saved');
      })
      .catch(() => {
        if (revision !== buffer.revision) return;
        buffer.sent = -1;
        if (mounted.current) setStatus('error');
      });
  }, []);
  useEffect(() => {
    mounted.current = true;
    const visibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      mounted.current = false;
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', visibility);
      flush();
    };
  }, [flush]);

  const change = (next: T, flushNow = false) => {
    const buffer = draft.current;
    buffer.value = next;
    buffer.revision += 1;
    buffer.dirty = true;
    setValue(next);
    setStatus('saving');
    window.clearTimeout(timer.current);
    if (flushNow) flush();
    else timer.current = window.setTimeout(flush, 500);
  };
  return { value, status, change, flush };
}
