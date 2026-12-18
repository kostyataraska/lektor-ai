// Интервальное повторение (упрощённая система Лейтнера): знаешь карточку, и она приходит реже.
export interface CardState {
  box: number;
  due: number; // когда повторять, мс с 1970 года
}

const DAY_MS = 86_400_000;
/** Интервал в днях для каждой «коробки»; 0 = повторить сразу. */
export const BOX_DAYS = [0, 1, 2, 4, 8, 16];
export const SRS_KEY = "lektor-ai:srs";

export function reviewCard(state: CardState | undefined, known: boolean, now: number): CardState {
  const box = known ? Math.min((state?.box ?? 0) + 1, BOX_DAYS.length - 1) : 0;
  return { box, due: now + BOX_DAYS[box] * DAY_MS };
}

export const isDue = (state: CardState | undefined, now: number) => !state || state.due <= now;

export function loadSrs(): Record<string, CardState> {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(SRS_KEY) ?? "{}");
    return data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, CardState>)
      : {};
  } catch {
    return {};
  }
}

export function saveSrs(all: Record<string, CardState>) {
  try {
    localStorage.setItem(SRS_KEY, JSON.stringify(all));
  } catch {
    // расписание необязательно
  }
}
