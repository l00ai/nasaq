import { Tabs, useElementSize } from '@nasaq/ui';
import { useEffect } from 'react';
import type { DetailView } from '../types';
import { useGridContext } from './context';

/** Space around the detail, inside its row. */
const PADDING = 8;
const BORDER = 1;

export interface DetailRowProps<T> {
  id: string;
  row: T;
  views: readonly DetailView<T>[];
  top: number;
  height: number;
  maxHeight: number;
  ariaRowIndex: number;
  /** Reports the height the content needs, once it is known and whenever it changes. */
  onHeightChange(id: string, height: number): void;
}

/** The area under an expanded master row. */
export function DetailRow<T>(props: DetailRowProps<T>) {
  const { id, row, views, top, height, maxHeight, ariaRowIndex, onHeightChange } = props;
  const { t, layout, viewport } = useGridContext<T>();
  const [measure, size] = useElementSize<HTMLDivElement>();
  const inset = layout
    .filter((item) => item.kind === 'indicator' || item.kind === 'indent')
    .reduce((sum, item) => sum + item.width, 0);

  useEffect(() => {
    if (size.height > 0) onHeightChange(id, Math.ceil(size.height) + PADDING * 2 + BORDER);
  }, [id, size.height, onHeightChange]);

  return (
    <div
      role="row"
      className="nq-grid__detail"
      style={{ top, height }}
      aria-rowindex={ariaRowIndex}
    >
      <div
        role="gridcell"
        className="nq-grid__detail-frame"
        style={{
          width: viewport || undefined,
          padding: PADDING,
          paddingInlineStart: inset + PADDING,
        }}
      >
        <div ref={measure} className="nq-grid__detail-content" style={{ maxHeight }}>
          {views.length === 1 ? (
            views[0]?.render(row)
          ) : (
            <Tabs
              label={t('grid.details')}
              items={views.map((view) => ({
                id: view.id,
                label: view.title,
                content: view.render(row),
              }))}
            />
          )}
        </div>
      </div>
    </div>
  );
}
