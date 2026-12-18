import { describe, expect, it } from "vitest";
import { answerCard, createDeck } from "@/lib/flashcards";
import { lectureKey, nextProgress, parseProgress } from "@/lib/progress";
import { extractDefinitions } from "@/lib/quiz";
import { LECTURE } from "./fixtures";

const cards = ["а", "б", "в"].map((t) => ({ term: t, definition: `${t} — это …` }));

describe("flashcards", () => {
  it("колода содержит все карточки", () => {
    const deck = createDeck(cards);
    expect(deck.total).toBe(3);
    expect(deck.queue.map((c) => c.term).sort()).toEqual(["а", "б", "в"]);
  });

  it("«Знаю» убирает карточку, «Ещё повторить» отправляет в конец", () => {
    let deck = createDeck(cards);
    const first = deck.queue[0];
    deck = answerCard(deck, false);
    expect(deck.queue).toHaveLength(3);
    expect(deck.queue[2]).toEqual(first);
    deck = answerCard(deck, true);
    expect(deck.queue).toHaveLength(2);
    expect(deck.learned).toBe(1);
  });

  it("пустая колода не ломается", () => {
    const deck = createDeck([]);
    expect(answerCard(deck, true)).toEqual(deck);
  });

  it("из лекции извлекаются определения", () => {
    const terms = extractDefinitions(LECTURE).map((d) => d.term.toLowerCase());
    expect(terms.length).toBeGreaterThanOrEqual(4);
  });
});

describe("progress", () => {
  it("первый результат становится лучшим", () => {
    expect(nextProgress(undefined, 5, 8)).toEqual({ best: 5, total: 8, attempts: 1 });
  });

  it("лучший результат растёт только при улучшении доли", () => {
    const first = nextProgress(undefined, 5, 8);
    expect(nextProgress(first, 3, 8)).toEqual({ best: 5, total: 8, attempts: 2 });
    expect(nextProgress(first, 4, 4)).toEqual({ best: 4, total: 4, attempts: 2 });
  });

  it("ключ лекции стабилен и зависит от текста", () => {
    expect(lectureKey("текст")).toBe(lectureKey("текст"));
    expect(lectureKey("текст")).not.toBe(lectureKey("текст."));
  });

  it("битые данные не ломают разбор", () => {
    expect(parseProgress("{{{")).toEqual({});
    expect(parseProgress("[]")).toEqual({});
  });
});
