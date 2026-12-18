"use client";

import { useEffect, useState } from "react";
import { examSeconds, formatTime, gradeExam } from "@/lib/exam";
import { buildQuiz, type QuizQuestion } from "@/lib/quiz";

type Phase = "idle" | "running" | "done";
type Exam = { source: string; questions: QuizQuestion[]; message?: string };

const BTN =
  "rounded-full px-5 py-2.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 focus-visible:ring-offset-2";

export default function ExamPanel({ text }: { text: string }) {
  const [exam, setExam] = useState<Exam | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [left, setLeft] = useState(0);

  // Экзамен по другой (старой) лекции не показываем
  const view = exam && exam.source === text ? exam : null;
  const questions = view?.questions ?? [];
  const active: Phase = view ? phase : "idle";
  const result = active === "done" ? gradeExam(questions, answers) : null;

  useEffect(() => {
    if (phase !== "running") return;
    const id = setInterval(() => {
      setLeft((s) => {
        if (s <= 1) {
          clearInterval(id);
          setPhase("done");
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  function start(list: QuizQuestion[]) {
    setAnswers({});
    setLeft(examSeconds(list.length));
    setExam({ source: text, questions: list });
    setPhase("running");
  }

  function begin() {
    const built = buildQuiz(text);
    if (built.questions.length === 0) {
      setExam({ source: text, questions: [], message: built.message });
      setPhase("idle");
      return;
    }
    start(built.questions);
  }

  return (
    <section id="exam" className="mt-8 scroll-mt-20 rounded-3xl border-2 border-emerald-100 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-xl font-extrabold text-slate-900">
        <span aria-hidden="true">⏱️ </span>
        Режим экзамена
      </h2>
      <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
        Все вопросы сразу, на каждый по 45 секунд, без подсказок. Правильные ответы и разбор
        ошибок показываются только после завершения.
      </p>

      {active === "idle" && (
        <button
          type="button"
          onClick={begin}
          className={`${BTN} mt-4 bg-amber-400 text-black hover:bg-amber-300`}
        >
          Начать экзамен
        </button>
      )}

      {view?.message && (
        <p role="alert" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {view.message}
        </p>
      )}

      {active === "running" && (
        <div className="mt-5 space-y-5">
          <p className="text-lg font-extrabold text-emerald-800" role="timer">
            Осталось: {formatTime(left)}
          </p>

          {questions.map((q, qi) => (
            <fieldset key={qi} className="rounded-2xl border-2 border-slate-100 p-4">
              <legend className="px-2 text-sm font-bold text-emerald-700">
                Вопрос {qi + 1} из {questions.length}
              </legend>
              <p className="text-sm font-semibold text-slate-500">{q.prompt}</p>
              <p className="mt-1 text-base text-slate-900">{q.sentence}</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {q.options.map((option, oi) => {
                  const chosen = answers[qi] === oi;
                  return (
                    <button
                      key={oi}
                      type="button"
                      aria-pressed={chosen}
                      onClick={() => setAnswers((prev) => ({ ...prev, [qi]: oi }))}
                      className={`rounded-xl border-2 px-4 py-2.5 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 ${
                        chosen
                          ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                          : "border-slate-200 bg-white hover:border-emerald-400"
                      }`}
                    >
                      {chosen && "● "}
                      {option}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}

          <button
            type="button"
            onClick={() => setPhase("done")}
            className={`${BTN} bg-emerald-700 text-white hover:bg-emerald-800`}
          >
            Завершить экзамен ({Object.keys(answers).length} из {questions.length} отвечено)
          </button>
        </div>
      )}

      {result && (
        <div className="mt-5 space-y-4">
          <p role="status" className="rounded-2xl bg-amber-100 px-4 py-3 text-center text-lg font-extrabold text-amber-900">
            Результат: {result.score} из {result.total}
          </p>

          {questions.map((q, qi) => {
            const given = answers[qi];
            const ok = given === q.answer;
            return (
              <div key={qi} className="rounded-2xl border-2 border-slate-100 p-4 text-sm">
                <p className="font-bold text-slate-900">
                  {ok ? "✓" : "✗"} Вопрос {qi + 1}: {q.sentence}
                </p>
                <p className={ok ? "mt-1 text-emerald-800" : "mt-1 text-red-700"}>
                  Ваш ответ: {given === undefined ? "нет ответа" : q.options[given]}
                </p>
                {!ok && <p className="text-slate-700">Правильный ответ: {q.options[q.answer]}</p>}
                {q.explanation && <p className="text-slate-500">{q.explanation}</p>}
              </div>
            );
          })}

          <div className="flex flex-wrap gap-3">
            {result.wrong.length > 0 && (
              <button
                type="button"
                onClick={() => start(result.wrong.map((i) => questions[i]))}
                className={`${BTN} bg-emerald-700 text-white hover:bg-emerald-800`}
              >
                Повторить только ошибки ({result.wrong.length})
              </button>
            )}
            <button
              type="button"
              onClick={begin}
              className={`${BTN} border-2 border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
            >
              Новый экзамен
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
