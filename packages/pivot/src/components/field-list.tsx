import { Checkbox, IconButton } from '@nasaq/ui';
import { AREAS } from '../model/state';
import { usePivotContext } from './context';
import { FieldArea } from './field-area';

/** The customization form: every field, and the four areas they can go to. */
export function FieldList() {
  const { state, dispatch, fields, t, drag } = usePivotContext();
  const placed = new Set(AREAS.flatMap((area) => state.areas[area]));
  return (
    <aside className="nq-pivot__list" aria-label={t('pivot.fieldList')}>
      <header className="nq-pivot__list-head">
        <strong>{t('pivot.fieldList')}</strong>
        <IconButton
          size="sm"
          icon="close"
          label={t('pivot.hideFieldList')}
          onClick={() => dispatch({ type: 'fieldList' })}
        />
      </header>
      <div
        role="group"
        aria-label={t('pivot.allFields')}
        data-pivot-area="list"
        className="nq-pivot__all"
      >
        {fields.map((field) => (
          <div
            key={field.id}
            onPointerDown={(event) => drag.start(event, { id: field.id, title: field.title })}
          >
            <Checkbox
              value={placed.has(field.id)}
              onValueChange={(on) =>
                dispatch({
                  type: 'move',
                  id: field.id,
                  area: on ? (field.area ?? (field.type === 'number' ? 'data' : 'row')) : null,
                })
              }
            >
              {field.title}
            </Checkbox>
          </div>
        ))}
      </div>
      {AREAS.map((area) => (
        <div key={area} className="nq-pivot__box">
          <span>{t(`pivot.${area}Area`)}</span>
          <FieldArea area={area} orientation="vertical" hint={t('pivot.dropHere')} />
        </div>
      ))}
    </aside>
  );
}
