import { describe, expect, it } from "vitest";
import { explain } from "@/lib/explain";
import { summarize } from "@/lib/summarize";
import { LECTURE } from "./fixtures";

describe("summarize", () => {
  it("строит непустой конспект с текстом в каждом пункте", () => {
    const result = summarize(LECTURE, "short");
    expect(result.blocks.length).toBeGreaterThan(0);
    for (const block of result.blocks) {
      for (const point of block.points) expect(point.text.trim()).not.toBe("");
    }
  });

  it("подробный режим не короче краткого", () => {
    const count = (mode: "short" | "detailed") =>
      summarize(LECTURE, mode).blocks.reduce((n, b) => n + b.points.length, 0);
    expect(count("detailed")).toBeGreaterThanOrEqual(count("short"));
  });

  it("даёт одинаковый результат для одного и того же текста", () => {
    expect(summarize(LECTURE, "short")).toEqual(summarize(LECTURE, "short"));
  });
});

describe("explain", () => {
  it("находит термины с определениями", () => {
    const headings = explain(LECTURE, "terms").blocks.map((b) => b.heading.toLowerCase());
    expect(headings.some((h) => h.includes("алгоритм"))).toBe(true);
    expect(headings.some((h) => h.includes("рекурси"))).toBe(true);
  });

  it("на слишком коротком тексте сообщает о нехватке материала", () => {
    const result = explain("Привет.", "simple");
    expect(result.blocks).toEqual([]);
    expect(result.insufficient).toBeTruthy();
  });
});
