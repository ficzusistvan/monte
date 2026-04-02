"use client";

import * as React from "react";
import { niceDomain, pathFromPoints, scaleLinear } from "../chartUtils";
import { ResponsiveSvg } from "./ResponsiveSvg";

type Band = { low: number[]; high: number[]; color: string; opacity?: number };
type Line = { y: number[]; color: string; width?: number; opacity?: number };

function extentMany(series: number[][]) {
  let minV = Infinity;
  let maxV = -Infinity;
  for (const s of series) {
    for (const v of s) {
      if (!Number.isFinite(v)) continue;
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
  }
  if (minV === Infinity || maxV === -Infinity) return [0, 1] as [number, number];
  return [minV, maxV] as [number, number];
}

function xTicks(n: number, maxTicks = 6) {
  if (n <= 1) return [0];
  const step = Math.max(1, Math.round((n - 1) / (maxTicks - 1)));
  const ticks = [];
  for (let i = 0; i < n; i += step) ticks.push(i);
  if (ticks[ticks.length - 1] !== n - 1) ticks.push(n - 1);
  return ticks;
}

export function FanChart({
  dates,
  bands,
  lines,
  title,
  yLabel,
}: {
  dates: string[];
  bands: Band[];
  lines: Line[];
  title: string;
  yLabel?: string;
}) {
  const n = dates.length;
  if (n === 0) {
    return (
      <div className="rounded-2xl border border-black/[.08] bg-white p-4 sm:p-5 dark:border-white/[.145] dark:bg-black">
        <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{title}</div>
        <div className="mt-3 flex h-[300px] items-center justify-center rounded-xl bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
          No data to plot.
        </div>
      </div>
    );
  }
  const ySeries: number[][] = [];
  for (const b of bands) ySeries.push(b.low, b.high);
  for (const l of lines) ySeries.push(l.y);
  const [yMin, yMax] = niceDomain(extentMany(ySeries), 0.08);

  return (
    <div className="rounded-2xl border border-black/[.08] bg-white p-4 sm:p-5 dark:border-white/[.145] dark:bg-black">
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{title}</div>
        {yLabel ? (
          <div className="text-xs text-zinc-500 dark:text-zinc-400">{yLabel}</div>
        ) : null}
      </div>
      <div className="mt-3">
        <ResponsiveSvg
          height={300}
          className="rounded-xl bg-zinc-50 dark:bg-zinc-950"
        >
          {({ width, height }) => {
            const m = { l: 44, r: 12, t: 14, b: 34 };
            const iw = Math.max(1, width - m.l - m.r);
            const ih = Math.max(1, height - m.t - m.b);
            const x = scaleLinear([0, n - 1], [m.l, m.l + iw]);
            const y = scaleLinear([yMin, yMax], [m.t + ih, m.t]);

            const ticksX = xTicks(n, 6);
            const ticksY = 5;
            const yTickVals = Array.from({ length: ticksY }, (_, i) => yMin + ((yMax - yMin) * i) / (ticksY - 1));

            return (
              <>
                {/* grid */}
                {yTickVals.map((v) => (
                  <line
                    key={v}
                    x1={m.l}
                    x2={m.l + iw}
                    y1={y(v)}
                    y2={y(v)}
                    stroke="currentColor"
                    className="text-black/[.06] dark:text-white/[.08]"
                  />
                ))}
                {ticksX.map((t) => (
                  <line
                    key={t}
                    x1={x(t)}
                    x2={x(t)}
                    y1={m.t}
                    y2={m.t + ih}
                    stroke="currentColor"
                    className="text-black/[.04] dark:text-white/[.06]"
                  />
                ))}

                {/* bands (draw widest first) */}
                {bands.map((b, idx) => {
                  const ptsLow = b.low.map((v, i) => ({ x: x(i), y: y(v) }));
                  const ptsHigh = b.high.map((v, i) => ({ x: x(i), y: y(v) })).reverse();
                  const d = `${pathFromPoints(ptsLow)} L ${ptsHigh[0]!.x} ${ptsHigh[0]!.y} ${ptsHigh.length > 1 ? " " : ""}${ptsHigh
                    .slice(1)
                    .map((p) => `L ${p.x} ${p.y}`)
                    .join(" ")} Z`;
                  return (
                    <path
                      key={idx}
                      d={d}
                      fill={b.color}
                      fillOpacity={b.opacity ?? 0.12}
                      stroke="none"
                    />
                  );
                })}

                {/* lines */}
                {lines.map((l, idx) => {
                  const pts = l.y.map((v, i) => ({ x: x(i), y: y(v) }));
                  return (
                    <path
                      key={idx}
                      d={pathFromPoints(pts)}
                      fill="none"
                      stroke={l.color}
                      strokeWidth={l.width ?? 2}
                      opacity={l.opacity ?? 1}
                    />
                  );
                })}

                {/* axes labels */}
                {ticksX.map((t) => (
                  <text
                    key={t}
                    x={x(t)}
                    y={m.t + ih + 22}
                    textAnchor="middle"
                    fontSize="10"
                    fill="currentColor"
                    className="text-zinc-500 dark:text-zinc-400"
                  >
                    {dates[t]?.slice(0, 7)}
                  </text>
                ))}
                {yTickVals.map((v) => (
                  <text
                    key={v}
                    x={m.l - 8}
                    y={y(v) + 3}
                    textAnchor="end"
                    fontSize="10"
                    fill="currentColor"
                    className="text-zinc-500 dark:text-zinc-400"
                  >
                    {Math.round(v).toLocaleString()}
                  </text>
                ))}
              </>
            );
          }}
        </ResponsiveSvg>
      </div>
    </div>
  );
}

export function SpaghettiChart({
  dates,
  paths,
  title,
}: {
  dates: string[];
  paths: number[][];
  title: string;
}) {
  const n = dates.length;
  if (n === 0) {
    return (
      <div className="rounded-2xl border border-black/[.08] bg-white p-4 sm:p-5 dark:border-white/[.145] dark:bg-black">
        <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{title}</div>
        <div className="mt-3 flex h-[260px] items-center justify-center rounded-xl bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
          No data to plot.
        </div>
      </div>
    );
  }
  const [yMin, yMax] = niceDomain(extentMany(paths), 0.08);

  return (
    <div className="rounded-2xl border border-black/[.08] bg-white p-4 sm:p-5 dark:border-white/[.145] dark:bg-black">
      <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{title}</div>
      <div className="mt-3">
        <ResponsiveSvg height={260} className="rounded-xl bg-zinc-50 dark:bg-zinc-950">
          {({ width, height }) => {
            const m = { l: 44, r: 12, t: 14, b: 30 };
            const iw = Math.max(1, width - m.l - m.r);
            const ih = Math.max(1, height - m.t - m.b);
            const x = scaleLinear([0, n - 1], [m.l, m.l + iw]);
            const y = scaleLinear([yMin, yMax], [m.t + ih, m.t]);
            const ticksX = xTicks(n, 6);

            return (
              <>
                {paths.map((p, idx) => {
                  const pts = p.map((v, i) => ({ x: x(i), y: y(v) }));
                  return (
                    <path
                      key={idx}
                      d={pathFromPoints(pts)}
                      fill="none"
                      stroke="currentColor"
                      className="text-sky-600 dark:text-sky-400"
                      strokeWidth={1}
                      opacity={0.25}
                    />
                  );
                })}
                {ticksX.map((t) => (
                  <text
                    key={t}
                    x={x(t)}
                    y={m.t + ih + 22}
                    textAnchor="middle"
                    fontSize="10"
                    fill="currentColor"
                    className="text-zinc-500 dark:text-zinc-400"
                  >
                    {dates[t]?.slice(0, 7)}
                  </text>
                ))}
              </>
            );
          }}
        </ResponsiveSvg>
      </div>
    </div>
  );
}

