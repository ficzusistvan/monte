"use client";

import * as React from "react";
import { CdfChart, Histogram } from "./monte/components/DistributionCharts";
import { FanChart, SpaghettiChart } from "./monte/components/TimeSeriesCharts";
import { formatMoney, quantile } from "./monte/chartUtils";
import { finalValues, percentilesAtTime, type SimInputs } from "./monte/simulate";
import { useDebouncedValue } from "./monte/useDebouncedValue";
import { useSimWorker } from "./monte/useSimWorker";

const MAX_SIMULATIONS_INPUT = 100_000;

/** Taller + 16px text on small screens (tap targets + avoid iOS input zoom); compact on sm+ for desktop. */
const MONTE_FIELD_CLASS =
  "w-full min-w-0 rounded-xl border border-black/[.08] bg-transparent px-3 text-base text-zinc-950 shadow-sm transition-colors focus:outline-none focus-visible:border-sky-500 focus-visible:ring-2 focus-visible:ring-sky-500/20 dark:border-white/[.145] dark:text-zinc-50 h-11 sm:h-10 sm:text-sm";

const FORM_PAIR_GRID = "grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3";

function clampNumber(n: number, fallback: number) {
  return Number.isFinite(n) ? n : fallback;
}

/** Parse form text for simulation; empty or incomplete typing falls back so inputs stay editable. */
function parseNumString(raw: string, fallback: number): number {
  const t = raw.trim();
  if (t === "" || t === "." || t === "-" || t === "-.") return fallback;
  const n = Number(t);
  return Number.isFinite(n) ? n : fallback;
}

function parseSeedString(raw: string): number | undefined {
  const t = raw.trim();
  if (t === "") return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

function parseTargets(input: string) {
  return input
    .split(/[,;\n]/g)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number(s.replaceAll("_", "")))
    .filter((n) => Number.isFinite(n) && n > 0);
}

/** Probability that final value ≥ target (sorted finals). */
function probAtLeast(sorted: number[], target: number): number {
  const n = sorted.length;
  if (n === 0) return 0;
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! < target) lo = mid + 1;
    else hi = mid;
  }
  return 1 - lo / n;
}

type MonteFormState = {
  startDate: string;
  endDate: string;
  initialAmount: string;
  monthlySavings: string;
  expectedAnnualReturn: string;
  annualVolatility: string;
  annualInflation: string;
  simulations: string;
  seed: string;
  targets: string;
  showNominal: boolean;
};

function buildSimulationInputs(form: MonteFormState): SimInputs {
  return {
    startDate: form.startDate,
    endDate: form.endDate,
    initialAmount: clampNumber(parseNumString(form.initialAmount, 0), 0),
    monthlySavings: clampNumber(parseNumString(form.monthlySavings, 0), 0),
    expectedAnnualReturn: clampNumber(parseNumString(form.expectedAnnualReturn, 0), 0),
    annualVolatility: clampNumber(parseNumString(form.annualVolatility, 0.2), 0.2),
    annualInflation: clampNumber(parseNumString(form.annualInflation, 0.02), 0.02),
    contributionTiming: "start",
    simulations: Math.min(
      MAX_SIMULATIONS_INPUT,
      Math.max(100, Math.floor(parseNumString(form.simulations, 5000))),
    ),
    seed: parseSeedString(form.seed),
  };
}

