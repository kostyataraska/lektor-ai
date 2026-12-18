// lib/summarize.ts
// Локальное алгоритмическое конспектирование (без нейросетей и внешних API).
// Предложения берутся из исходного текста дословно: ничего не дописывается.

export type SummaryMode = "short" | "detailed";

export interface SummaryPoint {
  text: string;
  important: boolean;
}

export interface SummaryBlock {
  heading: string;
  keywords: string[];
  points: SummaryPoint[];
}

export interface SummaryStats {
  sourceSentences: number;
  resultSentences: number;
  /** Длина всей загруженной лекции (до обрезки). */
  sourceChars: number;
  /** Сколько символов реально обработано (после обрезки по лимиту). */
  processedChars: number;
  /** Сколько символов занимает отобранный текст. */
  resultChars: number;
}

export interface SummaryResult {
  mode: SummaryMode;
  blocks: SummaryBlock[];
  stats: SummaryStats;
  notice?: string;
}

// ---------- Константы ----------

const MAX_INPUT_CHARS = 400_000;
const MIN_SENTENCES_FOR_SUMMARY = 4;
const SIMILARITY_LIMIT = 0.6;
const MIN_COMMON_STEMS = 3;
const CHUNK_SIZE = 8;
const PLACEHOLDER = "\u0001";

// В JS \b не работает с кириллицей, поэтому границы слов задаём так:
const L = "(?<![\\p{L}\\p{N}])";
const R = "(?![\\p{L}\\p{N}])";

const DEFINITION_RE = new RegExp(
  [
    `[—–-]\\s*(?:это|есть)${R}`,
    `${L}называ(?:ется|ются|ют|ем)${R}`,
    `${L}представляет\\s+собой${R}`,
    `${L}понимается${R}`,
    `${L}определя(?:ется|ются)\\s+как${R}`,
    `${L}определение${R}`,
    `${L}термин${R}`,
  ].join("|"),
  "iu"
);

const EMPHASIS_RE = new RegExp(
  `${L}(?:важно|следует\\s+(?:отметить|помнить|подчеркнуть)|необходимо\\s+(?:отметить|помнить)|обратите\\s+внимание|ключев[\\p{L}]*|главн[\\p{L}]*|вывод|в\\s+заключение|таким\\s+образом)${R}`,
  "iu"
);

const NUMBERED_HEADING_RE = /^(?:\d{1,2}(?:\.\d{1,2})*[.)]?\s+\S|§\s*\d+)/u;
const KEYWORD_HEADING_RE =
  /^(?:глава|раздел|тема|лекция|часть|введение|заключение|выводы|литература)(?![\p{L}\p{N}])/iu;

// Сокращения, после которых предложение обычно НЕ заканчивается (дальше идёт продолжение).
// Одиночные буквы («п.», «г.», «в.», инициалы) и цепочки из них («т.е.», «т.к.», «н.э.»)
// обрабатываются отдельным правилом в protectAbbreviations.
const NON_FINAL_ABBREVIATIONS = new Set([
  "рис", "табл", "стр", "см", "ср", "напр", "гл", "пп", "проф", "доц",
  "акад", "ул", "им", "гг", "вв", "тыс", "млн", "млрд", "руб", "коп",
  "чел", "экз", "англ", "нем", "франц", "лат", "прим",
  "вып", "ред", "изд", "сост", "отв",
]);

// Сокращения, которыми предложение часто заканчивается («… и т.д. Далее …»).
// Если после них идёт заглавная буква, считаем это границей предложения.
const FINAL_ABBREVIATIONS = new Set(["т.д", "т.п", "др", "пр"]);

// Кандидат в сокращение: до трёх групп «1–6 букв + точка» подряд, например «т.д.», «рис.»
const ABBREVIATION_CANDIDATE_RE = /(?<![\p{L}\p{N}.])(?:\p{L}{1,6}\.){1,3}/gu;

// Слово + знак конца предложения + сразу заглавная буква («предложение.Второе»)
const MISSING_SPACE_RE = /(?<![\p{L}\p{N}])(\p{L}+)([.!?])(?=[А-ЯЁ][а-яё])/gu;

