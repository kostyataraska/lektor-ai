import type { QuizQuestion } from "./quiz";

export interface ExamResult {
  score: number;
  total: number;
  /** Номера неверно отвеченных и пропущенных вопросов. */
  wrong: number[];
}

/** 45 секунд на вопрос. */
export const examSeconds = (count: number) => count * 45;

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function gradeExam(questions: QuizQuestion[], answers: Record<number, number>): ExamResult {
  const wrong: number[] = [];
  questions.forEach((q, i) => {
    if (answers[i] !== q.answer) wrong.push(i);
  });
  return { score: questions.length - wrong.length, total: questions.length, wrong };
}
