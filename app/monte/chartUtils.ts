export type Point = { x: number; y: number };

export function niceDomain([minV, maxV]: [number, number], padding = 0.05): [number, number] {
  if (!Number.isFinite(minV) || !Number.isFinite(maxV)) return [0, 1];
  if (minV === maxV) {
    const d = Math.abs(minV || 1);
    return [minV - d * 0.1, maxV + d * 0.1];
  }
  const span = maxV - minV;
  const pad = span * padding;
  return [minV - pad, maxV + pad];
}

export function scaleLinear(domain: [number, number], range: [number, number]) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0;
  if (!Number.isFinite(span) || span === 0) {
    const mid = (r0 + r1) / 2;
    return () => mid;
  }
  const m = (r1 - r0) / span;
  return (v: number) => {
    if (!Number.isFinite(v)) return (r0 + r1) / 2;
    return r0 + (v - d0) * m;
  };
}

export function pathFromPoints(pts: Point[]) {
  if (pts.length === 0) return "";
  let d = `M ${pts[0]!.x} ${pts[0]!.y}`;
  for (let i = 1; i < pts.length; i++) d += ` L ${pts[i]!.x} ${pts[i]!.y}`;
  return d;
}

export function quantile(sorted: number[], p: number) {
  const finite = sorted.filter(Number.isFinite).sort((a, b) => a - b);
  if (finite.length === 0) return NaN;
  const n = finite.length;
  const idx = (n - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const w = idx - lo;
  return lo === hi ? finite[lo]! : finite[lo]! * (1 - w) + finite[hi]! * w;
}

export function formatMoney(n: number, currency = "USD") {
  if (!Number.isFinite(n)) return "";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

