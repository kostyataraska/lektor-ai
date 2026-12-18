import type { QuizQuestion } from "./quiz";
import { shuffle } from "./shuffle";

const MAX_QUESTIONS = 8;

function extractJson(raw: string): unknown {
  // Модель иногда оборачивает JSON в ```-блок или добавляет текст вокруг
  const cleaned = raw.replace(/```(?:json)?/gi, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.search(/[[{]/);
    const end = Math.max(cleaned.lastIndexOf("}"), cleaned.lastIndexOf("]"));
    if (start === -1 || end <= start) return null;
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

/** Разбирает ответ модели и отбрасывает всё, что не похоже на корректный вопрос. */
export function parseAiQuiz(raw: string): QuizQuestion[] {
  const data = extractJson(raw);
  const items: unknown = Array.isArray(data)
    ? data
    : (data as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(items)) return [];

  const result: QuizQuestion[] = [];
  for (const item of items) {
    const q = item as Record<string, unknown> | null;
    if (!q || typeof q.question !== "string" || !q.question.trim()) continue;
    if (!Array.isArray(q.options) || q.options.length !== 4) continue;
    if (!q.options.every((o) => typeof o === "string" && o.trim())) continue;
    const options = (q.options as string[]).map((o) => o.trim());
    if (new Set(options).size !== 4) continue;
    const idx = q.answerIndex;
    if (typeof idx !== "number" || !Number.isInteger(idx) || idx < 0 || idx > 3) continue;

    const correct = options[idx];
    const shuffled = shuffle(options);
    result.push({
      kind: "fill",
      prompt: "Выберите правильный ответ",
      sentence: q.question.trim(),
      options: shuffled,
      answer: shuffled.indexOf(correct),
      explanation: typeof q.explanation === "string" ? q.explanation.trim() : undefined,
    });
    if (result.length === MAX_QUESTIONS) break;
  }
  return result;
}
