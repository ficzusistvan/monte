/// <reference lib="webworker" />

import { runSimulation, type SimInputs } from "./simulate";

export type SimWorkerRequest = { inputs: SimInputs; reqId: number };
export type SimWorkerReply =
  | { result: ReturnType<typeof runSimulation>; reqId: number }
  | { error: string; reqId: number };

self.onmessage = (e: MessageEvent<SimWorkerRequest>) => {
  const { inputs, reqId } = e.data;
  try {
    const result = runSimulation(inputs);
    (self as DedicatedWorkerGlobalScope).postMessage({ result, reqId } satisfies SimWorkerReply);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    (self as DedicatedWorkerGlobalScope).postMessage({ error: message, reqId } satisfies SimWorkerReply);
  }
};
