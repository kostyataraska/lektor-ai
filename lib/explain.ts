// lib/explain.ts
// Локальное алгоритмическое «объяснение» материала лекции.
//
// ВАЖНО: это НЕ нейросеть и не генерация текста. Программа:
//   1) разбирает лекцию на разделы и предложения;
//   2) ищет в тексте определения, причины, примеры, термины и аббревиатуры;
//   3) отбирает и группирует ПРЕДЛОЖЕНИЯ ИЗ САМОЙ ЛЕКЦИИ (дословно).
// Ничего не пересказывается и не дописывается. Если материала не хватает,
// программа так и сообщает, а не придумывает.
//
// Разбор текста (сокращения, заголовки, предложения) намеренно скопирован из
// lib/summarize.ts, чтобы не менять модуль конспектирования. При желании позже
// его можно вынести в общий lib/text-utils.ts.

export type ExplainMode = "simple" | "detailed" | "terms";

export interface ExplainPoint {
  text: string;
  /** true — предложение дословно из лекции; false — короткая пометка программы. */
  fromText: boolean;
  /** Термин, к которому относится пояснение (для словарика и режима терминов). */
  term?: string;
}

export interface ExplainGroup {
  label: string;
  ordered?: boolean;
  points: ExplainPoint[];
}

export interface ExplainBlock {
  heading: string;
  /** Короткая метка рядом с заголовком, например «Есть определение». */
  badge?: string;
  /** Предупреждение, когда в тексте не хватает информации. */
  warning?: string;
  groups: ExplainGroup[];
}

export interface ExplainStats {
  sourceSentences: number;
  /** Сколько разных предложений лекции показано в результате. */
  usedSentences: number;
  sourceChars: number;
  processedChars: number;
}

export interface ExplainResult {
  mode: ExplainMode;
  blocks: ExplainBlock[];
  /** Если задано, объяснять нечего: в тексте недостаточно информации. */
  insufficient?: string;
  notices: string[];
  stats: ExplainStats;
}

/** Названия меток у терминов (общие для логики и интерфейса). */
export const BADGE = {
  defined: "Есть определение",
  abbreviation: "Расшифровка аббревиатуры",
  missing: "Определения нет",
} as const;

/** Честный список ограничений демонстрационного режима (показывается в интерфейсе). */
export const EXPLAIN_LIMITATIONS: readonly string[] = [
  "Это не нейросеть: программа не понимает смысл, а ищет в тексте признаки (слова-маркеры, частоты, структуру).",
  "Ничего не пересказывается и не переформулируется: показываются дословные предложения из вашей лекции.",
  "«Простота» достигается отбором коротких предложений и добавлением определений, которые уже есть в самой лекции.",
  "Если в лекции нет определения термина, программа это сообщит и покажет только то, как термин употреблён в тексте.",
  "Определения и термины находятся по шаблонам («X — это…», «называется», «под X понимается», аббревиатуры в скобках). Нестандартные формулировки могут быть пропущены.",
  "Для сканов без текстового слоя, таблиц, формул и текста в несколько колонок результат может быть неполным или неточным.",
];

// ---------- Константы ----------

const MAX_INPUT_CHARS = 400_000;
const MIN_SENTENCES = 5;
const CHUNK_SIZE = 10;
const MAX_BLOCKS = 25;
const MAX_TERMS = 12;
const SIMILARITY_LIMIT = 0.6;
const MIN_COMMON_STEMS = 3;
const PLACEHOLDER = "\u0001";

// ---------- Регулярные выражения и словари (из summarize.ts) ----------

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

// ---------- Вспомогательные функции ----------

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

// ---------- Дополнительные признаки для объяснения ----------

// Определение, выраженное явными словами (без слабых «термин» и «определение»)
const STRONG_DEFINITION_RE = new RegExp(
  [
    `[—–-]\\s*(?:это|есть)${R}`,
    `${L}называ(?:ется|ются|ют|ем)${R}`,
    `${L}представля(?:ет|ют)(?:ся)?\\s+собой${R}`,
    `${L}понима(?:ется|ют|ем)${R}`,
    `${L}определя(?:ется|ются)\\s+как${R}`,
    `${L}означа(?:ет|ют)${R}`,
  ].join("|"),
  "iu"
);

// Слова-маркеры «важного» (строже, чем EMPHASIS_RE: без «главное» и «ключевой»)
const NOTICE_RE = new RegExp(
  `${L}(?:важно|следует\\s+(?:отметить|помнить|подчеркнуть)|необходимо\\s+(?:отметить|помнить)|стоит\\s+(?:отметить|помнить)|обратите\\s+внимание|запомните|в\\s+заключение|таким\\s+образом|итак|вывод)${R}`,
  "iu"
);

