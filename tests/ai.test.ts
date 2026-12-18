import { describe, expect, it } from "vitest";
import { MAX_AI_CHARS, buildPrompt, isAiTask, prepareLecture } from "@/lib/ai-prompts";
import { parseAiQuiz } from "@/lib/ai-quiz";

const good = {
  question: "Что такое алгоритм?",
  options: ["Набор шагов", "Язык", "Файл", "Сеть"],
  answerIndex: 0,
  explanation: "Так сказано в лекции.",
};

describe("parseAiQuiz", () => {
  it("разбирает корректный JSON и сохраняет правильный ответ после перемешивания", () => {
    const [q] = parseAiQuiz(JSON.stringify({ questions: [good] }));
    expect(q.sentence).toBe(good.question);
    expect(q.options[q.answer]).toBe("Набор шагов");
    expect(q.explanation).toBe("Так сказано в лекции.");
  });

  it("понимает JSON в ```-блоке и просто массив", () => {
    const raw = "```json\n" + JSON.stringify([good]) + "\n```";
    expect(parseAiQuiz(raw)).toHaveLength(1);
  });

  it("отбрасывает некорректные вопросы", () => {
    const bad = [
      { ...good, options: ["а", "б", "в"] },
      { ...good, options: ["а", "а", "б", "в"] },
      { ...good, answerIndex: 7 },
      { ...good, question: " " },
      good,
    ];
    expect(parseAiQuiz(JSON.stringify({ questions: bad }))).toHaveLength(1);
  });

  it("на мусоре возвращает пустой список", () => {
    expect(parseAiQuiz("не JSON")).toEqual([]);
    expect(parseAiQuiz("{}")).toEqual([]);
  });
});

describe("ИИ-промпты", () => {
  it("проверяет тип задачи", () => {
    expect(isAiTask("quiz")).toBe(true);
    expect(isAiTask("hack")).toBe(false);
  });

  it("обрезает слишком длинную лекцию и сообщает об этом", () => {
    const { text, truncated } = prepareLecture("а".repeat(MAX_AI_CHARS + 10));
    expect(text).toHaveLength(MAX_AI_CHARS);
    expect(truncated).toBe(true);
    expect(prepareLecture("коротко").truncated).toBe(false);
  });

  it("промпт содержит текст лекции и запрет выдумывать", () => {
    for (const task of ["summary", "explain", "quiz"] as const) {
      const prompt = buildPrompt(task, "ТЕКСТ-123");
      expect(prompt).toContain("ТЕКСТ-123");
      expect(prompt).toContain("Ничего не выдумывай");
    }
  });
});
