import type { HTMLInputTypeAttribute, KeyboardEvent } from 'react';
import { cx } from '../hooks/cx';
import { type IconLike, renderIcon } from '../primitives/icon';
import type { ControlProps } from './control';

export interface TextFieldProps extends ControlProps<string> {
  type?: Extract<HTMLInputTypeAttribute, 'text' | 'email' | 'password' | 'search' | 'tel' | 'url'>;
  icon?: IconLike;
  autoComplete?: string;
  maxLength?: number;
  onKeyDown?(event: KeyboardEvent<HTMLInputElement>): void;
}

/** Addresses, numbers and codes read left to right even in an Arabic form. */
const LTR_TYPES = new Set(['email', 'tel', 'url']);

export function TextField({
  value,
  onValueChange,
  invalid,
  icon,
  type = 'text',
  ...rest
}: TextFieldProps) {
  return (
    <div className={cx('nq-control', invalid && 'is-invalid', rest.disabled && 'is-disabled')}>
      {icon && <span className="nq-control__icon">{renderIcon(icon, 16)}</span>}
      <input
        className="nq-control__input"
        type={type}
        dir={LTR_TYPES.has(type) && value ? 'ltr' : undefined}
        value={value ?? ''}
        aria-invalid={invalid || undefined}
        onChange={(event) => onValueChange(event.target.value)}
        {...rest}
      />
    </div>
  );
}

export interface TextAreaProps extends ControlProps<string> {
  rows?: number;
  maxLength?: number;
}

export function TextArea({ value, onValueChange, invalid, rows = 4, ...rest }: TextAreaProps) {
  return (
    <div className={cx('nq-control', invalid && 'is-invalid', rest.disabled && 'is-disabled')}>
      <textarea
        className="nq-control__input nq-control__input--area"
        rows={rows}
        value={value ?? ''}
        aria-invalid={invalid || undefined}
        onChange={(event) => onValueChange(event.target.value)}
        {...rest}
      />
    </div>
  );
}