const CAUSE_RE = new RegExp(
  `${L}(?:потому\\s+что|так\\s+как|поскольку|поэтому|следовательно|вследствие|в\\s+результате|благодаря|приводит\\s+к|приводят\\s+к|обусловлен[\\p{L}]*|из-за|отсюда)${R}`,
  "iu"
);

const EXAMPLE_RE = new RegExp(
  `${L}(?:например|к\\s+примеру|в\\s+качестве\\s+примера|пример(?:ом|е|ы|ов|а|ами|ам)?|допустим|предположим|рассмотрим|скажем)${R}`,
  "iu"
);

// Шаблоны, из которых извлекается определяемый термин
const TERM_WORD = "\\p{L}[\\p{L}\\p{N}-]*";

// «Алгоритм — это …», «Стек — структура данных, …»
const DASH_DEFINITION_RE = new RegExp(
  `^[«"“]?(${TERM_WORD}(?:\\s+${TERM_WORD}){0,4})[»"”]?(?:\\s*\\([^()]{1,30}\\))?\\s+[—–-]\\s+(\\S.*)$`,
  "u"
);
// «Алгоритмом называется …» (термин в творительном падеже в начале)
const INSTRUMENTAL_FIRST_RE = new RegExp(
  `^[«"“]?(${TERM_WORD})[»"”]?\\s+называ(?:ется|ются)${R}`,
  "iu"
);
const INSTRUMENTAL_END_RE = /(?:ом|ем|ой|ей|ами|ями|ым|им|ыми|ими)$/i;
// «Под алгоритмом понимается …»
const UNDERSTOOD_RE = new RegExp(
  `${L}под\\s+[«"“]?(${TERM_WORD}(?:\\s+${TERM_WORD}){0,3})[»"”]?\\s+понима(?:ется|ют|ем)${R}`,
  "iu"
);
// «Алгоритм представляет собой …», «Стек является …»
const IS_DEFINITION_RE = new RegExp(
  `^[«"“]?(${TERM_WORD}(?:\\s+${TERM_WORD}){0,3})[»"”]?\\s+(?:представля(?:ет|ют)(?:ся)?\\s+собой|определя(?:ется|ются)\\s+как|является|являются|означа(?:ет|ют)|обознача(?:ет|ют))${R}`,
  "iu"
);
// «Последовательность действий называется алгоритмом»
const CALLED_RE = new RegExp(
  `${L}называ(?:ется|ются|ют|ем)\\s+[«"“]?(${TERM_WORD})(?:\\s+(${TERM_WORD}))?`,
  "iu"
);

