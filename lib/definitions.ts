// Поиск определений вида «Термин — это …», «Термин это …», «Термин: …», «Под X понимается …».
export interface FoundDefinition {
  term: string;
  sentence: string;
}

// Термин: 1–6 слов, начинается с заглавной буквы или цифры (для «Под X …» можно со строчной)
const T = String.raw`([\p{Lu}\p{N}][\p{L}\p{N}+#\-]*(?:\s+[\p{L}\p{N}+#\-]+){0,5}?)`;
const T_ANY = String.raw`([\p{L}\p{N}][\p{L}\p{N}+#\-]*(?:\s+[\p{L}\p{N}+#\-]+){0,5}?)`;
const PAREN = String.raw`(?:\s*\([^)]{1,40}\))?`;
const REST = String.raw`(\S.{9,})`;

interface Pattern {
  re: RegExp;
  colon?: boolean;
}

const PATTERNS: Pattern[] = [
  // Первичный ключ — уникальный идентификатор…; Индекс (index) — структура…; Тип данных - это …
  { re: new RegExp(String.raw`^${T}${PAREN}\s+[—–-]\s+${REST}$`, "u") },
  // Внешний ключ это поле…; База данных представляет собой…; Схема есть описание…
  {
    re: new RegExp(
      String.raw`^${T}\s+(?:это|есть|представляет\s+собой|является|называется|называют|называются|являются)\s+${REST}$`,
      "u"
    ),
  },
  // Транзакция: набор операций…; Балансировка (Load Balancing): распределение запросов…
  { re: new RegExp(String.raw`^${T}${PAREN}:\s+(\p{Ll}.{14,})$`, "u"), colon: true },
  // Под нормализацией понимается…; Договором признаётся соглашение…
  {
    re: new RegExp(
      String.raw`^(?:Под\s+${T_ANY}|${T})\s+(?:понимается|понимают|определяется\s+как|называется|признаётся|признаются|считается|считаются)\s+${REST}$`,
      "u"
    ),
  },
];

/** Слова, с которых не может начинаться термин (местоимения, предлоги, вводные слова). */
const STOP_FIRST_WORDS = new Set([
  "это", "он", "она", "оно", "они", "его", "её", "ее", "их", "мой", "наш", "ваш", "свой",
  "такой", "такая", "такие", "данный", "данная", "этот", "эта", "эти", "тот", "та", "те",
  "здесь", "тогда", "если", "когда", "кроме", "например", "также", "однако", "важно", "обратите",
  "пример", "вывод", "итак", "таким", "отсюда", "именно", "поэтому", "потому", "после", "перед",
  "согласно", "для", "из", "на", "в", "во", "по", "при", "с", "со", "о", "об", "от", "до", "за",
  "без", "через", "между", "как", "что", "формально", "строго", "заметим", "отметим", "напомним",
  "замечание", "доказательство", "решение", "ответ", "следовательно", "значит",
]);

/** Одиночные слова-«ярлыки» слайдов и списков: это не термины. */
const GENERIC_LABELS = new Set([
  "определение", "плюсы", "минусы", "преимущества", "недостатки", "примеры", "итого", "итоги",
  "выводы", "цель", "цели", "задачи", "задача", "этапы", "виды", "типы", "свойства",
  "особенности", "формула", "примечание", "внимание", "суть", "идея", "понятие", "результат",
]);

interface Item {
  text: string;
  /** Предложение — единственная строка абзаца (так выглядит заголовок). */
  standalone: boolean;
}

/**
 * Делит текст на предложения. Строки внутри абзаца склеиваются, если следующая строка
 * продолжает предложение (начинается со строчной буквы, текст после PDF), а строки слайдов
 * с заглавной буквы и пункты списков остаются отдельными.
 * Пункт списка «Термин. Это …» превращается в «Термин — это …».
 */
function splitItems(text: string): Item[] {
  const out: Item[] = [];

  for (const paragraph of text.split(/\n\s*\n/)) {
    const lines = paragraph.split("\n").map((l) => l.trim()).filter(Boolean);
    const items: string[] = [];
    const listItems = new Set<number>();

    for (const line of lines) {
      const marker = /^(?:\d+[.)]|[-•–—*])\s+(.*)$/.exec(line);
      if (marker) {
        listItems.add(items.length);
        items.push(marker[1]);
        continue;
      }
      const prev = items[items.length - 1];
      if (prev === undefined) {
        items.push(line);
      } else if (/-$/.test(prev) && /^\p{Ll}/u.test(line)) {
        items[items.length - 1] = prev.slice(0, -1) + line; // перенос слова
      } else if (/^\p{Ll}/u.test(line) || /,$/.test(prev)) {
        items[items.length - 1] = `${prev} ${line}`;
      } else {
        items.push(line);
      }
    }

    items.forEach((item, index) => {
      const normalized = listItems.has(index)
        ? item.replace(/^(\p{Lu}[\p{L}\p{N}\-]*(?:\s+[\p{L}\p{N}\-]+){0,2})\.\s+Это\s/u, "$1 — это ")
        : item;
      const parts = normalized.split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}])/u);
      for (const part of parts) {
        out.push({ text: part.trim(), standalone: lines.length === 1 && parts.length === 1 });
      }
    });
  }

  return out.filter((i) => i.text.length >= 25 && i.text.length <= 400);
}

export function splitSentences(text: string): string[] {
  return splitItems(text).map((i) => i.text);
}

/** «Функция называется непрерывной, если …» определяет другое слово, а не «Функция». */
function isConditional(sentence: string): boolean {
  return (
    /\s(?:называется|называют|называются|считается|считаются)\s/.test(sentence) &&
    /,\s*(?:если|когда)\s/.test(sentence)
  );
}

/** Проверка для определений, найденных другими алгоритмами (например, режимом «термины»). */
export function isPlausibleDefinition(term: string, sentence: string): boolean {
  return validTerm(term) && !isConditional(sentence);
}

function validTerm(term: string): boolean {
  const words = term.split(/\s+/);
  const first = words[0].toLowerCase();
  if (term.length > 60 || words.length > 6 || !/\p{L}/u.test(term)) return false;
  if (STOP_FIRST_WORDS.has(first)) return false;
  if (words.length === 1) {
    if (GENERIC_LABELS.has(first)) return false;
    // «Существенными являются…»: прилагательное в косвенном падеже, а не термин
    if (/(?:ыми|ими|ого|его|ому|ему|ых|их)$/.test(first)) return false;
  }
  return true;
}

export function findDefinitions(text: string): FoundDefinition[] {
  const found: FoundDefinition[] = [];
  const seen = new Set<string>();

  for (const { text: sentence, standalone } of splitItems(text)) {
    // Заголовок без точки («Операционные системы: процессы и потоки») определением не считаем
    if (standalone && !/[.!?»")]$/.test(sentence)) continue;
    if (isConditional(sentence)) continue;

    for (const { re, colon } of PATTERNS) {
      const m = re.exec(sentence);
      if (!m) continue;
      // В последнем шаблоне термин лежит в одной из двух групп
      const groups = m.slice(1, -1).filter((g): g is string => typeof g === "string");
      const term = groups[0]?.trim();
      if (!term || !validTerm(term)) continue;

      if (colon) {
        const rest = m[m.length - 1];
        const commas = (rest.match(/,/g) ?? []).length;
        if (term.split(/\s+/).length > 2 || commas > 1 || /\sи\s/.test(rest)) continue;
      }

      const key = term.toLowerCase();
      if (seen.has(key)) break;
      seen.add(key);
      found.push({ term, sentence });
      break;
    }
  }
  return found;
}
