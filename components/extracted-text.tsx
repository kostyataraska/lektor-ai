"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { splitByQuery } from "@/lib/search";

export interface SourceFocus {
  text: string;
  start: number;
  end: number;
  id: number;
}

export default function ExtractedText({
  text,
  focus,
  onClearFocus,
}: {
  text: string;
  focus?: SourceFocus | null;
  onClearFocus?: () => void;
}) {
  const [query, setQuery] = useState("");
  const inputId = useId();
  const { parts, count } = useMemo(() => splitByQuery(text, query), [text, query]);

  // Подсветка источника относится только к текущей лекции
  const active = focus && focus.text === text ? focus : null;
  const focusId = active?.id;

  useEffect(() => {
    if (focusId === undefined) return;
    document
      .getElementById("source-focus")
      ?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, [focusId]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor={inputId} className="sr-only">
          Поиск по тексту лекции
        </label>
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="🔎 Найти в тексте"
          className="w-full max-w-xs rounded-full border-2 border-slate-200 bg-white px-4 py-1.5 text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        />
        <p role="status" className="text-sm text-slate-500">
          {query.trim() && (count > 0 ? `Найдено: ${count}` : "Ничего не найдено")}
        </p>
      </div>

      {active && (
        <p role="status" className="text-sm text-slate-600">
          Показан фрагмент лекции, из которого взят пункт.{" "}
          <button
            type="button"
            onClick={onClearFocus}
            className="font-semibold text-emerald-700 underline hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            Сбросить
          </button>
        </p>
      )}

      <div
        role="region"
        aria-label="Извлечённый текст лекции"
        tabIndex={0}
        className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-2xl border-2 border-emerald-100 bg-white p-4 text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        {active ? (
          <>
            <span>{text.slice(0, active.start)}</span>
            <mark
              id="source-focus"
              className="rounded bg-amber-300 px-0.5 text-black ring-2 ring-emerald-500"
            >
              {text.slice(active.start, active.end)}
            </mark>
            <span>{text.slice(active.end)}</span>
          </>
        ) : (
          parts.map((p, i) =>
            p.match ? (
              <mark key={i} className="rounded bg-amber-300 px-0.5 text-black">
                {p.text}
              </mark>
            ) : (
              <span key={i}>{p.text}</span>
            )
          )
        )}
      </div>
    </div>
  );
}
