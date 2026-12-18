"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { callAi } from "@/lib/ai-client";
import { buildQuiz, type QuizBuild } from "@/lib/quiz";
import {
  lectureKey,
  parseProgress,
  PROGRESS_EVENT,
  PROGRESS_KEY,
  recordResult,
} from "@/lib/progress";

function subscribe(cb: () => void) {
  window.addEventListener(PROGRESS_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(PROGRESS_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

const getSnapshot = () => {
  try {
    return localStorage.getItem(PROGRESS_KEY) ?? "{}";
  } catch {
    return "{}";
  }
};

export default function QuizPanel({ text }: { text: string }) {
  const [quiz, setQuiz] = useState<(QuizBuild & { source: string }) | null>(
    null
  );
  const [aiPending, setAiPending] = useState(false);
  const [aiError, setAiError] = useState("");
  const [answers, setAnswers] = useState<Record<number, number>>({});

  const rawProgress = useSyncExternalStore(subscribe, getSnapshot, () => "{}");
  const key = useMemo(() => lectureKey(text), [text]);
  const saved = useMemo(() => parseProgress(rawProgress)[key], [rawProgress, key]);

  // Тест от другой (старой) лекции не показываем
  const visible = quiz && quiz.source === text ? quiz : null;
  const questions = visible?.questions ?? [];
  const answered = Object.keys(answers).length;
  const score = questions.filter((q, i) => answers[i] === q.answer).length;
  const done = questions.length > 0 && answered === questions.length;

  function choose(qi: number, oi: number) {
    const next = { ...answers, [qi]: oi };
    setAnswers(next);
    // Последний ответ: сохраняем результат этой лекции
    if (Object.keys(next).length === questions.length) {
      const result = questions.filter((q, i) => next[i] === q.answer).length;
      recordResult(key, result, questions.length);
    }
  }

  async function startAi() {
    const source = text;
    setAiPending(true);
    setAiError("");
    try {
      const res = await callAi("quiz", source);
      setAnswers({});
      setQuiz({ source, questions: res.questions ?? [] });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Не удалось получить тест от ИИ.");
    } finally {
      setAiPending(false);
    }
  }

  function start() {
    setAnswers({});
    setQuiz({ source: text, ...buildQuiz(text) });
  }

  return (
    <section id="quiz" className="mt-8 scroll-mt-20 rounded-3xl border-2 border-emerald-100 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-xl font-extrabold text-slate-900">
        <span aria-hidden="true">🎯 </span>
        Тест по лекции
      </h2>

      <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
        Вопросы составляются из определений, которые есть в самой лекции: в
        предложении пропущен термин (нужно выбрать его из четырёх вариантов), а некоторые вопросы предлагают оценить, верно ли утверждение.
      </p>

      <button
        type="button"
        onClick={start}
        className="mt-4 rounded-full bg-amber-400 px-6 py-2.5 text-sm font-bold text-black transition hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 focus-visible:ring-offset-2"
      >
        {visible ? "Составить новый тест" : "Составить тест"}
      </button>
      <button
        type="button"
        onClick={startAi}
        disabled={aiPending}
        className="ml-3 mt-4 rounded-full bg-emerald-700 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 focus-visible:ring-offset-2"
      >
        {aiPending ? "ИИ составляет тест…" : "✨ ИИ-тест"}
      </button>
      {aiError && (
        <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {aiError}
        </p>
      )}

      {saved && (
        <p className="mt-3 text-sm font-semibold text-slate-500">
          Лучший результат по этой лекции: {saved.best} из {saved.total} · попыток: {saved.attempts}
        </p>
      )}

      {visible?.message && (
        <p
          role="alert"
          className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          {visible.message} Для таких лекций можно попробовать «✨ ИИ-тест», если ИИ-режим настроен.
        </p>
      )}

      <div className="mt-5 space-y-5">
        {questions.map((q, qi) => {
          const chosen = answers[qi];
          const isAnswered = chosen !== undefined;
          return (
            <fieldset
              key={qi}
              className="rounded-2xl border-2 border-slate-100 p-4"
            >
              <legend className="px-2 text-sm font-bold text-emerald-700">
                Вопрос {qi + 1} из {questions.length}
              </legend>
              <p className="text-sm font-semibold text-slate-500">{q.prompt}</p>
              <p className="mt-1 text-base text-slate-900">{q.sentence}</p>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {q.options.map((option, oi) => {
                  const isCorrect = oi === q.answer;
                  const isChosen = oi === chosen;
                  const style = !isAnswered
                    ? "border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50"
                    : isCorrect
                      ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                      : isChosen
                        ? "border-red-400 bg-red-50 text-red-800"
                        : "border-slate-100 text-slate-400";
                  return (
                    <button
                      key={oi}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => choose(qi, oi)}
                      className={`rounded-xl border-2 px-4 py-2.5 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 ${style}`}
                    >
                      {isAnswered && isCorrect && "✓ "}
                      {isAnswered && isChosen && !isCorrect && "✗ "}
                      {option}
                    </button>
                  );
                })}
              </div>

              <p role="status" className="mt-2 text-sm font-semibold">
                {isAnswered &&
                  (chosen === q.answer
                    ? "Верно!"
                    : `Неверно. Правильный ответ: ${q.options[q.answer]}.`)}
                {isAnswered && q.explanation && (
                  <span className="font-normal text-slate-600"> {q.explanation}</span>
                )}
              </p>
            </fieldset>
          );
        })}
      </div>

      {done && (
        <p
          role="status"
          className="mt-5 rounded-2xl bg-amber-100 px-4 py-3 text-center text-lg font-extrabold text-amber-900"
        >
          Результат: {score} из {questions.length}
        </p>
      )}
    </section>
  );
}
