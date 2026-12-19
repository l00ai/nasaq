/** Start of every item, plus the total size as the last entry. */
export function cumulativeOffsets<I>(
  items: readonly I[],
  sizeOf: (item: I, index: number) => number,
): Float64Array {
  const offsets = new Float64Array(items.length + 1);
  for (let i = 0; i < items.length; i++) {
    offsets[i + 1] = (offsets[i] as number) + sizeOf(items[i] as I, i);
  }
  return offsets;
}

/** Index of the item that contains `position`, by binary search; clamped to both ends. */
export function indexAtOffset(offsets: Float64Array, position: number): number {
  let low = 0;
  let high = Math.max(0, offsets.length - 2);
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if ((offsets[middle] as number) <= position) low = middle;
    else high = middle - 1;
  }
  return low;
}
