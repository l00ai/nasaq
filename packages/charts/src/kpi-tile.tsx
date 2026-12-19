import type { FormatName } from '@nasaq/core';
import { cx, Icon, useFormat, useMessages } from '@nasaq/ui';
import type { ReactNode } from 'react';
import { chartMessages } from './messages';
import { linear } from './scale';

export interface KpiTileProps {
  label: string;
  value: number;
  format?: FormatName;
  /** Change as a fraction: 0.12 is +12%. */
  delta?: number;
  /** What the change is measured against, e.g. "since last month". */
  deltaLabel?: ReactNode;
  /** Set to false where a rise is bad news, such as costs. */
  upIsGood?: boolean;
  /** Recent values, oldest first. */
  trend?: readonly number[];
}

export function KpiTile({
  label,
  value,
  format = 'number',
  delta,
  deltaLabel,
  upIsGood = true,
  trend,
}: KpiTileProps) {
  const t = useMessages(chartMessages);
  const formatter = useFormat();
  const isCompact = Math.abs(value) >= 1_000_000;
  const text =
    isCompact && format === 'currency'
      ? formatter.currency(value, { notation: 'compact', maximumFractionDigits: 1 })
      : isCompact
        ? formatter.compact(value)
        : format === 'currency'
          ? formatter.currency(value, { maximumFractionDigits: 0 })
          : formatter.format(value, format);
  const isUp = (delta ?? 0) >= 0;
  const change = formatter.percent(Math.abs(delta ?? 0));
  return (
    <div className="nq-kpi">
      <div className="nq-kpi__label">{label}</div>
      <div className="nq-kpi__row">
        <div className="nq-kpi__value" title={formatter.format(value, format)}>
          {text}
        </div>
        {trend && trend.length > 1 && <Sparkline values={trend} />}
      </div>
      {delta !== undefined && (
        <div className="nq-kpi__delta">
          <span className={cx(delta !== 0 && (isUp === upIsGood ? 'is-good' : 'is-bad'))}>
            <Icon name={isUp ? 'arrowUp' : 'arrowDown'} size={13} />
            <span aria-hidden="true">{change}</span>
            <span className="nq-chart__hidden">
              {t(isUp ? 'charts.up' : 'charts.down', { value: change })}
            </span>
          </span>
          {deltaLabel}
        </div>
      )}
    </div>
  );
}

export interface SparklineProps {
  values: readonly number[];
  width?: number;
  height?: number;
}

/** Shape only; the number it supports is always written beside it. */
export function Sparkline({ values, width = 84, height = 28 }: SparklineProps) {
  const x = linear([0, values.length - 1], [3, width - 5]);
  const y = linear([Math.min(...values), Math.max(...values)], [height - 4, 4]);
  const points = values.map((value, index) => `${x(index)} ${y(value)}`);
  const last = values.length - 1;
  return (
    <svg className="nq-sparkline" width={width} height={height} aria-hidden="true">
      <path d={`M${points.join('L')}`} />
      <circle cx={x(last)} cy={y(values[last] as number)} r={3} />
    </svg>
  );
}
