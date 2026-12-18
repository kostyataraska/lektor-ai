"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  clearHistory,
  HISTORY_EVENT,
  HISTORY_KEY,
  parseHistory,
  type HistoryItem,
} from "@/lib/history";

function subscribe(callback: () => void) {
  window.addEventListener(HISTORY_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(HISTORY_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

const getSnapshot = () => {
  try {
    return localStorage.getItem(HISTORY_KEY) ?? "[]";
  } catch {
    return "[]";
  }
};

export default function HistoryList({ onSelect }: { onSelect: (item: HistoryItem) => void }) {
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => "[]");
  const items = useMemo(() => parseHistory(raw), [raw]);

  if (items.length === 0) return null;

  return (
    <div className="mt-4 rounded-2xl border-2 border-emerald-100 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-emerald-800">🕑 Недавние лекции</h3>
        <button
          type="button"
          onClick={clearHistory}
          className="text-sm font-semibold text-slate-500 underline hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          Очистить
        </button>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onSelect(item)}
              className="rounded-full bg-emerald-50 px-4 py-1.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300"
            >
              {item.name}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-500">Хранится только в вашем браузере.</p>
    </div>
  );
}
