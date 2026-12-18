import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { explain } from "@/lib/explain";
import { extractText } from "@/lib/extract-text";
import { buildQuiz, extractDefinitions } from "@/lib/quiz";
import { locateSentence } from "@/lib/search";
import { summarize } from "@/lib/summarize";

const load = (name: string) => readFileSync(`tests/lectures2/${name}.txt`, "utf-8");
const terms = (name: string) => extractDefinitions(load(name)).map((d) => d.term);

describe("трудные стили лекций: определения", () => {
  it("слайды без точек: каждая строка отдельное определение, ярлыки «Плюсы» и «Определение» не термины", () => {
    const t = terms("slides");
    expect(t).toEqual(
      expect.arrayContaining(["API Gateway", "Service Discovery", "Балансировка нагрузки", "Circuit Breaker"])
    );
    expect(t).not.toContain("Плюсы");
    expect(t).not.toContain("Определение");
    for (const d of extractDefinitions(load("slides"))) expect(d.sentence).not.toMatch(/Service Discovery.*Балансировка/);
  });

  it("диалог «вопрос — ответ»: реплики с тире, без «Его главный инструмент»", () => {
    const t = terms("dialog");
    expect(t).toEqual(expect.arrayContaining(["Инфляция", "Валовой внутренний продукт"]));
    expect(t).not.toContain("Его главный инструмент");
  });

  it("математика: формулы не мешают, «Формально» и «Функция называется …, если» не термины", () => {
    const t = terms("math");
    expect(t).toEqual(expect.arrayContaining(["Предел функции в точке", "Производная"]));
    expect(t).not.toContain("Формально");
    expect(t).not.toContain("Функция");
  });

  it("право: «Договором признаётся…», но не «Существенными являются…»", () => {
    const t = terms("law");
    expect(t).toEqual(expect.arrayContaining(["Договором", "Сделками"]));
    expect(t).not.toContain("Существенными");
  });

  it("философия: длинные рассуждения не дают мусорных терминов", () => {
    const t = terms("philosophy");
    expect(t).toContain("Экзистенциализм");
    expect(t).not.toContain("Для Сартра");
    expect(t).not.toContain("Именно поэтому свобода");
  });

  it("физика и информатика (Git) дают осмысленные определения", () => {
    expect(terms("physics")).toEqual(expect.arrayContaining(["Сила", "Масса", "Работа", "Мощность"]));
    expect(terms("git")).toEqual(expect.arrayContaining(["Git", "Репозиторий", "Коммит", "Ветка", "Pull request"]));
  });

  it("текст с шумом распознавания после нормализации не содержит двойных пробелов", async () => {
    const text = await extractText(new File([load("noisy_ocr")], "n.txt"));
    const defs = extractDefinitions(text);
    expect(defs.map((d) => d.term)).toEqual(expect.arrayContaining(["Альтернативная стоимость", "Рынок"]));
    for (const d of defs) expect(d.sentence).not.toMatch(/ {2}/);
  });
});

describe("трудные стили лекций: тест", () => {
  it("строится там, где достаточно определений", () => {
    for (const name of ["slides", "physics", "git"]) {
      const { questions, message } = buildQuiz(load(name));
      expect(message, name).toBeUndefined();
      expect(questions.length, name).toBeGreaterThanOrEqual(3);
    }
  });

  it("там, где материала мало, возвращает понятное сообщение, а не падает", () => {
    for (const name of ["philosophy", "math", "law"]) {
      const { questions, message } = buildQuiz(load(name));
      expect(questions, name).toEqual([]);
      expect(message, name).toMatch(/тест составить не из чего/);
    }
  });
});

describe.each(readdirSync("tests/lectures2").map((f) => f.replace(/\.txt$/, "")))("общие проверки: %s", (name) => {
  const text = load(name);

  it("конспект и объяснение строятся без ошибок", () => {
    expect(summarize(text, "short").blocks.length).toBeGreaterThan(0);
    for (const mode of ["simple", "detailed", "terms"] as const) {
      expect(() => explain(text, mode)).not.toThrow();
    }
  });

  it("каждый пункт конспекта находится в тексте", () => {
    for (const mode of ["short", "detailed"] as const) {
      for (const block of summarize(text, mode).blocks) {
        for (const point of block.points) {
          expect(locateSentence(text, point.text), point.text.slice(0, 40)).not.toBeNull();
        }
      }
    }
  });
});
