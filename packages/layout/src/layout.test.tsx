import { NasaqProvider } from '@nasaq/ui';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type DockHandle, DockLayout, DocumentTabs, Ribbon } from '.';
import { createDockState, dropSide, resizeSide, updatePanel } from './dock-state';

const wrap = (children: React.ReactNode) =>
  render(<NasaqProvider defaults={{ locale: 'en', theme: 'light' }}>{children}</NasaqProvider>);

beforeEach(() => localStorage.clear());

describe('ribbon', () => {
  it('switches pages, runs commands and collapses', async () => {
    const user = userEvent.setup();
    const save = vi.fn();
    wrap(
      <Ribbon
        pages={[
          {
            id: 'home',
            title: 'Home',
            groups: [
              {
                id: 'g',
                title: 'File',
                items: [{ id: 'save', label: 'Save', icon: 'save', onClick: save }],
              },
            ],
          },
          { id: 'view', title: 'View', groups: [] },
        ]}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(save).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('tab', { name: 'View' }));
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Home' }).getAttribute('aria-selected')).toBe('true');
    await user.click(screen.getByLabelText('Collapse the ribbon'));
    expect(screen.queryByRole('tabpanel')).toBeNull();
  });
});

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      count {count}
    </button>
  );
}

function Documents({ onClose }: { onClose(ids: string[]): void }) {
  const [active, setActive] = useState('a');
  return (
    <DocumentTabs
      active={active}
      onActiveChange={setActive}
      onClose={onClose}
      documents={[
        { id: 'a', title: 'A', content: <Counter />, closable: false },
        { id: 'b', title: 'B', content: 'second' },
        { id: 'c', title: 'C', content: 'third' },
      ]}
    />
  );
}

describe('documents', () => {
  it('keeps the state of a document in the back and never closes a fixed one', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    wrap(<Documents onClose={onClose} />);
    await user.click(screen.getByText('count 0'));
    await user.click(screen.getByRole('tab', { name: 'B' }));
    await user.click(screen.getByRole('tab', { name: 'A' }));
    expect(screen.getByText('count 1')).toBeTruthy();
    await user.pointer({ target: screen.getByRole('tab', { name: 'B' }), keys: '[MouseRight]' });
    await user.click(screen.getByRole('menuitem', { name: 'Close others' }));
    expect(onClose).toHaveBeenCalledWith(['c']);
  });
});

describe('docking', () => {
  it('closes, reopens, auto-hides and remembers', async () => {
    const user = userEvent.setup();
    const ref = createRef<DockHandle>();
    wrap(
      <DockLayout
        ref={ref}
        storageKey="dock"
        panels={[{ id: 'nav', title: 'Navigation', content: 'tree' }]}
      >
        main
      </DockLayout>,
    );
    expect(screen.getByText('tree')).toBeTruthy();
    await user.click(screen.getByLabelText('Close Navigation'));
    expect(screen.queryByText('tree')).toBeNull();
    expect(JSON.parse(localStorage.getItem('dock') ?? '').panels.nav.open).toBe(false);
    act(() => ref.current?.show('nav'));
    await user.click(screen.getByLabelText('Auto hide'));
    expect(screen.queryByText('tree')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Navigation' }));
    expect(screen.getByText('tree')).toBeTruthy();
  });

  it('computes places with logical sides', () => {
    const area = { width: 1000, height: 600 };
    expect(dropSide({ x: 10, y: 100 }, area, false)).toBe('start');
    expect(dropSide({ x: 10, y: 100 }, area, true)).toBe('end');
    expect(dropSide({ x: 500, y: 590 }, area, true)).toBe('bottom');
    expect(dropSide({ x: 500, y: 300 }, area, true)).toBeNull();
    const state = createDockState([{ id: 'a' }]);
    expect(resizeSide(state, 'start', 5).sizes.start).toBe(140);
    expect(updatePanel(state, 'a', { place: 'end' }).front.end).toBe('a');
  });
});
