// lib/history.ts
// Последние лекции хранятся только в браузере (localStorage).
export interface HistoryItem {
  id: string;
  name: string;
  text: string;
  savedAt: number;
}

export const HISTORY_KEY = "lektor-ai:history";
export const HISTORY_EVENT = "lektor-ai:history-changed";
const MAX_ITEMS = 5;
const MAX_CHARS = 400_000;

export function parseHistory(raw: string): HistoryItem[] {
  try {
    const data: unknown = JSON.parse(raw);
    return Array.isArray(data)
      ? data.filter((i): i is HistoryItem => typeof i?.text === "string" && typeof i?.name === "string")
      : [];
  } catch {
    return [];
  }
}

function write(items: HistoryItem[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(HISTORY_EVENT));
  } catch {
    // Хранилище переполнено или запрещено: история необязательна
  }
}

export function saveToHistory(name: string, text: string) {
  if (text.length > MAX_CHARS) return;
  const current = parseHistory(localStorage.getItem(HISTORY_KEY) ?? "[]");
  const item = { id: `${Date.now()}`, name, text, savedAt: Date.now() };
  write([item, ...current.filter((i) => i.text !== text)].slice(0, MAX_ITEMS));
}

export function clearHistory() {
  try {
    localStorage.removeItem(HISTORY_KEY);
    window.dispatchEvent(new Event(HISTORY_EVENT));
  } catch {
    // ничего страшного
  }
}
