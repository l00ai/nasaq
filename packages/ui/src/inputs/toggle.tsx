import { type ReactNode, useId } from 'react';
import { cx } from '../hooks/cx';
import type { ControlProps } from './control';

export interface CheckboxProps extends Omit<ControlProps<boolean>, 'placeholder'> {
  children?: ReactNode;
  indeterminate?: boolean;
}

export function Checkbox({
  value,
  onValueChange,
  invalid,
  readOnly,
  disabled,
  indeterminate = false,
  children,
  ...rest
}: CheckboxProps) {
  return (
    <label className={cx('nq-check', disabled && 'is-disabled')}>
      <input
        type="checkbox"
        className="nq-check__input"
        checked={Boolean(value)}
        ref={(element) => {
          if (element) element.indeterminate = indeterminate;
        }}
        aria-invalid={invalid || undefined}
        disabled={disabled || readOnly}
        onChange={(event) => onValueChange(event.target.checked)}
        {...rest}
      />
      {children}
    </label>
  );
}

export interface SwitchProps extends Omit<ControlProps<boolean>, 'placeholder'> {
  children?: ReactNode;
}

export function Switch({
  value,
  onValueChange,
  invalid,
  readOnly,
  disabled,
  children,
  ...rest
}: SwitchProps) {
  return (
    <label className={cx('nq-check', disabled && 'is-disabled')}>
      <input
        type="checkbox"
        role="switch"
        aria-checked={Boolean(value)}
        className="nq-switch__input"
        checked={Boolean(value)}
        aria-invalid={invalid || undefined}
        disabled={disabled || readOnly}
        onChange={(event) => onValueChange(event.target.checked)}
        {...rest}
      />
      {children}
    </label>
  );
}

export interface RadioGroupProps<V extends string | number>
  extends Omit<ControlProps<V | null>, 'placeholder' | 'autoFocus'> {
  options: readonly { value: V; label: ReactNode; disabled?: boolean }[];
}

export function RadioGroup<V extends string | number>({
  value,
  onValueChange,
  onBlur,
  options,
  name,
  disabled,
  readOnly,
  invalid,
  required,
  ...rest
}: RadioGroupProps<V>) {
  const fallbackName = useId();
  return (
    <div
      role="radiogroup"
      className="nq-radio-group"
      aria-invalid={invalid || undefined}
      aria-required={required || undefined}
      onBlur={onBlur}
      {...rest}
    >
      {options.map((option) => (
        <label key={option.value} className={cx('nq-check', disabled && 'is-disabled')}>
          <input
            type="radio"
            className="nq-radio__input"
            name={name ?? fallbackName}
            checked={option.value === value}
            disabled={disabled || readOnly || option.disabled}
            onChange={() => onValueChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
