import { toDateKey, toLatinDigits } from '@nasaq/core';
import { useRef, useState } from 'react';
import { cx } from '../hooks/cx';
import { uiMessages } from '../messages';
import { Popover } from '../overlays/popover';
import { Icon } from '../primitives/icon';
import { useFormat, useMessages } from '../provider/context';
import { Calendar } from './calendar';
import type { ControlProps } from './control';

/** Reads `2026-01-31`, `31/1/2026` and `31-1-2026`, in any digit shape. Day comes first. */
export function parseDateText(text: string): string | null {
  const parts = toLatinDigits(text)
    .replace(/[\u200e\u200f\u061c\s]/g, '')
    .split(/[-/.]/);
  if (parts.length !== 3 || parts.some((part) => !/^\d+$/.test(part))) return null;
  const [a, b, c] = parts as [string, string, string];
  const [year, month, day] = a.length === 4 ? [a, b, c] : [c, b, a];
  if (year.length !== 4) return null;
  return toDateKey(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`);
}

export interface DateFieldProps extends ControlProps<string | null> {
  min?: string;
  max?: string;
  clearable?: boolean;
}

/** Values are `YYYY-MM-DD` strings: they survive JSON and never shift across time zones. */
export function DateField({
  value,
  onValueChange,
  onBlur,
  invalid,
  min,
  max,
  clearable = true,
  disabled,
  readOnly,
  ...rest
}: DateFieldProps) {
  const t = useMessages(uiMessages);
  const format = useFormat();
  const anchor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const selected = toDateKey(value);
  const locked = disabled || readOnly;

  function commit() {
    if (draft === null) return;
    const parsed = parseDateText(draft);
    if (draft.trim() === '') onValueChange(null);
    else if (parsed && !(min && parsed < min) && !(max && parsed > max)) onValueChange(parsed);
    setDraft(null);
  }

  return (
    <div
      ref={anchor}
      className={cx('nq-control', invalid && 'is-invalid', disabled && 'is-disabled')}
    >
      <input
        ref={input}
        className="nq-control__input"
        type="text"
        autoComplete="off"
        disabled={disabled}
        readOnly={readOnly}
        value={draft ?? format.date(selected)}
        aria-invalid={invalid || undefined}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          commit();
          onBlur?.();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
          if (event.key === 'ArrowDown' && event.altKey && !locked) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        {...rest}
        placeholder={rest.placeholder ?? 'DD/MM/YYYY'}
      />
      {clearable && selected && !locked && (
        <button
          type="button"
          className="nq-control__action"
          aria-label={t('ui.clear')}
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setDraft(null);
            onValueChange(null);
          }}
        >
          <Icon name="close" size={14} />
        </button>
      )}
      <button
        type="button"
        className="nq-control__action"
        aria-label={t('ui.openCalendar')}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={locked}
        onClick={() => setOpen((current) => !current)}
      >
        <Icon name="calendar" size={16} />
      </button>
      <Popover
        open={open}
        onClose={() => {
          setOpen(false);
          input.current?.focus();
        }}
        anchor={anchor}
        role="dialog"
        aria-label={t('ui.calendar')}
      >
        <Calendar
          value={selected}
          {...(min ? { min } : {})}
          {...(max ? { max } : {})}
          onValueChange={(day) => {
            setDraft(null);
            onValueChange(day);
            setOpen(false);
            input.current?.focus();
          }}
        />
      </Popover>
    </div>
  );
}
