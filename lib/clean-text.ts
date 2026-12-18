// Очистка текста, извлечённого из PDF: номера страниц, колонтитулы, переносы слов.
const PAGE_NUM =
  /^\s*(?:[-–—]\s*)?\d{1,3}(?:\s*[-–—])?\s*$|^\s*(?:стр\.?|страница|page)\s*\d{1,3}(?:\s*(?:из|of|\/)\s*\d{1,3})?\s*$/i;

const signature = (line: string) => line.trim().toLowerCase().replace(/\d+/g, "#");

/**
 * Индексы строк с краёв страницы, где живут колонтитулы: первые и последние две.
 * На коротких страницах (до 4 строк) берём только самую первую и самую последнюю,
 * чтобы не принять за колонтитул обычный текст.
 */
function edgeLines(lines: string[]): number[] {
  const idx = lines.map((l, i) => (l.trim() ? i : -1)).filter((i) => i >= 0);
  if (idx.length === 0) return [];
  if (idx.length <= 4) return [idx[0], idx[idx.length - 1]];
  return [...idx.slice(0, 2), ...idx.slice(-2)];
}

export function cleanPdfPages(pages: string[]): string {
  const split = pages.map((p) => p.split("\n"));

  // Колонтитул: короткая строка с края страницы, повторяющаяся минимум на половине страниц
  const counts = new Map<string, number>();
  if (pages.length >= 4) {
    for (const lines of split) {
      for (const i of new Set(edgeLines(lines))) {
        const s = signature(lines[i]);
        if (s.length >= 3 && s.length <= 100) counts.set(s, (counts.get(s) ?? 0) + 1);
      }
    }
  }
  const threshold = Math.max(3, Math.ceil(pages.length * 0.5));
  const headers = new Set([...counts].filter(([, c]) => c >= threshold).map(([s]) => s));

  const cleaned = split.map((lines) => {
    const edges = new Set(edgeLines(lines));
    return lines
      .filter((l, i) => !PAGE_NUM.test(l) && !(edges.has(i) && headers.has(signature(l))))
      .join("\n");
  });

  return cleaned
    .join("\n\n")
    .replace(/\u00AD/g, "")
    .replace(/(\p{L})[-‐]\n(\p{Ll})/gu, "$1$2");
}