const QUOTED_RE = /[«“"]([^«»“”"\n]{2,40})[»”"]/gu;
const ABBR_IN_PARENS_RE = /\(([A-ZА-ЯЁ]{2,8})\)/gu;
const ABBR_WITH_EXPANSION_RE = /(?<![\p{L}\p{N}])([A-ZА-ЯЁ]{2,8})\s*\(([^()]{4,80})\)/gu;

// ---------- Внутренние типы ----------

interface Section {
  heading: string | null;
  paragraphs: string[];
}

interface ExtractedTerm {
  term: string;
  /** true — термин в именительном падеже («Алгоритм — это…»). */
  nominative: boolean;
}

interface Sentence {
  index: number;
  sectionIndex: number;
  text: string;
  wordCount: number;
  contentWords: string[];
  stemList: string[];
  stemSet: Set<string>;
  wordSet: Set<string>;
  paragraphStart: boolean;
  sectionStart: boolean;
  defined: ExtractedTerm | null;
  definition: boolean;
  cause: boolean;
  example: boolean;
  emphasis: boolean;
  notice: boolean;
  score: number;
}

interface Context {
  tf: Map<string, number>;
  surface: Map<string, Map<string, number>>;
  maxTf: number;
}

interface Group {
  heading: string;
  sentences: Sentence[];
}

type TermSource = "definition" | "abbreviation" | "quote" | "frequent";

const TERM_SOURCE_RANK: Record<TermSource, number> = {
  definition: 0,
  abbreviation: 1,
  quote: 2,
  frequent: 3,
};

interface Term {
  key: string;
  display: string;
  nominative: boolean;
  source: TermSource;
  defIndex?: number;
  /** Расшифровка аббревиатуры в точности как в тексте. */
  expansion?: string;
  /** Для аббревиатур: сама аббревиатура в нижнем регистре (для поиска). */
  abbr?: string;
  /** Аббревиатура так, как она написана в тексте. */
  abbrShown?: string;
  stems: string[];
  firstIndex: number;
  weight: number;
}

// ---------- Извлечение терминов ----------

function countWords(text: string): number {
  return (text.match(/[\p{L}\p{N}]+/gu) ?? []).length;
}

function cleanTerm(raw: string): string {
  return raw.replace(/[«»“”"]/g, "").replace(/\s+/g, " ").trim();
}

// Подходит ли фраза на роль термина: не длиннее 5 слов и не начинается со служебного слова
function isTermPhrase(phrase: string): boolean {
  const words = getWords(phrase);
  if (words.length === 0 || words.length > 5) return false;
  const first = normalizeWord(words[0] ?? "");
  if (STOP_WORDS.has(first) || /^\p{N}+$/u.test(first)) return false;
  return /\p{L}/u.test(phrase);
}

function extractDefinedTerm(sentence: string): ExtractedTerm | null {
  // Убираем маркер списка в начале: «1. », «- », «• »
  const s = sentence.replace(/^\s*(?:\d+[.)]|[-•*])\s+/u, "");

  const dash = DASH_DEFINITION_RE.exec(s);
  if (dash && dash[1] && dash[2] && isTermPhrase(dash[1]) && countWords(dash[2]) >= 3) {
    return { term: cleanTerm(dash[1]), nominative: true };
  }

  const instrumental = INSTRUMENTAL_FIRST_RE.exec(s);
  if (
    instrumental &&
    instrumental[1] &&
    INSTRUMENTAL_END_RE.test(instrumental[1]) &&
    isTermPhrase(instrumental[1])
  ) {
    return { term: cleanTerm(instrumental[1]), nominative: false };
  }

  const understood = UNDERSTOOD_RE.exec(s);
  if (understood && understood[1] && isTermPhrase(understood[1])) {
    return { term: cleanTerm(understood[1]), nominative: false };
  }

  const isDefinition = IS_DEFINITION_RE.exec(s);
  if (isDefinition && isDefinition[1] && isTermPhrase(isDefinition[1])) {
    return { term: cleanTerm(isDefinition[1]), nominative: true };
  }

  const called = CALLED_RE.exec(s);
  if (called && called[1] && isTermPhrase(called[1])) {
    // «Класс называется шаблоном…»: слева одно слово — определяется именно оно.
    // «Конечная последовательность действий называется алгоритмом»: определяется то, что справа.
    const before = s.slice(0, called.index).replace(/[,\s]+$/u, "");
    if (countWords(before) === 1 && isTermPhrase(before)) {
      return { term: cleanTerm(before), nominative: true };
    }

    // Второе слово берём только для прилагательных в творительном падеже:
    // «называется объектно-ориентированным программированием»
    const second = called[2];
    const useSecond =
      second !== undefined &&
      /(?:ым|им|ой|ей|ыми|ими)$/i.test(called[1]) &&
      !STOP_WORDS.has(normalizeWord(second.toLowerCase()));
    return {
      term: cleanTerm(useSecond ? `${called[1]} ${second}` : called[1]),
      nominative: false,
    };
  }

  return null;
}

// Совпадают ли первые буквы слов с аббревиатурой («объектно-ориентированное программирование» → ООП)
function initialsMatch(abbr: string, words: string[]): boolean {
  const parts = words.flatMap((w) => w.split("-")).filter((p) => p.length > 0);
  const initials = parts.map((p) => normalizeWord(p.charAt(0).toLowerCase())).join("");
  return initials === normalizeWord(abbr.toLowerCase());
}

function expansionMatches(abbr: string, words: string[]): boolean {
  if (initialsMatch(abbr, words)) return true;
  const withoutStop = words.filter((w) => !STOP_WORDS.has(normalizeWord(w.toLowerCase())));
  return withoutStop.length > 0 && initialsMatch(abbr, withoutStop);
}

interface Abbreviation {
  abbr: string;
  expansion: string;
}

function extractAbbreviations(sentence: string): Abbreviation[] {
  const found: Abbreviation[] = [];
  const coveredParens = new Set<number>();

  // «ООП (объектно-ориентированное программирование)»
  for (const match of sentence.matchAll(ABBR_WITH_EXPANSION_RE)) {
    const abbr = match[1];
    const expansion = match[2]?.trim();
    if (!abbr || !expansion || match.index === undefined) continue;
    const words = expansion.split(/\s+/).map((w) => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ""));
    if (words.every((w) => w.length > 0) && expansionMatches(abbr, words)) {
      found.push({ abbr, expansion });
      coveredParens.add(match.index + abbr.length);
    }
  }

  // «Объектно-ориентированное программирование (ООП)»
  for (const match of sentence.matchAll(ABBR_IN_PARENS_RE)) {
    const abbr = match[1];
    if (!abbr || match.index === undefined) continue;
    const before = sentence.slice(0, match.index).trim().split(/\s+/);
    const tokens: string[] = [];
    for (let i = before.length - 1; i >= 0 && tokens.length < 8; i--) {
      const token = before[i] ?? "";
      if (!/^[\p{L}-]+$/u.test(token)) break;
      tokens.unshift(token);
    }
    for (let k = 1; k <= tokens.length; k++) {
      const candidate = tokens.slice(tokens.length - k);
      if (expansionMatches(abbr, candidate)) {
        found.push({ abbr, expansion: candidate.join(" ") });
        break;
      }
    }
  }

  return found;
}

function termStems(display: string): string[] {
  return getWords(display)
    .filter((w) => w.length >= 2)
    .map(stemOf);
}

function termKey(display: string): string {
  return termStems(display).join("_");
}

function sentenceHasTerm(s: Sentence, term: Term): boolean {
  if (term.abbr !== undefined && s.wordSet.has(term.abbr)) return true;
  if (term.stems.length === 0) return false;
  return term.stems.every((stem) => s.stemSet.has(stem) || s.wordSet.has(stem));
}

// Добавляет кандидата или улучшает уже найденного с тем же ключом
function upsertTerm(terms: Map<string, Term>, candidate: Term): void {
  const existing = terms.get(candidate.key);
  if (!existing) {
    terms.set(candidate.key, candidate);
    return;
  }

  if (TERM_SOURCE_RANK[candidate.source] < TERM_SOURCE_RANK[existing.source]) {
    existing.source = candidate.source;
  }
  if (existing.defIndex === undefined) existing.defIndex = candidate.defIndex;
  if (existing.expansion === undefined) existing.expansion = candidate.expansion;
  if (existing.abbr === undefined) existing.abbr = candidate.abbr;
  if (existing.abbrShown === undefined) existing.abbrShown = candidate.abbrShown;
  // Полное название лучше аббревиатуры в заголовке
  if (
    candidate.source === "definition" &&
    candidate.nominative &&
    existing.abbrShown !== undefined &&
    existing.display === existing.abbrShown
  ) {
    existing.display = candidate.display;
  } else if (candidate.nominative && !existing.nominative) {
    existing.display = candidate.display;
    existing.nominative = true;
  }
  existing.firstIndex = Math.min(existing.firstIndex, candidate.firstIndex);
}

// Грубый отсев слов, которые заведомо не термины: возвратные глаголы и местоимения
function looksLikeVerbOrPronoun(word: string): boolean {
  return (
    /(?:ются|ется|ятся|аться|яться|ться|тся)$/u.test(word) ||
    /^(?:котор|кажд|некотор|люб(?:ой|ая|ое|ые|ого|ым|ых|ому|ую))/u.test(word)
  );
}

function collectTerms(sentences: Sentence[], ctx: Context): Term[] {
  const terms = new Map<string, Term>();

  for (const s of sentences) {
    if (s.defined) {
      const display = s.defined.term;
      const key = termKey(display);
      if (key) {
        upsertTerm(terms, {
          key,
          display,
          nominative: s.defined.nominative,
          source: "definition",
          defIndex: s.index,
          stems: termStems(display),
          firstIndex: s.index,
          weight: 0,
        });
      }
    }

    for (const { abbr, expansion } of extractAbbreviations(s.text)) {
      const lower = normalizeWord(abbr.toLowerCase());
      upsertTerm(terms, {
        key: termKey(expansion) || `abbr:${lower}`,
        display: abbr,
        nominative: true,
        source: "abbreviation",
        expansion,
        abbr: lower,
        abbrShown: abbr,
        stems: termStems(expansion),
        firstIndex: s.index,
        weight: 0,
      });
    }

    for (const match of s.text.matchAll(QUOTED_RE)) {
      const phrase = cleanTerm(match[1] ?? "");
      if (!phrase || countWords(phrase) > 3 || !isTermPhrase(phrase)) continue;
      if (phrase.length >= s.text.length - 4) continue; // всё предложение в кавычках
      if (/\p{Ll}\p{Lu}/u.test(phrase)) continue; // имена вроде «получитьОценку» — это код, не термин
      const key = termKey(phrase);
      if (!key) continue;
      upsertTerm(terms, {
        key,
        display: phrase,
        nominative: false,
        source: "quote",
        stems: termStems(phrase),
        firstIndex: s.index,
        weight: 0,
      });
    }
  }

  // Частые длинные слова без определения: возможные ключевые понятия
  const knownStems = new Set<string>();
  terms.forEach((t) => t.stems.forEach((stem) => knownStems.add(stem)));

  ctx.tf.forEach((count, stem) => {
    if (count < 3 || knownStems.has(stem)) return;
    const forms = ctx.surface.get(stem);
    if (!forms) return;
    let best = "";
    let bestCount = 0;
    forms.forEach((c, form) => {
      if (c > bestCount) {
        best = form;
        bestCount = c;
      }
    });
    if (best.length < 7 || looksLikeVerbOrPronoun(best)) return;
    const first = sentences.find((s) => s.stemSet.has(stem));
    upsertTerm(terms, {
      key: stem,
      display: best,
      nominative: false,
      source: "frequent",
      stems: [stem],
      firstIndex: first ? first.index : 0,
      weight: count * Math.min(best.length, 12),
    });
  });

  return [...terms.values()];
}

// Порядок: определения → аббревиатуры → термины в кавычках → частые слова
function pickTerms(all: Term[]): Term[] {
  const bySource = (source: TermSource, cap: number): Term[] =>
    all
      .filter((t) => t.source === source)
      .sort((a, b) =>
        source === "frequent" ? b.weight - a.weight : a.firstIndex - b.firstIndex
      )
      .slice(0, cap);

  return [
    ...bySource("definition", MAX_TERMS),
    ...bySource("abbreviation", 4),
    ...bySource("quote", 4),
    ...bySource("frequent", 4),
  ].slice(0, MAX_TERMS);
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
        const stemList = contentWords.map(stemOf);
        const defined = extractDefinedTerm(text);

        sentences.push({
          index: sentences.length,
          sectionIndex,
          text,
          wordCount: words.length,
          contentWords,
          stemList,
          stemSet: new Set(stemList),
          wordSet: new Set(words.map(normalizeWord)),
          paragraphStart: i === 0,
          sectionStart,
          defined,
          definition: defined !== null || DEFINITION_RE.test(text),
          cause: CAUSE_RE.test(text),
          example: EXAMPLE_RE.test(text),
          emphasis: EMPHASIS_RE.test(text),
          notice: NOTICE_RE.test(text),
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

  let maxTf = 1;
  tf.forEach((value) => {
    if (value > maxTf) maxTf = value;
  });

  return { tf, surface, maxTf };
}

function scoreSentences(sentences: Sentence[], ctx: Context): void {
  for (const s of sentences) {
    let sum = 0;
    s.stemSet.forEach((stem) => {
      sum += (ctx.tf.get(stem) ?? 0) / ctx.maxTf;
    });

    let score = sum / Math.sqrt(Math.max(s.stemSet.size, 6));
    if (s.definition) score *= 1.3;
    if (s.emphasis) score *= 1.15;
    if (s.paragraphStart) score *= 1.1;
    if (s.sectionStart) score *= 1.1;
    if (s.wordCount < 6) score *= 0.7;
    s.score = score;
  }
}

// Подходящее для показа предложение: не обрывок и не «простыня»
function isUsable(s: Sentence): boolean {
  return s.wordCount >= 4 && s.wordCount <= 80 && s.stemSet.size >= 2;
}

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

// Лучшие по оценке предложения без повторов; результат в порядке текста
function selectTop(
  candidates: Sentence[],
  limit: number,
  blocked: readonly Sentence[] = [],
  perSectionCap = Infinity,
  weight: (s: Sentence) => number = (s) => s.score
): Sentence[] {
  const ranked = [...candidates].sort(
    (a, b) => weight(b) - weight(a) || a.index - b.index
  );
  const chosen: Sentence[] = [];
  const perSection = new Map<number, number>();

  for (const s of ranked) {
    if (chosen.length >= limit) break;
    if ((perSection.get(s.sectionIndex) ?? 0) >= perSectionCap) continue;
    if (blocked.some((b) => isNearDuplicate(b, s))) continue;
    if (chosen.some((c) => isNearDuplicate(c, s))) continue;
    chosen.push(s);
    perSection.set(s.sectionIndex, (perSection.get(s.sectionIndex) ?? 0) + 1);
  }

  return chosen.sort((a, b) => a.index - b.index);
}

function topKeywordStems(sentences: Sentence[], maxCount: number): string[] {
  const local = new Map<string, number>();
  for (const s of sentences) {
    for (const stem of s.stemList) {
      local.set(stem, (local.get(stem) ?? 0) + 1);
    }
  }
  return [...local.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxCount)
    .map(([stem]) => stem);
}

function quote(s: Sentence, term?: string): ExplainPoint {
  return term === undefined
    ? { text: s.text, fromText: true }
    : { text: s.text, fromText: true, term };
}

function note(text: string): ExplainPoint {
  return { text, fromText: false };
}

function insufficientMaterial(count: number): string {
  return (
    `В загруженном тексте слишком мало материала, чтобы его объяснить: подходящих предложений — ${count}, ` +
    `нужно не меньше ${MIN_SENTENCES}. Программа не будет придумывать недостающее. Загрузите более полную лекцию.`
  );
}

// ---------- Режим «Простое объяснение» ----------

function explainSimple(
  sentences: Sentence[],
  terms: Term[],
  usedAll: Set<number>
): { blocks: ExplainBlock[]; insufficient?: string } {
  const usable = sentences.filter(isUsable);
  if (usable.length < MIN_SENTENCES) {
    return { blocks: [], insufficient: insufficientMaterial(usable.length) };
  }

  // Предпочитаем короткие предложения: их проще читать
  const shortOnes = usable.filter((s) => s.wordCount <= 30);
  const useShort = shortOnes.length >= 3;
  const pool = useShort ? shortOnes : usable;
  const lengthFactor = (s: Sentence): number =>
    s.wordCount <= 22 ? 1 : s.wordCount <= 30 ? 0.85 : 0.7;
  const weight = (s: Sentence): number => s.score * lengthFactor(s);

  const main = selectTop(pool, 1, [], Infinity, weight);
  const keyLimit = Math.min(6, Math.max(3, Math.round(pool.length * 0.12)));
  const keyPoints = selectTop(pool, keyLimit, main, 2, weight);

  const shown = [...main, ...keyPoints];
  shown.forEach((s) => usedAll.add(s.index));

  const groups: ExplainGroup[] = [];
  if (main.length > 0) {
    groups.push({ label: "Главная мысль", points: main.map((s) => quote(s)) });
  }
  if (keyPoints.length > 0) {
    groups.push({
      label: "Что нужно запомнить",
      ordered: true,
      points: keyPoints.map((s) => quote(s)),
    });
  }

  // Слова из выбранных предложений, которые лекция объясняет сама
  const shownIndexes = new Set(shown.map((s) => s.index));
  const glossary: ExplainPoint[] = [];
  for (const term of terms) {
    if (term.source !== "definition" || term.defIndex === undefined) continue;
    if (shownIndexes.has(term.defIndex)) continue;
    const mentioned = shown.some((s) => sentenceHasTerm(s, term));
    const definition = sentences[term.defIndex];
    if (mentioned && definition) {
      glossary.push(quote(definition, term.display));
      usedAll.add(definition.index);
    }
    if (glossary.length >= 4) break;
  }
  if (glossary.length > 0) {
    groups.push({
      label: "Слова из этих пунктов, которые лекция объясняет сама",
      points: glossary,
    });
  }

  const block: ExplainBlock = { heading: "Простое объяснение", groups };
  if (!useShort) {
    block.warning =
      "В лекции мало коротких предложений, поэтому среди выбранных есть длинные.";
  } else if (keyPoints.length < 3) {
    block.warning = "Материала немного: показано всё, что удалось выделить.";
  }
  return { blocks: [block] };
}

// ---------- Режим «Подробное объяснение» ----------

function groupSections(sentences: Sentence[], sections: Section[]): Group[] {
  if (sections.some((s) => s.heading !== null)) {
    const buckets: Sentence[][] = sections.map(() => []);
    for (const s of sentences) buckets[s.sectionIndex]?.push(s);
    return sections
      .map((section, i) => ({
        heading: section.heading ?? "Начало текста",
        sentences: buckets[i] ?? [],
      }))
      .filter((g) => g.sentences.length > 0);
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

function explainDetailed(
  sentences: Sentence[],
  sections: Section[],
  ctx: Context,
  usedAll: Set<number>,
  notices: string[]
): { blocks: ExplainBlock[]; insufficient?: string } {
  const usableCount = sentences.filter(isUsable).length;
  if (usableCount < MIN_SENTENCES) {
    return { blocks: [], insufficient: insufficientMaterial(usableCount) };
  }

  const groups = groupSections(sentences, sections);
  const keywordStems = groups.map((g) => topKeywordStems(g.sentences, 6));

  const blocks: ExplainBlock[] = [];

  groups.forEach((group, groupIndex) => {
    const usable = group.sentences.filter(isUsable);
    const block: ExplainBlock = { heading: group.heading, groups: [] };

    if (usable.length < 2) {
      block.warning =
        "В этом разделе слишком мало текста, чтобы объяснить его подробнее. Показано только то, что в нём есть.";
      if (usable.length > 0) {
        block.groups.push({
          label: "Что сказано в разделе",
          points: usable.map((s) => quote(s)),
        });
        usable.forEach((s) => usedAll.add(s.index));
      }
      blocks.push(block);
      return;
    }

    const shown: Sentence[] = [];
    const take = (list: Sentence[], limit: number): Sentence[] => {
      const result: Sentence[] = [];
      for (const s of list) {
        if (result.length >= limit) break;
        if (shown.some((x) => isNearDuplicate(x, s))) continue;
        result.push(s);
        shown.push(s);
      }
      return result;
    };

    const topic = take([usable[0] as Sentence], 1);
    const rest = usable.slice(1);
    const definitions = take(rest.filter((s) => s.definition), 3);
    const causes = take(rest.filter((s) => !s.definition && s.cause), 3);
    const examples = take(rest.filter((s) => !s.definition && !s.cause && s.example), 3);
    const important = take(
      rest.filter((s) => !s.definition && !s.cause && !s.example && s.notice),
      2
    );

    const plain = rest.filter((s) => !s.definition && !s.cause && !s.example && !s.notice);
    const mainLimit = Math.min(6, Math.max(2, Math.round(plain.length * 0.4)));
    const mainPoints = selectTop(plain, mainLimit, shown);
    shown.push(...mainPoints);

    if (topic.length > 0) {
      block.groups.push({ label: "О чём раздел", points: topic.map((s) => quote(s)) });
    }
    if (definitions.length > 0) {
      block.groups.push({
        label: "Определения",
        points: definitions.map((s) => quote(s, s.defined?.term)),
      });
    }
    if (mainPoints.length > 0) {
      block.groups.push({
        label: "Основные положения",
        points: mainPoints.map((s) => quote(s)),
      });
    }
    if (causes.length > 0) {
      block.groups.push({ label: "Причины и следствия", points: causes.map((s) => quote(s)) });
    }
    if (examples.length > 0) {
      block.groups.push({ label: "Примеры из лекции", points: examples.map((s) => quote(s)) });
    }
    if (important.length > 0) {
      block.groups.push({ label: "Важное и выводы", points: important.map((s) => quote(s)) });
    }

    const keywords = (keywordStems[groupIndex] ?? [])
      .slice(0, 5)
      .map((stem) => bestSurface(stem, ctx));
    if (keywords.length > 0) {
      block.groups.push({
        label: "Ключевые слова раздела",
        points: [note(keywords.join(", "))],
      });
    }

    // Связи: общие ключевые понятия с другими разделами
    if (groups.length > 1) {
      const mine = new Set(keywordStems[groupIndex] ?? []);
      const links: { heading: string; shared: string[] }[] = [];
      groups.forEach((other, otherIndex) => {
        if (otherIndex === groupIndex) return;
        const shared = (keywordStems[otherIndex] ?? []).filter((stem) => mine.has(stem));
        if (shared.length >= 2) links.push({ heading: other.heading, shared });
      });
      links
        .sort((a, b) => b.shared.length - a.shared.length)
        .slice(0, 2)
        .forEach((link) => {
          const names = link.shared.slice(0, 3).map((stem) => `«${bestSurface(stem, ctx)}»`);
          const linkGroup: ExplainGroup = {
            label: "Связь с другими разделами",
            points: [note(`Понятия ${names.join(", ")} разбираются также в разделе «${link.heading}».`)],
          };
          block.groups.push(linkGroup);
        });
    }

    shown.forEach((s) => usedAll.add(s.index));
    blocks.push(block);
  });

  if (blocks.length > MAX_BLOCKS) {
    notices.push(
      `Разделов очень много: показаны первые ${MAX_BLOCKS} из ${blocks.length}.`
    );
    return { blocks: blocks.slice(0, MAX_BLOCKS) };
  }
  return { blocks };
}

// ---------- Режим «Сложные термины» ----------

function explainTerms(
  sentences: Sentence[],
  ctx: Context,
  usedAll: Set<number>
): { blocks: ExplainBlock[]; insufficient?: string } {
  const picked = pickTerms(collectTerms(sentences, ctx));

  if (picked.length === 0) {
    return {
      blocks: [],
      insufficient:
        "В тексте не найдено ни определений, ни аббревиатур, ни часто повторяющихся терминов, поэтому объяснять нечего. " +
        "Программа не будет придумывать определения. Загрузите лекцию, в которой термины определены.",
    };
  }

  const blocks = picked.map((term): ExplainBlock => {
    // Определение: найденное по шаблону или любое предложение с явным определяющим оборотом
    let defIndex = term.defIndex;
    if (defIndex === undefined) {
      const found = sentences.find((s) => STRONG_DEFINITION_RE.test(s.text) && sentenceHasTerm(s, term));
      defIndex = found?.index;
    }
    const definition = defIndex !== undefined ? sentences[defIndex] : undefined;

    const context = sentences
      .filter((s) => s.index !== defIndex && isUsable(s) && sentenceHasTerm(s, term))
      .filter((s) => !definition || !isNearDuplicate(definition, s))
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .slice(0, 2)
      .sort((a, b) => a.index - b.index);

    const abbrPrimary = term.abbrShown !== undefined && term.display === term.abbrShown;
    const heading =
      term.abbrShown !== undefined && !abbrPrimary
        ? `${term.display} (${term.abbrShown})`
        : term.display;

    const groups: ExplainGroup[] = [];
    if (abbrPrimary && term.expansion !== undefined) {
      groups.push({
        label: "Расшифровка в лекции",
        points: [note(`«${term.display}» — в лекции расшифровывается как «${term.expansion}».`)],
      });
    }
    if (definition) {
      groups.push({
        label: "Определение из лекции",
        points: [quote(definition, term.display)],
      });
      usedAll.add(definition.index);
    }
    if (context.length > 0) {
      groups.push({
        label: "Как термин употребляется в лекции",
        points: context.map((s) => quote(s)),
      });
      context.forEach((s) => usedAll.add(s.index));
    }

    const block: ExplainBlock = { heading, groups };

    if (definition) {
      block.badge = BADGE.defined;
    } else if (abbrPrimary && term.expansion !== undefined) {
      block.badge = BADGE.abbreviation;
    } else {
      block.badge = BADGE.missing;
      block.warning =
        context.length > 0
          ? "В лекции нет явного определения этого термина, поэтому объяснить его нельзя, не выдумывая. Ниже только то, что сказано в тексте."
          : "Недостаточно информации: термин встречается в тексте без пояснений, объяснить его нельзя.";
    }
    return block;
  });

  return { blocks };
}

// ---------- Точка входа ----------

export function explain(text: string, mode: ExplainMode): ExplainResult {
  const source = text.trim();
  if (!source) {
    throw new Error("Нет текста для объяснения. Сначала загрузите лекцию.");
  }

  const notices: string[] = [];
  let working = source;
  if (working.length > MAX_INPUT_CHARS) {
    working = working.slice(0, MAX_INPUT_CHARS);
    notices.push(
      `Лекция очень длинная: обработаны первые ${working.length.toLocaleString("ru-RU")} из ${source.length.toLocaleString("ru-RU")} символов.`
    );
  }

  const sections = parseSections(working);
  const sentences = analyze(sections);
  if (sentences.length === 0) {
    throw new Error("В тексте не найдено ни одного предложения для объяснения.");
  }

  const ctx = buildContext(sentences);
  scoreSentences(sentences, ctx);

  const usedAll = new Set<number>();
  let outcome: { blocks: ExplainBlock[]; insufficient?: string };

  if (mode === "terms") {
    outcome = explainTerms(sentences, ctx, usedAll);
  } else if (mode === "simple") {
    outcome = explainSimple(sentences, pickTerms(collectTerms(sentences, ctx)), usedAll);
  } else {
    outcome = explainDetailed(sentences, sections, ctx, usedAll, notices);
  }

  return {
    mode,
    blocks: outcome.blocks,
    insufficient: outcome.insufficient,
    notices,
    stats: {
      sourceSentences: sentences.length,
      usedSentences: usedAll.size,
      sourceChars: source.length,
      processedChars: working.length,
    },
  };
}