const SENTENCE_SPLIT_RE =
  /(?<=[.!?…]["»”)\]]*)\s+(?=["«“(\[]?[А-ЯЁA-Z0-9])/u;

const STOP_WORDS = new Set(
  (
    "и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня " +
    "еще нет о из ему теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь " +
    "там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз " +
    "тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь этом один почти мой тем чтобы " +
    "нее сейчас были куда зачем всех никогда можно при два другой хоть после над больше тот через эти нас про них " +
    "какая много разве три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более " +
    "всегда конечно всю между это также который которая которое которые которых которого которой которым таким " +
    "такие такое такая либо весь вся свой своих свои является нужно должен должна должны будут будем например " +
    "однако поэтому образом"
  ).split(/\s+/)
);

// ---------- Типы внутренних данных ----------

interface Section {
  heading: string | null;
  paragraphs: string[];
}

interface Sentence {
  index: number;
  sectionIndex: number;
  text: string;
  contentWords: string[];
  stems: string[];
  stemSet: Set<string>;
  wordCount: number;
  paragraphStart: boolean;
  sectionStart: boolean;
  definition: boolean;
  emphasis: boolean;
  score: number;
}

interface Context {
  tf: Map<string, number>;
  surface: Map<string, Map<string, number>>;
}

interface Group {
  heading: string;
  sentences: Sentence[];
}

interface Lengths {
  original: number;
  processed: number;
}

// ---------- Вспомогательные функции ----------

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeWord(word: string): string {
  return word.replace(/ё/g, "е");
}

function getWords(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function isContentWord(word: string): boolean {
  return (
    word.length >= 3 &&
    !STOP_WORDS.has(normalizeWord(word)) &&
    !/^\p{N}+$/u.test(word)
  );
}

// Грубая «основа»: первые 5 букв. Объединяет формы слова: метод/методы/методом.
function stemOf(word: string): string {
  const w = normalizeWord(word);
  return w.length > 5 ? w.slice(0, 5) : w;
}

function isMostlyUppercase(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length < 3) return false;
  const upper = text.match(/\p{Lu}/gu) ?? [];
  return upper.length / letters.length >= 0.8;
}

function isHeadingLine(
  line: string,
  prevBlank: boolean,
  nextBlank: boolean
): boolean {
  const t = line.trim();
  if (t.length < 3 || t.length > 80) return false;
  if (/[.!?;,…]$/.test(t)) return false;
  if (t.split(/\s+/).length > 12) return false;
  if (!/\p{L}/u.test(t)) return false;

  if (NUMBERED_HEADING_RE.test(t) || KEYWORD_HEADING_RE.test(t)) return true;
  if (isMostlyUppercase(t)) return true;

  // Короткая строка, отделённая пустой строкой от предыдущего текста
  return (
    prevBlank &&
    !nextBlank &&
    t.length <= 60 &&
    t.split(/\s+/).length <= 8 &&
    /^\p{Lu}/u.test(t)
  );
}

function joinLines(lines: string[]): string {
  let result = "";
  for (const line of lines) {
    if (result === "") {
      result = line;
    } else if (/\p{L}-$/u.test(result) && /^\p{Ll}/u.test(line)) {
      // Перенос слова в PDF: «ис-» + «пользование»
      result = result.slice(0, -1) + line;
    } else {
      result += " " + line;
    }
  }
  return result;
}

// ---------- Разбор структуры ----------

function parseSections(text: string): Section[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const sections: Section[] = [];
  let current: Section = { heading: null, paragraphs: [] };
  let buffer: string[] = [];

  const isBlankAt = (i: number): boolean => (lines[i] ?? "").trim() === "";

  const flushParagraph = (): void => {
    if (buffer.length === 0) return;
    current.paragraphs.push(joinLines(buffer));
    buffer = [];
  };

  const flushSection = (): void => {
    flushParagraph();
    if (current.heading !== null || current.paragraphs.length > 0) {
      sections.push(current);
    }
  };

  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (line === "") {
      flushParagraph();
      return;
    }
    if (isHeadingLine(line, isBlankAt(i - 1), isBlankAt(i + 1))) {
      flushSection();
      current = { heading: line.replace(/:$/, "").trim(), paragraphs: [] };
      return;
    }
    buffer.push(line);
  });

  flushSection();
  return sections;
}

