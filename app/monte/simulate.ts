export type SimInputs = {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  initialAmount: number;
  monthlySavings: number;
  expectedAnnualReturn: number; // e.g. 0.07
  annualVolatility: number; // e.g. 0.2
  annualInflation: number; // e.g. 0.02
  contributionTiming: "start" | "end";
  simulations: number;
  seed?: number;
};

export type SimResult = {
  months: { t: number; date: string; inflationIndex: number }[];
  pathsNominal: number[][];
  pathsReal: number[][];
};

/** Prevents pathological runtimes / memory use from bad dates or counts. */
const MAX_MONTHS = 1200;
const MAX_SIMULATIONS = 100_000;
const MIN_SIMULATIONS = 1;

function clamp(n: number, lo: number, hi: number): number {
  if (!Number.isFinite(n)) return lo;
  return Math.min(hi, Math.max(lo, n));
}

function isValidYmd(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s.trim());
}

function ymdTimeUtc(ymd: string): number {
  const t = Date.parse(`${ymd.trim()}T12:00:00Z`);
  return Number.isFinite(t) ? t : NaN;
}

function normalizeDates(start: string, end: string): { start: string; end: string } {
  let s = isValidYmd(start) ? start.trim() : "2000-01-01";
  let e = isValidYmd(end) ? end.trim() : s;
  const ts = ymdTimeUtc(s);
  const te = ymdTimeUtc(e);
  if (Number.isFinite(ts) && Number.isFinite(te) && te < ts) {
    const tmp = s;
    s = e;
    e = tmp;
  }
  return { start: s, end: e };
}

function sanitizeInputs(raw: SimInputs): SimInputs {
  const { start, end } = normalizeDates(raw.startDate, raw.endDate);
  const initialAmount = clamp(raw.initialAmount, -1e15, 1e15);
  const monthlySavings = clamp(raw.monthlySavings, -1e15, 1e15);
  const expectedAnnualReturn = clamp(raw.expectedAnnualReturn, -0.9999, 1e6);
  const annualInflation = clamp(raw.annualInflation, -0.9999, 1e6);
  const annualVolatility = clamp(raw.annualVolatility, 0, 1e6);
  const sims = Math.floor(raw.simulations);
  const simulations = clamp(
    Number.isFinite(sims) ? sims : MIN_SIMULATIONS,
    MIN_SIMULATIONS,
    MAX_SIMULATIONS,
  );
  const seed =
    typeof raw.seed === "number" && Number.isFinite(raw.seed) ? raw.seed : undefined;

  return {
    startDate: start,
    endDate: end,
    initialAmount,
    monthlySavings,
    expectedAnnualReturn,
    annualVolatility,
    annualInflation,
    contributionTiming: raw.contributionTiming === "end" ? "end" : "start",
    simulations,
    seed,
  };
}

function minimalResult(): SimResult {
  return {
    months: [{ t: 0, date: "2000-01-01", inflationIndex: 1 }],
    pathsNominal: [[0]],
    pathsReal: [[0]],
  };
}

function parseYmd(ymd: string) {
  const [y, m, d] = ymd.split("-").map((v) => Number(v));
  return { y, m, d };
}

function formatYmd(y: number, m: number, d: number) {
  const mm = String(m).padStart(2, "0");
  const dd = String(d).padStart(2, "0");
  return `${y}-${mm}-${dd}`;
}

function monthDiffInclusive(startYmd: string, endYmd: string) {
  const s = parseYmd(startYmd);
  const e = parseYmd(endYmd);
  if (![s.y, s.m, s.d, e.y, e.m, e.d].every((n) => Number.isFinite(n))) return 0;
  const months = (e.y - s.y) * 12 + (e.m - s.m);
  if (!Number.isFinite(months)) return 0;
  return Math.max(0, Math.min(MAX_MONTHS, months));
}

