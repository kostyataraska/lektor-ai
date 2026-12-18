// lib/run-analysis.ts
type Kind = "summarize" | "explain";
type Reply = { id: number; result?: unknown; error?: string };

let worker: Worker | null = null;
let nextId = 0;
const waiting = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

function failAll(message: string) {
  waiting.forEach((w) => w.reject(new Error(message)));
  waiting.clear();
  worker?.terminate();
  worker = null;
}

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./analysis.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<Reply>) => {
      const w = waiting.get(e.data.id);
      if (!w) return;
      waiting.delete(e.data.id);
      if (e.data.error !== undefined) w.reject(new Error(e.data.error));
      else w.resolve(e.data.result);
    };
    worker.onerror = () => failAll("Ошибка фонового расчёта. Попробуйте ещё раз.");
  }
  return worker;
}

async function runDirect(kind: Kind, text: string, mode: string): Promise<unknown> {
  if (kind === "summarize") {
    const m = await import("./summarize");
    return m.summarize(text, mode as Parameters<typeof m.summarize>[1]);
  }
  const m = await import("./explain");
  return m.explain(text, mode as Parameters<typeof m.explain>[1]);
}

export function runAnalysis<T>(kind: Kind, text: string, mode: string): Promise<T> {
  let w: Worker;
  try {
    w = getWorker();
  } catch {
    // Браузер не смог создать Worker: считаем в основном потоке
    return runDirect(kind, text, mode) as Promise<T>;
  }
  return new Promise<T>((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve: (v) => resolve(v as T), reject });
    w.postMessage({ id, kind, text, mode });
  });
}
