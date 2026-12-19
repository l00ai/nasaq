import { normalizeText } from '@nasaq/core';
import { useMemo, useState } from 'react';
import { uiMessages } from '../messages';
import { useFormat, useMessages } from '../provider/context';
import { TextField } from './text-field';
import { Checkbox } from './toggle';

export interface CheckListItem {
  key: string;
  label: string;
  count?: number;
}

export interface CheckListProps {
  items: readonly CheckListItem[];
  selected: ReadonlySet<string>;
  onSelectedChange(selected: Set<string>): void;
}

/** More are narrowed by typing rather than by scrolling thousands of nodes. */
const MAX_LISTED = 500;

/** A searchable list of check boxes, as in spreadsheet filters. */
export function CheckList({ items, selected, onSelectedChange }: CheckListProps) {
  const t = useMessages(uiMessages);
  const format = useFormat();
  const [search, setSearch] = useState('');
  const matches = useMemo(() => {
    const needle = normalizeText(search);
    return needle ? items.filter((item) => normalizeText(item.label).includes(needle)) : items;
  }, [items, search]);
  const shownSelected = matches.filter((item) => selected.has(item.key)).length;

  function toggle(changed: readonly CheckListItem[], on: boolean) {
    const next = new Set(selected);
    for (const { key } of changed) {
      if (on) next.add(key);
      else next.delete(key);
    }
    onSelectedChange(next);
  }

  return (
    <div className="nq-check-list">
      <TextField
        type="search"
        icon="search"
        aria-label={t('ui.search')}
        placeholder={t('ui.search')}
        value={search}
        onValueChange={setSearch}
      />
      <div className="nq-check-list__items">
        <Checkbox
          value={matches.length > 0 && shownSelected === matches.length}
          indeterminate={shownSelected > 0 && shownSelected < matches.length}
          onValueChange={(on) => toggle(matches, on)}
        >
          {t('ui.selectAll')}
        </Checkbox>
        {matches.slice(0, MAX_LISTED).map((item) => (
          <Checkbox
            key={item.key}
            value={selected.has(item.key)}
            onValueChange={(on) => toggle([item], on)}
          >
            <span className="nq-check-list__label">{item.label}</span>
            {item.count !== undefined && (
              <span className="nq-check-list__count">{format.number(item.count)}</span>
            )}
          </Checkbox>
        ))}
        {matches.length > MAX_LISTED && (
          <p className="nq-listbox__note">
            {t('ui.moreOptions', { count: matches.length - MAX_LISTED })}
          </p>
        )}
      </div>
    </div>
  );
}
