// Серверная часть ИИ-режима: GigaChat (Сбер), любой OpenAI-совместимый сервис и Gemini.
// Выполняется только на сервере (используется в app/api/ai/route.ts).
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import https from "node:https";
import { rootCertificates } from "node:tls";
import { HANDWRITING_PROMPT, type AiTask } from "./ai-prompts";
import { buildMultipart } from "./multipart";

export type Env = Record<string, string | undefined>;
export type ProviderName = "gigachat" | "openai" | "gemini";

export class AiError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

export function pickProvider(env: Env): ProviderName | null {
  const forced = env.AI_PROVIDER?.trim().toLowerCase();
  if (forced === "gigachat" || forced === "openai" || forced === "gemini") return forced;
  if (env.GIGACHAT_AUTH_KEY?.trim()) return "gigachat";
  if (env.OPENAI_API_KEY?.trim() && env.OPENAI_BASE_URL?.trim()) return "openai";
  if (env.GEMINI_API_KEY?.trim()) return "gemini";
  return null;
}

/** Достаёт текст ответа из формата chat/completions (OpenAI и GigaChat). */
export function readChatText(data: unknown): string {
  const content = (data as { choices?: { message?: { content?: unknown } }[] } | null)
    ?.choices?.[0]?.message?.content;
  return typeof content === "string" ? content.trim() : "";
}

// ---------- HTTP ----------

interface RequestOptions {
  method?: "GET" | "POST";
  headers: Record<string, string>;
  body?: string | Buffer;
  ca?: string[];
  timeoutMs?: number;
}

function request(url: string, opts: RequestOptions): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const headers = { ...opts.headers };
    if (opts.body !== undefined) headers["Content-Length"] = String(Buffer.byteLength(opts.body));
    const req = https.request(url, { method: opts.method ?? "POST", headers, ca: opts.ca }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () =>
        resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf-8") })
      );
    });
    req.setTimeout(opts.timeoutMs ?? 45_000, () =>
      req.destroy(Object.assign(new Error("timeout"), { code: "APP_TIMEOUT" }))
    );
    req.on("error", reject);
    if (opts.body !== undefined) req.write(opts.body);
    req.end();
  });
}

async function send(url: string, opts: RequestOptions) {
  try {
    return await request(url, opts);
  } catch (err) {
    const code = (err as { code?: string }).code ?? "";
    if (code === "APP_TIMEOUT") throw new AiError("ИИ не ответил вовремя. Попробуйте ещё раз.", 504);
    if (/CERT|SIGNATURE|ISSUER/.test(code)) {
      throw new AiError(
        "Не удалось проверить сертификат сервера. Установите сертификат НУЦ Минцифры и укажите путь к нему в GIGACHAT_CA_CERT (см. README).",
        502
      );
    }
    throw new AiError("Не удалось связаться с сервисом ИИ. Проверьте интернет.", 502);
  }
}

function statusError(status: number): AiError {
  if (status === 401 || status === 403) {
    return new AiError("Ключ недействителен или не подходит. Проверьте настройки в .env.local.", 502);
  }
  if (status === 402) return new AiError("Бесплатные токены закончились.", 402);
  if (status === 422) return new AiError("ИИ не смог обработать это изображение. Попробуйте другое фото.", 422);
  if (status === 404) return new AiError("Модель не найдена. Проверьте имя модели в .env.local.", 502);
  if (status === 429) {
    return new AiError("Лимит запросов ИИ исчерпан или выполняется другой запрос. Подождите и повторите.", 429);
  }
  return new AiError("Сервис ИИ временно недоступен. Попробуйте позже.", 502);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// ---------- GigaChat ----------

let caCache: string[] | undefined;

function gigaCa(env: Env): string[] | undefined {
  // На хостингах (например, Vercel) файла нет: сертификат передаётся текстом в переменной
  const pem = env.GIGACHAT_CA_CERT_PEM?.trim();
  if (pem) {
    caCache ??= [...rootCertificates, pem.replace(/\\n/g, "\n")];
    return caCache;
  }
  const path = env.GIGACHAT_CA_CERT?.trim();
  if (!path) return undefined;
  if (!caCache) {
    try {
      caCache = [...rootCertificates, readFileSync(path, "utf-8")];
    } catch {
      throw new AiError("Не найден файл сертификата GIGACHAT_CA_CERT. Проверьте путь.", 500);
    }
  }
  return caCache;
}

let gigaToken: { value: string; expiresAt: number } | null = null;

async function getGigaToken(env: Env): Promise<string> {
  if (gigaToken && gigaToken.expiresAt - 60_000 > Date.now()) return gigaToken.value;

  const key = (env.GIGACHAT_AUTH_KEY ?? "").trim().replace(/^Basic\s+/i, "");
  const scope = env.GIGACHAT_SCOPE?.trim() || "GIGACHAT_API_PERS";
  const res = await send("https://ngw.devices.sberbank.ru:9443/api/v2/oauth", {
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
      RqUID: randomUUID(),
      Authorization: `Basic ${key}`,
    },
    body: `scope=${encodeURIComponent(scope)}`,
    ca: gigaCa(env),
  });
  if (res.status !== 200) throw statusError(res.status);

  const data = parseJson(res.body) as { access_token?: unknown; expires_at?: unknown } | null;
  if (typeof data?.access_token !== "string") {
    throw new AiError("GigaChat не выдал токен доступа. Проверьте GIGACHAT_AUTH_KEY.", 502);
  }
  gigaToken = {
    value: data.access_token,
    expiresAt: typeof data.expires_at === "number" ? data.expires_at : Date.now() + 25 * 60_000,
  };
  return gigaToken.value;
}

