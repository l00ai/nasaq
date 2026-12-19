import { normalizeText } from '@nasaq/core';
import { cx, Icon, type IconLike, renderIcon, TextField, useMessages } from '@nasaq/ui';
import { type ReactNode, useId, useState } from 'react';
import { layoutMessages } from './messages';

export interface AccordionItem {
  id: string;
  label: string;
  icon?: IconLike;
  /** A count or a badge at the end. */
  extra?: ReactNode;
}

export interface AccordionGroup {
  id: string;
  label: string;
  icon?: IconLike;
  items: AccordionItem[];
  defaultCollapsed?: boolean;
}

export interface AccordionProps {
  /** Names the navigation for screen readers. */
  label: string;
  groups: AccordionGroup[];
  selected: string | null;
  onSelect(id: string): void;
  searchable?: boolean;
}

/** The navigation tree usually docked at the side of the window. */
export function Accordion({ label, groups, selected, onSelect, searchable }: AccordionProps) {
  const t = useMessages(layoutMessages);
  const baseId = useId();
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState(
    () => new Set(groups.filter((group) => group.defaultCollapsed).map((group) => group.id)),
  );
  const needle = normalizeText(search);

  return (
    <nav className="nq-accordion" aria-label={label}>
      {searchable && (
        <TextField
          type="search"
          icon="search"
          aria-label={t('layout.searchMenu')}
          placeholder={t('layout.searchMenu')}
          value={search}
          onValueChange={setSearch}
        />
      )}
      {groups.map((group) => {
        const items = group.items.filter((item) => normalizeText(item.label).includes(needle));
        if (items.length === 0) return null;
        // While searching, results must not hide inside a closed group.
        const open = Boolean(needle) || !collapsed.has(group.id);
        return (
          <div key={group.id}>
            <button
              type="button"
              className="nq-accordion__group"
              aria-expanded={open}
              aria-controls={`${baseId}-${group.id}`}
              onClick={() =>
                setCollapsed((current) => {
                  const next = new Set(current);
                  if (!next.delete(group.id)) next.add(group.id);
                  return next;
                })
              }
            >
              {renderIcon(group.icon, 16, 'auto')}
              <span>{group.label}</span>
              <Icon name={open ? 'chevronDown' : 'chevronEnd'} size={14} />
            </button>
            {open && (
              <ul id={`${baseId}-${group.id}`} className="nq-accordion__items">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={cx('nq-accordion__item', item.id === selected && 'is-selected')}
                      aria-current={item.id === selected ? 'page' : undefined}
                      title={item.label}
                      onClick={() => onSelect(item.id)}
                    >
                      {renderIcon(item.icon, 16, 'auto')}
                      <span className="nq-accordion__label">{item.label}</span>
                      {item.extra}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}
