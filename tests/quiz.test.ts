import { describe, expect, it } from "vitest";
import { buildQuiz, maskTerm } from "@/lib/quiz";
import { LECTURE } from "./fixtures";

describe("maskTerm", () => {
  it("скрывает термин в начале предложения", () => {
    expect(maskTerm("Алгоритм — это набор шагов.", "Алгоритм")).toBe("_____ — это набор шагов.");
  });

  it("скрывает термин в другом падеже", () => {
    const out = maskTerm("Задачу решают алгоритмом из шагов.", "алгоритм");
    expect(out).toBe("Задачу решают _____ из шагов.");
  });

  it("не скрывает другое слово с тем же началом", () => {
    const s = "Построим графика на экране.";
    expect(maskTerm(s, "граф")).toBe(s);
  });

  it("скрывает составной термин", () => {
    expect(maskTerm("Машинный код выполняет процессор.", "машинный код")).toBe(
      "_____ выполняет процессор."
    );
  });

  it("не падает на спецсимволах в термине", () => {
    expect(() => maskTerm("Язык C++ популярен.", "C++")).not.toThrow();
  });
});

describe("buildQuiz", () => {
  it("строит вопросы из лекции с определениями", () => {
    const { questions, message } = buildQuiz(LECTURE);
    expect(message).toBeUndefined();
    expect(questions.length).toBeGreaterThanOrEqual(4);
  });

  it("правильный ответ всегда есть среди вариантов", () => {
    for (const q of buildQuiz(LECTURE).questions) {
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.length);
      expect(new Set(q.options).size).toBe(q.options.length);
    }
  });

  it("в вопросах нет двух одинаковых предложений", () => {
    const sentences = buildQuiz(LECTURE).questions.map((q) => q.sentence);
    expect(new Set(sentences).size).toBe(sentences.length);
  });

  it("вопросы типа «верно/неверно» имеют два варианта", () => {
    for (const q of buildQuiz(LECTURE).questions) {
      if (q.kind === "truefalse") expect(q.options).toEqual(["Верно", "Неверно"]);
      else expect(q.options).toHaveLength(4);
    }
  });

  it("на короткой лекции возвращает сообщение, а не вопросы", () => {
    const { questions, message } = buildQuiz("Алгоритм — это набор шагов для решения задачи.");
    expect(questions).toEqual([]);
    expect(message).toBeTruthy();
  });
});
