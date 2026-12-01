// components/summary-panel.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import {
  summarize,
  type SummaryMode,
  type SummaryResult,
} from "../lib/summarize";

type Outcome =
  | { source: string; result: SummaryResult }
  | { source: string; error: string };

interface Pending {
  mode: SummaryMode;
  source: string;
}

interface StatusMessage {
  source: string;
  message: string;
}

const MODE_LABEL: Record<SummaryMode, string> = {
  short: "Краткий конспект",
  detailed: "Подробный конспект",
};

export default function SummaryPanel({ text }: { text: string }) {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [status, setStatus] = useState<StatusMessage | null>(null);

  const textRef = useRef(text);
  const requestIdRef = useRef(0);

  useEffect(() => {
    textRef.current = text;
    return () => {
      // Лекция изменилась или панель удалена: незавершённый расчёт больше не нужен
      requestIdRef.current += 1;
    };
  }, [text]);

  // Всё, что относится к другой (старой) лекции, не показываем
  const visible = outcome && outcome.source === text ? outcome : null;
  const result = visible && "result" in visible ? visible.result : null;
  const error = visible && "error" in visible ? visible.error : null;
  const pendingMode = pending && pending.source === text ? pending.mode : null;
  const statusMessage = status && status.source === text ? status.message : "";
  const isPending = pendingMode !== null;

  async function handleCreate(mode: SummaryMode) {
    const source = text;
    const requestId = ++requestIdRef.current;

    setPending({ mode, source });
    setStatus({ source, message: "Создаём конспект…" });

    // Даём браузеру отрисовать состояние «Обработка…» до тяжёлых вычислений
    await new Promise<void>((resolve) => setTimeout(resolve, 30));

    // Пока ждали, могли загрузить другую лекцию или удалить панель
    if (requestId !== requestIdRef.current || source !== textRef.current) {
      return;
    }

    try {
      const created = summarize(source, mode);
      setOutcome({ source, result: created });
      setStatus({
        source,
        message: `${MODE_LABEL[mode]} готов. Отобрано предложений: ${created.stats.resultSentences}.`,
      });
    } catch (e) {
      setOutcome({
        source,
        error: e instanceof Error ? e.message : "Не удалось создать конспект.",
      });
      setStatus({ source, message: "" }); // ошибку озвучит role="alert"
    } finally {
      setPending(null);
    }
  }

  function buttonClass(mode: SummaryMode): string {
    const active = result?.mode === mode;
    return [
      "rounded-xl px-5 py-2.5 text-sm font-medium text-white transition",
      "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300",
      "disabled:cursor-not-allowed disabled:opacity-60",
      active ? "bg-blue-700" : "bg-blue-600 hover:bg-blue-700",
    ].join(" ");
  }

  const stats = result?.stats;
  const truncated = stats ? stats.sourceChars > stats.processedChars : false;
  const sharePercent =
    stats && stats.processedChars > 0
      ? Math.min(
          100,
          Math.round((stats.resultChars / stats.processedChars) * 100)
        )
      : 0;

  return (
    <section className="mt-8 rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-slate-900">Конспект лекции</h2>

      <p className="mt-3 rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-900">
        Это демонстрационное алгоритмическое конспектирование, а не нейросеть.
        Программа отбирает самые значимые предложения из вашей лекции и
        ничего не пересказывает и не дописывает.
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        {(["short", "detailed"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => handleCreate(mode)}
            disabled={isPending}
            className={buttonClass(mode)}
          >
            {pendingMode === mode ? "Обработка…" : MODE_LABEL[mode]}
          </button>
        ))}
      </div>

      {/* Короткое уведомление для скринридеров; сам конспект сюда не попадает */}
      <p role="status" className="sr-only">
        {statusMessage}
      </p>

      {error && (
        <p
          role="alert"
          className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {result && stats && (
        <div className="mt-5 space-y-6">
          <div>
            <h3 className="text-lg font-semibold text-blue-700">
              {MODE_LABEL[result.mode]}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Отобрано {stats.resultSentences} из {stats.sourceSentences}{" "}
              предложений (≈{sharePercent}%{" "}
              {truncated ? "обработанной части текста" : "объёма текста"})
            </p>
            {result.notice && (
              <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
                {result.notice}
              </p>
            )}
          </div>

          {result.blocks.map((block, blockIndex) => (
            <div
              key={blockIndex}
              className="rounded-xl border border-slate-200 p-4"
            >
              <h4 className="text-base font-semibold text-slate-900">
                {block.heading}
              </h4>

              {block.keywords.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-500">
                    Ключевые слова:
                  </span>
                  {block.keywords.map((keyword, i) => (
                    <span
                      key={i}
                      className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs text-blue-700"
                    >
                      {keyword}
                    </span>
                  ))}
                </div>
              )}

              <ul className="mt-3 space-y-2">
                {block.points.map((point, i) => (
                  <li
                    key={i}
                    className={
                      point.important
                        ? "rounded-lg border-l-4 border-blue-500 bg-blue-50 px-3 py-2 text-sm font-medium text-slate-900"
                        : "px-3 py-1 text-sm text-slate-700"
                    }
                  >
                    {point.text}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}