async function gigachat(prompt: string, env: Env, retried = false): Promise<string> {
  if (!env.GIGACHAT_AUTH_KEY?.trim()) throw new AiError("Не задан GIGACHAT_AUTH_KEY.", 503);
  const base = (env.GIGACHAT_BASE_URL?.trim() || "https://api.giga.chat/v1").replace(/\/$/, "");
  const token = await getGigaToken(env);

  const res = await send(`${base}/chat/completions`, {
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      model: env.GIGACHAT_MODEL?.trim() || "GigaChat-2-Pro",
      messages: [{ role: "user", content: prompt }],
    }),
    ca: gigaCa(env),
    timeoutMs: 60_000,
  });

  if (res.status === 401 && !retried) {
    gigaToken = null; // токен живёт ~30 минут: получаем новый и повторяем один раз
    return gigachat(prompt, env, true);
  }
  if (res.status !== 200) throw statusError(res.status);
  return readChatText(parseJson(res.body));
}

// ---------- OpenAI-совместимый сервис (OpenRouter, DeepSeek, Mistral и т. д.) ----------

async function openaiCompatible(prompt: string, env: Env): Promise<string> {
  const base = env.OPENAI_BASE_URL?.trim().replace(/\/$/, "");
  const key = env.OPENAI_API_KEY?.trim();
  const model = env.OPENAI_MODEL?.trim();
  if (!base || !key || !model) {
    throw new AiError("Для OpenAI-совместимого режима нужны OPENAI_BASE_URL, OPENAI_API_KEY и OPENAI_MODEL.", 503);
  }
  const res = await send(`${base}/chat/completions`, {
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }] }),
    timeoutMs: 60_000,
  });
  if (res.status !== 200) throw statusError(res.status);
  return readChatText(parseJson(res.body));
}

// ---------- Gemini ----------

async function gemini(prompt: string, task: AiTask, env: Env): Promise<string> {
  const key = env.GEMINI_API_KEY?.trim();
  if (!key) throw new AiError("Не задан GEMINI_API_KEY.", 503);
  const model = env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
  if (!/^[a-z0-9.\-]+$/i.test(model)) throw new AiError("Некорректное имя модели в GEMINI_MODEL.", 500);

  const res = await send(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: task === "quiz" ? { responseMimeType: "application/json" } : undefined,
      }),
    }
  );
  if (res.status !== 200) throw statusError(res.status);
  const data = parseJson(res.body) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  } | null;
  return data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim() ?? "";
}

// ---------- Точка входа ----------

export async function generateText(prompt: string, task: AiTask, env: Env = process.env): Promise<string> {
  const provider = pickProvider(env);
  if (provider === "gigachat") return gigachat(prompt, env);
  if (provider === "openai") return openaiCompatible(prompt, env);
  if (provider === "gemini") return gemini(prompt, task, env);
  throw new AiError(
    "ИИ-режим не настроен: добавьте ключ в файл .env.local (см. .env.example) и перезапустите сервер.",
    503
  );
}

// ---------- Распознавание рукописного текста по изображению (GigaChat) ----------

function gigaBase(env: Env): string {
  return (env.GIGACHAT_BASE_URL?.trim() || "https://api.giga.chat/v1").replace(/\/$/, "");
}

/** Запрос к GigaChat с токеном; при 401 (токен устарел) получает новый и повторяет один раз. */
async function gigaCall(
  env: Env,
  url: string,
  make: (token: string) => RequestOptions,
  retried = false
): Promise<{ status: number; body: string }> {
  const token = await getGigaToken(env);
  const res = await send(url, { ...make(token), ca: gigaCa(env) });
  if (res.status === 401 && !retried) {
    gigaToken = null;
    return gigaCall(env, url, make, true);
  }
  return res;
}

/** Читает текст с изображения: загружает файл в хранилище GigaChat и просит модель переписать текст. */
export async function recognizeImage(image: Buffer, mime: string, env: Env = process.env): Promise<string> {
  const provider = pickProvider(env);
  if (!provider) {
    throw new AiError("ИИ-режим не настроен: добавьте ключ в файл .env.local (см. .env.example) и перезапустите сервер.", 503);
  }
  if (provider !== "gigachat") {
    throw new AiError("Распознавание рукописного текста по фото сейчас работает только через GigaChat (нужен GIGACHAT_AUTH_KEY).", 501);
  }

  const base = gigaBase(env);
  const upload = buildMultipart(
    { purpose: "general" },
    { name: "handwriting.jpg", type: mime, data: image }
  );
  const up = await gigaCall(env, `${base}/files`, (token) => ({
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": upload.contentType },
    body: upload.body,
    timeoutMs: 60_000,
  }));
  if (up.status !== 200) throw statusError(up.status);
  const fileId = (parseJson(up.body) as { id?: unknown } | null)?.id;
  if (typeof fileId !== "string") throw new AiError("GigaChat не принял изображение. Попробуйте другое фото.", 502);

  try {
    const res = await gigaCall(env, `${base}/chat/completions`, (token) => ({
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        model: env.GIGACHAT_VISION_MODEL?.trim() || env.GIGACHAT_MODEL?.trim() || "GigaChat-2-Pro",
        messages: [{ role: "user", content: HANDWRITING_PROMPT, attachments: [fileId] }],
        temperature: 0.1,
      }),
      timeoutMs: 90_000,
    }));
    if (res.status !== 200) throw statusError(res.status);
    return readChatText(parseJson(res.body));
  } finally {
    // Удаляем изображение из хранилища: оно нужно только на время распознавания
    await gigaCall(env, `${base}/files/${fileId}/delete`, (token) => ({
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      body: "",
      timeoutMs: 15_000,
    })).catch(() => undefined);
  }
}
