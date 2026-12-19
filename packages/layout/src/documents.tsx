import {
  cx,
  Icon,
  type IconLike,
  renderIcon,
  useContextMenu,
  useMessages,
  useNasaq,
} from '@nasaq/ui';
import { Activity, type KeyboardEvent, type ReactNode, useId } from 'react';
import { layoutMessages } from './messages';

export interface DocumentItem {
  id: string;
  title: string;
  icon?: IconLike;
  content: ReactNode;
  closable?: boolean;
}

export interface DocumentTabsProps {
  documents: DocumentItem[];
  active: string | null;
  onActiveChange(id: string): void;
  onClose(ids: string[]): void;
  /** Shown when nothing is open. */
  children?: ReactNode;
}

/** A tabbed document area. Open documents keep their state while they are in the back. */
export function DocumentTabs(props: DocumentTabsProps) {
  const { documents, active, onActiveChange, onClose, children } = props;
  const t = useMessages(layoutMessages);
  const { dir } = useNasaq();
  const baseId = useId();
  const menu = useContextMenu();
  const closable = (items: DocumentItem[]) =>
    items.filter((item) => item.closable !== false).map((item) => item.id);

  function onKeyDown(event: KeyboardEvent, index: number) {
    const document = documents[index];
    if (event.key === 'Delete' && document && document.closable !== false) {
      onClose([document.id]);
      return;
    }
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const delta = dir === 'rtl' ? -step : step;
    const next = documents[(index + delta + documents.length) % documents.length];
    if (!next) return;
    onActiveChange(next.id);
    globalThis.document.getElementById(`${baseId}-tab-${next.id}`)?.focus();
  }

  if (documents.length === 0) return <div className="nq-documents">{children}</div>;
  return (
    <div className="nq-documents">
      <div className="nq-documents__tabs" role="tablist" aria-label={t('layout.documents')}>
        {documents.map((document, index) => (
          <div
            key={document.id}
            role="presentation"
            className={cx('nq-documents__tab', document.id === active && 'is-active')}
            onContextMenu={(event) =>
              menu.open(event, [
                {
                  label: t('layout.close'),
                  disabled: document.closable === false,
                  onSelect: () => onClose([document.id]),
                },
                {
                  label: t('layout.closeOthers'),
                  onSelect: () => onClose(closable(documents.filter((item) => item !== document))),
                },
                { label: t('layout.closeAll'), onSelect: () => onClose(closable(documents)) },
              ])
            }
            onAuxClick={(event) => {
              if (event.button === 1 && document.closable !== false) onClose([document.id]);
            }}
          >
            <button
              id={`${baseId}-tab-${document.id}`}
              type="button"
              role="tab"
              aria-selected={document.id === active}
              aria-controls={`${baseId}-panel-${document.id}`}
              tabIndex={document.id === active ? 0 : -1}
              onClick={() => onActiveChange(document.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              {renderIcon(document.icon, 14, 'auto')}
              {document.title}
            </button>
            {document.closable !== false && (
              <button
                type="button"
                className="nq-documents__close"
                aria-label={t('layout.closeNamed', { title: document.title })}
                tabIndex={-1}
                onClick={() => onClose([document.id])}
              >
                <Icon name="close" size={12} />
              </button>
            )}
          </div>
        ))}
      </div>
      {documents.map((document) => (
        <Activity key={document.id} mode={document.id === active ? 'visible' : 'hidden'}>
          <div
            id={`${baseId}-panel-${document.id}`}
            className="nq-documents__panel"
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-${document.id}`}
          >
            {document.content}
          </div>
        </Activity>
      ))}
      {menu.element}
    </div>
  );
}
