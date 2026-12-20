import { type PointerEvent, type ReactNode, type RefObject, useState } from 'react';
import { useLatest } from '../hooks/use-latest';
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
  /** Scrolls up or down by itself while the pointer is held near its edge. */
  scroller?: RefObject<HTMLElement | null>;
}

export interface PointerDrag<I, T> {
  drag: DragState<I, T> | null;
  /** Call from `onPointerDown`. A press that does not move stays an ordinary click. */
  start(event: PointerEvent<HTMLElement>, item: I): void;
}

const THRESHOLD = 6;
const EDGE = 32;

/** Pixels per second: faster closer to the edge, and beyond it. */
function scrollSpeed(element: HTMLElement, y: number): number {
  const { top, bottom } = element.getBoundingClientRect();
  // Scroll padding is the part that a sticky header or footer covers.
  const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(element);
  const above = top + (Number.parseFloat(scrollPaddingTop) || 0) + EDGE - y;
  const below = y - (bottom - (Number.parseFloat(scrollPaddingBottom) || 0) - EDGE);
  if (above <= 0 && below <= 0) return 0;
  const speed = 120 + 16 * Math.min(Math.max(above, below), EDGE);
  return above > below ? -speed : speed;
}

/** Pointer events rather than HTML drag and drop, which does not exist on touch screens. */
export function usePointerDrag<I, T>(options: PointerDragOptions<I, T>): PointerDrag<I, T> {
  const [drag, setDrag] = useState<DragState<I, T> | null>(null);
  // What is dragged over may be loaded or drawn again before the drag ends.
  const latest = useLatest(options);

  function start(event: PointerEvent<HTMLElement>, item: I) {
    if (event.button !== 0) return;
    const { clientX: startX, clientY: startY, pointerId } = event;
    let current: DragState<I, T> | null = null;
    let frame = 0;

    const moveTo = (point: { x: number; y: number }) => {
      const element = document.elementFromPoint(point.x, point.y);
      const target = element && latest.current.resolve(element, item, point);
      current = { item, ...point, target };
      setDrag(current);
    };
    let lastFrame = 0;
    const followEdge = (now: number) => {
      const scroller = latest.current.scroller?.current;
      if (!scroller || !current) return;
      const { scrollTop } = scroller;
      // A frame that comes late should not jump over several rows.
      const elapsed = Math.min(now - lastFrame, 50);
      lastFrame = now;
      scroller.scrollTop += (scrollSpeed(scroller, current.y) * elapsed) / 1000;
      // The pointer stayed, but what is under it has not.
      if (scroller.scrollTop !== scrollTop) moveTo({ x: current.x, y: current.y });
      frame = requestAnimationFrame(followEdge);
    };
    const onMove = (move: globalThis.PointerEvent) => {
      if (move.pointerId !== pointerId) return;
      const point = { x: move.clientX, y: move.clientY };
      const isFirst = !current;
      if (isFirst && Math.hypot(point.x - startX, point.y - startY) < THRESHOLD) return;
      moveTo(point);
      if (isFirst) frame = requestAnimationFrame(followEdge);
    };
    const onEnd = (end: globalThis.Event) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      cancelAnimationFrame(frame);
      if (!current) return;
      setDrag(null);
      // The click that follows a drag would otherwise act on the dragged element.
      const swallow = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, true));
      if (end.type === 'pointerup' && current.target !== null) {
        latest.current.onDrop(item, current.target);
      }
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
