import { describe, expect, it } from "vitest";
import { findDefinitions } from "@/lib/definitions";
import { extractDefinitions, buildQuiz } from "@/lib/quiz";
import { explain } from "@/lib/explain";
import { summarize } from "@/lib/summarize";
import { LECTURE } from "./fixtures";

const ODD = ["", "   ", "...!!!", "а", "😀".repeat(500), "A".repeat(100_000), "\n\n\n", "— — —", "1 2 3 4 5 6 7 8 9 10"];

describe("странные входные данные не роняют код теста и карточек", () => {
  for (const input of ODD) {
    const label = JSON.stringify(input.slice(0, 12));
    it(`buildQuiz / extractDefinitions / findDefinitions: ${label}`, () => {
      expect(() => findDefinitions(input)).not.toThrow();
      expect(() => extractDefinitions(input)).not.toThrow();
      const { questions, message } = buildQuiz(input);
      expect(questions).toEqual([]);
      expect(message).toBeTruthy();
    });
  }
});

describe("конспект и объяснение на странных данных", () => {
  it("сообщают понятной ошибкой или результатом, но не падают с неизвестной ошибкой", () => {
    for (const input of ODD) {
      try {
        summarize(input, "short");
      } catch (e) {
        expect((e as Error).message).toMatch(/[а-яё]/i);
      }
      try {
        explain(input, "simple");
      } catch (e) {
        expect((e as Error).message).toMatch(/[а-яё]/i);
      }
    }
  });
});

describe("большие тексты обрабатываются быстро", () => {
  it("лекция около 300 тысяч символов: конспект, объяснение и тест быстрее 3 секунд", () => {
    const big = Array.from({ length: 300 }, (_, i) => LECTURE.replace(/Алгоритм/g, `Алгоритм${i}`)).join("\n\n");
    const start = performance.now();
    summarize(big, "detailed");
    explain(big, "terms");
    buildQuiz(big);
    expect(performance.now() - start).toBeLessThan(3000);
  });
});
