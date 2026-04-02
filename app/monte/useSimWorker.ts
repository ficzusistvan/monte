"use client";

import * as React from "react";
import { runSimulation, type SimInputs, type SimResult } from "./simulate";

function fallbackInputs(): SimInputs {
  return {
    startDate: "2000-01-01",
    endDate: "2000-01-01",
    initialAmount: 0,
    monthlySavings: 0,
    expectedAnnualReturn: 0,
    annualVolatility: 0.2,
    annualInflation: 0.02,
    contributionTiming: "start",
    simulations: 1,
  };
}

function scheduleIdle(fn: () => void) {
  if (typeof requestIdleCallback !== "undefined") {
    const id = requestIdleCallback(() => fn(), { timeout: 2000 });
    return () => cancelIdleCallback(id);
  }
  const t = window.setTimeout(fn, 0);
  return () => window.clearTimeout(t);
}

/**
 * Runs `runSimulation` off the main thread when Web Workers are available.
 * Falls back to idle-time execution so the UI can paint between keystrokes.
 */
export function useSimWorker(inputs: SimInputs) {
  const [sim, setSim] = React.useState<SimResult | null>(null);
  const [pending, setPending] = React.useState(true);
  const workerRef = React.useRef<Worker | null>(null);
  const reqIdRef = React.useRef(0);
  const cancelIdleRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof Worker === "undefined") {
      return;
    }
    try {
      const w = new Worker(new URL("./sim.worker.ts", import.meta.url));
      workerRef.current = w;
      w.onmessage = (e: MessageEvent<{ result?: SimResult; error?: string; reqId: number }>) => {
        if (e.data.reqId !== reqIdRef.current) return;
        if (e.data.error) {
          console.error("[sim worker]", e.data.error);
          React.startTransition(() => setSim(runSimulation(fallbackInputs())));
          setPending(false);
          return;
        }
        if (e.data.result) {
          React.startTransition(() => setSim(e.data.result!));
        }
        setPending(false);
      };
    } catch {
      workerRef.current = null;
    }
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    cancelIdleRef.current?.();
    cancelIdleRef.current = null;

    const w = workerRef.current;
    reqIdRef.current += 1;
    const reqId = reqIdRef.current;
    setPending(true);

    if (w) {
      w.postMessage({ inputs, reqId });
      return;
    }

    cancelIdleRef.current = scheduleIdle(() => {
      if (reqId !== reqIdRef.current) return;
      try {
        const result = runSimulation(inputs);
        React.startTransition(() => setSim(result));
      } catch (err) {
        console.error("[sim idle]", err);
        React.startTransition(() => setSim(runSimulation(fallbackInputs())));
      } finally {
        if (reqId === reqIdRef.current) setPending(false);
      }
    });

    return () => {
      cancelIdleRef.current?.();
      cancelIdleRef.current = null;
    };
  }, [inputs]);

  return { sim, pending };
}
