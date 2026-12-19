import { toDate, toDateKey } from '@nasaq/core';
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { cx } from '../hooks/cx';
import { uiMessages } from '../messages';
import { Button, IconButton } from '../primitives/button';
import { useFormat, useMessages, useNasaq } from '../provider/context';

export interface CalendarProps {
  /** `YYYY-MM-DD` or null. */
  value: string | null;
  onValueChange(value: string): void;
  min?: string;
  max?: string;
}

const key = (date: Date) => toDateKey(date) as string;

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Moves by months without overflowing: 31 January + 1 month is the last day of February. */
function addMonths(date: Date, months: number): Date {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + months + 1, 0).getDate();
  return new Date(date.getFullYear(), date.getMonth() + months, Math.min(date.getDate(), lastDay));
}

type WeekInfoLocale = Intl.Locale & {
  getWeekInfo?(): { firstDay: number };
  weekInfo?: { firstDay: number };
};

function firstWeekday(tag: string): number {
  const locale = new Intl.Locale(tag) as WeekInfoLocale;
  // 1 is Monday and 7 is Sunday; Date counts Sunday as 0.
  const day = locale.getWeekInfo?.().firstDay ?? locale.weekInfo?.firstDay ?? 7;
  return day % 7;
}

export function Calendar({ value, onValueChange, min, max }: CalendarProps) {
  const t = useMessages(uiMessages);
  const format = useFormat();
  const { dir } = useNasaq();
  const today = key(new Date());
  const [cursor, setCursor] = useState(() => toDate(value) ?? new Date());
  const grid = useRef<HTMLTableElement>(null);
  const cursorKey = key(cursor);

  // Focus follows the cursor, but only moves between days once a day has focus.
  useEffect(() => {
    if (!grid.current?.contains(document.activeElement)) return;
    grid.current.querySelector<HTMLElement>(`[data-day="${cursorKey}"]`)?.focus();
  }, [cursorKey]);

  const weeks = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const lead = (first.getDay() - firstWeekday(format.tag) + 7) % 7;
    const start = addDays(first, -lead);
    return Array.from({ length: 6 }, (_, week) =>
      Array.from({ length: 7 }, (_, day) => addDays(start, week * 7 + day)),
    );
  }, [cursor, format.tag]);

  const isDisabled = (day: string) => Boolean((min && day < min) || (max && day > max));

  function onKeyDown(event: KeyboardEvent) {
    const forward = dir === 'rtl' ? -1 : 1;
    const moves: Record<string, () => Date> = {
      ArrowRight: () => addDays(cursor, forward),
      ArrowLeft: () => addDays(cursor, -forward),
      ArrowDown: () => addDays(cursor, 7),
      ArrowUp: () => addDays(cursor, -7),
      PageDown: () => addMonths(cursor, event.shiftKey ? 12 : 1),
      PageUp: () => addMonths(cursor, event.shiftKey ? -12 : -1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setCursor(move());
  }

  return (
    <div className="nq-calendar">
      <div className="nq-calendar__header">
        <IconButton
          size="sm"
          icon="chevronsStart"
          label={t('ui.previousYear')}
          onClick={() => setCursor(addMonths(cursor, -12))}
        />
        <IconButton
          size="sm"
          icon="chevronStart"
          label={t('ui.previousMonth')}
          onClick={() => setCursor(addMonths(cursor, -1))}
        />
        <span className="nq-calendar__title" aria-live="polite">
          {format.date(cursor, { month: 'long', year: 'numeric' })}
        </span>
        <IconButton
          size="sm"
          icon="chevronEnd"
          label={t('ui.nextMonth')}
          onClick={() => setCursor(addMonths(cursor, 1))}
        />
        <IconButton
          size="sm"
          icon="chevronsEnd"
          label={t('ui.nextYear')}
          onClick={() => setCursor(addMonths(cursor, 12))}
        />
      </div>
      <table ref={grid} className="nq-calendar__grid" onKeyDown={onKeyDown}>
        <thead>
          <tr>
            {weeks[0]?.map((day) => (
              <th key={day.getDay()} scope="col" abbr={format.date(day, { weekday: 'long' })}>
                {format.date(day, { weekday: 'narrow' })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={key(week[0] as Date)}>
              {week.map((day) => {
                const dayKey = key(day);
                return (
                  <td key={dayKey}>
                    <button
                      type="button"
                      data-day={dayKey}
                      tabIndex={dayKey === cursorKey ? 0 : -1}
                      disabled={isDisabled(dayKey)}
                      aria-pressed={dayKey === value}
                      aria-current={dayKey === today ? 'date' : undefined}
                      aria-label={format.date(day, { dateStyle: 'full' })}
                      className={cx(
                        'nq-calendar__day',
                        day.getMonth() !== cursor.getMonth() && 'is-outside',
                        dayKey === value && 'is-selected',
                      )}
                      onClick={() => onValueChange(dayKey)}
                    >
                      {format.number(day.getDate())}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <Button
        variant="ghost"
        size="sm"
        disabled={isDisabled(today)}
        onClick={() => onValueChange(today)}
      >
        {t('ui.today')}
      </Button>
    </div>
  );
}
