// Результаты тестов хранятся в браузере отдельно для каждой лекции.
export interface Progress {
  best: number;
  total: number;
  attempts: number;
}

export const PROGRESS_KEY = "lektor-ai:progress";
export const PROGRESS_EVENT = "lektor-ai:progress-changed";

/** Короткий ключ лекции по её тексту (хеш + длина). */
export function lectureKey(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `${h}:${text.length}`;
}

export function parseProgress(raw: string): Record<string, Progress> {
  try {
    const data: unknown = JSON.parse(raw);
    return data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, Progress>)
      : {};
  } catch {
    return {};
  }
}

export function nextProgress(prev: Progress | undefined, score: number, total: number): Progress {
  if (!prev) return { best: score, total, attempts: 1 };
  const better = score / total > prev.best / prev.total;
  return {
    best: better ? score : prev.best,
    total: better ? total : prev.total,
    attempts: prev.attempts + 1,
  };
}

export function recordResult(key: string, score: number, total: number) {
  if (total <= 0) return;
  try {
    const all = parseProgress(localStorage.getItem(PROGRESS_KEY) ?? "{}");
    all[key] = nextProgress(all[key], score, total);
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
    window.dispatchEvent(new Event(PROGRESS_EVENT));
  } catch {
    // прогресс необязателен
  }
}
