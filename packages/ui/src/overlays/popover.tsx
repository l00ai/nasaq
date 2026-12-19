import {
  autoUpdate,
  flip,
  offset,
  type Placement,
  type ReferenceElement,
  shift,
  size,
  useFloating,
} from '@floating-ui/react-dom';
import { type ComponentProps, type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { cx } from '../hooks/cx';
import { useLatest } from '../hooks/use-latest';

export interface PopoverProps extends Omit<ComponentProps<'div'>, 'popover' | 'ref'> {
  open: boolean;
  onClose(): void;
  /** An element, or a point wrapped as a virtual element. */
  anchor: RefObject<ReferenceElement | null>;
  placement?: Placement;
  /** Makes the panel at least as wide as its anchor. */
  matchWidth?: boolean;
}

/**
 * Rendered in place but painted in the browser's top layer, so it escapes every
 * `overflow: hidden` ancestor and works inside modal dialogs without portals or z-index.
 */
export function Popover({ open, ...props }: PopoverProps) {
  return open ? <OpenPopover {...props} /> : null;
}

function OpenPopover({
  onClose,
  anchor,
  placement = 'bottom-start',
  matchWidth = false,
  className,
  style,
  children,
  onKeyDown,
  ...rest
}: Omit<PopoverProps, 'open'>) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useLatest(onClose);
  const { refs, floatingStyles } = useFloating({
    placement,
    strategy: 'fixed',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(4),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({
        padding: 8,
        apply({ rects, availableHeight, elements }) {
          elements.floating.style.setProperty('--nq-available-height', `${availableHeight}px`);
          if (matchWidth) elements.floating.style.minWidth = `${rects.reference.width}px`;
        },
      }),
    ],
  });

  useLayoutEffect(() => {
    refs.setReference(anchor.current);
    refs.setFloating(panel.current);
    panel.current?.showPopover?.();
  }, [refs, anchor]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const path = event.composedPath();
      if (panel.current && path.includes(panel.current)) return;
      if (anchor.current instanceof Element && path.includes(anchor.current)) return;
      close.current();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [anchor, close]);

  return (
    <div
      ref={panel}
      popover="manual"
      className={cx('nq-popover', className)}
      style={{ ...floatingStyles, ...style }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        // Canceling the key also keeps an enclosing dialog from closing.
        event.preventDefault();
        event.stopPropagation();
        close.current();
      }}
      {...rest}
    >
      {children}
    </div>
  );
}
