/** Round tick values that cover the data and always include zero, as bars require. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  const low = Math.min(0, min);
  const high = Math.max(0, max);
  if (high === low) return [0, 1];
  const rough = (high - low) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find((factor) => factor * power >= rough) ?? 10) * power;
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  return Array.from({ length: last - first + 1 }, (_, index) =>
    // Multiplying integers avoids the drift of repeated addition, e.g. 0.30000000000000004.
    Number(((first + index) * step).toPrecision(12)),
  );
}

export function linear(domain: [number, number], range: [number, number]) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const factor = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
  return (value: number) => r0 + (value - d0) * factor;
}

/** A bar with its data end rounded and its baseline end square. */
export function barPath(x: number, width: number, from: number, to: number, radius = 4): string {
  const height = Math.abs(to - from);
  const r = Math.min(radius, width / 2, height);
  const direction = to < from ? 1 : -1;
  return [
    `M${x} ${from}`,
    `V${to + r * direction}`,
    `Q${x} ${to} ${x + r} ${to}`,
    `H${x + width - r}`,
    `Q${x + width} ${to} ${x + width} ${to + r * direction}`,
    `V${from}Z`,
  ].join('');
}

/** A ring segment, angles in radians clockwise from twelve o'clock. */
export function arcPath(center: number, outer: number, inner: number, from: number, to: number) {
  const point = (radius: number, angle: number) =>
    `${center + radius * Math.sin(angle)} ${center - radius * Math.cos(angle)}`;
  // A full circle has identical end points, which SVG arcs cannot draw.
  const end = Math.min(to, from + Math.PI * 2 - 0.0001);
  const large = end - from > Math.PI ? 1 : 0;
  return `M${point(outer, from)}A${outer} ${outer} 0 ${large} 1 ${point(outer, end)}L${point(inner, end)}A${inner} ${inner} 0 ${large} 0 ${point(inner, from)}Z`;
}