function addMonths(startYmd: string, add: number) {
  const s = parseYmd(startYmd);
  const m0 = s.m - 1;
  const m1 = m0 + add;
  const y = s.y + Math.floor(m1 / 12);
  const m = (m1 % 12 + 12) % 12;
  // keep same day number (we only use for labels; input is expected 01 anyway)
  return formatYmd(y, m + 1, s.d);
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal01(rng: () => number) {
  // Box–Muller, cached
  let spare: number | null = null;
  return function next() {
    if (spare !== null) {
      const v = spare;
      spare = null;
      return v;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    const z0 = mag * Math.cos(2.0 * Math.PI * v);
    const z1 = mag * Math.sin(2.0 * Math.PI * v);
    spare = z1;
    return z0;
  };
}

function toMonthlyRate(annualRate: number) {
  // geometric conversion so that compounding matches annual input
  if (!Number.isFinite(annualRate)) return 0;
  const ar = clamp(annualRate, -0.9999, 1e6);
  const base = 1 + ar;
  if (base <= 0) return -0.99 / 12;
  const v = Math.pow(base, 1 / 12) - 1;
  return Number.isFinite(v) ? clamp(v, -0.99, 10) : 0;
}

function clampMonthlyReturn(r: number) {
  // arithmetic return can't be <= -100%
  if (!Number.isFinite(r)) return 0;
  return Math.max(-0.99, Math.min(10, r));
}

function runSimulationCore(inputs: SimInputs): SimResult {
  const monthsN = monthDiffInclusive(inputs.startDate, inputs.endDate);
  const months = new Array(monthsN + 1);

  const monthlyInfl = toMonthlyRate(inputs.annualInflation);
  let inflIndex = 1;
  for (let t = 0; t <= monthsN; t++) {
    if (t > 0) inflIndex *= 1 + monthlyInfl;
    if (!Number.isFinite(inflIndex) || inflIndex <= 0) inflIndex = 1e-6;
    months[t] = { t, date: addMonths(inputs.startDate, t), inflationIndex: inflIndex };
  }

  const rng =
    typeof inputs.seed === "number" ? mulberry32(inputs.seed) : () => Math.random();
  const nextZ = normal01(rng);

  const muM = toMonthlyRate(inputs.expectedAnnualReturn);
  const sigmaM = inputs.annualVolatility / Math.sqrt(12);
  const sigmaSafe = Number.isFinite(sigmaM) ? sigmaM : 0;

  const sims = Math.max(MIN_SIMULATIONS, Math.min(MAX_SIMULATIONS, Math.floor(inputs.simulations)));
  const pathsNominal: number[][] = new Array(sims);
  const pathsReal: number[][] = new Array(sims);

  for (let s = 0; s < sims; s++) {
    const nom: number[] = new Array(monthsN + 1);
    const real: number[] = new Array(monthsN + 1);
    let value = inputs.initialAmount;
    if (!Number.isFinite(value)) value = 0;

    const div0 = Math.max(months[0]!.inflationIndex, 1e-12);
    nom[0] = value;
    real[0] = value / div0;

    for (let t = 1; t <= monthsN; t++) {
      const r = clampMonthlyReturn(muM + sigmaSafe * nextZ());

      if (inputs.contributionTiming === "start") {
        value += inputs.monthlySavings;
        value *= 1 + r;
      } else {
        value *= 1 + r;
        value += inputs.monthlySavings;
      }
      if (!Number.isFinite(value)) value = 0;

      const div = Math.max(months[t]!.inflationIndex, 1e-12);
      nom[t] = value;
      real[t] = value / div;
    }

    pathsNominal[s] = nom;
    pathsReal[s] = real;
  }

  return { months, pathsNominal, pathsReal };
}

export function runSimulation(inputs: SimInputs): SimResult {
  try {
    return runSimulationCore(sanitizeInputs(inputs));
  } catch {
    return minimalResult();
  }
}

export function percentilesAtTime(paths: number[][], ps: number[]) {
  if (paths.length === 0) return [];
  const T = paths[0]?.length ?? 0;
  const out = Array.from({ length: T }, () => ({} as Record<string, number>));

  for (let t = 0; t < T; t++) {
    const col = paths
      .map((p) => p[t])
      .filter((v): v is number => Number.isFinite(v))
      .sort((a, b) => a - b);
    const n = col.length;
    if (n === 0) {
      for (const p of ps) out[t][String(p)] = 0;
      continue;
    }
    for (const p of ps) {
      const idx = (n - 1) * p;
      const lo = Math.floor(idx);
      const hi = Math.ceil(idx);
      const w = idx - lo;
      const v = lo === hi ? col[lo] : col[lo]! * (1 - w) + col[hi]! * w;
      out[t][String(p)] = Number.isFinite(v) ? v : 0;
    }
  }

  return out;
}

export function finalValues(paths: number[][]) {
  return paths
    .map((p) => p[p.length - 1])
    .filter((v): v is number => Number.isFinite(v))
    .slice()
    .sort((a, b) => a - b);
}

