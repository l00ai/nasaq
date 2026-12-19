import { createArraySource } from '@nasaq/core';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  DateField,
  email,
  Field,
  Form,
  min,
  NasaqProvider,
  NumberField,
  parseDateText,
  parseNumber,
  required,
  Select,
  TextField,
  useConfirm,
  useForm,
  useLoad,
} from '.';

describe('parsing', () => {
  it('reads Arabic and grouped numbers', () => {
    expect(parseNumber('١٬٢٣٤٫٥')).toBe(1234.5);
    expect(parseNumber('-1,000')).toBe(-1000);
    expect(parseNumber('12abc')).toBeNull();
  });

  it('reads day-first and ISO dates, rejecting impossible ones', () => {
    expect(parseDateText('٣١/١/٢٠٢٦')).toBe('2026-01-31');
    expect(parseDateText('2026-1-5')).toBe('2026-01-05');
    expect(parseDateText('31/2/2026')).toBeNull();
  });
});

describe('inputs', () => {
  it('formats a number on blur and restores the value after unreadable text', async () => {
    const user = userEvent.setup();
    function Example() {
      const [value, setValue] = useState<number | null>(5);
      return <NumberField aria-label="n" value={value} onValueChange={setValue} max={5000} />;
    }
    render(<Example />);
    const input = screen.getByLabelText<HTMLInputElement>('n');
    await user.clear(input);
    await user.type(input, '1234.5');
    expect(input.value).toBe('1234.5');
    await user.tab();
    expect(input.value).toBe('1,234.5');
    await user.clear(input);
    await user.type(input, '9999');
    await user.tab();
    expect(input.value).toBe('5,000');
  });

  it('filters and picks an option with the keyboard', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Select
        aria-label="city"
        value={null}
        onValueChange={onChange}
        options={[
          { value: 1, label: 'عمّان' },
          { value: 2, label: 'إربد' },
        ]}
      />,
    );
    await user.type(screen.getByLabelText('city'), 'اربد');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith(2);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('picks a day from the calendar', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DateField aria-label="d" value="2026-01-05" onValueChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'Open calendar' }));
    await user.click(screen.getByRole('button', { name: 'Tuesday, January 20, 2026' }));
    expect(onChange).toHaveBeenCalledWith('2026-01-20');
  });
});

describe('form', () => {
  function Example({ onSubmit }: { onSubmit(values: object): void | Promise<void> }) {
    const form = useForm({
      initialValues: { name: '', email: '', age: null as number | null },
      rules: { name: [required()], email: [email()], age: [min(18)] },
      onSubmit,
    });
    return (
      <Form form={form} aria-label="form">
        <Field form={form} name="name" label="Name">
          {(field) => <TextField {...field} />}
        </Field>
        <Field form={form} name="email" label="Email">
          {(field) => <TextField {...field} />}
        </Field>
        <Field form={form} name="age" label="Age">
          {(field) => <NumberField {...field} />}
        </Field>
        <button type="submit">Save</button>
      </Form>
    );
  }

  it('blocks an invalid submit, focuses the error and submits once fixed', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Example onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText('Email'), 'nope');
    await user.click(screen.getByText('Save'));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('This field is required')).toBeTruthy();
    expect(screen.getByText('Enter a valid email address')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(/Name/)));
    await user.type(screen.getByLabelText(/Name/), 'Sara');
    await user.type(screen.getByLabelText('Email'), '@x.co');
    await user.click(screen.getByText('Save'));
    await waitFor(() =>
      expect(onSubmit.mock.calls[0]?.[0]).toEqual({ name: 'Sara', email: 'nope@x.co', age: null }),
    );
  });

  it('shows a server failure and keeps what was typed', async () => {
    const user = userEvent.setup();
    render(
      <Example
        onSubmit={() => {
          throw new Error('Name is taken');
        }}
      />,
    );
    await user.type(screen.getByLabelText(/Name/), 'Sara');
    await user.click(screen.getByText('Save'));
    expect((await screen.findByRole('alert')).textContent).toContain('Name is taken');
    expect(screen.getByLabelText<HTMLInputElement>(/Name/).value).toBe('Sara');
  });
});

describe('provider', () => {
  it('sets language and direction, and resolves confirm()', async () => {
    const user = userEvent.setup();
    const answers: boolean[] = [];
    function Example() {
      const confirm = useConfirm();
      return (
        <button type="button" onClick={async () => answers.push(await confirm({ title: '؟' }))}>
          ask
        </button>
      );
    }
    render(
      <NasaqProvider defaults={{ locale: 'ar' }}>
        <Example />
      </NasaqProvider>,
    );
    expect(document.documentElement.dir).toBe('rtl');
    await user.click(screen.getByText('ask'));
    await user.click(screen.getByText('تأكيد'));
    await waitFor(() => expect(answers).toEqual([true]));
  });
});

describe('embedded provider', () => {
  it('follows the host and leaves the document alone', () => {
    document.documentElement.lang = 'fr';
    delete document.documentElement.dataset.theme;
    const view = (theme: 'light' | 'dark') => (
      <NasaqProvider embedded settings={{ locale: 'ar', theme }}>
        <DateField aria-label="d" value={null} onValueChange={() => {}} />
      </NasaqProvider>
    );
    const { rerender } = render(view('light'));
    const root = document.querySelector('.nq-root') as HTMLElement;
    expect([root.dir, root.dataset.theme]).toEqual(['rtl', 'light']);
    rerender(view('dark'));
    expect(root.dataset.theme).toBe('dark');
    expect(document.documentElement.lang).toBe('fr');
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });
});

describe('useLoad', () => {
  it('reloads after a mutation', async () => {
    const source = createArraySource([{ id: 1 }], { key: 'id' });
    const { result } = renderHook(() => useLoad(source));
    await waitFor(() => expect(result.current.totalCount).toBe(1));
    await act(async () => {
      await source.insert?.({ id: 2 });
    });
    await waitFor(() => expect(result.current.totalCount).toBe(2));
  });

  it('ignores a slow response that was superseded', async () => {
    const pending: ((count: number) => void)[] = [];
    const source = {
      keyOf: () => 0,
      subscribe: () => () => {},
      load: () =>
        new Promise<{ data: never[]; totalCount: number }>((resolve) => {
          pending.push((totalCount) => resolve({ data: [], totalCount }));
        }),
    };
    const { result, rerender } = renderHook(({ skip }) => useLoad(source, { skip }), {
      initialProps: { skip: 0 },
    });
    rerender({ skip: 10 });
    await act(async () => {
      pending[1]?.(2);
      pending[0]?.(1);
    });
    expect(result.current.totalCount).toBe(2);
  });
});
