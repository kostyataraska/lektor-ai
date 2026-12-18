import { describe, expect, it } from "vitest";
import { buildPrompt, isAiTask } from "@/lib/ai-prompts";
import { cleanPdfPages } from "@/lib/clean-text";
import { examSeconds, formatTime, gradeExam } from "@/lib/exam";
import type { QuizQuestion } from "@/lib/quiz";
import { BOX_DAYS, isDue, reviewCard } from "@/lib/srs";

const q = (answer: number): QuizQuestion => ({
  kind: "fill",
  prompt: "?",
  sentence: "s",
  options: ["a", "b", "c", "d"],
  answer,
});

describe("экзамен", () => {
  it("считает результат и находит ошибки и пропуски", () => {
    const r = gradeExam([q(0), q(1), q(2)], { 0: 0, 1: 3 });
    expect(r).toEqual({ score: 1, total: 3, wrong: [1, 2] });
  });

  it("время: 45 секунд на вопрос и формат мм:сс", () => {
    expect(examSeconds(8)).toBe(360);
    expect(formatTime(65)).toBe("1:05");
    expect(formatTime(-3)).toBe("0:00");
  });
});

describe("интервальное повторение", () => {
  const DAY = 86_400_000;

  it("новая карточка без ответа «знаю» повторяется сразу", () => {
    expect(isDue(undefined, 0)).toBe(true);
    expect(reviewCard(undefined, false, 1000)).toEqual({ box: 0, due: 1000 });
  });

  it("с каждым «знаю» интервал растёт, на последней коробке останавливается", () => {
    let s = reviewCard(undefined, true, 0);
    expect(s).toEqual({ box: 1, due: DAY });
    for (let i = 0; i < 10; i++) s = reviewCard(s, true, 0);
    expect(s.box).toBe(BOX_DAYS.length - 1);
    expect(isDue(s, DAY)).toBe(false);
  });

  it("ошибка сбрасывает карточку в начало", () => {
    expect(reviewCard({ box: 4, due: 9 * DAY }, false, 5).box).toBe(0);
  });
});

describe("очистка текста PDF", () => {
  const pages = Array.from({ length: 5 }, (_, i) => `Курс лекций по программированию\nТекст страницы ${i + 1} про алгоритмы.\n${i + 1}`);

  it("убирает номера страниц и повторяющиеся колонтитулы, сохраняя содержание", () => {
    const out = cleanPdfPages(pages);
    expect(out).not.toContain("Курс лекций");
    expect(out.split("\n").some((l) => l.trim() === "3")).toBe(false);
    expect(out).toContain("Текст страницы 3 про алгоритмы.");
  });

  it("склеивает переносы слов и убирает мягкие переносы", () => {
    expect(cleanPdfPages(["програм-\nмирование и алго\u00ADритм"])).toBe("программирование и алгоритм");
  });

  it("не трогает короткий документ без повторов", () => {
    expect(cleanPdfPages(["Алгоритм — это набор шагов."])).toBe("Алгоритм — это набор шагов.");
  });
});

describe("вопросы к лекции (чат)", () => {
  it("задача chat распознаётся, а промпт содержит вопрос и запрет выдумывать", () => {
    expect(isAiTask("chat")).toBe(true);
    const prompt = buildPrompt("chat", "ТЕКСТ-1", "Что такое X?");
    expect(prompt).toContain("Что такое X?");
    expect(prompt).toContain("ТЕКСТ-1");
    expect(prompt).toContain("Ничего не выдумывай");
  });
});
