import { cx } from '@nasaq/ui';
import type { ComponentProps, CSSProperties } from 'react';
import type { LayoutColumn } from '../model/columns';

export interface CellProps<T> extends ComponentProps<'div'> {
  layout: LayoutColumn<T>;
}

/** Positioning and alignment shared by header, filter, data and footer cells. */
export function Cell<T>({ layout, className, style, children, ...rest }: CellProps<T>) {
  const { pin, kind, column } = layout;
  const position: CSSProperties = {};
  if (pin?.side === 'start') position.insetInlineStart = pin.offset;
  if (pin?.side === 'end') position.insetInlineEnd = pin.offset;
  return (
    <div
      className={cx(
        'nq-grid__cell',
        `nq-grid__cell--${kind === 'data' ? column?.align : kind}`,
        pin && 'is-pinned',
        pin?.edge && `is-pin-edge-${pin.side}`,
        className,
      )}
      style={{ ...position, ...style }}
      {...rest}
    >
      {children}
    </div>
  );
}
