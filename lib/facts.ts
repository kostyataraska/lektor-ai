// Вопросы по датам: «В _____ году был создан Сенат». Помогают, когда в лекции мало определений (история и т. п.).
import { splitSentences } from "./definitions";
import { shuffle } from "./shuffle";
import type { QuizQuestion } from "./quiz";

export interface YearFact {
  sentence: string;
  year: number;
}

const YEAR = /(?<![\p{N}–—-])(1[0-9]{3}|20[0-9]{2})(?![\p{N}])/gu;

export function findYearFacts(text: string): YearFact[] {
  const facts: YearFact[] = [];
  for (const sentence of splitSentences(text)) {
    if (sentence.split(/\s+/).length < 6) continue;
    const matches = [...sentence.matchAll(YEAR)];
    if (matches.length !== 1) continue; // одна дата в предложении, чтобы вопрос был однозначным
    const m = matches[0];
    // Диапазоны вроде «1697–1698» пропускаем
    if (/^\s?[–—-]\s?\d/.test(sentence.slice((m.index ?? 0) + 4))) continue;
    facts.push({ sentence, year: Number(m[1]) });
  }
  return facts;
}

/** Три неверных года: сначала другие даты из лекции (самые близкие), затем соседние годы. */
function distractors(correct: number, pool: number[]): number[] {
  const picked: number[] = [];
  const near = [...new Set(pool)]
    .filter((y) => y !== correct)
    .sort((a, b) => Math.abs(a - correct) - Math.abs(b - correct));
  for (const y of near) if (picked.length < 3) picked.push(y);
  for (const d of [1, -1, 2, -2, 5, -5, 10, -10]) {
    const y = correct + d;
    if (picked.length < 3 && y !== correct && !picked.includes(y) && y >= 1000 && y <= 2100) picked.push(y);
  }
  return picked;
}

export function buildYearQuestions(facts: YearFact[], limit: number): QuizQuestion[] {
  const pool = facts.map((f) => f.year);
  return shuffle(facts)
    .slice(0, limit)
    .map((fact) => {
      const options = shuffle([fact.year, ...distractors(fact.year, pool)].map(String));
      return {
        kind: "fill" as const,
        prompt: "Какой год пропущен?",
        sentence: fact.sentence.replace(String(fact.year), "_____"),
        options,
        answer: options.indexOf(String(fact.year)),
      };
    });
}
