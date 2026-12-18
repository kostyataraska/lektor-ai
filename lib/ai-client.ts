import type { AiTask } from "./ai-prompts";
import { prepareImageForAi } from "./image-prep";
import { ocrQuality } from "./ocr-quality";
import type { QuizQuestion } from "./quiz";

export interface AiResponse {
  text?: string;
  questions?: QuizQuestion[];
  truncated?: boolean;
}

export const UNREADABLE_MESSAGE =
  "Текст похож на нераспознанный набор символов, и по нему ИИ ничего не составит. Если это фото или скан, нажмите «Прочитать с помощью ИИ» в блоке загрузки: тогда ИИ прочитает само изображение.";

/** Явный мусор (например, OCR рукописи): отправлять такой текст в ИИ бессмысленно. */
export function isUnreadable(text: string): boolean {
  const q = ocrQuality(text);
  return q.tokens >= 8 && q.score < 0.5;
}

export async function callAi(task: AiTask, text: string, question?: string): Promise<AiResponse> {
  if (isUnreadable(text)) throw new Error(UNREADABLE_MESSAGE);
  let res: Response;
  try {
    res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task, text, question }),
    });
  } catch {
    throw new Error("Не удалось связаться с сервером. Проверьте подключение.");
  }
  const data = (await res.json().catch(() => null)) as (AiResponse & { error?: string }) | null;
  if (!res.ok || !data) {
    throw new Error(data?.error ?? "ИИ-режим сейчас недоступен. Попробуйте позже.");
  }
  return data;
}

/** Просит ИИ прочитать текст на фото (рукопись или плохо распознанный печатный текст). */
export async function recognizeImageWithAi(file: File): Promise<string> {
  const { image, mime } = await prepareImageForAi(file);
  let res: Response;
  try {
    res = await fetch("/api/ai/ocr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image, mime }),
    });
  } catch {
    throw new Error("Не удалось связаться с сервером. Проверьте подключение.");
  }
  const data = (await res.json().catch(() => null)) as { text?: string; error?: string } | null;
  if (!res.ok || !data?.text) {
    throw new Error(data?.error ?? "ИИ-распознавание сейчас недоступно. Попробуйте позже.");
  }
  return data.text;
}
