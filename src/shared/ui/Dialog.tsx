import { X } from 'lucide-react';
import { useEffect, useId, useRef, type RefObject, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../lib/cn';
import { IconButton } from './IconButton';

interface DialogBaseProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  closeLabel?: string;
  className?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
}

export interface ModalProps extends DialogBaseProps {
  size?: 'small' | 'medium' | 'large';
}

export interface SheetProps extends DialogBaseProps {
  side?: 'bottom' | 'right';
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), details > summary, [tabindex]:not([tabindex="-1"])',
    ),
  ).filter(
    (element) => !element.hasAttribute('hidden') && element.getAttribute('aria-hidden') !== 'true',
  );
}

function DialogBase({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  closeLabel = 'Lukk',
  className,
  initialFocusRef,
  kind,
  modifier,
}: DialogBaseProps & { kind: 'modal' | 'sheet'; modifier: string }) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    restoreFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab' || !panelRef.current) return;

      const focusable = getFocusableElements(panelRef.current);
      const first = focusable[0];
      const last = focusable.at(-1);

      if (!first || !last) {
        event.preventDefault();
        panelRef.current.focus();
        return;
      }

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    const frame = window.requestAnimationFrame(() => {
      const preferred = initialFocusRef?.current;
      const firstFocusable = panelRef.current
        ? getFocusableElements(panelRef.current)[0]
        : undefined;
      (preferred ?? firstFocusable ?? panelRef.current)?.focus();
    });

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      restoreFocusRef.current?.focus();
    };
  }, [initialFocusRef, open]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className={cn('ui-dialog-layer', `ui-dialog-layer--${kind}`)}>
      <button
        className="ui-dialog-backdrop"
        type="button"
        onClick={onClose}
        tabIndex={-1}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        className={cn('ui-dialog-panel', `ui-dialog-panel--${modifier}`, className)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
      >
        <header className="ui-dialog-header">
          <div>
            <h2 id={titleId} className="ui-dialog-title">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="ui-dialog-description">
                {description}
              </p>
            ) : null}
          </div>
          <IconButton
            label={closeLabel}
            icon={<X aria-hidden="true" />}
            variant="quiet"
            onClick={onClose}
          />
        </header>
        <div className="ui-dialog-body">{children}</div>
        {footer ? <footer className="ui-dialog-footer">{footer}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}

export function Modal({ size = 'medium', ...props }: ModalProps) {
  return <DialogBase {...props} kind="modal" modifier={`modal-${size}`} />;
}

export function Sheet({ side = 'bottom', ...props }: SheetProps) {
  return <DialogBase {...props} kind="sheet" modifier={`sheet-${side}`} />;
}