export default function Home() {
  const [form, setForm] = React.useState(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const start = `${yyyy}-${mm}-01`;
    const end = `${yyyy + 25}-${mm}-01`;

    return {
      startDate: start,
      endDate: end,
      initialAmount: "25000",
      monthlySavings: "1000",
      expectedAnnualReturn: "0.07",
      annualVolatility: "0.2",
      annualInflation: "0.02",
      simulations: "5000",
      seed: "42",
      targets: "1000000",
      showNominal: false,
    };
  });

  const debouncedForm = useDebouncedValue(form, 220);

  const simulationInputKey = React.useMemo(
    () =>
      [
        debouncedForm.startDate,
        debouncedForm.endDate,
        debouncedForm.initialAmount,
        debouncedForm.monthlySavings,
        debouncedForm.expectedAnnualReturn,
        debouncedForm.annualVolatility,
        debouncedForm.annualInflation,
        debouncedForm.simulations,
        debouncedForm.seed,
      ].join("\0"),
    [
      debouncedForm.startDate,
      debouncedForm.endDate,
      debouncedForm.initialAmount,
      debouncedForm.monthlySavings,
      debouncedForm.expectedAnnualReturn,
      debouncedForm.annualVolatility,
      debouncedForm.annualInflation,
      debouncedForm.simulations,
      debouncedForm.seed,
    ],
  );

  const inputs = React.useMemo(
    () => buildSimulationInputs(debouncedForm),
    // `simulationInputKey` mirrors every field read by `buildSimulationInputs` (targets/checkbox excluded).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [simulationInputKey],
  );

  const { sim, pending } = useSimWorker(inputs);

  const targets = React.useMemo(() => parseTargets(form.targets), [form.targets]);

  const series = React.useMemo(() => {
    if (!sim) return [];
    return form.showNominal ? sim.pathsNominal : sim.pathsReal;
  }, [sim, form.showNominal]);

  const dates = React.useMemo(() => (sim ? sim.months.map((m) => m.date) : []), [sim]);

  const pct = React.useMemo(() => {
    if (!sim || series.length === 0) {
      return { p10: [], p25: [], p50: [], p75: [], p90: [] };
    }
    const rows = percentilesAtTime(series, [0.1, 0.25, 0.5, 0.75, 0.9]);
    return {
      p10: rows.map((r) => r["0.1"]),
      p25: rows.map((r) => r["0.25"]),
      p50: rows.map((r) => r["0.5"]),
      p75: rows.map((r) => r["0.75"]),
      p90: rows.map((r) => r["0.9"]),
    };
  }, [sim, series]);

  const spaghetti = React.useMemo(() => series.slice(0, Math.min(60, series.length)), [series]);
  const finalsSorted = React.useMemo(() => finalValues(series), [series]);

  const chartsUpdating =
    pending ||
    JSON.stringify({
      startDate: form.startDate,
      endDate: form.endDate,
      initialAmount: form.initialAmount,
      monthlySavings: form.monthlySavings,
      expectedAnnualReturn: form.expectedAnnualReturn,
      annualVolatility: form.annualVolatility,
      annualInflation: form.annualInflation,
      simulations: form.simulations,
      seed: form.seed,
    }) !==
      JSON.stringify({
        startDate: debouncedForm.startDate,
        endDate: debouncedForm.endDate,
        initialAmount: debouncedForm.initialAmount,
        monthlySavings: debouncedForm.monthlySavings,
        expectedAnnualReturn: debouncedForm.expectedAnnualReturn,
        annualVolatility: debouncedForm.annualVolatility,
        annualInflation: debouncedForm.annualInflation,
        simulations: debouncedForm.simulations,
        seed: debouncedForm.seed,
      });

  const resultSummary = React.useMemo(() => {
    const n = finalsSorted.length;
    if (n === 0 || !sim) return null;

    const monthSteps = Math.max(0, sim.months.length - 1);
    const years = monthSteps / 12;
    const endDateLabel = sim.months[sim.months.length - 1]?.date ?? form.endDate;

    const p10 = quantile(finalsSorted, 0.1);
    const p25 = quantile(finalsSorted, 0.25);
    const p50 = quantile(finalsSorted, 0.5);
    const p75 = quantile(finalsSorted, 0.75);
    const p90 = quantile(finalsSorted, 0.9);
    const lo = finalsSorted[0]!;
    const hi = finalsSorted[n - 1]!;

    const targetRows = targets.map((t) => ({
      value: t,
      prob: probAtLeast(finalsSorted, t),
    }));

    const sum = finalsSorted.reduce((a, v) => a + v, 0);
    const mean = sum / n;

    return {
      n,
      monthSteps,
      years,
      endDateLabel,
      p10,
      p25,
      p50,
      p75,
      p90,
      lo,
      hi,
      mean,
      targetRows,
    };
  }, [finalsSorted, sim, form.endDate, targets]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden bg-zinc-50 font-sans dark:bg-black">
      <div className="mx-auto w-full min-w-0 max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              Horizon
            </h1>
            <p className="mt-1 text-base font-medium text-zinc-700 dark:text-zinc-300">
              Monte Carlo savings lab
            </p>
          </div>
          <p className="max-w-3xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            <span className="font-medium text-zinc-800 dark:text-zinc-200">What it does.</span> You describe a
            savings plan—dates, starting balance, monthly contributions, expected return, volatility, and
            inflation—and this app simulates many possible market paths. Instead of one “forecast number,” you get
            ranges (percentiles), example paths, and probabilities for goals you care about. Contributions are
            applied at the <span className="font-medium">start</span> of each month; monthly returns are{" "}
            <span className="font-medium">normal</span> with your annual volatility. Charts use{" "}
            <span className="font-medium">{form.showNominal ? "nominal" : "real (inflation-adjusted)"}</span>{" "}
            dollars unless you switch to nominal.
          </p>
        </div>

        <div className="mt-6 rounded-2xl border border-black/[.08] bg-white p-4 text-sm text-zinc-600 dark:border-white/[.145] dark:bg-black dark:text-zinc-400 sm:p-5">
          <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">How to read the charts</div>
          <div className="mt-2 grid gap-2 leading-6">
            <div>
              <span className="font-medium text-zinc-900 dark:text-zinc-100">Blue shaded bands</span>{" "}
              show the range where outcomes often land (inner band is tighter than the outer band).
            </div>
            <div>
              <span className="font-medium text-zinc-900 dark:text-zinc-100">Green line</span> is the{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">median</span>: half of simulations end
              above it and half below.
            </div>
            <div>
              <span className="font-medium text-zinc-900 dark:text-zinc-100">Pink markers</span> indicate your{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">targets</span> (e.g. 1,000,000), and
              the CDF shows the probability of reaching them.
            </div>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="min-w-0 rounded-2xl border border-black/[.08] bg-white p-4 dark:border-white/[.145] dark:bg-black sm:p-5">
            <div className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">Inputs</div>
            <p className="mt-2 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
              Tip: percentage-style fields use decimals. For example,{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">0.07 = 7%</span>.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 text-sm">
              <div className={FORM_PAIR_GRID}>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">Start date</span>
                  <input
                    type="date"
                    className={MONTE_FIELD_CLASS}
                    value={form.startDate}
                    onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                  />
                  <span className="text-[11px] leading-4 text-zinc-500 dark:text-zinc-500">
                    First month included in the simulation.
                  </span>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">End date</span>
                  <input
                    type="date"
                    className={MONTE_FIELD_CLASS}
                    value={form.endDate}
                    onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                  />
                  <span className="text-[11px] leading-4 text-zinc-500 dark:text-zinc-500">
                    Final month where we read the ending value.
                  </span>
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs text-zinc-600 dark:text-zinc-400">Initial amount</span>
                <input
                  inputMode="decimal"
                  className={MONTE_FIELD_CLASS}
                  value={form.initialAmount}
                  onChange={(e) => setForm((f) => ({ ...f, initialAmount: e.target.value }))}
                />
                <span className="text-[11px] leading-4 text-zinc-500 dark:text-zinc-500">
                  Your starting balance at the start date.
                </span>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs text-zinc-600 dark:text-zinc-400">Monthly savings</span>
                <input
                  inputMode="decimal"
                  className={MONTE_FIELD_CLASS}
                  value={form.monthlySavings}
                  onChange={(e) => setForm((f) => ({ ...f, monthlySavings: e.target.value }))}
                />
                <span className="text-[11px] leading-4 text-zinc-500 dark:text-zinc-500">
                  Added at the <span className="font-medium">start</span> of each month.
                </span>
              </label>

              <div className={FORM_PAIR_GRID}>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">Expected yearly return</span>
                  <input
                    inputMode="decimal"
                    className={MONTE_FIELD_CLASS}
                    value={form.expectedAnnualReturn}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, expectedAnnualReturn: e.target.value }))
                    }
                  />
                  <span className="text-[11px] leading-4 text-zinc-500 dark:text-zinc-500">
                    Average annual growth rate (e.g. 0.07 for 7%).
                  </span>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">Annual volatility</span>
                  <input
                    inputMode="decimal"
                    className={MONTE_FIELD_CLASS}
                    value={form.annualVolatility}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, annualVolatility: e.target.value }))
                    }
                  />
                  <span className="text-[11px] leading-4 text-zinc-500 dark:text-zinc-500">
                    How “bumpy” returns are. Higher means wider outcomes.
                  </span>
                </label>
              </div>

              <div className={FORM_PAIR_GRID}>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">Inflation (annual)</span>
                  <input
                    inputMode="decimal"
                    className={MONTE_FIELD_CLASS}
                    value={form.annualInflation}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, annualInflation: e.target.value }))
                    }
                  />
                  <span className="text-[11px] leading-4 text-zinc-500 dark:text-zinc-500">
                    Used to convert nominal dollars into “today’s dollars”.
                  </span>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">Simulations</span>
                  <input
                    inputMode="numeric"
                    className={MONTE_FIELD_CLASS}
                    value={form.simulations}
                    onChange={(e) => setForm((f) => ({ ...f, simulations: e.target.value }))}
                  />
                  <span className="text-[11px] leading-4 text-zinc-500 dark:text-zinc-500">
                    More runs = smoother charts, but slower (5,000–20,000 is typical).
                  </span>
                </label>
              </div>

              <div className={FORM_PAIR_GRID}>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">Seed (optional)</span>
                  <input
                    inputMode="numeric"
                    className={MONTE_FIELD_CLASS}
                    value={form.seed}
                    onChange={(e) => setForm((f) => ({ ...f, seed: e.target.value }))}
                  />
                  <span className="text-[11px] leading-4 text-zinc-500 dark:text-zinc-500">
                    Set a number to make results repeatable.
                  </span>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">Targets (comma separated)</span>
                  <input
                    className={MONTE_FIELD_CLASS}
                    value={form.targets}
                    onChange={(e) => setForm((f) => ({ ...f, targets: e.target.value }))}
                    placeholder="1000000, 1500000"
                  />
                  <span className="text-[11px] leading-4 text-zinc-500 dark:text-zinc-500">
                    Goals to highlight on the distribution/CDF (e.g. 1000000).
                  </span>
                </label>
              </div>

              <label className="mt-1 flex min-h-11 cursor-pointer items-start gap-3 text-xs leading-snug text-zinc-600 sm:min-h-0 sm:items-center dark:text-zinc-400">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0 rounded border-zinc-400 text-sky-600 focus:ring-2 focus:ring-sky-500/40 sm:mt-0 sm:size-4"
                  checked={form.showNominal}
                  onChange={(e) => setForm((f) => ({ ...f, showNominal: e.target.checked }))}
                />
                <span>Show nominal dollars (uncheck for real/inflation-adjusted)</span>
              </label>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-2 grid grid-cols-1 gap-4">
            {chartsUpdating ? (
              <div
                className="rounded-xl border border-sky-500/25 bg-sky-50 px-3 py-2 text-xs text-sky-900 dark:border-sky-500/30 dark:bg-sky-950/40 dark:text-sky-100"
                role="status"
                aria-live="polite"
              >
                {pending && !sim
                  ? "Running simulation…"
                  : "Updating charts to match your inputs…"}
              </div>
            ) : null}

            {!sim ? (
              <div className="grid gap-4">
                <div className="h-[300px] animate-pulse rounded-2xl bg-zinc-200/80 dark:bg-zinc-800/80" />
                <div className="h-[260px] animate-pulse rounded-2xl bg-zinc-200/80 dark:bg-zinc-800/80" />
              </div>
            ) : (
              <div
                className={`grid grid-cols-1 gap-4 transition-opacity duration-200 ${
                  chartsUpdating ? "opacity-60" : "opacity-100"
                }`}
              >
                <div className="grid gap-2">
                  <FanChart
                    dates={dates}
                    title="Outcome fan chart (P10–P90)"
                    bands={[
                      { low: pct.p10, high: pct.p90, color: "#0284c7", opacity: 0.1 },
                      { low: pct.p25, high: pct.p75, color: "#0284c7", opacity: 0.16 },
                    ]}
                    lines={[{ y: pct.p50, color: "#10b981", width: 2.5, opacity: 0.95 }]}
                    yLabel={form.showNominal ? "Nominal" : "Real"}
                  />
                  <p className="px-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                    This chart summarizes uncertainty over time. The{" "}
                    <span className="font-medium">outer blue band</span> is the 10th–90th percentile range (8 out of 10
                    simulations land inside it). The <span className="font-medium">inner band</span> is 25th–75th. The{" "}
                    <span className="font-medium">green line</span> is the median.
                  </p>
                </div>

                <div className="grid gap-2">
                  <SpaghettiChart dates={dates} paths={spaghetti} title="Sample paths" />
                  <p className="px-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                    Each thin line is one possible future. This helps you see the “shape” of variability (smooth growth,
                    drawdowns, and how wide outcomes spread) rather than just summary bands.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        <div
          className={`mt-4 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 transition-opacity duration-200 ${
            !sim ? "opacity-100" : chartsUpdating ? "opacity-60" : "opacity-100"
          }`}
        >
          {!sim ? (
            <>
              <div className="h-[260px] animate-pulse rounded-2xl bg-zinc-200/80 dark:bg-zinc-800/80" />
              <div className="h-[260px] animate-pulse rounded-2xl bg-zinc-200/80 dark:bg-zinc-800/80" />
            </>
          ) : (
            <>
              <div className="grid gap-2">
                <Histogram valuesSorted={finalsSorted} title="Final value distribution" targets={targets} />
                <p className="px-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                  This is a snapshot at the end date. Taller bars mean more simulations ended in that range. The vertical{" "}
                  <span className="font-medium">green</span> line is the median final value;{" "}
                  <span className="font-medium">pink</span> lines are your target(s).
                </p>
              </div>
              <div className="grid gap-2">
                <CdfChart valuesSorted={finalsSorted} title="Final value CDF" targets={targets} />
                <p className="px-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                  The CDF shows the full “probability curve” of final outcomes. For any value on the x-axis, the y-axis is
                  the share of simulations that finished at or below it. For targets, we also show{" "}
                  <span className="font-medium">P(final ≥ target)</span>.
                </p>
              </div>
            </>
          )}
        </div>

        {resultSummary ? (
          <section
            className="mt-8 rounded-2xl border border-black/[.08] bg-white p-4 text-sm leading-7 text-zinc-700 dark:border-white/[.145] dark:bg-black dark:text-zinc-300 sm:p-5"
            aria-labelledby="results-summary-heading"
          >
            <h2
              id="results-summary-heading"
              className="text-base font-semibold text-zinc-950 dark:text-zinc-50"
            >
              Results summary
            </h2>
            <p className="mt-3">
              We ran{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {resultSummary.n.toLocaleString()}
              </span>{" "}
              independent simulations from{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">{form.startDate}</span>{" "}
              to{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {resultSummary.endDateLabel}
              </span>{" "}
              ({resultSummary.monthSteps.toLocaleString()} monthly steps, about{" "}
              {resultSummary.years.toFixed(1)} years). Values below are{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {form.showNominal ? "nominal" : "real (inflation-adjusted)"}
              </span>{" "}
              dollars at the end date.
            </p>
            <p className="mt-3">
              The <span className="font-medium text-zinc-900 dark:text-zinc-100">median</span> ending
              balance is{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {formatMoney(resultSummary.p50)}
              </span>
              . In the middle 50% of outcomes, balances fall between{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {formatMoney(resultSummary.p25)}
              </span>{" "}
              and{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {formatMoney(resultSummary.p75)}
              </span>{" "}
              (25th to 75th percentile). The middle 80% span is roughly{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {formatMoney(resultSummary.p10)}
              </span>{" "}
              to{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {formatMoney(resultSummary.p90)}
              </span>{" "}
              (10th to 90th percentile). Across all runs, the{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">lowest</span> ending value
              was {formatMoney(resultSummary.lo)} and the{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">highest</span> was{" "}
              {formatMoney(resultSummary.hi)}. The{" "}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">average</span> (mean)
              ending balance is {formatMoney(resultSummary.mean)}.
            </p>
            {resultSummary.targetRows.length > 0 ? (
              <p className="mt-3">
                For your targets:{" "}
                {resultSummary.targetRows.map(({ value, prob }, i) => (
                  <span key={value}>
                    {i > 0 ? " " : ""}
                    about{" "}
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {(prob * 100).toFixed(1)}%
                    </span>{" "}
                    of simulations ended at or above{" "}
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {formatMoney(value)}
                    </span>
                    {i < resultSummary.targetRows.length - 1 ? ";" : "."}
                  </span>
                ))}
              </p>
            ) : null}
            <p className="mt-4 text-xs leading-5 text-zinc-500 dark:text-zinc-500">
              These numbers depend on the assumed return and volatility; they are estimates, not
              guarantees.
            </p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
