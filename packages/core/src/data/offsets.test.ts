import { expect, it } from 'vitest';
import { cumulativeOffsets, indexAtOffset } from '..';

it('finds items of different sizes', () => {
  const offsets = cumulativeOffsets([20, 20, 100, 20], (size) => size);
  expect([...offsets]).toEqual([0, 20, 40, 140, 160]);
  expect([-5, 0, 19, 20, 139, 140, 999].map((y) => indexAtOffset(offsets, y))).toEqual([
    0, 0, 0, 1, 2, 3, 3,
  ]);
  expect(
    indexAtOffset(
      cumulativeOffsets([], () => 1),
      10,
    ),
  ).toBe(0);
});
