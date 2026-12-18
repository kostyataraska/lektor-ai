// Оценка качества распознанного текста: отличает осмысленный текст от «мусора»,
// который получается, когда OCR пытается читать рукопись или нечёткое фото.
export interface OcrQuality {
  /** Доля слов, похожих на настоящие (0..1). */
  score: number;
  /** Доля частых служебных слов («и», «в», «не», «the», «of»…): в связной речи она заметна. */
  stopRate: number;
  tokens: number;
}

const STOP_WORDS = new Set(
  (
    "и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему " +
    "теперь когда даже ну ли если уже или ни быть был него до вас нибудь вам ведь там потом себя ничего ей может они тут где есть " +
    "надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой " +
    "совсем ним здесь этом один почти мой тем чтобы нее сейчас были куда зачем всех можно при два об другой после над больше тот " +
    "через эти нас про всего них какая много три эту моя свою этой перед том такой им более всегда между это который которая " +
    "которые также либо the of and to a in is that it for as with on be by this are or at from an was not can which have has"
  ).split(" ")
);

// Короткие слова, которые встречаются в нормальном тексте
const SHORT_OK = new Set(
  ("и в во не на по с со к о об от до за из у я а но да же бы ли ни ну то он мы вы ты их её ее им ж " +
    "is of in to a an it as at be by do he if me my no on or so up us we").split(" ")
);

const CYR = /[а-яё]/i;
const LAT = /[a-z]/i;
const VOWEL = /[аеёиоуыэюяaeiouy]/i;
const NO_VOWEL_RUN = /[бвгджзйклмнпрстфхцчшщbcdfghjklmnpqrstvwxz]{5,}/i;

function trimPunct(s: string): string {
  return s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

function plausiblePart(part: string): boolean {
  if (!part) return false;
  if (/^\p{N}+$/u.test(part)) return true; // числа и годы нормальны
  if (!/^\p{L}+$/u.test(part)) return false; // цифры вперемешку с буквами или посторонние символы
  if (part.length <= 2) return SHORT_OK.has(part.toLowerCase());
  if (CYR.test(part) && LAT.test(part)) return false; // буквы двух алфавитов в одном слове
  if (!VOWEL.test(part) || NO_VOWEL_RUN.test(part)) return false;
  // «dRaE», «RaRaE»: слишком много переходов от строчных к заглавным
  const jumps = (part.match(/\p{Ll}\p{Lu}/gu) ?? []).length;
  return jumps < 2;
}

function plausibleWord(token: string): boolean {
  const word = trimPunct(token);
  if (!word) return false;
  return word.split("-").every(plausiblePart);
}

export function ocrQuality(text: string): OcrQuality {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return { score: 0, stopRate: 0, tokens: 0 };

  let good = 0;
  let stops = 0;
  for (const token of tokens) {
    if (plausibleWord(token)) good++;
    if (STOP_WORDS.has(trimPunct(token).toLowerCase())) stops++;
  }
  return { score: good / tokens.length, stopRate: stops / tokens.length, tokens: tokens.length };
}

/** Текст похож на мусор: стоит предложить распознавание с помощью ИИ по самому изображению. */
export function isPoorOcr(text: string): boolean {
  const q = ocrQuality(text);
  if (q.tokens === 0) return true;
  if (q.score < 0.6) return true;
  return q.tokens >= 12 && q.stopRate < 0.04;
}
