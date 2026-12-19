import type { ComponentProps } from 'react';
import { cx } from '../hooks/cx';
import { type IconLike, renderIcon } from './icon';
import { Spinner } from './misc';

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  icon?: IconLike;
  /** Shows progress and blocks repeat clicks while keeping the button's width. */
  loading?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  loading = false,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx('nq-button', `nq-button--${variant}`, `nq-button--${size}`, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size={16} /> : renderIcon(icon, 16)}
      {children}
    </button>
  );
}

export interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  /** Names the action for screen readers and the native tooltip. */
  label: string;
  icon: IconLike;
  size?: 'sm' | 'md';
  pressed?: boolean;
}

export function IconButton({
  label,
  icon,
  size = 'md',
  pressed,
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={cx('nq-icon-button', `nq-icon-button--${size}`, className)}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      {...rest}
    >
      {renderIcon(icon, size === 'sm' ? 16 : 18)}
    </button>
  );
}
