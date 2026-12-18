import { shuffle } from "./shuffle";

export interface Card {
  term: string;
  definition: string;
}

export interface Deck {
  queue: Card[];
  learned: number;
  total: number;
}

export function createDeck(cards: Card[]): Deck {
  return { queue: shuffle(cards), learned: 0, total: cards.length };
}

/** «Знаю» убирает карточку из очереди, «Ещё повторить» отправляет её в конец. */
export function answerCard(deck: Deck, known: boolean): Deck {
  const [first, ...rest] = deck.queue;
  if (!first) return deck;
  return known
    ? { ...deck, queue: rest, learned: deck.learned + 1 }
    : { ...deck, queue: [...rest, first] };
}
