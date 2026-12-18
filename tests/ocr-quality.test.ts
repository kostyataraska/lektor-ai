import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isPoorOcr, ocrQuality } from "@/lib/ocr-quality";
import { HANDWRITING_GARBAGE } from "./fixtures";

const dirs = ["tests/lectures", "tests/lectures2"];

describe("оценка качества OCR", () => {
  it("мусор от рукописного текста признаётся плохим", () => {
    expect(isPoorOcr(HANDWRITING_GARBAGE)).toBe(true);
  });

  it("пустой текст и набор символов плохие", () => {
    expect(isPoorOcr("")).toBe(true);
    expect(isPoorOcr("=  ~ ^ — 7 ; “ ” |")).toBe(true);
  });

  it("мусор из кириллицы без служебных слов признаётся плохим", () => {
    const junk = "ыкпа оргш ддлтьб щшщ прл аывп кнгш зтьб жэхъ щшгн ролд ькбт мнгш олдж чясм итьб";
    expect(isPoorOcr(junk)).toBe(true);
  });

  it("обычные русские и английские предложения хорошие", () => {
    expect(isPoorOcr("Клеточное дыхание — это совокупность процессов, в ходе которых клетка получает энергию.")).toBe(false);
    expect(isPoorOcr("The cell gets energy from glucose, and this process is called respiration in the cell.")).toBe(false);
  });

  it.each(dirs.flatMap((d) => readdirSync(d).map((f) => `${d}/${f}`)))("учебная лекция %s не считается плохой", (path) => {
    const text = readFileSync(path, "utf-8");
    const q = ocrQuality(text);
    expect(isPoorOcr(text), `score=${q.score.toFixed(2)} stop=${q.stopRate.toFixed(2)}`).toBe(false);
  });

  it("лекция с небольшими опечатками OCR остаётся хорошей", () => {
    const noisy = "Алгоритм — это последовательность шагов для решения задачи. Алгоритм должен завершаться за конечное чис.ло шагов. Хороший алгоритм понятен и воспроизводим, а его результат не зависит от случая.";
    expect(isPoorOcr(noisy)).toBe(false);
  });
});

import { isUnreadable } from "@/lib/ai-client";

describe("защита ИИ-кнопок от мусора", () => {
  it("мусор от рукописи нечитаем, настоящие лекции читаемы", () => {
    expect(isUnreadable(HANDWRITING_GARBAGE)).toBe(true);
    for (const d of dirs) {
      for (const f of readdirSync(d)) expect(isUnreadable(readFileSync(`${d}/${f}`, "utf-8")), f).toBe(false);
    }
  });

  it("короткий текст не блокируется", () => {
    expect(isUnreadable("Привет, мир")).toBe(false);
  });
});