// «предложение.Второе» → «предложение. Второе».
// Пробел добавляется только после обычного русского слова из 3+ букв.
// Инициалы, сокращения, ЗАГЛАВНЫЕ аббревиатуры, латиница и числа не трогаем:
// если границу нельзя определить надёжно, текст остаётся как есть.
function fixMissingSpaces(paragraph: string): string {
  return paragraph.replace(
    MISSING_SPACE_RE,
    (match: string, word: string, mark: string) => {
      const lower = word.toLowerCase();
      const isPlainRussianWord = word.length >= 3 && /^[А-ЯЁ]?[а-яё]+$/.test(word);
      if (
        !isPlainRussianWord ||
        NON_FINAL_ABBREVIATIONS.has(lower) ||
        FINAL_ABBREVIATIONS.has(lower)
      ) {
        return match;
      }
      return `${word}${mark} `;
    }
  );
}

// Заменяет точки внутри сокращений и инициалов на PLACEHOLDER,
// чтобы после них не происходило деление на предложения.
function protectAbbreviations(paragraph: string): string {
  return paragraph.replace(ABBREVIATION_CANDIDATE_RE, (token: string) => {
    const body = token.slice(0, -1); // «т.д.» → «т.д»
    const key = body.toLowerCase();

    if (FINAL_ABBREVIATIONS.has(key)) return token;

    const isAbbreviation =
      NON_FINAL_ABBREVIATIONS.has(key) ||
      body.split(".").every((part) => part.length === 1); // «А.», «А.С.», «т.е.», «п.»

    return isAbbreviation ? token.split(".").join(PLACEHOLDER) : token;
  });
}

function splitSentences(paragraph: string): string[] {
  const prepared = protectAbbreviations(fixMissingSpaces(paragraph));
  return prepared
    .split(SENTENCE_SPLIT_RE)
    .map((s) => s.split(PLACEHOLDER).join(".").trim())
    .filter((s) => s.length > 0);
}

// ---------- Анализ предложений ----------

function analyze(sections: Section[]): Sentence[] {
  const sentences: Sentence[] = [];

  sections.forEach((section, sectionIndex) => {
    let sectionStart = true;

    section.paragraphs.forEach((paragraph) => {
      splitSentences(paragraph).forEach((text, i) => {
        if (!/\p{L}/u.test(text)) return; // номера страниц и мусор

        const words = getWords(text);
        const contentWords = words.filter(isContentWord);
        const stems = contentWords.map(stemOf);

        sentences.push({
          index: sentences.length,
          sectionIndex,
          text,
          contentWords,
          stems,
          stemSet: new Set(stems),
          wordCount: words.length,
          paragraphStart: i === 0,
          sectionStart,
          definition: DEFINITION_RE.test(text),
          emphasis: EMPHASIS_RE.test(text),
          score: 0,
        });
        sectionStart = false;
      });
    });
  });

  return sentences;
}

function buildContext(sentences: Sentence[]): Context {
  const tf = new Map<string, number>();
  const surface = new Map<string, Map<string, number>>();

  for (const s of sentences) {
    for (const word of s.contentWords) {
      const stem = stemOf(word);
      tf.set(stem, (tf.get(stem) ?? 0) + 1);

      let forms = surface.get(stem);
      if (!forms) {
        forms = new Map<string, number>();
        surface.set(stem, forms);
      }
      forms.set(word, (forms.get(word) ?? 0) + 1);
    }
  }

  return { tf, surface };
}

