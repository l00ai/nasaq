import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { cx } from '../hooks/cx';
import { uiMessages } from '../messages';
import { IconButton } from '../primitives/button';
import { Icon } from '../primitives/icon';
import { useMessages } from '../provider/context';

export interface ToastOptions {
  tone?: 'neutral' | 'success' | 'danger';
  /** Milliseconds on screen. Errors stay until dismissed. */
  duration?: number;
}

type ShowToast = (message: ReactNode, options?: ToastOptions) => void;

interface ToastItem {
  id: number;
  message: ReactNode;
  tone: NonNullable<ToastOptions['tone']>;
}

const ToastContext = createContext<ShowToast>(() => {});

export function useToast(): ShowToast {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const t = useMessages(uiMessages);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const region = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback<ShowToast>(
    (message, { tone = 'neutral', duration = tone === 'danger' ? 0 : 4000 } = {}) => {
      const id = nextId.current++;
      setToasts((current) => [...current.slice(-3), { id, message, tone }]);
      if (duration <= 0) return;
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        dismiss(id);
      }, duration);
      timers.current.add(timer);
    },
    [dismiss],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  // Re-entering the top layer puts new messages above a dialog opened in the meantime.
  useEffect(() => {
    const element = region.current;
    if (!element?.showPopover) return;
    if (element.matches(':popover-open')) element.hidePopover();
    if (toasts.length > 0) element.showPopover();
  }, [toasts]);

  return (
    <ToastContext value={show}>
      {children}
      <div
        ref={region}
        popover="manual"
        className="nq-toasts"
        role="log"
        aria-live="polite"
        aria-label={t('ui.notifications')}
      >
        {toasts.map((toast) => (
          <div key={toast.id} className={cx('nq-toast', `nq-toast--${toast.tone}`)}>
            {toast.tone !== 'neutral' && (
              <Icon name={toast.tone === 'success' ? 'checkCircle' : 'alert'} />
            )}
            <div className="nq-toast__text">{toast.message}</div>
            <IconButton
              label={t('ui.close')}
              icon="close"
              size="sm"
              onClick={() => dismiss(toast.id)}
            />
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
