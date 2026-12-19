import { type ReactNode, useEffect, useId, useRef } from 'react';
import { cx } from '../hooks/cx';
import { uiMessages } from '../messages';
import { IconButton } from '../primitives/button';
import { useMessages } from '../provider/context';

export interface DialogProps {
  open: boolean;
  /** Called for Escape, the close button and a backdrop click. */
  onClose(): void;
  title: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Keep the dialog open on a backdrop click, e.g. when typed input would be lost. */
  persistent?: boolean;
  role?: 'dialog' | 'alertdialog';
}

/** The native modal: focus trap, inert page and top layer come from the browser. */
export function Dialog({ open, ...props }: DialogProps) {
  return open ? <OpenDialog {...props} /> : null;
}

function OpenDialog({
  onClose,
  title,
  children,
  footer,
  size = 'md',
  persistent = false,
  role = 'dialog',
}: Omit<DialogProps, 'open'>) {
  const t = useMessages(uiMessages);
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement as HTMLElement | null;
    if (element && !element.open) element.showModal();
    return () => {
      element?.close();
      opener?.focus?.();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      role={role}
      aria-labelledby={titleId}
      className={cx('nq-dialog', `nq-dialog--${size}`)}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        // The content fills the dialog, so only the backdrop targets the element itself.
        if (!persistent && event.target === event.currentTarget) onClose();
      }}
    >
      <div className="nq-dialog__panel">
        <header className="nq-dialog__header">
          <h2 id={titleId} className="nq-dialog__title">
            {title}
          </h2>
          <IconButton label={t('ui.close')} icon="close" size="sm" onClick={onClose} />
        </header>
        <div className="nq-dialog__body">{children}</div>
        {footer && <footer className="nq-dialog__footer">{footer}</footer>}
      </div>
    </dialog>
  );
}
