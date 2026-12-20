import { type PointerDrag, usePointerDrag } from '@nasaq/ui';
import type { RefObject } from 'react';
import type { RowDrop } from '../model/row-order';

export interface DraggedRow<T> {
  row: T;
  id: string;
}

export interface RowDragOptions<T> {
  grid: RefObject<HTMLElement | null>;
  scroller: RefObject<HTMLElement | null>;
  body: RefObject<HTMLElement | null>;
  /** Pixels of rows that fit between the header and the footer. */
  room: number;
  /** `y` is measured from the top of the first row. */
  dropAt(dragged: DraggedRow<T>, y: number): RowDrop<T> | null;
  onDrop(dragged: DraggedRow<T>, drop: RowDrop<T>): void;
}

export function useRowDrag<T>(options: RowDragOptions<T>): PointerDrag<DraggedRow<T>, RowDrop<T>> {
  const { grid, scroller, body, room, dropAt, onDrop } = options;
  return usePointerDrag({
    scroller,
    resolve(element, dragged, { y }) {
      if (!scroller.current || !body.current || !grid.current?.contains(element)) return null;
      // Over the header or under the last row, the nearest row in view is meant.
      const { scrollTop } = scroller.current;
      const inBody = y - body.current.getBoundingClientRect().top;
      return dropAt(dragged, Math.max(scrollTop, Math.min(scrollTop + room - 1, inBody)));
    },
    onDrop,
  });
}
