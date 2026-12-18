"use client";

import { useState } from "react";
import { answerCard, createDeck, type Deck } from "@/lib/flashcards";
import { lectureKey } from "@/lib/progress";
import { extractDefinitions } from "@/lib/quiz";
import { isDue, loadSrs, reviewCard, saveSrs } from "@/lib/srs";

const BTN =
  "rounded-full px-5 py-2.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 focus-visible:ring-offset-2";

type State = { source: string; deck: Deck | null; message?: string; allDone?: boolean };

export default function FlashcardsPanel({ text }: { text: string }) {
  const [state, setState] = useState<State | null>(null);
  const [flipped, setFlipped] = useState(false);

  // Колоду от другой (старой) лекции не показываем
  const view = state && state.source === text ? state : null;
  const deck = view?.deck ?? null;
  const card = deck?.queue[0];

  function start(all: boolean) {
    const defs = extractDefinitions(text);
    setFlipped(false);
    if (defs.length === 0) {
      setState({
        source: text,
        deck: null,
        message: "В лекции не найдено терминов с определениями, карточки составить не из чего.",
      });
      return;
    }
    const srs = loadSrs();
    const prefix = lectureKey(text);
    const now = Date.now();
    const cards = defs
      .map((d) => ({ term: d.term, definition: d.sentence }))
      .filter((c) => all || isDue(srs[`${prefix}|${c.term.toLowerCase()}`], now));

    setState(
      cards.length === 0
        ? {
            source: text,
            deck: null,
            allDone: true,
            message: "На сегодня все карточки повторены. Возвращайтесь завтра: выученные карточки приходят реже.",
          }
        : { source: text, deck: createDeck(cards) }
    );
  }

  function answer(known: boolean) {
    if (!view || !deck) return;
    const current = deck.queue[0];
    if (current) {
      const all = loadSrs();
      const key = `${lectureKey(text)}|${current.term.toLowerCase()}`;
      all[key] = reviewCard(all[key], known, Date.now());
      saveSrs(all);
    }
    setFlipped(false);
    setState({ ...view, deck: answerCard(deck, known) });
  }

  return (
    <section id="cards" className="mt-8 scroll-mt-20 rounded-3xl border-2 border-emerald-100 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-xl font-extrabold text-slate-900">
        <span aria-hidden="true">🃏 </span>
        Карточки для повторения
      </h2>
      <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
        Термин на лицевой стороне, определение из лекции на обратной. Карточки, которые вы
        не знаете, возвращаются в конец колоды. Выученные приходят реже: через 1, 2, 4, 8 и 16 дней.
      </p>

      <button
        type="button"
        onClick={() => start(false)}
        className={`${BTN} mt-4 bg-amber-400 text-black hover:bg-amber-300`}
      >
        {deck ? "Начать заново" : "Составить карточки"}
      </button>

      {view?.allDone && (
        <button
          type="button"
          onClick={() => start(true)}
          className={`${BTN} ml-3 mt-4 border-2 border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
        >
          Повторить всё равно
        </button>
      )}

      {view?.message && (
        <p role="alert" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {view.message}
        </p>
      )}

      {deck && (
        <div className="mt-5">
          <p role="status" className="mb-3 text-sm font-semibold text-slate-500">
            Выучено: {deck.learned} из {deck.total}
            {card && ` · в очереди: ${deck.queue.length}`}
          </p>

          {card ? (
            <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 p-6 text-center">
              <p className="text-2xl font-extrabold text-slate-900">{card.term}</p>

              {flipped ? (
                <>
                  <p aria-live="polite" className="mt-4 text-base leading-7 text-slate-800">
                    {card.definition}
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => answer(false)}
                      className={`${BTN} border-2 border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
                    >
                      Ещё повторить
                    </button>
                    <button
                      type="button"
                      onClick={() => answer(true)}
                      className={`${BTN} bg-emerald-700 text-white hover:bg-emerald-800`}
                    >
                      Знаю
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setFlipped(true)}
                  className={`${BTN} mt-5 bg-emerald-700 text-white hover:bg-emerald-800`}
                >
                  Показать определение
                </button>
              )}
            </div>
          ) : (
            <p role="status" className="rounded-2xl bg-amber-100 px-4 py-3 text-center text-lg font-extrabold text-amber-900">
              🎉 Все карточки выучены!
            </p>
          )}
        </div>
      )}
    </section>
  );
}
