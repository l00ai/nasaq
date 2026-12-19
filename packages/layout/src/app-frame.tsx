import { type IconLike, renderIcon, useMessages } from '@nasaq/ui';
import type { ReactNode } from 'react';
import { layoutMessages } from './messages';

export interface QuickAction {
  id: string;
  label: string;
  icon: IconLike;
  onClick(): void;
  disabled?: boolean;
}

export interface AppFrameProps {
  title: ReactNode;
  /** The application's mark, at the start of the title bar. */
  logo?: ReactNode;
  quickAccess?: QuickAction[];
  /** End of the title bar: the signed-in person, notifications. */
  titleBarEnd?: ReactNode;
  ribbon?: ReactNode;
  statusBar?: ReactNode;
  children: ReactNode;
}

/** A desktop window that fills the browser: title bar, ribbon, content, status bar. */
export function AppFrame({
  title,
  logo,
  quickAccess = [],
  titleBarEnd,
  ribbon,
  statusBar,
  children,
}: AppFrameProps) {
  const t = useMessages(layoutMessages);
  return (
    <div className="nq-frame">
      <header className="nq-frame__title-bar">
        <div className="nq-frame__start">
          {logo}
          {quickAccess.length > 0 && (
            <div className="nq-frame__quick" role="toolbar" aria-label={t('layout.quickAccess')}>
              {quickAccess.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  aria-label={action.label}
                  title={action.label}
                  disabled={action.disabled}
                  onClick={action.onClick}
                >
                  {renderIcon(action.icon, 16)}
                </button>
              ))}
            </div>
          )}
        </div>
        <h1 className="nq-frame__title">{title}</h1>
        <div className="nq-frame__end">{titleBarEnd}</div>
      </header>
      {ribbon}
      <main className="nq-frame__body">{children}</main>
      {statusBar && <footer className="nq-frame__status">{statusBar}</footer>}
    </div>
  );
}
