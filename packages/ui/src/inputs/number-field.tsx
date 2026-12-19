import { toLatinDigits } from '@nasaq/core';
import { type KeyboardEvent, useState } from 'react';
import { cx } from '../hooks/cx';
import { useFormat } from '../provider/context';
import type { ControlProps } from './control';

/** Accepts `1,234.5`, `١٢٣٤٫٥` and `1 234`. Returns null when it is not a number. */
export function parseNumber(text: string): number | null {
  const cleaned = toLatinDigits(text)
    .replace(/[\s,\u00a0\u066c\u200e\u200f\u061c]/g, '')
    .replace('\u066b', '.')
    .replace('\u2212', '-');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  return Number(cleaned);
}

export interface NumberFieldProps extends ControlProps<number | null> {
  min?: number;
  max?: number;
  step?: number;
  /** Most decimal places to keep. */
  decimals?: number;
  /** Shown at the trailing edge, e.g. a unit. */
  suffix?: string;
  onKeyDown?(event: KeyboardEvent<HTMLInputElement>): void;
}

export function NumberField({
  value,
  onValueChange,
  onBlur,
  onKeyDown,
  invalid,
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
  step = 1,
  decimals = 2,
  suffix,
  ...rest
}: NumberFieldProps) {
  const format = useFormat();
  // While typing, the raw text is kept so that "1." is not rewritten under the caret.
  const [draft, setDraft] = useState<string | null>(null);
  const display = draft ?? format.number(value, { maximumFractionDigits: decimals });

  const normalize = (number: number) =>
    Number(Math.min(max, Math.max(min, number)).toFixed(decimals));

  function commit() {
    if (draft !== null) {
      const parsed = parseNumber(draft);
      // Unreadable text restores the last good value instead of silently becoming empty.
      if (draft.trim() === '') onValueChange(null);
      else if (parsed !== null) onValueChange(normalize(parsed));
      setDraft(null);
    }
    onBlur?.();
  }

  return (
    <div className={cx('nq-control', invalid && 'is-invalid', rest.disabled && 'is-disabled')}>
      <input
        className="nq-control__input nq-control__input--number"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        dir="ltr"
        value={display}
        aria-invalid={invalid || undefined}
        onChange={(event) => {
          const text = event.target.value;
          setDraft(text);
          const parsed = parseNumber(text);
          if (text.trim() === '') onValueChange(null);
          else if (parsed !== null && parsed >= min && parsed <= max) {
            onValueChange(normalize(parsed));
          }
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented || rest.readOnly) return;
          if (event.key === 'Enter') commit();
          const direction = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
          if (direction === 0) return;
          event.preventDefault();
          setDraft(null);
          onValueChange(normalize((value ?? 0) + direction * step));
        }}
        {...rest}
      />
      {suffix && <span className="nq-control__suffix">{suffix}</span>}
    </div>
  );
}
