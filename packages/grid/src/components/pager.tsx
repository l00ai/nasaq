import { IconButton, Select } from '@nasaq/ui';
import { useGridContext } from './context';

export interface PagerProps {
  totalCount: number;
  pageSizes: readonly number[];
}

/** Only for paged grids. Record movement inside a page stays with the navigator. */
export function Pager({ totalCount, pageSizes }: PagerProps) {
  const { state, api, t, format } = useGridContext();
  const { page, pageSize } = state;
  const lastPage = Math.max(0, Math.ceil(totalCount / pageSize) - 1);
  const sizes = [...new Set([...pageSizes, pageSize])].sort((a, b) => a - b);
  return (
    <div className="nq-grid__pager">
      <span>{t('grid.rowsPerPage')}</span>
      <div className="nq-grid__page-size">
        <Select
          aria-label={t('grid.rowsPerPage')}
          value={pageSize}
          options={sizes.map((size) => ({ value: size, label: format.number(size) }))}
          onValueChange={(size) => {
            if (size) api.dispatch({ type: 'pageSize', pageSize: size });
          }}
        />
      </div>
      <IconButton
        size="sm"
        icon="chevronStart"
        label={t('grid.previousPage')}
        disabled={page === 0}
        onClick={() => api.dispatch({ type: 'page', page: page - 1 })}
      />
      <span aria-live="polite">
        {t('grid.rowsRange', {
          from: format.number(totalCount === 0 ? 0 : page * pageSize + 1),
          to: format.number(Math.min(totalCount, (page + 1) * pageSize)),
          total: format.number(totalCount),
        })}
      </span>
      <IconButton
        size="sm"
        icon="chevronEnd"
        label={t('grid.nextPage')}
        disabled={page >= lastPage}
        onClick={() => api.dispatch({ type: 'page', page: page + 1 })}
      />
    </div>
  );
}
