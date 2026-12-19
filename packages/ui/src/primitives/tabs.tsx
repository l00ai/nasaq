import { type KeyboardEvent, type ReactNode, useId, useState } from 'react';
import { cx } from '../hooks/cx';
import { useNasaq } from '../provider/context';

export interface TabItem {
  id: string;
  label: ReactNode;
  content: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  /** Names the tab list for screen readers. */
  label: string;
  items: TabItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?(id: string): void;
}

export function Tabs({ label, items, value, defaultValue, onValueChange }: TabsProps) {
  const baseId = useId();
  const { dir } = useNasaq();
  const [internal, setInternal] = useState(defaultValue ?? items[0]?.id ?? '');
  const selected = value ?? internal;

  function select(id: string) {
    setInternal(id);
    onValueChange?.(id);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const enabled = items.filter((item) => !item.disabled);
    const index = enabled.findIndex((item) => item.id === selected);
    const forward = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const backward = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    let next: TabItem | undefined;
    if (event.key === forward) next = enabled[(index + 1) % enabled.length];
    else if (event.key === backward) next = enabled.at(index - 1);
    else if (event.key === 'Home') next = enabled[0];
    else if (event.key === 'End') next = enabled.at(-1);
    if (!next) return;
    event.preventDefault();
    select(next.id);
    document.getElementById(`${baseId}-tab-${next.id}`)?.focus();
  }

  const current = items.find((item) => item.id === selected);
  return (
    <div className="nq-tabs">
      <div className="nq-tabs__list" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`${baseId}-tab-${item.id}`}
            aria-selected={item.id === selected}
            aria-controls={item.id === selected ? `${baseId}-panel` : undefined}
            tabIndex={item.id === selected ? 0 : -1}
            disabled={item.disabled}
            className={cx('nq-tabs__tab', item.id === selected && 'is-selected')}
            onClick={() => select(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {current && (
        <div
          className="nq-tabs__panel"
          role="tabpanel"
          id={`${baseId}-panel`}
          aria-labelledby={`${baseId}-tab-${current.id}`}
        >
          {current.content}
        </div>
      )}
    </div>
  );
}
