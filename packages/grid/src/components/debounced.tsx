import { type ReactNode, useEffect, useRef, useState } from 'react';

export interface DebouncedProps<V> {
  value: V;
  onCommit(value: V): void;
  delay?: number;
  children(value: V, onChange: (value: V) => void): ReactNode;
}

/** Keeps typing instant while the query runs only after a pause. */
export function Debounced<V>({ value, onCommit, delay = 250, children }: DebouncedProps<V>) {
  const [draft, setDraft] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const valueKey = JSON.stringify(value);

  // biome-ignore lint/correctness/useExhaustiveDependencies: compared by content, not identity
  useEffect(() => {
    clearTimeout(timer.current);
    setDraft(value);
  }, [valueKey]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return children(draft, (next) => {
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onCommit(next), delay);
  });
}
