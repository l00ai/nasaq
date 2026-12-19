import { IconButton } from '@nasaq/ui';
import { useGridContext } from './context';

export interface NavigatorProps {
  /** Zero-based position of the focused record among all records. */
  current: number;
  total: number;
  onMove(to: 'first' | 'pageUp' | 'previous' | 'next' | 'pageDown' | 'last'): void;
  onAdd: (() => void) | null;
  onDelete: (() => void) | null;
  onEdit: (() => void) | null;
  canDelete: boolean;
  canEdit: boolean;
}

/** The data navigator: where you are, and the commands that act on that record. */
export function Navigator(props: NavigatorProps) {
  const { t, format } = useGridContext();
  const { current, total, onMove } = props;
  const atStart = total === 0 || current <= 0;
  const atEnd = total === 0 || current >= total - 1;
  return (
    <div className="nq-grid__navigator" role="toolbar" aria-label={t('grid.navigator')}>
      <IconButton
        size="sm"
        icon="firstStart"
        label={t('grid.firstRecord')}
        disabled={atStart}
        onClick={() => onMove('first')}
      />
      <IconButton
        size="sm"
        icon="chevronsStart"
        label={t('grid.previousPageRecords')}
        disabled={atStart}
        onClick={() => onMove('pageUp')}
      />
      <IconButton
        size="sm"
        icon="chevronStart"
        label={t('grid.previousRecord')}
        disabled={atStart}
        onClick={() => onMove('previous')}
      />
      <span className="nq-grid__record" aria-live="polite">
        {t('grid.record', {
          current: format.number(total === 0 ? 0 : current + 1),
          total: format.number(total),
        })}
      </span>
      <IconButton
        size="sm"
        icon="chevronEnd"
        label={t('grid.nextRecord')}
        disabled={atEnd}
        onClick={() => onMove('next')}
      />
      <IconButton
        size="sm"
        icon="chevronsEnd"
        label={t('grid.nextPageRecords')}
        disabled={atEnd}
        onClick={() => onMove('pageDown')}
      />
      <IconButton
        size="sm"
        icon="lastEnd"
        label={t('grid.lastRecord')}
        disabled={atEnd}
        onClick={() => onMove('last')}
      />
      {props.onAdd && (
        <IconButton size="sm" icon="plus" label={t('grid.add')} onClick={props.onAdd} />
      )}
      {props.onDelete && (
        <IconButton
          size="sm"
          icon="minus"
          label={t('grid.delete')}
          disabled={!props.canDelete}
          onClick={props.onDelete}
        />
      )}
      {props.onEdit && (
        <IconButton
          size="sm"
          icon="pencil"
          label={t('grid.edit')}
          disabled={!props.canEdit}
          onClick={props.onEdit}
        />
      )}
    </div>
  );
}
