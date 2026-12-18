import { describe, expect, it } from "vitest";
import { splitByQuery } from "@/lib/search";

describe("splitByQuery", () => {
  it("без запроса возвращает весь текст одним куском", () => {
    expect(splitByQuery("Привет мир", "  ")).toEqual({
      parts: [{ text: "Привет мир", match: false }],
      count: 0,
    });
  });

  it("находит совпадения без учёта регистра и сохраняет исходный текст", () => {
    const { parts, count } = splitByQuery("Алгоритм и алгоритмы", "АЛГОРИТМ");
    expect(count).toBe(2);
    expect(parts.map((p) => p.text).join("")).toBe("Алгоритм и алгоритмы");
    expect(parts.filter((p) => p.match).map((p) => p.text)).toEqual(["Алгоритм", "алгоритм"]);
  });

  it("не падает на спецсимволах", () => {
    expect(splitByQuery("C++ и (скобки)", "C++").count).toBe(1);
    expect(splitByQuery("a.b", ".").count).toBe(1);
  });

  it("при очень многих совпадениях считает все, но подсвечивает не все", () => {
    const text = "а ".repeat(3000);
    const { parts, count } = splitByQuery(text, "а");
    expect(count).toBe(3000);
    expect(parts.filter((p) => p.match)).toHaveLength(1000);
    expect(parts.map((p) => p.text).join("")).toBe(text);
  });
});

import { locateSentence } from "@/lib/search";

describe("locateSentence", () => {
  const text = "Введение в тему.\nАлгоритм — это последовательность\nшагов для решения задачи. Конец.";

  it("находит предложение дословно", () => {
    const r = locateSentence(text, "Введение в тему.");
    expect(r && text.slice(r.start, r.end)).toBe("Введение в тему.");
  });

  it("находит предложение, если переносы строк заменены пробелами", () => {
    const r = locateSentence(text, "Алгоритм — это последовательность шагов для решения задачи.");
    expect(r?.start).toBe(text.indexOf("Алгоритм"));
  });

  it("возвращает null, если предложения в тексте нет", () => {
    expect(locateSentence(text, "Совсем другое предложение про погоду")).toBeNull();
    expect(locateSentence(text, "  ")).toBeNull();
  });
});

describe("locateSentence и переносы слов", () => {
  it("находит предложение, если в тексте слово разорвано переносом", () => {
    const text = "Начало.\nОсновными свойствами считаются конфиденциаль-\nность, целостность и доступность. Конец.";
    const r = locateSentence(text, "Основными свойствами считаются конфиденциальность, целостность и доступность.");
    expect(r).not.toBeNull();
    expect(text.slice(r!.start, r!.end)).toContain("конфиденциаль-");
    expect(text.slice(r!.start, r!.end).endsWith("доступность.")).toBe(true);
  });
});
