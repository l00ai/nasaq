import { normalizeText } from '@nasaq/core';
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { cx } from '../hooks/cx';
import { uiMessages } from '../messages';
import { Popover } from '../overlays/popover';
import { Icon } from '../primitives/icon';
import { useFormat, useMessages } from '../provider/context';
import type { ControlProps } from './control';

export type OptionValue = string | number | boolean;

export interface SelectOption<V extends OptionValue = string> {
  value: V;
  label: string;
  disabled?: boolean;
}

/** Options that live on a server, for lists too long to load whole. */
export interface OptionSource<V extends OptionValue = string> {
  /** The best matches for what was typed; an empty text asks for the first ones. */
  search(text: string): Promise<readonly SelectOption<V>[]>;
  /** Labels for values that are already chosen. Unknown ones are left out. */
  find(values: readonly V[]): Promise<readonly SelectOption<V>[]>;
}

export type SelectOptions<V extends OptionValue = string> =
  readonly SelectOption<V>[] | OptionSource<V>;

export function isOptionSource<V extends OptionValue>(
  options: SelectOptions<V>,
): options is OptionSource<V> {
  return 'search' in options;
}

/** Longer lists are narrowed by typing rather than by scrolling thousands of nodes. */
const MAX_VISIBLE = 200;

interface ComboboxProps<V extends OptionValue> extends Omit<ControlProps<unknown>, 'value'> {
  options: readonly SelectOption<V>[];
  selected: readonly V[];
  /** Text in the closed control. */
  display: string;
  multiple: boolean;
  clearable: boolean;
  /** Given when the options already are the matches for this text. */
  onSearch?: (text: string) => void;
  isLoading?: boolean;
  onPick(value: V): void;
  onClear(): void;
}

function Combobox<V extends OptionValue>({
  options,
  selected,
  display,
  multiple,
  clearable,
  onSearch,
  isLoading = false,
  onPick,
  onClear,
  onBlur,
  onValueChange: _unused,
  disabled,
  readOnly,
  invalid,
  required,
  placeholder,
  ...rest
}: ComboboxProps<V>) {
  const t = useMessages(uiMessages);
  const listId = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const matches = useMemo(() => {
    const needle = onSearch ? '' : normalizeText(search);
    return needle
      ? options.filter((option) => normalizeText(option.label).includes(needle))
      : options;
  }, [options, search, onSearch]);
  const visible = matches.slice(0, MAX_VISIBLE);
  const active = visible[activeIndex];

  useEffect(() => {
    if (!open) return;
    list.current
      ?.querySelector(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [open, activeIndex]);

  function show() {
    if (open || disabled || readOnly) return;
    const current = options.findIndex((option) => selected.includes(option.value));
    setActiveIndex(current >= 0 && current < MAX_VISIBLE ? current : 0);
    setOpen(true);
    onSearch?.('');
  }

  function hide() {
    setOpen(false);
    setSearch(null);
  }

  function pick(option: SelectOption<V> | undefined) {
    if (!option || option.disabled) return;
    onPick(option.value);
    if (multiple) setSearch(null);
    else hide();
  }

  function move(delta: number) {
    if (visible.length === 0) return;
    let next = activeIndex;
    for (let i = 0; i < visible.length; i++) {
      next = (next + delta + visible.length) % visible.length;
      if (!visible[next]?.disabled) break;
    }
    setActiveIndex(next);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (open) move(event.key === 'ArrowDown' ? 1 : -1);
      else show();
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      event.stopPropagation();
      pick(active);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      hide();
    } else if (event.key === 'Tab') {
      hide();
    } else if (event.key === 'Backspace' && clearable && !search && selected.length > 0) {
      event.preventDefault();
      onClear();
    }
  }

  const canClear = clearable && selected.length > 0 && !disabled && !readOnly;
  return (
    <div
      ref={anchor}
      className={cx(
        'nq-control nq-select',
        invalid && 'is-invalid',
        disabled && 'is-disabled',
        open && 'is-open',
      )}
    >
      <input
        ref={input}
        className="nq-control__input"
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={open && active ? `${listId}-${activeIndex}` : undefined}
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        disabled={disabled}
        readOnly={readOnly}
        value={search ?? display}
        placeholder={display || (placeholder ?? t('ui.select'))}
        onClick={show}
        onChange={(event) => {
          setSearch(event.target.value);
          onSearch?.(event.target.value);
          setActiveIndex(0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          hide();
          onBlur?.();
        }}
        {...rest}
      />
      {canClear && (
        <button
          type="button"
          className="nq-control__action"
          aria-label={t('ui.clear')}
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onClear();
            input.current?.focus();
          }}
        >
          <Icon name="close" size={14} />
        </button>
      )}
      <span className="nq-control__icon nq-select__arrow">
        <Icon name="chevronDown" size={16} />
      </span>
      <Popover
        open={open}
        onClose={hide}
        anchor={anchor}
        matchWidth
        // Focus stays in the input: options are announced through aria-activedescendant.
        onMouseDown={(event) => event.preventDefault()}
      >
        <div
          ref={list}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-multiselectable={multiple || undefined}
          className="nq-listbox"
        >
          {visible.map((option, index) => {
            const isSelected = selected.includes(option.value);
            return (
              // biome-ignore lint/a11y/useKeyWithClickEvents: the combobox input owns the keyboard
              <div
                key={String(option.value)}
                id={`${listId}-${index}`}
                data-index={index}
                role="option"
                aria-selected={isSelected}
                aria-disabled={option.disabled || undefined}
                className={cx('nq-listbox__option', index === activeIndex && 'is-active')}
                onPointerMove={() => setActiveIndex(index)}
                onClick={() => pick(option)}
              >
                <span className="nq-listbox__check">
                  {isSelected && <Icon name="check" size={16} />}
                </span>
                {option.label}
              </div>
            );
          })}
          {visible.length === 0 && (
            <p className="nq-listbox__note">{t(isLoading ? 'ui.loading' : 'ui.noOptions')}</p>
          )}
          {matches.length > MAX_VISIBLE && (
            <p className="nq-listbox__note">
              {t('ui.moreOptions', { count: matches.length - MAX_VISIBLE })}
            </p>
          )}
        </div>
      </Popover>
    </div>
  );
}

