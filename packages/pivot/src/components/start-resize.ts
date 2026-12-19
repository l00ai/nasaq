import type { PointerEvent } from 'react';

/** Follows the pointer from a column's end handle and reports each new width. */
export function startResize(
  event: PointerEvent<HTMLElement>,
  width: number,
  min: number,
  onResize: (width: number) => void,
): void {
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  const handle = event.currentTarget;
  const startX = event.clientX;
  const sign = getComputedStyle(handle).direction === 'rtl' ? -1 : 1;
  handle.setPointerCapture(event.pointerId);
  const onMove = (move: globalThis.PointerEvent) =>
    onResize(Math.max(min, Math.round(width + (move.clientX - startX) * sign)));
  const onEnd = () => {
    handle.removeEventListener('pointermove', onMove);
    handle.removeEventListener('pointerup', onEnd);
    handle.removeEventListener('pointercancel', onEnd);
  };
  handle.addEventListener('pointermove', onMove);
  handle.addEventListener('pointerup', onEnd);
  handle.addEventListener('pointercancel', onEnd);
}
