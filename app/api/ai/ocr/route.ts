import { NextResponse } from "next/server";
import { AiError, pickProvider, recognizeImage } from "@/lib/ai-providers";
import { clientIp, rateLimited } from "@/lib/rate-limit";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BASE64 = 8_000_000; // около 6 МБ изображения

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  if (!pickProvider(process.env)) {
    return fail("ИИ-режим не настроен: добавьте ключ в файл .env.local (см. .env.example) и перезапустите сервер.", 503);
  }
  if (rateLimited(clientIp(request))) {
    return fail("Слишком много запросов. Подождите минуту и попробуйте снова.", 429);
  }

  let body: { image?: unknown; mime?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("Некорректный запрос.", 400);
  }
  if (typeof body.image !== "string" || typeof body.mime !== "string" || !ALLOWED.has(body.mime)) {
    return fail("Некорректный запрос: нужен файл JPG, PNG или WEBP.", 400);
  }
  if (body.image.length > MAX_BASE64) {
    return fail("Изображение слишком большое. Сделайте фото меньшего размера.", 413);
  }
  const image = Buffer.from(body.image, "base64");
  if (image.length < 100) return fail("Некорректное изображение.", 400);

  let text: string;
  try {
    text = await recognizeImage(image, body.mime);
  } catch (err) {
    if (err instanceof AiError) return fail(err.message, err.status);
    return fail("Сервис ИИ временно недоступен. Попробуйте позже.", 502);
  }
  if (!text.trim()) return fail("ИИ не нашёл текст на изображении.", 502);
  return NextResponse.json({ text: text.trim() });
}
