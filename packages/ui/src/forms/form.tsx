import { type CSSProperties, type ReactNode, useEffect, useId, useRef } from 'react';
import { cx } from '../hooks/cx';
import type { ControlProps } from '../inputs/control';
import { uiMessages } from '../messages';
import { Alert } from '../primitives/misc';
import { useMessages } from '../provider/context';
import type { RuleError } from './rules';
import type { FormApi } from './use-form';

export interface FormProps<T extends object> {
  form: FormApi<T>;
  children: ReactNode;
  /** Columns on wide containers. Narrow ones always get one. */
  columns?: 1 | 2 | 3;
  id?: string;
  'aria-label'?: string;
}

export function Form<T extends object>({ form, children, columns = 1, ...rest }: FormProps<T>) {
  const t = useMessages(uiMessages);
  const element = useRef<HTMLFormElement>(null);
  const focusError = useRef(false);

  // After a failed submit, take the person to the first thing to fix.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each submit replaces `errors`
  useEffect(() => {
    if (!focusError.current || form.isSubmitting) return;
    focusError.current = false;
    element.current
      ?.querySelector<HTMLElement>('input[aria-invalid], textarea[aria-invalid]')
      ?.focus();
  }, [form.errors, form.isSubmitting]);

  return (
    <form
      ref={element}
      noValidate
      className="nq-form"
      style={{ '--nq-form-columns': columns } as CSSProperties}
      onSubmit={(event) => {
        event.preventDefault();
        // React bubbles submits through portals and dialogs: do not submit an outer form.
        event.stopPropagation();
        focusError.current = true;
        void form.submit();
      }}
      {...rest}
    >
      {form.submitError !== null && <Alert>{form.submitError || t('ui.submitFailed')}</Alert>}
      <div className="nq-form__fields">{children}</div>
    </form>
  );
}

export interface FieldShellProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: RuleError | null | undefined;
  required?: boolean;
  /** Columns to span in a multi-column form. */
  span?: 1 | 2 | 3;
  children(ids: { id: string; describedBy: string | undefined }): ReactNode;
}

/** Label, hint and error around any control. Use `Field` inside a form. */
export function FieldShell({ label, hint, error, required, span, children }: FieldShellProps) {
  const t = useMessages(uiMessages);
  const id = useId();
  const message = typeof error === 'object' && error ? t(error.key, error.values) : error;
  const describedBy =
    [message && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cx('nq-field', span && span > 1 && `nq-field--span-${span}`)}>
      <label className="nq-field__label" htmlFor={id}>
        {label}
        {required && (
          <span className="nq-field__required" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children({ id, describedBy })}
      {message && (
        <p id={`${id}-error`} className="nq-field__error">
          {message}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="nq-field__hint">
          {hint}
        </p>
      )}
    </div>
  );
}

export interface FieldProps<T extends object, K extends keyof T & string> {
  form: FormApi<T>;
  name: K;
  label: ReactNode;
  hint?: ReactNode;
  span?: 1 | 2 | 3;
  /** Receives everything an input needs: `{(field) => <TextField {...field} />}`. */
  children(control: ControlProps<T[K]>): ReactNode;
}

export function Field<T extends object, K extends keyof T & string>({
  form,
  name,
  label,
  hint,
  span,
  children,
}: FieldProps<T, K>) {
  const required = form.isRequired(name);
  const error = form.errors[name];
  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      required={required}
      {...(span ? { span } : {})}
    >
      {({ id, describedBy }) =>
        children({
          id,
          name,
          value: form.values[name],
          onValueChange: (value) => form.setValue(name, value),
          onBlur: () => form.touch(name),
          invalid: Boolean(error),
          required,
          // Not disabled: that would throw keyboard focus back to the top of the page.
          readOnly: form.isSubmitting,
          ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        })
      }
    </FieldShell>
  );
}
