import {
  cx,
  Icon,
  IconButton,
  type IconLike,
  Menu,
  type MenuEntry,
  renderIcon,
  useMessages,
  useNasaq,
} from '@nasaq/ui';
import { type KeyboardEvent, type ReactNode, useId, useState } from 'react';
import { layoutMessages } from './messages';

export interface RibbonButton {
  type?: 'button';
  id: string;
  label: string;
  icon: IconLike;
  /** `large` is a tall button; `small` ones stack three to a column. */
  size?: 'large' | 'small';
  onClick?(): void;
  disabled?: boolean;
  /** Makes it a toggle. */
  checked?: boolean;
  /** Turns the button into a drop-down. */
  items?: MenuEntry[];
}

export interface RibbonGallery {
  type: 'gallery';
  id: string;
  label: string;
  value: string;
  options: readonly { value: string; label: string; color: string }[];
  onValueChange(value: string): void;
}

/** Anything else: an editor, a date range, a search box. */
export interface RibbonCustom {
  type: 'custom';
  id: string;
  content: ReactNode;
}

export type RibbonItem = RibbonButton | RibbonGallery | RibbonCustom;

export interface RibbonGroup {
  id: string;
  title: string;
  items: RibbonItem[];
}

export interface RibbonPage {
  id: string;
  title: string;
  groups: RibbonGroup[];
  /** Contextual pages appear only while they apply, in the accent color. */
  contextual?: boolean;
}

export interface RibbonProps {
  pages: RibbonPage[];
  /** Entries behind the "File" button. */
  fileMenu?: MenuEntry[];
  defaultCollapsed?: boolean;
}

export function Ribbon({ pages, fileMenu, defaultCollapsed = false }: RibbonProps) {
  const t = useMessages(layoutMessages);
  const { dir } = useNasaq();
  const baseId = useId();
  const [selected, setSelected] = useState(pages[0]?.id);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const page = pages.find((item) => item.id === selected) ?? pages[0];

  function onKeyDown(event: KeyboardEvent) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0 || !page) return;
    event.preventDefault();
    const delta = dir === 'rtl' ? -step : step;
    const next = pages[(pages.indexOf(page) + delta + pages.length) % pages.length];
    if (!next) return;
    setSelected(next.id);
    document.getElementById(`${baseId}-${next.id}`)?.focus();
  }

  return (
    <div className={cx('nq-ribbon', collapsed && 'is-collapsed')}>
      <div className="nq-ribbon__bar">
        {fileMenu && (
          <Menu
            items={fileMenu}
            trigger={(props) => (
              <button type="button" className="nq-ribbon__file" {...props}>
                {t('layout.file')}
              </button>
            )}
          />
        )}
        <div
          className="nq-ribbon__tabs"
          role="tablist"
          aria-label={t('layout.ribbon')}
          onKeyDown={onKeyDown}
        >
          {pages.map((item) => (
            <button
              key={item.id}
              id={`${baseId}-${item.id}`}
              type="button"
              role="tab"
              aria-selected={item === page}
              aria-controls={item === page && !collapsed ? `${baseId}-page` : undefined}
              tabIndex={item === page ? 0 : -1}
              className={cx(
                'nq-ribbon__tab',
                item === page && 'is-selected',
                item.contextual && 'is-contextual',
              )}
              onClick={() => {
                setSelected(item.id);
                if (collapsed) setCollapsed(false);
              }}
              onDoubleClick={() => setCollapsed((current) => !current)}
            >
              {item.title}
            </button>
          ))}
        </div>
        <IconButton
          size="sm"
          icon={collapsed ? 'chevronDown' : 'chevronUp'}
          label={t(collapsed ? 'layout.expandRibbon' : 'layout.collapseRibbon')}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((current) => !current)}
        />
      </div>
      {page && !collapsed && (
        <div
          id={`${baseId}-page`}
          className="nq-ribbon__page"
          role="tabpanel"
          aria-labelledby={`${baseId}-${page.id}`}
        >
          {page.groups.map((group) => (
            <div key={group.id} className="nq-ribbon__group" role="group" aria-label={group.title}>
              <div className="nq-ribbon__items">
                {stack(group.items).map((column) => (
                  <div key={column[0]?.id} className="nq-ribbon__column">
                    {column.map((item) => (
                      <RibbonItemView key={item.id} item={item} />
                    ))}
                  </div>
                ))}
              </div>
              <div className="nq-ribbon__caption" aria-hidden="true">
                {group.title}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Puts consecutive small buttons in columns of three; everything else stands alone. */
function stack(items: RibbonItem[]): RibbonItem[][] {
  const columns: RibbonItem[][] = [];
  let open: RibbonItem[] | null = null;
  for (const item of items) {
    const isSmall = (item.type ?? 'button') === 'button' && (item as RibbonButton).size === 'small';
    if (isSmall && open && open.length < 3) open.push(item);
    else {
      const column = [item];
      columns.push(column);
      open = isSmall ? column : null;
    }
  }
  return columns;
}

function RibbonItemView({ item }: { item: RibbonItem }) {
  if (item.type === 'custom') return item.content;
  if (item.type === 'gallery') {
    return (
      <div className="nq-ribbon__gallery" role="radiogroup" aria-label={item.label}>
        {item.options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === item.value}
            aria-label={option.label}
            title={option.label}
            className="nq-ribbon__swatch"
            onClick={() => item.onValueChange(option.value)}
          >
            <span style={{ background: option.color }} />
          </button>
        ))}
      </div>
    );
  }
  const { label, icon, size = 'large', items, checked, disabled, onClick } = item;
  const className = cx('nq-ribbon__button', `nq-ribbon__button--${size}`);
  const content = (
    <>
      {renderIcon(icon, size === 'large' ? 28 : 16, 'auto')}
      <span className="nq-ribbon__label">
        {label}
        {items && <Icon name="chevronDown" size={10} />}
      </span>
    </>
  );
  if (items) {
    return (
      <Menu
        items={items}
        trigger={(props) => (
          <button type="button" className={className} disabled={disabled} {...props}>
            {content}
          </button>
        )}
      />
    );
  }
  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      aria-pressed={checked}
      onClick={onClick}
    >
      {content}
    </button>
  );
}
