import type { Formatter, Translate } from '@nasaq/core';
import type { CheckListItem, PointerDrag } from '@nasaq/ui';
import {
  createContext,
  type Dispatch,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useContext,
} from 'react';
import type { pivotMessages } from '../messages';
import type { ResolvedField } from '../model/fields';
import type { PivotAction } from '../model/state';
import type { PivotArea, PivotState } from '../types';

export type PivotTranslate = Translate<keyof (typeof pivotMessages)['en'] & string>;

/** `area: null` is the list of fields that are not on the grid. */
export interface PivotDrop {
  area: PivotArea | null;
  index: number;
}

export interface PivotContextValue<T> {
  state: PivotState;
  dispatch: Dispatch<PivotAction>;
  t: PivotTranslate;
  format: Formatter;
  fields: readonly ResolvedField<T>[];
  drag: PointerDrag<{ id: string; title: string }, PivotDrop>;
  openFieldMenu(event: MouseEvent | KeyboardEvent, id: string): void;
  openAreaMenu(event: MouseEvent | KeyboardEvent): void;
  /** Every value of a field with the number of records that have it. */
  listValues(id: string): CheckListItem[];
}

// biome-ignore lint/suspicious/noExplicitAny: React contexts cannot be generic
const PivotContext = createContext<PivotContextValue<any> | null>(null);

export function PivotContextProvider<T>({
  value,
  children,
}: {
  value: PivotContextValue<T>;
  children: ReactNode;
}) {
  return <PivotContext value={value}>{children}</PivotContext>;
}

export function usePivotContext<T>(): PivotContextValue<T> {
  const value = useContext(PivotContext);
  if (!value) throw new Error('Pivot parts must be rendered inside <PivotGrid>.');
  return value as PivotContextValue<T>;
}
