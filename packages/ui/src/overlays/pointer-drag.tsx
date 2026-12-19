import { type PointerEvent, type ReactNode, useState } from 'react';
import { type IconLike, renderIcon } from '../primitives/icon';

export interface DragState<I, T> {
  item: I;
  x: number;
  y: number;
  target: T | null;
}

export interface PointerDragOptions<I, T> {
  /** Says what dropping on this element would do; null where nothing happens. */
  resolve(element: Element, item: I, point: { x: number; y: number }): T | null;
  onDrop(item: I, target: T): void;
}

export interface PointerDrag<I, T> {
  drag: DragState<I, T> | null;
  /** Call from `onPointerDown`. A press that does not move stays an ordinary click. */
  start(event: PointerEvent<HTMLElement>, item: I): void;
}

const THRESHOLD = 6;

/** Pointer events rather than HTML drag and drop, which does not exist on touch screens. */
export function usePointerDrag<I, T>({
  resolve,
  onDrop,
}: PointerDragOptions<I, T>): PointerDrag<I, T> {
  const [drag, setDrag] = useState<DragState<I, T> | null>(null);

  function start(event: PointerEvent<HTMLElement>, item: I) {
    if (event.button !== 0) return;
    const { clientX: startX, clientY: startY, pointerId } = event;
    let current: DragState<I, T> | null = null;

    const onMove = (move: globalThis.PointerEvent) => {
      if (move.pointerId !== pointerId) return;
      const point = { x: move.clientX, y: move.clientY };
      if (!current && Math.hypot(point.x - startX, point.y - startY) < THRESHOLD) return;
      const element = document.elementFromPoint(point.x, point.y);
      current = { item, ...point, target: element && resolve(element, item, point) };
      setDrag(current);
    };
    const onEnd = (end: globalThis.Event) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      if (!current) return;
      setDrag(null);
      // The click that follows a drag would otherwise act on the dragged element.
      const swallow = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, true));
      if (end.type === 'pointerup' && current.target !== null) onDrop(item, current.target);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  }

  return { drag, start };
}

export interface DragGhostProps {
  drag: DragState<unknown, unknown>;
  icon?: IconLike;
  children: ReactNode;
}

/** What follows the pointer during a drag. */
export function DragGhost({ drag, icon, children }: DragGhostProps) {
  return (
    <div className="nq-drag-ghost" style={{ left: drag.x + 10, top: drag.y + 10 }}>
      {renderIcon(icon, 14)}
      {children}
    </div>
  );
}
