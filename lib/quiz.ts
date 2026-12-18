import { BADGE, explain } from "./explain";
import { findDefinitions, isPlausibleDefinition } from "./definitions";
import { buildYearQuestions, findYearFacts } from "./facts";
import { shuffle } from "./shuffle";

export interface QuizQuestion {
  kind: "fill" | "truefalse";
  /** Что нужно сделать: «Какой термин пропущен?» или «Верно ли утверждение?» */
  prompt: string;
  /** Предложение из лекции (в «fill» с пропуском вместо термина). */
  sentence: string;
  options: string[];
  answer: number;
  /** Пояснение к правильному ответу (есть у вопросов от ИИ). */
  explanation?: string;
}

export interface QuizBuild {
  questions: QuizQuestion[];
  message?: string;
}

const MIN_TERMS = 4;
const MAX_QUESTIONS = 8;
const GAP = "_____";

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Заменяет термин на пропуск, учитывая русские окончания («алгоритм» → «алгоритмом»).
 * У длинных слов отбрасываются две последние буквы и допускается окончание до 4 букв;
 * у коротких допускается окончание до 2 букв. Слова с другим продолжением не затрагиваются.
 */
export function maskTerm(sentence: string, term: string): string {
  const words = term.match(/[\p{L}\p{N}+#]+/gu);
  if (!words) return sentence;

  const parts = words.map((w) => {
    const long = w.length > 5;
    const stem = escapeRegExp(long ? w.slice(0, -2) : w);
    return `${stem}\\p{L}{0,${long ? 4 : 2}}`;
  });
  const pattern = new RegExp(`(?<!\\p{L})${parts.join("[\\s-]+")}(?![\\p{L}])`, "giu");
  return sentence.replace(pattern, GAP);
}

export interface Definition {
  term: string;
  sentence: string;
}

/** explain() бросает ошибку на тексте без предложений (только знаки, эмодзи): для теста это просто «нет терминов». */
function safeTermBlocks(text: string) {
  try {
    return explain(text, "terms").blocks;
  } catch {
    return [];
  }
}

const stem = (term: string) => term.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").slice(0, 5);

/**
 * Термины с определениями, найденные в самой лекции (по одному на термин).
 * Сначала собственный поиск по шаблонам, затем результаты режима «термины» из explain
 * (только с заглавной буквы или аббревиатуры, чтобы не попадали обрывки вроде «программное»).
 */
export function extractDefinitions(text: string): Definition[] {
  const defs: Definition[] = findDefinitions(text);
  const seenStems = new Set(defs.map((d) => stem(d.term)));
  const seenSentences = new Set(defs.map((d) => d.sentence));

  for (const block of safeTermBlocks(text)) {
    const term = block.heading.trim();
    const point = block.groups.flatMap((g) => g.points).find((p) => p.fromText);
    if (block.badge !== BADGE.defined || !point || !term) continue;
    if (!/^[\p{Lu}\p{N}]/u.test(term) || !isPlausibleDefinition(term, point.text)) continue;
    if (seenStems.has(stem(term)) || seenSentences.has(point.text)) continue;
    seenStems.add(stem(term));
    seenSentences.add(point.text);
    defs.push({ term, sentence: point.text });
  }
  return defs;
}

function buildDefinitionQuestions(defs: Definition[]): QuizQuestion[] {
  return shuffle(defs)
    .slice(0, MAX_QUESTIONS)
    .map((def, i): QuizQuestion => {
      const masked = maskTerm(def.sentence, def.term);
      const others = shuffle(defs.filter((d) => d !== def)).map((d) => d.term);

      // Каждый третий вопрос: «верно/неверно» (нужен пропуск, чтобы подставить термин)
      if (i % 3 === 2 && masked !== def.sentence) {
        const isTrue = Math.random() < 0.5;
        const shown = isTrue ? def.term : others[0];
        return {
          kind: "truefalse",
          prompt: "Верно ли утверждение?",
          sentence: masked.replace(GAP, shown),
          options: ["Верно", "Неверно"],
          answer: isTrue ? 0 : 1,
        };
      }

      const options = shuffle([def.term, ...others.slice(0, 3)]);
      return {
        kind: "fill",
        prompt: "Какой термин пропущен?",
        sentence: masked,
        options,
        answer: options.indexOf(def.term),
      };
    });
}

/** Тест из определений лекции и (если есть) вопросов по датам. */
export function buildQuiz(text: string): QuizBuild {
  const defs = extractDefinitions(text);
  const facts = findYearFacts(text);

  const definitionQs = defs.length >= MIN_TERMS ? buildDefinitionQuestions(defs) : [];
  const yearQs = facts.length >= 3 ? buildYearQuestions(facts, MAX_QUESTIONS) : [];

  if (definitionQs.length === 0 && yearQs.length === 0) {
    return {
      questions: [],
      message:
        "В лекции не найдено достаточно терминов с определениями (нужно хотя бы четыре) или дат, поэтому тест составить не из чего.",
    };
  }

  // Если есть и то и другое: до 3 вопросов по датам, остальные по определениям
  const years = yearQs.slice(0, definitionQs.length > 0 ? 3 : MAX_QUESTIONS);
  const terms = definitionQs.slice(0, MAX_QUESTIONS - years.length);
  return { questions: shuffle([...terms, ...years]) };
}
