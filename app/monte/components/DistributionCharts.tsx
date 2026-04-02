"use client";

import * as React from "react";
import { formatMoney, niceDomain, pathFromPoints, quantile, scaleLinear } from "../chartUtils";
import { ResponsiveSvg } from "./ResponsiveSvg";

function extent(values: number[]) {
  let minV = Infinity;
  let maxV = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  if (minV === Infinity || maxV === -Infinity) return [0, 1] as [number, number];
  return [minV, maxV] as [number, number];
}

export function Histogram({
  valuesSorted,
  title,
  targets,
}: {
  valuesSorted: number[];
  title: string;
  targets: number[];
}) {
  const bins = 26;
  const values = valuesSorted.filter(Number.isFinite);
  const [minV, maxV] = extent(values);
  const [d0, d1] = niceDomain([minV, maxV], 0.02);
  const wSpan = d1 - d0 || 1;
  const binW = wSpan / bins;
  const counts = new Array(bins).fill(0) as number[];
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    const idx = Math.min(bins - 1, Math.max(0, Math.floor((v - d0) / binW)));
    counts[idx] += 1;
  }
  const maxC = Math.max(1, ...counts);

  const p50 = quantile(values, 0.5);
  const p10 = quantile(values, 0.1);
  const p90 = quantile(values, 0.9);

  return (
    <div className="rounded-2xl border border-black/[.08] bg-white p-4 sm:p-5 dark:border-white/[.145] dark:bg-black">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{title}</div>
        <div className="text-xs text-zinc-500 dark:text-zinc-400">
          P10 {formatMoney(p10)} · P50 {formatMoney(p50)} · P90 {formatMoney(p90)}
        </div>
      </div>
      <div className="mt-3">
        <ResponsiveSvg height={260} className="rounded-xl bg-zinc-50 dark:bg-zinc-950">
          {({ width, height }) => {
            const m = { l: 44, r: 12, t: 14, b: 34 };
            const iw = Math.max(1, width - m.l - m.r);
            const ih = Math.max(1, height - m.t - m.b);
            const x = scaleLinear([d0, d1], [m.l, m.l + iw]);
            const y = scaleLinear([0, maxC], [m.t + ih, m.t]);

            return (
              <>
                {counts.map((c, i) => {
                  const x0 = d0 + i * binW;
                  const x1 = x0 + binW;
                  const rx = x(x0);
                  const rw = Math.max(0, x(x1) - x(x0) - 1);
                  const ry = y(c);
                  const rh = m.t + ih - ry;
                  return (
                    <rect
                      key={i}
                      x={rx}
                      y={ry}
                      width={rw}
                      height={rh}
                      fill="currentColor"
                      className="text-sky-600 dark:text-sky-400"
                      opacity={0.55}
                      rx={2}
                    />
                  );
                })}

                {[{ v: p50, label: "P50" }, ...targets.filter(Number.isFinite).map((v) => ({ v, label: "Target" }))].map(
                  ({ v, label }, idx) => (
                    <g key={`${label}-${idx}`}>
                      <line
                        x1={x(v)}
                        x2={x(v)}
                        y1={m.t}
                        y2={m.t + ih}
                        stroke="currentColor"
                        className={label === "P50" ? "text-emerald-600 dark:text-emerald-400" : "text-fuchsia-600 dark:text-fuchsia-400"}
                        strokeWidth={2}
                        opacity={0.9}
                      />
                    </g>
                  ),
                )}

                <text
                  x={m.l}
                  y={m.t + ih + 22}
                  textAnchor="start"
                  fontSize="10"
                  fill="currentColor"
                  className="text-zinc-500 dark:text-zinc-400"
                >
                  {formatMoney(d0)}
                </text>
                <text
                  x={m.l + iw}
                  y={m.t + ih + 22}
                  textAnchor="end"
                  fontSize="10"
                  fill="currentColor"
                  className="text-zinc-500 dark:text-zinc-400"
                >
                  {formatMoney(d1)}
                </text>
              </>
            );
          }}
        </ResponsiveSvg>
      </div>
    </div>
  );
}

