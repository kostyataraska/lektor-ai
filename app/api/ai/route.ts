import { NextResponse } from "next/server";
import { AiError, generateText, pickProvider } from "@/lib/ai-providers";
import { MAX_QUESTION_CHARS, buildPrompt, isAiTask, prepareLecture } from "@/lib/ai-prompts";
import { parseAiQuiz } from "@/lib/ai-quiz";
import { clientIp, rateLimited } from "@/lib/rate-limit";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  if (!pickProvider(process.env)) {
    return fail(
      "ИИ-режим не настроен: добавьте ключ в файл .env.local (см. .env.example) и перезапустите сервер.",
      503
    );
  }

  if (rateLimited(clientIp(request))) {
    return fail("Слишком много запросов. Подождите минуту и попробуйте снова.", 429);
  }

  let body: { task?: unknown; text?: unknown; question?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("Некорректный запрос.", 400);
  }
  if (!isAiTask(body.task) || typeof body.text !== "string" || !body.text.trim()) {
    return fail("Некорректный запрос.", 400);
  }

  const lecture = prepareLecture(body.text);
  const task = body.task;
  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (task === "chat" && (!question || question.length > MAX_QUESTION_CHARS)) {
    return fail(`Задайте вопрос длиной до ${MAX_QUESTION_CHARS} символов.`, 400);
  }

  let output: string;
  try {
    output = await generateText(buildPrompt(task, lecture.text, question), task);
  } catch (err) {
    if (err instanceof AiError) return fail(err.message, err.status);
    return fail("Сервис ИИ временно недоступен. Попробуйте позже.", 502);
  }
  if (!output) {
    return fail("ИИ вернул пустой ответ. Попробуйте ещё раз.", 502);
  }

  if (task === "quiz") {
    const questions = parseAiQuiz(output);
    if (questions.length === 0) {
      return fail("Не удалось разобрать тест от ИИ. Попробуйте ещё раз.", 502);
    }
    return NextResponse.json({ questions, truncated: lecture.truncated });
  }
  return NextResponse.json({ text: output, truncated: lecture.truncated });
}
