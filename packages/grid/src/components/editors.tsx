import {
  Checkbox,
  type ControlProps,
  DateField,
  NumberField,
  type OptionValue,
  Select,
  TextField,
} from '@nasaq/ui';
import type { ReactNode } from 'react';
import type { ResolvedColumn } from '../model/columns';

/** Picks the input that fits the column, unless the column brings its own. */
export function ColumnEditor<T>({
  column,
  control,
}: {
  column: ResolvedColumn<T>;
  control: ControlProps<unknown>;
}): ReactNode {
  if (column.editor) return column.editor(control);
  if (column.options) {
    return (
      <Select
        {...(control as ControlProps<OptionValue | null>)}
        options={column.options}
        clearable
      />
    );
  }
  switch (column.type) {
    case 'number':
      return <NumberField {...(control as ControlProps<number | null>)} />;
    case 'date':
      return <DateField {...(control as ControlProps<string | null>)} />;
    case 'boolean': {
      const { placeholder: _unused, ...rest } = control as ControlProps<boolean>;
      return <Checkbox {...rest} />;
    }
    default:
      return <TextField {...(control as ControlProps<string>)} />;
  }
}
