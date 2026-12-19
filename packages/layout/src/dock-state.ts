export type DockSide = 'start' | 'end' | 'bottom';
export type DockPlace = DockSide | 'float';

export interface DockPanelState {
  place: DockPlace;
  open: boolean;
  /** An unpinned panel shrinks to a tab at the edge and slides out on demand. */
  pinned: boolean;
  /** Where a floating panel sits, in pixels from the top left of the dock area. */
  x: number;
  y: number;
}

export interface DockState {
  panels: Record<string, DockPanelState>;
  sizes: Record<DockSide, number>;
  /** The front tab on each side that holds several panels. */
  front: Partial<Record<DockSide, string>>;
}

export interface DockPanelDefaults {
  id: string;
  side?: DockSide;
  defaultOpen?: boolean;
  defaultPinned?: boolean;
}

export const DEFAULT_SIZES: Record<DockSide, number> = { start: 220, end: 300, bottom: 200 };
const LIMITS: Record<DockSide, [number, number]> = {
  start: [140, 560],
  end: [160, 640],
  bottom: [100, 560],
};

export function createDockState(
  panels: readonly DockPanelDefaults[],
  sizes: Partial<Record<DockSide, number>> = {},
  stored: Partial<DockState> | null = null,
): DockState {
  return {
    sizes: { ...DEFAULT_SIZES, ...sizes, ...stored?.sizes },
    front: stored?.front ?? {},
    panels: Object.fromEntries(
      panels.map(({ id, side = 'start', defaultOpen = true, defaultPinned = true }) => [
        id,
        {
          place: side,
          open: defaultOpen,
          pinned: defaultPinned,
          x: 80,
          y: 60,
          ...stored?.panels?.[id],
        },
      ]),
    ),
  };
}

export function updatePanel(
  state: DockState,
  id: string,
  changes: Partial<DockPanelState>,
): DockState {
  const current = state.panels[id];
  if (!current) return state;
  const next = { ...current, ...changes };
  const front =
    next.place !== 'float' && next.open ? { ...state.front, [next.place]: id } : state.front;
  return { ...state, front, panels: { ...state.panels, [id]: next } };
}

export function resizeSide(state: DockState, side: DockSide, size: number): DockState {
  const [min, max] = LIMITS[side];
  const clamped = Math.round(Math.min(max, Math.max(min, size)));
  return { ...state, sizes: { ...state.sizes, [side]: clamped } };
}

/** Which edge a dragged panel would dock to; null floats it. */
export function dropSide(
  point: { x: number; y: number },
  area: { width: number; height: number },
  rtl: boolean,
): DockSide | null {
  const edge = Math.min(90, area.width / 4);
  if (point.y > area.height - Math.min(90, area.height / 4)) return 'bottom';
  if (point.x < edge) return rtl ? 'end' : 'start';
  if (point.x > area.width - edge) return rtl ? 'start' : 'end';
  return null;
}
