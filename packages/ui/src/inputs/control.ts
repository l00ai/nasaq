/**
 * What every input accepts. One shape for all of them is what lets `Field`, the grid's
 * editors and application code treat inputs interchangeably.
 */
export interface ControlProps<V> {
  value: V;
  onValueChange(value: V): void;
  onBlur?(): void;
  id?: string;
  name?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
}
