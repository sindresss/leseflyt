import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { BookCover } from './BookSpine';
import { Modal } from './Dialog';
import { TextField } from './Field';
import { ProgressBar } from './ProgressBar';
import { StatusLabel } from './StatusLabel';

describe('felles UI-komponenter', () => {
  it('gjør lastende handlingsknapper utilgjengelige for ny aktivering', () => {
    render(<Button loading>Lagrer</Button>);

    const button = screen.getByRole('button', { name: 'Lagrer' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });

  it('klamper fremdrift og beholder en lesbar verdi for hjelpemidler', () => {
    render(<ProgressBar value={140} label="Bokprogresjon" />);

    const progress = screen.getByRole('progressbar', { name: 'Bokprogresjon' });
    expect(progress).toHaveAttribute('aria-valuenow', '100');
    expect(progress).toHaveAttribute('aria-valuetext', '100 %');
  });

  it('viser et typografisk reserveomslag dersom bildefilen ikke kan lastes', () => {
    render(
      <BookCover
        bookId="transitions"
        title="Transitions"
        author="William Bridges og Susan Bridges"
      />,
    );

    const cover = screen.getByRole('img', {
      name: 'Omslaget til Transitions av William Bridges og Susan Bridges',
    });
    fireEvent.error(cover.querySelector('img')!);

    expect(screen.getByText('Transitions')).toBeVisible();
    expect(cover.querySelector('img')).not.toBeInTheDocument();
  });

  it('støtter både domenestatus og innholdsstyrt statusetikett', () => {
    render(<StatusLabel tone="success">Kort økt gjennomført</StatusLabel>);

    expect(screen.getByText('Kort økt gjennomført')).toBeVisible();
  });

  it('kobler feltetikett, hjelp og feil til kontrollen', () => {
    const { rerender } = render(<TextField label="Navn" hint="Brukes i hilsenen." />);
    const input = screen.getByRole('textbox', { name: 'Navn' });
    expect(input).toHaveAccessibleDescription('Brukes i hilsenen.');

    rerender(<TextField label="Navn" error="Skriv inn et navn." />);
    expect(input).toHaveAccessibleDescription('Skriv inn et navn.');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('lukker dialogen med Escape og eksponerer tittel og beskrivelse', async () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Flytt økten" description="Historikken beholdes." onClose={onClose}>
        <Button>Lagre</Button>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Flytt økten' });
    expect(dialog).toHaveAccessibleDescription('Historikken beholdes.');
    expect(screen.getAllByRole('button', { name: 'Lukk' })).toHaveLength(1);

    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });
});
