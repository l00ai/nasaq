import { useCallback, useRef, useState } from 'react';
import { useLatest } from '../hooks/use-latest';
import { firstError, type Rule, type RuleError } from './rules';
import { issueField, type StandardSchema } from './standard-schema';

export type FieldErrors<T> = { [K in keyof T]?: RuleError };
export type FormRules<T> = { [K in keyof T]?: readonly Rule<T[K], T>[] };

export interface SubmitHelpers<T> {
  /** Puts server-side errors next to their fields. */
  setErrors(errors: FieldErrors<T>): void;
  reset(values?: T): void;
}

export interface FormOptions<T extends object> {
  initialValues: T;
  rules?: FormRules<NoInfer<T>>;
  /** A Zod, Valibot or ArkType schema, checked after the rules pass. */
  schema?: StandardSchema;
  /** Throwing shows the error above the form and keeps what was typed. */
  onSubmit(values: NoInfer<T>, helpers: SubmitHelpers<NoInfer<T>>): void | Promise<void>;
}

export interface FormApi<T extends object> {
  values: T;
  errors: FieldErrors<T>;
  submitError: string | null;
  isDirty: boolean;
  isSubmitting: boolean;
  isRequired(name: keyof T): boolean;
  setValue<K extends keyof T>(name: K, value: T[K]): void;
  /** Validates one field; called when it loses focus. */
  touch(name: keyof T): void;
  submit(): Promise<void>;
  reset(values?: T): void;
}

export function useForm<T extends object>(options: FormOptions<T>): FormApi<T> {
  const latest = useLatest(options);
  const [initial, setInitial] = useState(options.initialValues);
  const [values, setValues] = useState(options.initialValues);
  const [errors, setErrors] = useState<FieldErrors<T>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setSubmitting] = useState(false);
  const submitting = useRef(false);
  const current = useRef(values);

  const check = useCallback(
    (name: keyof T, all: T) => firstError(latest.current.rules?.[name], all[name], all),
    [latest],
  );

  const setValue = useCallback(
    <K extends keyof T>(name: K, value: T[K]) => {
      const next = { ...current.current, [name]: value };
      current.current = next;
      setValues(next);
      // An error on screen updates as it is fixed; a new one waits until the field is left.
      setErrors((previous) => {
        if (!previous[name]) return previous;
        const { [name]: _removed, ...others } = previous;
        const error = check(name, next);
        return (error ? { ...others, [name]: error } : others) as FieldErrors<T>;
      });
    },
    [check],
  );

  const touch = useCallback(
    (name: keyof T) => {
      const error = check(name, current.current);
      if (error) setErrors((previous) => ({ ...previous, [name]: error }));
    },
    [check],
  );

  const reset = useCallback((next?: T) => {
    setInitial((previous) => {
      const base = next ?? previous;
      current.current = base;
      setValues(base);
      return base;
    });
    setErrors({});
    setSubmitError(null);
  }, []);

  const submit = useCallback(async () => {
    if (submitting.current) return;
    submitting.current = true;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const { rules, schema, onSubmit } = latest.current;
      const snapshot = current.current;
      const found: FieldErrors<T> = {};
      for (const name of Object.keys(rules ?? {}) as (keyof T)[]) {
        const error = check(name, snapshot);
        if (error) found[name] = error;
      }
      if (schema && Object.keys(found).length === 0) {
        const result = await schema['~standard'].validate(snapshot);
        for (const issue of result.issues ?? []) {
          found[issueField(issue) as keyof T] ??= issue.message;
        }
      }
      setErrors(found);
      if (Object.keys(found).length > 0) return;
      await onSubmit(snapshot, { setErrors, reset });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : '');
    } finally {
      submitting.current = false;
      setSubmitting(false);
    }
  }, [latest, check, reset]);

  const isRequired = (name: keyof T) =>
    // `required` is the only built-in rule that rejects an empty value.
    Boolean(firstError(options.rules?.[name], null as T[keyof T], values));

  return {
    values,
    errors,
    submitError,
    isDirty: values !== initial && JSON.stringify(values) !== JSON.stringify(initial),
    isSubmitting,
    isRequired,
    setValue,
    touch,
    submit,
    reset,
  };
}
