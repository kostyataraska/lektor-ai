// lib/analysis.worker.ts
// Тяжёлые вычисления конспекта и объяснения выполняются вне основного потока.
import { explain, type ExplainMode } from "./explain";
import { summarize, type SummaryMode } from "./summarize";

interface Request {
  id: number;
  kind: "summarize" | "explain";
  text: string;
  mode: string;
}

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<Request>) => void) | null;
  postMessage(message: unknown): void;
};

ctx.onmessage = (e) => {
  const { id, kind, text, mode } = e.data;
  try {
    const result =
      kind === "summarize"
        ? summarize(text, mode as SummaryMode)
        : explain(text, mode as ExplainMode);
    ctx.postMessage({ id, result });
  } catch (err) {
    ctx.postMessage({
      id,
      error: err instanceof Error ? err.message : "Не удалось выполнить расчёт.",
    });
  }
};
