// components/explain-panel.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import {
  BADGE,
  EXPLAIN_LIMITATIONS,
  explain,
  type ExplainMode,
  type ExplainPoint,
  type ExplainResult,
} from "../lib/explain";

type Outcome =
  | { source: string; result: ExplainResult }
  | { source: string; error: string };

interface Pending {
  mode: ExplainMode;
  source: string;
}

interface StatusMessage {
  source: string;
  message: string;
}

const MODES: readonly ExplainMode[] = ["simple", "detailed", "terms"];

const MODE_LABEL: Record<ExplainMode, string> = {
  simple: "Простое объяснение",
  detailed: "Подробное объяснение",
  terms: "Сложные термины",
};

const MODE_HINT: Record<ExplainMode, string> = {
  simple:
    "Главная мысль, пункты для запоминания и определения терминов, которые есть в самой лекции.",
  detailed:
    "Разбор по разделам: определения, причины, примеры и связи между разделами.",
  terms:
    "Термины с определениями из лекции. Если определения нет, об этом сказано прямо.",
};

function renderPoint(point: ExplainPoint, index: number) {
  if (!point.fromText) {
    return (
      <li key={index} className="px-3 py-1 text-sm italic text-slate-600">
        {point.text}
      </li>
    );
  }

  // Термин показываем, только если предложение не начинается с него само
  const showTerm =
    point.term !== undefined &&
    !point.text.toLowerCase().startsWith(point.term.toLowerCase());

  return (
    <li
      key={index}
      className="rounded-lg border-l-4 border-blue-300 bg-blue-50 px-3 py-2 text-sm text-slate-800"
    >
      {showTerm && (
        <span className="font-semibold text-blue-800">{point.term}: </span>
      )}
      {point.text}
    </li>
  );
}

export default function ExplainPanel({ text }: { text: string }) {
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

  async function handleCreate(mode: ExplainMode) {
    const source = text;
    const requestId = ++requestIdRef.current;

    setPending({ mode, source });
    setStatus({ source, message: "Готовим объяснение…" });

    // Даём браузеру отрисовать состояние «Обработка…» до тяжёлых вычислений
    await new Promise<void>((resolve) => setTimeout(resolve, 30));

    // Пока ждали, могли загрузить другую лекцию или удалить панель
    if (requestId !== requestIdRef.current || source !== textRef.current) {
      return;
    }

    try {
      const created = explain(source, mode);
      setOutcome({ source, result: created });
      setStatus({
        source,
        message: created.insufficient
          ? created.insufficient
          : `${MODE_LABEL[mode]} готово. Блоков: ${created.blocks.length}.`,
      });
    } catch (e) {
      setOutcome({
        source,
        error:
          e instanceof Error ? e.message : "Не удалось подготовить объяснение.",
      });
      setStatus({ source, message: "" }); // ошибку озвучит role="alert"
    } finally {
      setPending(null);
    }
  }

  function buttonClass(mode: ExplainMode): string {
    const active = result?.mode === mode;
    return [
      "rounded-xl px-5 py-2.5 text-sm font-medium text-white transition",
      "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300",
      "disabled:cursor-not-allowed disabled:opacity-60",
      active ? "bg-blue-700" : "bg-blue-600 hover:bg-blue-700",
    ].join(" ");
  }

  return (
    <section className="mt-8 rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-slate-900">
        Объяснение материала
      </h2>

      <p className="mt-3 rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-900">
        Это демонстрационное алгоритмическое объяснение, а не нейросеть.
        Программа находит в вашей лекции определения, причины, примеры и
        термины и показывает дословные предложения из неё. Она ничего не
        пересказывает и не дописывает, а если материала не хватает, прямо об
        этом сообщает.
      </p>

      <details className="mt-3 text-sm text-slate-600">
        <summary className="cursor-pointer font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
          Ограничения демонстрационного режима
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-6">
          {EXPLAIN_LIMITATIONS.map((limitation, i) => (
            <li key={i}>{limitation}</li>
          ))}
        </ul>
      </details>

      <div className="mt-4 flex flex-wrap gap-3">
        {MODES.map((mode) => (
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

      {/* Короткое уведомление для скринридеров; сам результат сюда не попадает */}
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

      {result && (
        <div className="mt-5 space-y-5">
          <div>
            <h3 className="text-lg font-semibold text-blue-700">
              {MODE_LABEL[result.mode]}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {MODE_HINT[result.mode]}
            </p>
            {!result.insufficient && (
              <p className="mt-1 text-xs text-slate-500">
                Использовано {result.stats.usedSentences} из{" "}
                {result.stats.sourceSentences} предложений лекции. Предложения из
                лекции выделены синей линией слева, пометки программы набраны
                курсивом.
              </p>
            )}
            {result.notices.map((notice, i) => (
              <p
                key={i}
                className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800"
              >
                {notice}
              </p>
            ))}
          </div>

          {result.insufficient && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              {result.insufficient}
            </p>
          )}

          {result.blocks.map((block, blockIndex) => (
            <article
              key={blockIndex}
              className="rounded-xl border border-slate-200 p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-base font-semibold text-slate-900">
                  {block.heading}
                </h4>
                {block.badge && (
                  <span
                    className={
                      block.badge === BADGE.missing
                        ? "rounded-full bg-amber-50 px-2.5 py-0.5 text-xs text-amber-800"
                        : "rounded-full bg-blue-50 px-2.5 py-0.5 text-xs text-blue-700"
                    }
                  >
                    {block.badge}
                  </span>
                )}
              </div>

              {block.warning && (
                <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  {block.warning}
                </p>
              )}

              {block.groups.map((group, groupIndex) => (
                <div key={groupIndex} className="mt-3">
                  <h5 className="text-sm font-semibold text-slate-700">
                    {group.label}
                  </h5>
                  {group.ordered ? (
                    <ol className="mt-2 list-decimal space-y-2 pl-6 marker:font-semibold marker:text-blue-600">
                      {group.points.map(renderPoint)}
                    </ol>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {group.points.map(renderPoint)}
                    </ul>
                  )}
                </div>
              ))}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
