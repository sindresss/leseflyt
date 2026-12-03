import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAutosave } from './useAutosave';

afterEach(cleanup);

function Editor({ stored, save }: { stored: string; save: (s: string) => Promise<void> }) {
  const draft = useAutosave(stored, save);
  return (
    <>
      <input
        aria-label="Notat"
        value={draft.value}
        onChange={(e) => draft.change(e.target.value)}
        onBlur={draft.flush}
      />
      <span role="status">{draft.status}</span>
      <button onClick={draft.flush}>Prøv igjen</button>
    </>
  );
}

describe('privat autolagring', () => {
  it('skriver straks ved bytte av bok uten blur og holder gamle og nye utkast atskilt', () => {
    const saveA = vi.fn<(s: string) => Promise<void>>().mockResolvedValue(undefined);
    const saveB = vi.fn<(s: string) => Promise<void>>().mockResolvedValue(undefined);
    const view = render(<Editor key="A" stored="" save={saveA} />);
    fireEvent.change(screen.getByLabelText('Notat'), { target: { value: 'Notat A' } });
    view.rerender(<Editor key="B" stored="" save={saveB} />);
    expect(saveA).toHaveBeenCalledExactlyOnceWith('Notat A');
    expect(saveB).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Notat')).toHaveValue('');
  });

  it('overskriver ikke ny tekst med en eldre kvittering og lagrer kun én gang ved blur og pagehide', async () => {
    let accept!: () => void;
    const save = vi
      .fn<(s: string) => Promise<void>>()
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            accept = resolve;
          }),
      )
      .mockResolvedValue(undefined);
    const view = render(<Editor stored="" save={save} />);
    const note = screen.getByLabelText('Notat');
    fireEvent.change(note, { target: { value: 'En' } });
    fireEvent.blur(note);
    fireEvent.change(note, { target: { value: 'En ny tanke' } });
    view.rerender(<Editor stored="En" save={save} />);
    await act(async () => {
      accept();
      await Promise.resolve();
    });
    expect(note).toHaveValue('En ny tanke');
    expect(screen.getByRole('status')).toHaveTextContent('saving');
    fireEvent(window, new Event('pagehide'));
    fireEvent.blur(note);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('saved'));
    expect(save.mock.calls).toEqual([['En'], ['En ny tanke']]);
  });

  it('beholder utkastet og kan prøve på nytt etter avvist lagring', async () => {
    const save = vi
      .fn<(s: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error('Lagring feilet'))
      .mockResolvedValue(undefined);
    render(<Editor stored="" save={save} />);
    const note = screen.getByLabelText('Notat');
    fireEvent.change(note, { target: { value: 'Behold dette' } });
    fireEvent.blur(note);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('error'));
    expect(note).toHaveValue('Behold dette');
    fireEvent.click(screen.getByRole('button', { name: 'Prøv igjen' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('saved'));
    expect(save.mock.calls).toEqual([['Behold dette'], ['Behold dette']]);
  });
});
