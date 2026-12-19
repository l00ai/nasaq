import type { Placement, ReferenceElement } from '@floating-ui/react-dom';
import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useRef,
  useState,
} from 'react';
import { cx } from '../hooks/cx';
import { Icon, type IconLike, renderIcon } from '../primitives/icon';
import { Popover } from './popover';

export interface MenuAction {
  label: ReactNode;
  icon?: IconLike;
  onSelect(): void;
  disabled?: boolean;
  danger?: boolean;
  /** Turns the item into a checkbox item. */
  checked?: boolean;
  /** Shown at the end, e.g. `Ctrl+F`. */
  shortcut?: string;
}

export type MenuEntry = MenuAction | 'separator';

/** Drops separators that would end up doubled, leading or trailing. */
function tidy(entries: readonly MenuEntry[]): MenuEntry[] {
  return entries.filter((entry, index) => {
    if (entry !== 'separator') return true;
    const next = entries.slice(index + 1).find((item) => item !== 'separator');
    return index > 0 && entries[index - 1] !== 'separator' && next !== undefined;
  });
}

function MenuList({
  entries,
  onClose,
  onTab,
}: {
  entries: readonly MenuEntry[];
  onClose(): void;
  onTab(): void;
}) {
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const list = [
      ...event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)'),
    ];
    const index = list.indexOf(document.activeElement as HTMLElement);
    let next: HTMLElement | undefined;
    if (event.key === 'ArrowDown') next = list[(index + 1) % list.length];
    else if (event.key === 'ArrowUp') next = list.at(index <= 0 ? -1 : index - 1);
    else if (event.key === 'Home') next = list[0];
    else if (event.key === 'End') next = list.at(-1);
    else if (event.key === 'Tab') onTab();
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    next.focus();
  }

  const focusFirst = useRef((element: HTMLDivElement | null) => {
    element?.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)')?.focus();
  });

  return (
    <div
      role="menu"
      tabIndex={-1}
      className="nq-menu"
      onKeyDown={onKeyDown}
      ref={focusFirst.current}
    >
      {tidy(entries).map((entry, index) =>
        entry === 'separator' ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: separators have no identity
          <hr key={`separator-${index}`} className="nq-menu__separator" />
        ) : (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: entries are rebuilt on each open
            key={index}
            type="button"
            role={entry.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
            aria-checked={entry.checked}
            tabIndex={-1}
            disabled={entry.disabled}
            className={cx('nq-menu__item', entry.danger && 'nq-menu__item--danger')}
            onClick={() => {
              onClose();
              entry.onSelect();
            }}
          >
            <span className="nq-menu__icon">
              {entry.checked ? (
                <Icon name="check" />
              ) : (
                renderIcon(entry.icon, 16, entry.danger ? 'red' : 'auto')
              )}
            </span>
            <span className="nq-menu__label">{entry.label}</span>
            {entry.shortcut && <kbd className="nq-menu__shortcut">{entry.shortcut}</kbd>}
          </button>
        ),
      )}
    </div>
  );
}

export interface MenuTriggerProps {
  ref: RefObject<HTMLButtonElement | null>;
  onClick(): void;
  onKeyDown(event: KeyboardEvent): void;
  'aria-haspopup': 'menu';
  'aria-expanded': boolean;
}

export interface MenuProps {
  items: MenuEntry[] | (() => MenuEntry[]);
  trigger(props: MenuTriggerProps): ReactNode;
  placement?: Placement;
}

/** A drop-down button. */
export function Menu({ items, trigger, placement = 'bottom-start' }: MenuProps) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  function close() {
    setOpen(false);
    anchor.current?.focus();
  }
  return (
    <>
      {trigger({
        ref: anchor,
        onClick: () => setOpen((current) => !current),
        onKeyDown: (event) => {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          setOpen(true);
        },
        'aria-haspopup': 'menu',
        'aria-expanded': open,
      })}
      <Popover open={open} onClose={close} anchor={anchor} placement={placement}>
        <MenuList
          entries={open ? (typeof items === 'function' ? items() : items) : []}
          onClose={close}
          onTab={() => setOpen(false)}
        />
      </Popover>
    </>
  );
}

export interface ContextMenuState {
  /** Opens at the pointer, or under the element when opened from the keyboard. */
  open(event: MouseEvent | KeyboardEvent, entries: MenuEntry[]): void;
  /** Render this anywhere inside the component. */
  element: ReactNode;
}

export function useContextMenu(): ContextMenuState {
  const [entries, setEntries] = useState<MenuEntry[] | null>(null);
  const anchor = useRef<ReferenceElement>(null);
  const opener = useRef<HTMLElement>(null);

  function close() {
    setEntries(null);
    opener.current?.focus?.();
  }

  return {
    open(event, next) {
      event.preventDefault();
      event.stopPropagation();
      if (tidy(next).length === 0) return;
      const target = event.currentTarget as HTMLElement;
      opener.current = document.activeElement as HTMLElement | null;
      // A menu key reports no coordinates, so the element itself is the anchor.
      const isPointer = 'clientX' in event && (event.clientX !== 0 || event.clientY !== 0);
      anchor.current = isPointer
        ? { getBoundingClientRect: () => new DOMRect(event.clientX, event.clientY, 0, 0) }
        : target;
      setEntries(next);
    },
    element: (
      <Popover open={entries !== null} onClose={close} anchor={anchor} placement="bottom-start">
        <MenuList entries={entries ?? []} onClose={close} onTab={() => setEntries(null)} />
      </Popover>
    ),
  };
}
