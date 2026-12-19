import { type PointerDrag, usePointerDrag } from '@nasaq/ui';
import type { RefObject } from 'react';

export type DropTarget = { kind: 'groupPanel' } | { kind: 'column'; id: string };
export type ColumnDrag = PointerDrag<{ id: string; title: string }, DropTarget>;

export function useColumnDrag(
  grid: RefObject<HTMLElement | null>,
  onDrop: (id: string, target: DropTarget) => void,
): ColumnDrag {
  return usePointerDrag({
    resolve(element, { id }) {
      // A detail grid sits inside its master: columns must not cross between them.
      if (element.closest('.nq-grid') !== grid.current) return null;
      if (element.closest('[data-drop-group]')) return { kind: 'groupPanel' };
      const column = element.closest<HTMLElement>('[data-column]')?.dataset.column;
      return column && column !== id ? { kind: 'column', id: column } : null;
    },
    onDrop: ({ id }, target) => onDrop(id, target),
  });
}