function scoreSentences(sentences: Sentence[], tf: Map<string, number>): void {
  let maxTf = 1;
  tf.forEach((value) => {
    if (value > maxTf) maxTf = value;
  });

  for (const s of sentences) {
    let sum = 0;
    s.stemSet.forEach((stem) => {
      sum += (tf.get(stem) ?? 0) / maxTf;
    });

    let score = sum / Math.sqrt(Math.max(s.stemSet.size, 6));
    if (s.definition) score *= 1.3;
    if (s.emphasis) score *= 1.15;
    if (s.paragraphStart) score *= 1.1;
    if (s.sectionStart) score *= 1.1;
    if (s.wordCount > 45) score *= 0.8;
    if (s.wordCount < 6) score *= 0.7;
    s.score = score;
  }
}

function isEligible(s: Sentence): boolean {
  return s.wordCount >= 4 && s.wordCount <= 80 && s.stemSet.size >= 2;
}

// Повтор: одинаковый набор основ либо много общих основ при высокой доле совпадения.
// Пара-тройка общих слов (например, название темы) повтором не считается.
function isNearDuplicate(a: Sentence, b: Sentence): boolean {
  let common = 0;
  a.stemSet.forEach((stem) => {
    if (b.stemSet.has(stem)) common++;
  });

  if (common === 0) return false;
  if (common === a.stemSet.size && common === b.stemSet.size) return true;
  if (common < MIN_COMMON_STEMS) return false;

  const union = a.stemSet.size + b.stemSet.size - common;
  return common / union >= SIMILARITY_LIMIT;
}

// Выбирает лучшие предложения без повторов и возвращает их в исходном порядке.
// alreadyChosen — предложения из предыдущих блоков: их повторы пропускаются.
function selectTop(
  candidates: Sentence[],
  limit: number,
  alreadyChosen: readonly Sentence[] = []
): Sentence[] {
  const ranked = [...candidates].sort(
    (a, b) => b.score - a.score || a.index - b.index
  );
  const chosen: Sentence[] = [];

  for (const s of ranked) {
    if (chosen.length >= limit) break;
    if (alreadyChosen.some((c) => isNearDuplicate(c, s))) continue;
    if (chosen.some((c) => isNearDuplicate(c, s))) continue;
    chosen.push(s);
  }

  return chosen.sort((a, b) => a.index - b.index);
}

function topKeywords(
  sentences: Sentence[],
  ctx: Context,
  maxCount: number
): string[] {
  const local = new Map<string, number>();
  for (const s of sentences) {
    for (const stem of s.stems) {
      local.set(stem, (local.get(stem) ?? 0) + 1);
    }
  }

  return [...local.entries()]
    .filter(([, count]) => count >= 2)
    .sort(
      (a, b) =>
        b[1] - a[1] || (ctx.tf.get(b[0]) ?? 0) - (ctx.tf.get(a[0]) ?? 0)
    )
    .slice(0, maxCount)
    .map(([stem]) => bestSurface(stem, ctx));
}

function bestSurface(stem: string, ctx: Context): string {
  const forms = ctx.surface.get(stem);
  if (!forms) return stem;
  let best = stem;
  let bestCount = 0;
  forms.forEach((count, form) => {
    if (count > bestCount) {
      best = form;
      bestCount = count;
    }
  });
  return best;
}

// ---------- Группировка в блоки ----------

function groupIntoBlocks(sentences: Sentence[], sections: Section[]): Group[] {
  const hasHeadings = sections.some((s) => s.heading !== null);

  if (hasHeadings) {
    const buckets: Sentence[][] = sections.map(() => []);
    for (const s of sentences) {
      buckets[s.sectionIndex]?.push(s);
    }
    return sections
      .map((section, i) => ({
        heading: section.heading ?? "Начало текста",
        sentences: buckets[i] ?? [],
      }))
      .filter((group) => group.sentences.length > 0);
  }

  const chunks: Sentence[][] = [];
  for (let i = 0; i < sentences.length; i += CHUNK_SIZE) {
    chunks.push(sentences.slice(i, i + CHUNK_SIZE));
  }
  if (chunks.length > 1) {
    const last = chunks[chunks.length - 1];
    const prev = chunks[chunks.length - 2];
    if (last && prev && last.length < 4) {
      prev.push(...last);
      chunks.pop();
    }
  }

  return chunks.map((chunk, i) => ({
    heading: chunks.length === 1 ? "Основное содержание" : `Часть ${i + 1}`,
    sentences: chunk,
  }));
}

