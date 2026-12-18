import { describe, expect, it } from "vitest";
import { pickProvider, readChatText } from "@/lib/ai-providers";

describe("pickProvider", () => {
  it("без настроек возвращает null", () => {
    expect(pickProvider({})).toBeNull();
  });

  it("выбирает GigaChat, если задан его ключ", () => {
    expect(pickProvider({ GIGACHAT_AUTH_KEY: "k", GEMINI_API_KEY: "g" })).toBe("gigachat");
  });

  it("OpenAI-режиму нужны и ключ, и адрес", () => {
    expect(pickProvider({ OPENAI_API_KEY: "k" })).toBeNull();
    expect(pickProvider({ OPENAI_API_KEY: "k", OPENAI_BASE_URL: "https://x/v1" })).toBe("openai");
  });

  it("AI_PROVIDER принудительно выбирает сервис", () => {
    expect(pickProvider({ AI_PROVIDER: "Gemini", GIGACHAT_AUTH_KEY: "k" })).toBe("gemini");
    expect(pickProvider({ AI_PROVIDER: "что-то", GEMINI_API_KEY: "g" })).toBe("gemini");
  });

  it("пустые значения считаются незаданными", () => {
    expect(pickProvider({ GIGACHAT_AUTH_KEY: "  " })).toBeNull();
  });
});

describe("readChatText", () => {
  it("читает ответ в формате chat/completions", () => {
    expect(readChatText({ choices: [{ message: { content: " Привет " } }] })).toBe("Привет");
  });

  it("на неожиданном формате возвращает пустую строку", () => {
    expect(readChatText(null)).toBe("");
    expect(readChatText({ choices: [] })).toBe("");
    expect(readChatText({ choices: [{ message: { content: 5 } }] })).toBe("");
  });
});