export function CdfChart({
  valuesSorted,
  title,
  targets,
}: {
  valuesSorted: number[];
  title: string;
  targets: number[];
}) {
  const finiteSorted = valuesSorted.filter(Number.isFinite).sort((a, b) => a - b);
  const n = finiteSorted.length;
  const finiteTargets = targets.filter(Number.isFinite);
  const [minV, maxV] = extent(finiteSorted);
  const [d0, d1] = niceDomain([minV, maxV], 0.02);

  const probsForTargets = finiteTargets.map((t) => {
    // P(final >= t)
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (finiteSorted[mid]! < t) lo = mid + 1;
      else hi = mid;
    }
    return 1 - lo / Math.max(1, n);
  });

  const pts =
    n <= 1
      ? []
      : finiteSorted.map((v, i) => ({
          x: v,
          y: i / (n - 1),
        }));

  return (
    <div className="rounded-2xl border border-black/[.08] bg-white p-4 sm:p-5 dark:border-white/[.145] dark:bg-black">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{title}</div>
        {finiteTargets.length ? (
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            {finiteTargets.map((t, i) => (
              <span key={t}>
                P(≥{formatMoney(t)}) {(probsForTargets[i]! * 100).toFixed(1)}%
                {i < finiteTargets.length - 1 ? " · " : ""}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <div className="mt-3">
        <ResponsiveSvg height={260} className="rounded-xl bg-zinc-50 dark:bg-zinc-950">
          {({ width, height }) => {
            const m = { l: 44, r: 12, t: 14, b: 34 };
            const iw = Math.max(1, width - m.l - m.r);
            const ih = Math.max(1, height - m.t - m.b);
            const x = scaleLinear([d0, d1], [m.l, m.l + iw]);
            const y = scaleLinear([0, 1], [m.t + ih, m.t]);

            const d = pathFromPoints(
              pts.map((p) => ({ x: x(p.x), y: y(p.y) })),
            );

            return (
              <>
                <path
                  d={d}
                  fill="none"
                  stroke="currentColor"
                  className="text-sky-600 dark:text-sky-400"
                  strokeWidth={2}
                />

                {finiteTargets.map((t, i) => (
                  <g key={t}>
                    <line
                      x1={x(t)}
                      x2={x(t)}
                      y1={m.t}
                      y2={m.t + ih}
                      stroke="currentColor"
                      className="text-fuchsia-600 dark:text-fuchsia-400"
                      strokeWidth={2}
                      opacity={0.8}
                    />
                    <text
                      x={x(t)}
                      y={m.t + 10}
                      textAnchor="middle"
                      fontSize="10"
                      fill="currentColor"
                      className="text-fuchsia-600 dark:text-fuchsia-400"
                    >
                      {(probsForTargets[i]! * 100).toFixed(0)}%
                    </text>
                  </g>
                ))}

                <text
                  x={m.l}
                  y={m.t + ih + 22}
                  textAnchor="start"
                  fontSize="10"
                  fill="currentColor"
                  className="text-zinc-500 dark:text-zinc-400"
                >
                  {formatMoney(d0)}
                </text>
                <text
                  x={m.l + iw}
                  y={m.t + ih + 22}
                  textAnchor="end"
                  fontSize="10"
                  fill="currentColor"
                  className="text-zinc-500 dark:text-zinc-400"
                >
                  {formatMoney(d1)}
                </text>
                <text
                  x={m.l - 8}
                  y={y(0) + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="currentColor"
                  className="text-zinc-500 dark:text-zinc-400"
                >
                  0%
                </text>
                <text
                  x={m.l - 8}
                  y={y(1) + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="currentColor"
                  className="text-zinc-500 dark:text-zinc-400"
                >
                  100%
                </text>
              </>
            );
          }}
        </ResponsiveSvg>
      </div>
    </div>
  );
}

