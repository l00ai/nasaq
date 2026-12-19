import { createContext, type ReactNode, useCallback, useContext, useState } from 'react';
import { uiMessages } from '../messages';
import { Button } from '../primitives/button';
import { useMessages } from '../provider/context';
import { Dialog } from './dialog';

export interface ConfirmOptions {
  title: ReactNode;
  message?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Confirm>(async () => {
  throw new Error('useConfirm needs <NasaqProvider> above it.');
});

/** `if (await confirm({ title: 'Delete?' })) …` */
export function useConfirm(): Confirm {
  return useContext(ConfirmContext);
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const t = useMessages(uiMessages);
  const [request, setRequest] = useState<{
    options: ConfirmOptions;
    resolve(answer: boolean): void;
  } | null>(null);

  const confirm = useCallback<Confirm>(
    (options) =>
      new Promise((resolve) => {
        setRequest((pending) => {
          pending?.resolve(false);
          return { options, resolve };
        });
      }),
    [],
  );

  function answer(value: boolean) {
    request?.resolve(value);
    setRequest(null);
  }

  return (
    <ConfirmContext value={confirm}>
      {children}
      {request && (
        <Dialog
          open
          role="alertdialog"
          size="sm"
          title={request.options.title}
          onClose={() => answer(false)}
          footer={
            <>
              <Button onClick={() => answer(false)}>{t('ui.cancel')}</Button>
              <Button
                variant={request.options.danger ? 'danger' : 'primary'}
                onClick={() => answer(true)}
              >
                {request.options.confirmLabel ?? t('ui.confirm')}
              </Button>
            </>
          }
        >
          {request.options.message}
        </Dialog>
      )}
    </ConfirmContext>
  );
}
