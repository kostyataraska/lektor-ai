import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { explain } from "@/lib/explain";
import { buildQuiz, extractDefinitions } from "@/lib/quiz";
import { locateSentence } from "@/lib/search";
import { summarize } from "@/lib/summarize";

const load = (name: string) => readFileSync(`tests/lectures/${name}.txt`, "utf-8");
const NAMES = readdirSync("tests/lectures").map((f) => f.replace(/\.txt$/, ""));
const terms = (name: string) => extractDefinitions(load(name)).map((d) => d.term);

describe("определения в разных по стилю лекциях", () => {
  it("биология: находит и «X — это», и пункты списка «Гликолиз. Это …», без перечислений", () => {
    const t = terms("biology");
    expect(t).toEqual(expect.arrayContaining(["Клеточное дыхание", "Гликолиз", "Митохондрии"]));
    expect(t.join("|")).not.toMatch(/Основные этапы/);
  });

  it("информатика: не принимает заголовок и фразы с двоеточием за термины", () => {
    const t = terms("cs");
    expect(t).toEqual(expect.arrayContaining(["Операционная система", "Процесс", "Поток", "Мьютекс"]));
    expect(t).not.toContain("Операционные системы");
    expect(t.join("|")).not.toMatch(/необходимы четыре условия/);
  });

  it("текст «как из PDF»: склеивает разорванные предложения и переносы слов", () => {
    const defs = extractDefinitions(load("dirty_pdf"));
    expect(defs.map((d) => d.term)).toEqual(
      expect.arrayContaining(["Целостность", "Шифрование", "Хеш-функция", "Фишинг"])
    );
    const integrity = defs.find((d) => d.term === "Целостность");
    expect(integrity?.sentence).toContain("не искажаются при хранении");
    for (const d of defs) expect(d.sentence).toMatch(/[.!?]$/);
  });

  it("экономика: находит определения, но не фразы «Закон спроса гласит:» и перечисления", () => {
    const t = terms("economics");
    expect(t).toEqual(expect.arrayContaining(["Спрос", "Предложение", "Равновесная цена", "Заменители"]));
    expect(t.join("|")).not.toMatch(/гласит|потребляются вместе/);
  });
});

describe("тест по лекции с датами (история)", () => {
  const { questions } = buildQuiz(load("history"));

  it("строится, хотя определений мало", () => {
    expect(questions.length).toBeGreaterThanOrEqual(3);
  });

  it("вопросы про годы корректны: 4 разных варианта, правильный среди них, год скрыт", () => {
    for (const q of questions) {
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options[q.answer]).toBeTruthy();
      expect(q.sentence).toContain("_____");
      if (q.prompt === "Какой год пропущен?") {
        expect(q.sentence).not.toContain(q.options[q.answer]);
        expect(q.options.every((o) => /^\d{4}$/.test(o))).toBe(true);
      }
    }
  });

  it("не задаёт вопросы по диапазонам лет вроде 1697–1698", () => {
    expect(questions.some((q) => /1697|1698/.test(q.sentence))).toBe(false);
  });
});

describe.each(NAMES)("лекция %s", (name) => {
  const text = load(name);

  it("тест строится и содержит корректные вопросы", () => {
    const { questions, message } = buildQuiz(text);
    expect(message).toBeUndefined();
    expect(questions.length).toBeGreaterThanOrEqual(3);
    for (const q of questions) {
      expect(q.options[q.answer]).toBeTruthy();
      expect(q.sentence.length).toBeGreaterThan(15);
    }
  });

  it("конспект и объяснение строятся без ошибок", () => {
    for (const mode of ["short", "detailed"] as const) {
      expect(summarize(text, mode).blocks.length).toBeGreaterThan(0);
    }
    for (const mode of ["simple", "detailed", "terms"] as const) {
      expect(() => explain(text, mode)).not.toThrow();
    }
  });

  it("каждый пункт конспекта можно найти в тексте лекции (работает кнопка «в тексте»)", () => {
    for (const mode of ["short", "detailed"] as const) {
      for (const block of summarize(text, mode).blocks) {
        for (const point of block.points) {
          expect(locateSentence(text, point.text), point.text.slice(0, 50)).not.toBeNull();
        }
      }
    }
  });
});
