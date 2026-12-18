export interface TextPart {
  text: string;
  match: boolean;
}

const MAX_HIGHLIGHTS = 1000;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Делит текст на куски для подсветки совпадений (без учёта регистра). */
export function splitByQuery(text: string, query: string): { parts: TextPart[]; count: number } {
  const q = query.trim();
  if (!q) return { parts: [{ text, match: false }], count: 0 };

  const re = new RegExp(escapeRegExp(q), "giu");
  const parts: TextPart[] = [];
  let last = 0;
  let count = 0;

  for (const m of text.matchAll(re)) {
    count++;
    if (count > MAX_HIGHLIGHTS) continue; // дальше только считаем
    const start = m.index ?? 0;
    if (start > last) parts.push({ text: text.slice(last, start), match: false });
    parts.push({ text: m[0], match: true });
    last = start + m[0].length;
  }
  if (count > MAX_HIGHLIGHTS) {
    // Подсветка оборвана на лимите: остаток выводим как есть
    const tail = text.slice(last);
    if (tail) parts.push({ text: tail, match: false });
  } else if (last < text.length) {
    parts.push({ text: text.slice(last), match: false });
  }
  return { parts, count };
}

/** Сжимает пробелы и склеивает переносы слов («конфиденциаль-\nность»), запоминая позиции в исходнике. */
function squash(s: string): { norm: string; map: number[] } {
  let norm = "";
  const map: number[] = [];
  let lastSpace = false;
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === "-" && i > 0 && /\p{L}/u.test(s[i - 1])) {
      const m = /^-[ \t]*\r?\n[ \t]*(?=\p{Ll})/u.exec(s.slice(i, i + 24));
      if (m) {
        i += m[0].length;
        continue;
      }
    }
    if (/\s/.test(ch)) {
      if (!lastSpace && norm) {
        norm += " ";
        map.push(i);
        lastSpace = true;
      }
      i++;
      continue;
    }
    norm += ch;
    map.push(i);
    lastSpace = false;
    i++;
  }
  return { norm: norm.trimEnd(), map };
}

/** Находит предложение в исходном тексте (устойчиво к другим пробелам и переносам строк). */
export function locateSentence(
  text: string,
  sentence: string
): { start: number; end: number } | null {
  const s = sentence.trim();
  if (!s) return null;

  const direct = text.indexOf(s);
  if (direct >= 0) return { start: direct, end: direct + s.length };

  const squashedText = squash(text);
  const squashedSentence = squash(s).norm;
  const at = squashedText.norm.indexOf(squashedSentence);
  if (at >= 0 && squashedSentence) {
    return {
      start: squashedText.map[at],
      end: squashedText.map[at + squashedSentence.length - 1] + 1,
    };
  }

  const words = s.split(/\s+/).filter(Boolean);
  for (const n of [words.length, 12, 6]) {
    if (n > words.length || n < 3) continue;
    const re = new RegExp(words.slice(0, n).map(escapeRegExp).join("\\s+"), "u");
    const m = re.exec(text);
    if (m) {
      const end = Math.min(text.length, m.index + Math.max(m[0].length, s.length));
      return { start: m.index, end };
    }
  }
  return null;
}
