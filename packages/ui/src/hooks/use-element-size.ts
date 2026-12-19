import { type RefCallback, type RefObject, useCallback, useState } from 'react';

export interface ElementSize {
  width: number;
  height: number;
}

/**
 * Tracks an element's content box. Zero until the first measurement.
 * Pass `target` when the component also needs the element itself.
 */
export function useElementSize<E extends Element>(
  target?: RefObject<E | null>,
): [RefCallback<E>, ElementSize] {
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 });
  const ref = useCallback(
    (element: E | null) => {
      if (target) target.current = element;
      if (!element || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(([entry]) => {
        if (!entry) return;
        const { width, height } = entry.contentRect;
        // A hidden tab reports zero; keeping the last size avoids a relayout when it returns.
        if (width === 0 && height === 0) return;
        setSize((previous) =>
          previous.width === width && previous.height === height ? previous : { width, height },
        );
      });
      observer.observe(element);
      return () => {
        observer.disconnect();
        if (target) target.current = null;
      };
    },
    [target],
  );
  return [ref, size];
}