const SEARCH_DELAY = 250;

/** Turns either kind of options into what the list shows, plus labels for chosen values. */
function useOptions<V extends OptionValue>(
  options: SelectOptions<V>,
  values: readonly V[],
): {
  listed: readonly SelectOption<V>[];
  chosen: readonly SelectOption<V>[];
  onSearch?: (text: string) => void;
  isLoading: boolean;
} {
  const source = isOptionSource(options) ? options : null;
  const [listed, setListed] = useState<readonly SelectOption<V>[]>([]);
  const [isLoading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const request = useRef(0);
  const chosen = useOptionLabels(source, values);
  useEffect(() => () => clearTimeout(timer.current), []);

  const onSearch = useCallback(
    (text: string) => {
      if (!source) return;
      clearTimeout(timer.current);
      const id = ++request.current;
      setLoading(true);
      timer.current = setTimeout(
        () => {
          source.search(text).then(
            (found) => {
              // An older answer must not replace the one for what is typed now.
              if (id !== request.current) return;
              setListed(found);
              setLoading(false);
            },
            () => {
              if (id !== request.current) return;
              setListed([]);
              setLoading(false);
            },
          );
        },
        text ? SEARCH_DELAY : 0,
      );
    },
    [source],
  );

  if (!source) {
    const all = options as readonly SelectOption<V>[];
    return { listed: all, chosen: all, isLoading: false };
  }
  return { listed, chosen: [...chosen, ...listed], onSearch, isLoading };
}

/** Looks up labels for values chosen earlier, e.g. restored from a saved filter. */
export function useOptionLabels<V extends OptionValue>(
  source: OptionSource<V> | null,
  values: readonly V[],
): readonly SelectOption<V>[] {
  const [known, setKnown] = useState<readonly SelectOption<V>[]>([]);
  const valuesKey = JSON.stringify(values);
  // biome-ignore lint/correctness/useExhaustiveDependencies: values are compared by content
  useEffect(() => {
    if (!source || values.length === 0) return;
    let ignore = false;
    source.find(values).then(
      (found) => {
        if (!ignore) setKnown(found);
      },
      // Without a label the value itself is shown, which is better than nothing.
      () => {},
    );
    return () => {
      ignore = true;
    };
  }, [source, valuesKey]);
  return known;
}

export interface SelectProps<V extends OptionValue> extends ControlProps<V | null> {
  options: SelectOptions<V>;
  clearable?: boolean;
}

/** A searchable single choice. */
export function Select<V extends OptionValue>({
  value,
  onValueChange,
  options,
  clearable = false,
  ...rest
}: SelectProps<V>) {
  const selected = value === null || value === undefined ? [] : [value];
  const { listed, chosen, onSearch, isLoading } = useOptions(options, selected);
  return (
    <Combobox<V>
      {...rest}
      onValueChange={() => {}}
      options={listed}
      {...(onSearch ? { onSearch } : {})}
      isLoading={isLoading}
      selected={selected}
      display={chosen.find((option) => option.value === value)?.label ?? ''}
      multiple={false}
      clearable={clearable}
      onPick={onValueChange}
      onClear={() => onValueChange(null)}
    />
  );
}

export interface MultiSelectProps<V extends OptionValue> extends ControlProps<V[]> {
  options: SelectOptions<V>;
}

/** Several choices; the list stays open while picking. */
export function MultiSelect<V extends OptionValue>({
  value,
  onValueChange,
  options,
  ...rest
}: MultiSelectProps<V>) {
  const t = useMessages(uiMessages);
  const format = useFormat();
  const { listed, chosen, onSearch, isLoading } = useOptions(options, value);
  const labels = value.map(
    (item) => chosen.find((option) => option.value === item)?.label ?? String(item),
  );
  return (
    <Combobox<V>
      {...rest}
      onValueChange={() => {}}
      options={listed}
      {...(onSearch ? { onSearch } : {})}
      isLoading={isLoading}
      selected={value}
      display={
        labels.length > 2 ? t('ui.selectedCount', { count: labels.length }) : format.list(labels)
      }
      multiple
      clearable
      onPick={(picked) =>
        onValueChange(
          value.includes(picked) ? value.filter((item) => item !== picked) : [...value, picked],
        )
      }
      onClear={() => onValueChange([])}
    />
  );
}
