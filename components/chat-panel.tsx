"use client";

import { useId, useState } from "react";
import { callAi } from "@/lib/ai-client";
import { MAX_QUESTION_CHARS } from "@/lib/ai-prompts";

type Message = { role: "user" | "ai"; text: string };
type Chat = { source: string; messages: Message[] };

export default function ChatPanel({ text }: { text: string }) {
  const [chat, setChat] = useState<Chat | null>(null);
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const inputId = useId();

  // Диалог по другой (старой) лекции не показываем
  const messages = chat && chat.source === text ? chat.messages : [];

  function append(source: string, message: Message) {
    setChat((prev) => ({
      source,
      messages: [...(prev && prev.source === source ? prev.messages : []), message],
    }));
  }

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || pending) return;
    const source = text;
    setQuestion("");
    setError("");
    append(source, { role: "user", text: q });
    setPending(true);
    try {
      const res = await callAi("chat", source, q);
      append(source, { role: "ai", text: res.text ?? "" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось получить ответ от ИИ.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section id="chat" className="mt-8 scroll-mt-20 rounded-3xl border-2 border-emerald-100 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-xl font-extrabold text-slate-900">
        <span aria-hidden="true">💬 </span>
        Вопросы по лекции (ИИ)
      </h2>
      <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
        ИИ отвечает только по тексту этой лекции и приводит цитату. Если ответа в тексте нет,
        он так и скажет. Ответы могут содержать ошибки, проверяйте цитату.
      </p>

      <ul className="mt-4 space-y-3" aria-live="polite">
        {messages.map((m, i) => (
          <li
            key={i}
            className={`whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${
              m.role === "user"
                ? "ml-8 bg-emerald-50 font-semibold text-emerald-900"
                : "mr-8 border-2 border-slate-100 text-slate-800"
            }`}
          >
            <span className="sr-only">{m.role === "user" ? "Вы: " : "ИИ: "}</span>
            {m.text}
          </li>
        ))}
      </ul>

      {pending && <p className="mt-3 text-sm font-semibold text-emerald-700">ИИ ищет ответ в лекции…</p>}
      {error && (
        <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <form onSubmit={ask} className="mt-4 flex flex-wrap gap-3">
        <label htmlFor={inputId} className="sr-only">
          Вопрос по лекции
        </label>
        <input
          id={inputId}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={MAX_QUESTION_CHARS}
          placeholder="Например: что такое рекурсия?"
          className="min-w-0 flex-1 rounded-full border-2 border-slate-200 bg-white px-4 py-2 text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        />
        <button
          type="submit"
          disabled={pending || !question.trim()}
          className="rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 focus-visible:ring-offset-2"
        >
          Спросить
        </button>
      </form>
    </section>
  );
}
