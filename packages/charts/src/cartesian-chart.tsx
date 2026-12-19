import { type FormatName, getValue } from '@nasaq/core';
import { useElementSize, useFormat, useMessages, useNasaq } from '@nasaq/ui';
import { type KeyboardEvent, useState } from 'react';
import { ChartFrame, type ColorSlot, seriesColor } from './frame';
import { chartMessages } from './messages';
import { barPath, linear, niceTicks } from './scale';

export interface ChartSeries<T> {
  field: (keyof T & string) | (string & {});
  label: string;
  type?: 'bar' | 'line' | 'area';
  /** Pin a color to the series, so hiding another one never repaints it. */
  color?: ColorSlot;
}

export interface CartesianChartProps<T> {
  data: readonly T[];
  /** Field shown along the horizontal axis. */
  category: (keyof T & string) | (string & {});
  categoryLabel?: (value: unknown, row: T) => string;
  series: readonly ChartSeries<T>[];
  label: string;
  height?: number;
  /** Stacks bars. Every value should then be zero or more. */
  stacked?: boolean;
  format?: FormatName;
}

const AXIS_HEIGHT = 24;
const TOP = 8;
const MAX_BAR = 24;
const GAP = 2;

/** Bars, lines and areas over one shared value axis. */
export function CartesianChart<T>(props: CartesianChartProps<T>) {
  const { data, category, series, label, height = 240, stacked = false, format = 'number' } = props;
  const t = useMessages(chartMessages);
  const formatter = useFormat();
  const { dir } = useNasaq();
  const [measure, size] = useElementSize<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const rtl = dir === 'rtl';

  const numberAt = (row: T, field: string) => {
    const value = Number(getValue(row, field));
    return Number.isFinite(value) ? value : 0;
  };
  const labels = data.map((row) => {
    const value = getValue(row, category);
    return props.categoryLabel ? props.categoryLabel(value, row) : String(value ?? '');
  });
  const bars = series.filter((item) => (item.type ?? 'bar') === 'bar');
  const lines = series.filter((item) => item.type === 'line' || item.type === 'area');
  const colorOf = (item: ChartSeries<T>) => seriesColor(item.color ?? series.indexOf(item) + 1);

  const values = data.flatMap((row) => [
    ...(stacked
      ? [bars.reduce((sum, item) => sum + numberAt(row, item.field), 0)]
      : bars.map((item) => numberAt(row, item.field))),
    ...lines.map((item) => numberAt(row, item.field)),
  ]);
  const ticks = niceTicks(Math.min(...values, 0), Math.max(...values, 0), height < 180 ? 3 : 5);
  const low = ticks[0] as number;
  const high = ticks.at(-1) as number;
  const compact = Math.max(Math.abs(low), Math.abs(high)) >= 10_000;
  const tickText = (value: number) =>
    format === 'percent'
      ? formatter.percent(value)
      : compact
        ? formatter.compact(value)
        : formatter.number(value);
  const axisWidth = Math.max(...ticks.map((tick) => tickText(tick).length)) * 7 + 10;

  const width = size.width;
  const bottom = height - AXIS_HEIGHT;
  const y = linear([low, high], [bottom, TOP]);
  const plot = rtl ? { from: 0, to: width - axisWidth } : { from: axisWidth, to: width };
  const band = data.length > 0 ? (plot.to - plot.from) / data.length : 0;
  const bandStart = (index: number) => plot.from + band * (rtl ? data.length - 1 - index : index);
  const center = (index: number) => bandStart(index) + band / 2;

  const perBand = stacked ? 1 : Math.max(1, bars.length);
  const barWidth = Math.max(1, Math.min(MAX_BAR, (band * 0.72 - GAP * (perBand - 1)) / perBand));
  const clusterWidth = barWidth * perBand + GAP * (perBand - 1);
  // Labels that would touch are thinned evenly rather than rotated.
  const widest = Math.max(1, ...labels.map((text) => text.length)) * 7 + 12;
  const labelStep = band > 0 ? Math.max(1, Math.ceil(widest / band)) : 1;

  function onKeyDown(event: KeyboardEvent) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (event.key === 'Escape') setActive(null);
    if (step === 0) return;
    event.preventDefault();
    const delta = rtl ? -step : step;
    setActive((current) =>
      current === null ? 0 : Math.max(0, Math.min(data.length - 1, current + delta)),
    );
  }

  const activeRow = active === null ? undefined : data[active];
  return (
    <ChartFrame
      label={label}
      height={height}
      isEmpty={data.length === 0}
      legend={series.map((item) => ({
        label: item.label,
        color: colorOf(item),
        mark: (item.type ?? 'bar') === 'line' ? 'line' : 'rect',
      }))}
      table={{
        head: [t('charts.category'), ...series.map((item) => item.label)],
        rows: data.map((row, index) => [
          labels[index] as string,
          ...series.map((item) => formatter.format(numberAt(row, item.field), format)),
        ]),
      }}
    >
      <div
        ref={measure}
        className="nq-chart__plot"
        style={{ height }}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: arrow keys read the values
        tabIndex={0}
        role="group"
        aria-label={label}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
        onPointerMove={(event) => {
          const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
          const slot = Math.floor((x - plot.from) / band);
          const index = rtl ? data.length - 1 - slot : slot;
          setActive(index >= 0 && index < data.length ? index : null);
        }}
      >
        {width > 0 && (
          <svg width={width} height={height} aria-hidden="true">
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={plot.from}
                  x2={plot.to}
                  y1={y(tick)}
                  y2={y(tick)}
                  className={tick === 0 ? 'nq-chart__baseline' : 'nq-chart__grid'}
                />
                <text
                  x={rtl ? width - axisWidth + 6 : axisWidth - 6}
                  y={y(tick)}
                  dy="0.35em"
                  textAnchor={rtl ? 'start' : 'end'}
                  // Tick numbers are positioned by hand, so direction must not flip the anchor.
                  direction="ltr"
                  className="nq-chart__tick"
                >
                  {tickText(tick)}
                </text>
              </g>
            ))}
            {active !== null && lines.length === 0 && (
              <rect
                x={bandStart(active)}
                y={TOP}
                width={band}
                height={bottom - TOP}
                className="nq-chart__band"
              />
            )}
            {data.map((row, index) => {
              let stackedTo = 0;
              const left = center(index) - clusterWidth / 2;
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: categories may repeat
                <g key={index}>
                  {bars.map((item, position) => {
                    const value = numberAt(row, item.field);
                    if (value === 0) return null;
                    if (stacked) {
                      const isFirst = stackedTo === 0;
                      const from = y(stackedTo) - (isFirst ? 0 : GAP);
                      stackedTo += value;
                      const to = y(stackedTo);
                      const isLast = bars
                        .slice(position + 1)
                        .every((next) => numberAt(row, next.field) === 0);
                      if (from <= to) return null;
                      return (
                        <path
                          key={item.field}
                          d={barPath(left, barWidth, from, to, isLast ? 4 : 0)}
                          fill={colorOf(item)}
                        />
                      );
                    }
                    // The first series starts at the reading edge.
                    const slot = rtl ? bars.length - 1 - position : position;
                    return (
                      <path
                        key={item.field}
                        d={barPath(left + slot * (barWidth + GAP), barWidth, y(0), y(value))}
                        fill={colorOf(item)}
                      />
                    );
                  })}
                  {index % labelStep === 0 && (
                    <text
                      x={center(index)}
                      y={height - 7}
                      textAnchor="middle"
                      className="nq-chart__tick"
                    >
                      {labels[index]}
                    </text>
                  )}
                </g>
              );
            })}
            {lines.map((item) => {
              const points = data.map(
                (row, index) => `${center(index)} ${y(numberAt(row, item.field))}`,
              );
              return (
                <g key={item.field}>
                  {item.type === 'area' && (
                    <path
                      d={`M${center(0)} ${y(0)}L${points.join('L')}L${center(data.length - 1)} ${y(0)}Z`}
                      fill={colorOf(item)}
                      opacity={0.1}
                    />
                  )}
                  <path
                    d={`M${points.join('L')}`}
                    className="nq-chart__line"
                    stroke={colorOf(item)}
                  />
                </g>
              );
            })}
            {activeRow !== undefined && active !== null && lines.length > 0 && (
              <>
                <line
                  x1={center(active)}
                  x2={center(active)}
                  y1={TOP}
                  y2={bottom}
                  className="nq-chart__baseline"
                />
                {lines.map((item) => (
                  <circle
                    key={item.field}
                    cx={center(active)}
                    cy={y(numberAt(activeRow, item.field))}
                    r={4.5}
                    fill={colorOf(item)}
                    className="nq-chart__dot"
                  />
                ))}
              </>
            )}
          </svg>
        )}
        {activeRow !== undefined && active !== null && (
          <div
            className="nq-chart__tooltip"
            role="status"
            style={
              // Kept on the side with more room, so it never covers what it describes.
              center(active) > width / 2
                ? { right: width - center(active) + 12 }
                : { left: center(active) + 12 }
            }
          >
            <div className="nq-chart__tooltip-title">{labels[active]}</div>
            {series.map((item) => (
              <div key={item.field} className="nq-chart__tooltip-row">
                <span
                  className="nq-chart__key nq-chart__key--line"
                  style={{ background: colorOf(item) }}
                />
                <strong>{formatter.format(numberAt(activeRow, item.field), format)}</strong>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ChartFrame>
  );
}