// ---------- Сборка результата ----------

function toPoint(s: Sentence, forceImportant = false): SummaryPoint {
  return { text: s.text, important: forceImportant || s.definition || s.emphasis };
}

function makeResult(
  mode: SummaryMode,
  blocks: SummaryBlock[],
  sourceSentences: number,
  lengths: Lengths,
  notices: string[]
): SummaryResult {
  const points = blocks.flatMap((b) => b.points);
  return {
    mode,
    blocks,
    stats: {
      sourceSentences,
      resultSentences: points.length,
      sourceChars: lengths.original,
      processedChars: lengths.processed,
      resultChars: points.reduce((sum, p) => sum + p.text.length, 0),
    },
    notice: notices.length > 0 ? notices.join(" ") : undefined,
  };
}

export function summarize(text: string, mode: SummaryMode): SummaryResult {
  const source = text.trim();
  if (!source) {
    throw new Error("Нет текста для конспекта. Сначала загрузите лекцию.");
  }

  const notices: string[] = [];
  const originalChars = source.length; // длина до обрезки
  let working = source;
  if (working.length > MAX_INPUT_CHARS) {
    working = working.slice(0, MAX_INPUT_CHARS);
    notices.push(
      `Лекция очень длинная: обработаны первые ${working.length.toLocaleString("ru-RU")} из ${originalChars.toLocaleString("ru-RU")} символов.`
    );
  }
  const lengths: Lengths = {
    original: originalChars,
    processed: working.length,
  };

  const sections = parseSections(working);
  const sentences = analyze(sections);
  if (sentences.length === 0) {
    throw new Error("В тексте не найдено ни одного предложения для конспекта.");
  }

  const ctx = buildContext(sentences);
  scoreSentences(sentences, ctx.tf);

  const total = sentences.length;
  const eligible = sentences.filter(isEligible);

  // Короткий текст: конспектировать нечего, показываем текст как есть
  const fallback = (note: string): SummaryResult =>
    makeResult(
      mode,
      [
        {
          heading: "Текст лекции",
          keywords: [],
          points: sentences.map((s) => toPoint(s)),
        },
      ],
      total,
      lengths,
      [...notices, note]
    );

  if (total < MIN_SENTENCES_FOR_SUMMARY || eligible.length === 0) {
    return fallback("Текст слишком короткий для конспекта, показан целиком.");
  }

  if (mode === "short") {
    const limit = clamp(Math.round(eligible.length * 0.15), 3, 12);
    const chosen = selectTop(eligible, limit);
    return makeResult(
      mode,
      [
        {
          heading: "Основные мысли",
          keywords: topKeywords(sentences, ctx, 6),
          points: chosen.map((s) => toPoint(s)),
        },
      ],
      total,
      lengths,
      notices
    );
  }

  // Подробный конспект
  const blocks: SummaryBlock[] = [];
  const taken: Sentence[] = []; // уже выбранные в предыдущих блоках

  for (const group of groupIntoBlocks(sentences, sections)) {
    const candidates = group.sentences.filter(isEligible);
    if (candidates.length === 0) continue;

    const limit =
      candidates.length <= 2
        ? candidates.length
        : clamp(Math.round(candidates.length * 0.5), 2, 12);
    const chosen = selectTop(candidates, limit, taken);
    if (chosen.length === 0) continue; // все тезисы блока уже были выше

    taken.push(...chosen);

    let top: Sentence | undefined;
    for (const s of chosen) {
      if (!top || s.score > top.score) top = s;
    }

    blocks.push({
      heading: group.heading,
      keywords: topKeywords(group.sentences, ctx, 4),
      points: chosen.map((s) =>
        toPoint(s, chosen.length >= 3 && s === top)
      ),
    });
  }

  if (blocks.length === 0) {
    return fallback("Не удалось выделить блоки, показан весь текст.");
  }

  return makeResult(mode, blocks, total, lengths, notices);
}
