import {
  cx,
  Icon,
  IconButton,
  type IconLike,
  Menu,
  renderIcon,
  useElementSize,
  useMessages,
  useNasaq,
} from '@nasaq/ui';
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  createDockState,
  type DockPanelDefaults,
  type DockPlace,
  type DockSide,
  type DockState,
  dropSide,
  resizeSide,
  updatePanel,
} from './dock-state';
import { layoutMessages } from './messages';

export interface DockPanel extends DockPanelDefaults {
  title: string;
  icon?: IconLike;
  content: ReactNode;
  closable?: boolean;
}

export interface DockHandle {
  show(id: string): void;
  hide(id: string): void;
  toggle(id: string): void;
  isOpen(id: string): boolean;
  reset(): void;
}

export interface DockLayoutProps {
  ref?: Ref<DockHandle>;
  panels: DockPanel[];
  defaultSizes?: Partial<Record<DockSide, number>>;
  /** Remembers the arrangement in localStorage. */
  storageKey?: string;
  onLayoutChange?(state: DockState): void;
  /** The central area, usually `DocumentTabs`. */
  children: ReactNode;
}

const SIDES: DockSide[] = ['start', 'end', 'bottom'];
/** Below this width every panel behaves as auto-hidden, leaving the room to the document. */
const NARROW = 760;
const DRAG_THRESHOLD = 6;

function readStored(key: string | undefined): Partial<DockState> | null {
  if (!key) return null;
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<DockState> | null;
  } catch {
    return null;
  }
}

