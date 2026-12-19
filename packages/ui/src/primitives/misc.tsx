import type { ComponentProps, ReactNode } from 'react';
import { cx } from '../hooks/cx';
import { type IconLike, renderIcon } from './icon';

export function Spinner({ size = 20 }: { size?: number }) {
  return <span className="nq-spinner" style={{ width: size, height: size }} aria-hidden="true" />;
}

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export interface BadgeProps {
  tone?: Tone;
  icon?: IconLike;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', icon, children }: BadgeProps) {
  return (
    <span className={cx('nq-badge', `nq-badge--${tone}`)}>
      {icon ? renderIcon(icon, 14) : <span className="nq-badge__dot" aria-hidden="true" />}
      {children}
    </span>
  );
}

export interface CardProps extends Omit<ComponentProps<'section'>, 'title'> {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Removes inner padding for edge-to-edge content such as a grid. */
  flush?: boolean;
}

export function Card({
  title,
  description,
  actions,
  flush = false,
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <section className={cx('nq-card', flush && 'nq-card--flush', className)} {...rest}>
      {(title || actions) && (
        <header className="nq-card__header">
          <div className="nq-card__heading">
            {title && <h2 className="nq-card__title">{title}</h2>}
            {description && <p className="nq-card__description">{description}</p>}
          </div>
          {actions && <div className="nq-card__actions">{actions}</div>}
        </header>
      )}
      <div className="nq-card__body">{children}</div>
    </section>
  );
}

export interface EmptyStateProps {
  icon?: IconLike;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="nq-empty">
      {renderIcon(icon, 28)}
      <p className="nq-empty__title">{title}</p>
      {description && <p className="nq-empty__description">{description}</p>}
      {action}
    </div>
  );
}

export interface AlertProps {
  tone?: Exclude<Tone, 'neutral'>;
  children: ReactNode;
  action?: ReactNode;
}

export function Alert({ tone = 'danger', children, action }: AlertProps) {
  return (
    <div className={cx('nq-alert', `nq-alert--${tone}`)} role="alert">
      {renderIcon(tone === 'success' ? 'checkCircle' : tone === 'accent' ? 'info' : 'alert', 18)}
      <div className="nq-alert__text">{children}</div>
      {action}
    </div>
  );
}
