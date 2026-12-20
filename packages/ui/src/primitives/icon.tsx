import { type CSSProperties, isValidElement, type ReactElement, type ReactNode } from 'react';
import { cx } from '../hooks/cx';

/** 24×24 stroke paths. Subpaths share one `d`, so an icon is a single string. */
const paths = {
  addRow: 'M4 5h16v9H4zM4 9.5h16M10 5v9M17 16v6M14 19h6',
  alert: 'M12 4 2.8 20h18.4zM12 10v4M12 17h.01',
  arrowDown: 'M12 5v14M6 13l6 6 6-6',
  arrowUp: 'M12 19V5M6 11l6-6 6 6',
  bestFit: 'M4 5v14M20 5v14M7 12h10M9.5 9.5 7 12l2.5 2.5M14.5 9.5 17 12l-2.5 2.5',
  box: 'M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10',
  calendar:
    'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
  chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
  caretEnd: 'M9 6l7 6-7 6z',
  check: 'M5 12.5 10 17.5 19.5 7',
  checkCircle: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM8.5 12.2l2.5 2.5 4.5-5',
  chevronDown: 'M6 9l6 6 6-6',
  chevronEnd: 'M9 6l6 6-6 6',
  chevronStart: 'M15 6l-6 6 6 6',
  chevronsEnd: 'M6 6l6 6-6 6M13 6l6 6-6 6',
  chevronUp: 'M6 15l6-6 6 6',
  chevronsStart: 'M18 6l-6 6 6 6M11 6l-6 6 6 6',
  close: 'M6 6l12 12M18 6 6 18',
  columns: 'M4 5h16v14H4zM9.3 5v14M14.7 5v14',
  density: 'M4 6h16M4 10h16M4 14h16M4 18h16',
  download: 'M12 4v11M7 10.5l5 5 5-5M5 20h14',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  filter: 'M4 5h16l-6 7.5V19l-4-2v-4.5z',
  globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  group: 'M4 6h10M8 12h12M8 18h12M4 10v8',
  firstStart: 'M18 6l-6 6 6 6M12 6l-6 6 6 6M4 6v12',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5M12 8h.01',
  lastEnd: 'M6 6l6 6-6 6M12 6l6 6-6 6M20 6v12',
  logout: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  maximize: 'M5 5h14v14H5z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  minus: 'M5 12h14',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',
  more: 'M12 5.5h.01M12 12h.01M12 18.5h.01',
  palette:
    'M12 3a9 9 0 1 0 0 18c1.6 0 2-1 1.6-2.2-.5-1.5.4-2.8 2-2.8H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10zM7.500 11.500h.01M10.500 7.500h.01M15 7.500h.01',
  panel: 'M4 5h16v14H4zM9.5 5v14',
  pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  pinOff: 'M4 9v6l6-1 3 3V7l-3 3zM13 12h7',
  plus: 'M12 5v14M5 12h14',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  refresh: 'M19.5 9A8 8 0 1 0 20 13M20 4v5h-5',
  save: 'M4 4h13l3 3v13H4zM8 4v5h7V4M7.500 20v-6h9v6',
  search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM15.5 15.5 20 20',
  settings:
    'M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  sigma: 'M18 6V4H6l6 8-6 8h12v-2',
  sort: 'M8 5v14M4.5 15.5 8 19l3.5-3.5M16 19V5M12.5 8.5 16 5l3.5 3.5',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4',
  star: 'M12 4v16M4 12h16M6.500 6.500l11 11M17.500 6.500l-11 11',
  table: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 10v9',
  tag: 'M4 4h8l8 8-8 8-8-8zM8 8h.01',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4.5 20a7.5 7.5 0 0 1 15 0',
  users:
    'M12.5 8.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM2.5 20a6.5 6.5 0 0 1 13 0M15.5 5.2a3.5 3.5 0 0 1 0 6.6M18 14.5a6.5 6.5 0 0 1 3.5 5.5',
} as const;

export type IconName = keyof typeof paths;
/** A built-in name, or any element, so applications can use their own icon set. */
export type IconLike = IconName | ReactElement;

const DIRECTIONAL = /(Start|End)$|^(logout|panel|group|pinOff)$/;

export type IconTone = 'blue' | 'green' | 'red' | 'orange' | 'purple';

/** Large command icons are toned by what they do, as desktop toolbars are. */
const tones: Partial<Record<IconName, IconTone>> = {
  addRow: 'green',
  alert: 'orange',
  box: 'orange',
  chart: 'purple',
  download: 'green',
  filter: 'orange',
  group: 'purple',
  palette: 'purple',
  plus: 'green',
  refresh: 'green',
  sun: 'orange',
  trash: 'red',
};

export interface IconProps {
  name: IconName;
  /** `auto` picks the icon's usual command color. */
  tone?: IconTone | 'auto';
  size?: number;
  className?: string;
}

export function Icon({ name, size = 16, tone, className }: IconProps) {
  const color = tone === 'auto' ? (tones[name] ?? 'blue') : tone;
  return (
    <svg
      className={cx(
        'nq-icon',
        DIRECTIONAL.test(name) && 'nq-icon--directional',
        color && 'nq-icon--toned',
        className,
      )}
      style={
        color ? ({ '--nq-icon-color': `var(--nq-icon-${color})` } as CSSProperties) : undefined
      }
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function renderIcon(
  icon: IconLike | undefined,
  size?: number,
  tone?: IconProps['tone'],
): ReactNode {
  if (!icon) return null;
  if (isValidElement(icon)) return icon;
  return <Icon name={icon as IconName} {...(size ? { size } : {})} {...(tone ? { tone } : {})} />;
}