/** Panels that can be docked to an edge, tabbed together, auto-hidden, floated or closed. */
export function DockLayout(props: DockLayoutProps) {
  const { panels, defaultSizes, storageKey, onLayoutChange, children } = props;
  const t = useMessages(layoutMessages);
  const { dir } = useNasaq();
  const area = useRef<HTMLDivElement>(null);
  const [measure, size] = useElementSize<HTMLDivElement>(area);
  const [state, setState] = useState(() =>
    createDockState(panels, defaultSizes, readStored(storageKey)),
  );
  const [flyout, setFlyout] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; side: DockSide | null } | null>(null);
  // Until it is measured, the window's width keeps a phone from flashing the desktop layout.
  const isNarrow = (size.width || window.innerWidth) < NARROW;

  useEffect(() => {
    onLayoutChange?.(state);
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // The arrangement still applies to this visit.
    }
  }, [state, storageKey, onLayoutChange]);

  // A flyout closes as soon as attention moves elsewhere.
  useEffect(() => {
    if (!flyout) return;
    const onPointerDown = (event: globalThis.PointerEvent) => {
      const target = event.target as Element;
      if (!target.closest('[data-flyout], .nq-dock__strip')) setFlyout(null);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [flyout]);

  const update = (id: string, changes: Parameters<typeof updatePanel>[2]) =>
    setState((current) => updatePanel(current, id, changes));
  const isPinned = (id: string) => !isNarrow && Boolean(state.panels[id]?.pinned);

  function show(id: string) {
    update(id, { open: true });
    if (!isPinned(id) && state.panels[id]?.place !== 'float') setFlyout(id);
  }

  function hide(id: string) {
    update(id, { open: false });
    if (flyout === id) setFlyout(null);
  }

  useImperativeHandle(props.ref, () => ({
    show,
    hide,
    toggle: (id) => (state.panels[id]?.open ? hide(id) : show(id)),
    isOpen: (id) => Boolean(state.panels[id]?.open),
    reset: () => setState(createDockState(panels, defaultSizes)),
  }));

  const openPanels = panels.filter((panel) => state.panels[panel.id]?.open);
  const at = (place: DockPlace) =>
    openPanels.filter((panel) => state.panels[panel.id]?.place === place);

  function startDrag(event: PointerEvent<HTMLElement>, panel: DockPanel) {
    if (event.button !== 0 || (event.target as Element).closest('button')) return;
    const bounds = area.current?.getBoundingClientRect();
    const box = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!bounds || !box) return;
    const handle = event.currentTarget;
    const { clientX: startX, clientY: startY } = event;
    const grab = { x: startX - box.left, y: startY - box.top };
    let side: DockSide | null = null;
    let moved = false;
    handle.setPointerCapture(event.pointerId);

    const onMove = (move: globalThis.PointerEvent) => {
      if (!moved && Math.hypot(move.clientX - startX, move.clientY - startY) < DRAG_THRESHOLD) {
        return;
      }
      moved = true;
      const point = { x: move.clientX - bounds.left, y: move.clientY - bounds.top };
      side = dropSide(point, bounds, dir === 'rtl');
      setDrag({ id: panel.id, side });
    };
    const onEnd = (end: globalThis.PointerEvent) => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
      setDrag(null);
      if (!moved || end.type === 'pointercancel') return;
      if (side) update(panel.id, { place: side, pinned: true });
      else {
        update(panel.id, {
          place: 'float',
          // Keep the caption reachable, wherever it was dropped.
          x: Math.max(0, Math.min(bounds.width - 120, end.clientX - bounds.left - grab.x)),
          y: Math.max(0, Math.min(bounds.height - 40, end.clientY - bounds.top - grab.y)),
        });
      }
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  }

  function renderPanel(panel: DockPanel) {
    const current = state.panels[panel.id];
    if (!current) return null;
    const place = (next: DockPlace) => () => {
      setFlyout(null);
      update(panel.id, { place: next, pinned: true });
    };
    return (
      <>
        <header className="nq-dock__caption" onPointerDown={(event) => startDrag(event, panel)}>
          {renderIcon(panel.icon, 14, 'auto')}
          <span className="nq-dock__title">{panel.title}</span>
          <Menu
            placement="bottom-end"
            items={[
              {
                label: t('layout.dockStart'),
                checked: current.place === 'start',
                onSelect: place('start'),
              },
              {
                label: t('layout.dockEnd'),
                checked: current.place === 'end',
                onSelect: place('end'),
              },
              {
                label: t('layout.dockBottom'),
                checked: current.place === 'bottom',
                onSelect: place('bottom'),
              },
              {
                label: t('layout.float'),
                checked: current.place === 'float',
                onSelect: place('float'),
              },
            ]}
            trigger={(trigger) => (
              <IconButton
                size="sm"
                icon="chevronDown"
                label={t('layout.panelMenu', { title: panel.title })}
                {...trigger}
              />
            )}
          />
          {current.place !== 'float' && !isNarrow && (
            <IconButton
              size="sm"
              icon={current.pinned ? 'pin' : 'pinOff'}
              label={t(current.pinned ? 'layout.autoHide' : 'layout.keepOpen')}
              onClick={() => {
                setFlyout(null);
                update(panel.id, { pinned: !current.pinned });
              }}
            />
          )}
          {panel.closable !== false && (
            <IconButton
              size="sm"
              icon="close"
              label={t('layout.closeNamed', { title: panel.title })}
              onClick={() => hide(panel.id)}
            />
          )}
        </header>
        <div className="nq-dock__content">{panel.content}</div>
      </>
    );
  }

  function renderSide(side: DockSide) {
    const docked = at(side).filter((panel) => isPinned(panel.id));
    const front = docked.find((panel) => panel.id === state.front[side]) ?? docked[0];
    if (!front) return null;
    const dimension = side === 'bottom' ? 'height' : 'width';
    return (
      <section
        className={cx('nq-dock__side', `nq-dock__side--${side}`)}
        aria-label={front.title}
        style={{ [dimension]: state.sizes[side] }}
      >
        {renderPanel(front)}
        {docked.length > 1 && (
          <div className="nq-dock__tabs" role="tablist">
            {docked.map((panel) => (
              <button
                key={panel.id}
                type="button"
                role="tab"
                aria-selected={panel === front}
                className={cx(panel === front && 'is-selected')}
                onClick={() => update(panel.id, { open: true })}
              >
                {panel.title}
              </button>
            ))}
          </div>
        )}
        <Splitter
          label={t('layout.resizePanel')}
          side={side}
          size={state.sizes[side]}
          rtl={dir === 'rtl'}
          onResize={(next) => setState((current) => resizeSide(current, side, next))}
        />
      </section>
    );
  }

  function renderStrip(side: DockSide) {
    const hidden = at(side).filter((panel) => !isPinned(panel.id));
    if (hidden.length === 0) return null;
    return (
      <div className={cx('nq-dock__strip', `nq-dock__strip--${side}`)}>
        {hidden.map((panel) => (
          <button
            key={panel.id}
            type="button"
            aria-expanded={flyout === panel.id}
            onClick={() => setFlyout((current) => (current === panel.id ? null : panel.id))}
          >
            {renderIcon(panel.icon, 14, 'auto')}
            {panel.title}
          </button>
        ))}
      </div>
    );
  }

  const flying = openPanels.find((panel) => panel.id === flyout && !isPinned(panel.id));
  const flyingSide = flying ? (state.panels[flying.id]?.place as DockSide) : null;

  return (
    <div ref={measure} className="nq-dock">
      {renderStrip('start')}
      {renderSide('start')}
      <div className="nq-dock__center">
        <div className="nq-dock__documents">{children}</div>
        {renderSide('bottom')}
        {renderStrip('bottom')}
      </div>
      {renderSide('end')}
      {renderStrip('end')}

      {flying && flyingSide && flyingSide !== ('float' as string) && (
        <section
          data-flyout
          aria-label={flying.title}
          className={cx('nq-dock__flyout', `nq-dock__flyout--${flyingSide}`)}
          style={{ [flyingSide === 'bottom' ? 'height' : 'width']: state.sizes[flyingSide] }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !event.defaultPrevented) setFlyout(null);
          }}
        >
          {renderPanel(flying)}
        </section>
      )}
      {at('float').map((panel) => (
        <section
          key={panel.id}
          aria-label={panel.title}
          className="nq-dock__float"
          style={{ left: state.panels[panel.id]?.x, top: state.panels[panel.id]?.y }}
        >
          {renderPanel(panel)}
        </section>
      ))}
      {drag && (
        <div className="nq-dock__guides" aria-hidden="true">
          {SIDES.map((side) => (
            <div
              key={side}
              className={cx(
                `nq-dock__guide nq-dock__guide--${side}`,
                drag.side === side && 'is-on',
              )}
            >
              <Icon name="panel" size={20} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Splitter({
  label,
  side,
  size,
  rtl,
  onResize,
}: {
  label: string;
  side: DockSide;
  size: number;
  rtl: boolean;
  onResize(size: number): void;
}) {
  const isVertical = side !== 'bottom';
  // The splitter is on the inner edge, so growing means moving toward the center.
  const sign = side === 'bottom' ? -1 : (side === 'start') !== rtl ? 1 : -1;

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const origin = isVertical ? event.clientX : event.clientY;
    handle.setPointerCapture(event.pointerId);
    const onMove = (move: globalThis.PointerEvent) =>
      onResize(size + ((isVertical ? move.clientX : move.clientY) - origin) * sign);
    const onEnd = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  }

  function onKeyDown(event: KeyboardEvent) {
    const keys = isVertical ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    const index = keys.indexOf(event.key);
    if (index < 0) return;
    event.preventDefault();
    onResize(size + (index === 0 ? -16 : 16) * sign);
  }

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={isVertical ? 'vertical' : 'horizontal'}
      aria-valuenow={size}
      className={cx('nq-dock__splitter', `nq-dock__splitter--${side}`)}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
    />
  );
}
