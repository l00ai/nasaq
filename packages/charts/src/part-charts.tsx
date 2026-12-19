import type { FormatName } from '@nasaq/core';
import { cx, useFormat, useMessages } from '@nasaq/ui';
import { useState } from 'react';
import { ChartFrame, type ColorSlot, seriesColor } from './frame';
import { chartMessages } from './messages';
import { arcPath } from './scale';

export interface ChartPart {
  label: string;
  value: number;
  color?: ColorSlot;
}

export interface PartChartProps {
  data: readonly ChartPart[];
  label: string;
  format?: FormatName;
  height?: number;
}

const MAX_SLICES = 6;

/** Keeps the largest parts and folds the rest, because thin slices cannot be compared. */
export function foldParts(data: readonly ChartPart[], other: string, max = MAX_SLICES) {
  const sorted = data.filter((part) => part.value > 0).sort((a, b) => b.value - a.value);
  const parts: (ChartPart & { isOther?: boolean })[] = sorted.slice(
    0,
    sorted.length > max ? max - 1 : max,
  );
  const rest = sorted.slice(parts.length);
  if (rest.length > 0) {
    parts.push({
      label: other,
      value: rest.reduce((sum, part) => sum + part.value, 0),
      isOther: true,
    });
  }
  return parts;
}

/** Shares of a whole at a glance. For close values, `BarList` is easier to compare. */
export function DonutChart({ data, label, format = 'number', height = 180 }: PartChartProps) {
  const t = useMessages(chartMessages);
  const formatter = useFormat();
  const [active, setActive] = useState<number | null>(null);
  const parts = foldParts(data, t('charts.other'));
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const colors = parts.map((part, index) =>
    part.isOther ? 'var(--nq-series-other)' : seriesColor(part.color ?? index + 1),
  );
  const current = active === null ? undefined : parts[active];
  const center = height / 2;
  let angle = 0;
  return (
    <ChartFrame
      label={label}
      height={height}
      isEmpty={total === 0}
      table={{
        head: [t('charts.category'), t('charts.value'), t('charts.share')],
        rows: parts.map((part) => [
          part.label,
          formatter.format(part.value, format),
          formatter.percent(part.value / total),
        ]),
      }}
    >
      <div className="nq-donut">
        <div className="nq-donut__plot" style={{ width: height, height }}>
          <svg width={height} height={height} aria-hidden="true">
            {parts.map((part, index) => {
              const from = angle;
              angle += (part.value / total) * Math.PI * 2;
              return (
                <path
                  key={part.label}
                  d={arcPath(center, center - 2, center * 0.66, from, angle)}
                  fill={colors[index]}
                  className={cx('nq-donut__slice', active !== null && active !== index && 'is-dim')}
                  onPointerEnter={() => setActive(index)}
                  onPointerLeave={() => setActive(null)}
                />
              );
            })}
          </svg>
          <div className="nq-donut__center">
            <strong>
              {current ? formatter.percent(current.value / total) : formatter.compact(total)}
            </strong>
            <span>{current?.label ?? t('charts.total')}</span>
          </div>
        </div>
        <ul className="nq-donut__legend">
          {parts.map((part, index) => (
            <li
              key={part.label}
              className={cx(active !== null && active !== index && 'is-dim')}
              onPointerEnter={() => setActive(index)}
              onPointerLeave={() => setActive(null)}
            >
              <span
                className="nq-chart__key nq-chart__key--rect"
                style={{ background: colors[index] }}
              />
              <span className="nq-donut__name">{part.label}</span>
              <strong>{formatter.percent(part.value / total)}</strong>
            </li>
          ))}
        </ul>
      </div>
    </ChartFrame>
  );
}

/** Ranked horizontal bars: the clearest form for names with amounts. */
export function BarList({ data, label, format = 'number' }: Omit<PartChartProps, 'height'>) {
  const formatter = useFormat();
  const t = useMessages(chartMessages);
  const largest = Math.max(...data.map((part) => part.value), 0);
  if (data.length === 0) return <div className="nq-chart__empty">{t('charts.empty')}</div>;
  return (
    <ul className="nq-bar-list" aria-label={label}>
      {data.map((part) => (
        <li key={part.label}>
          <span className="nq-bar-list__label" title={part.label}>
            {part.label}
          </span>
          <span className="nq-bar-list__track" aria-hidden="true">
            <span
              style={{
                width: `${largest > 0 ? Math.max(0, part.value / largest) * 100 : 0}%`,
                background: seriesColor(part.color ?? 1),
              }}
            />
          </span>
          <span className="nq-bar-list__value">{formatter.format(part.value, format)}</span>
        </li>
      ))}
    </ul>
  );
}
