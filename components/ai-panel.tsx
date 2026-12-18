"use client";

import { useState } from "react";
import { callAi } from "@/lib/ai-client";
import type { AiTask } from "@/lib/ai-prompts";
import ResultActions from "./result-actions";

const TITLES: Record<"summary" | "explain", string> = {
  summary: "ИИ-конспект",
  explain: "ИИ-объяснение",
};

const BTN =
  "rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 focus-visible:ring-offset-2";

type Result = { source: string; task: "summary" | "explain"; text: string; truncated: boolean };

export default function AiPanel({ text }: { text: string }) {
  const [pending, setPending] = useState<AiTask | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");

  const visible = result && result.source === text ? result : null;

  async function run(task: "summary" | "explain") {
    const source = text;
    setPending(task);
    setError("");
    try {
      const res = await callAi(task, source);
      setResult({ source, task, text: res.text ?? "", truncated: !!res.truncated });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось получить ответ от ИИ.");
    } finally {
      setPending(null);
    }
  }

  return (
    <section id="ai" className="mt-8 scroll-mt-20 rounded-3xl border-2 border-emerald-100 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-xl font-extrabold text-slate-900">
        <span aria-hidden="true">✨ </span>
        ИИ-режим
      </h2>

      <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
        Текст лекции отправляется на сервер выбранного ИИ-сервиса (например, GigaChat) для обработки. Ответ ИИ может содержать
        ошибки, сверяйтесь с лекцией. Локальные конспект и объяснение выше работают без ИИ.
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        {(Object.keys(TITLES) as ("summary" | "explain")[]).map((task) => (
          <button
            key={task}
            type="button"
            disabled={pending !== null}
            onClick={() => run(task)}
            className={BTN}
          >
            {pending === task ? "Думаем…" : TITLES[task]}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-slate-500">
        ИИ-тест находится в блоке «Тест по лекции».
      </p>

      <div role="status" aria-live="polite">
        {pending && <p className="mt-4 font-semibold text-emerald-700">ИИ обрабатывает лекцию…</p>}
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-2xl border-2 border-red-200 bg-red-50 p-4 text-red-700">
          {error}
        </p>
      )}

      {visible && (
        <div className="mt-5 space-y-3">
          <h3 className="text-lg font-bold text-slate-900">
            {TITLES[visible.task]} <span className="text-sm font-semibold text-slate-500">(сгенерировано ИИ)</span>
          </h3>
          <ResultActions text={visible.text} fileName={visible.task === "summary" ? "ii-konspekt" : "ii-obyasnenie"} />
          {visible.truncated && (
            <p className="text-sm text-amber-800">
              Лекция длинная, ИИ получил только её начало (первые 30 000 символов).
            </p>
          )}
          <div className="whitespace-pre-wrap rounded-2xl border-2 border-emerald-100 p-4 leading-7 text-slate-800">
            {visible.text}
          </div>
        </div>
      )}
    </section>
  );
}
