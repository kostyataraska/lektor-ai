// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import FileUploader from "@/components/file-uploader";
import { LECTURE } from "./fixtures";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

async function uploadLecture(name = "lecture.txt") {
  const user = userEvent.setup();
  const view = render(<FileUploader />);
  const input = view.container.querySelector('input[type="file"]') as HTMLInputElement;
  await user.upload(input, new File([LECTURE], name, { type: "text/plain" }));
  await screen.findByText(/Файл успешно обработан/);
  return { user, view };
}

describe("загрузка и общий вид", () => {
  it("TXT загружается, появляются текст, меню и все разделы", async () => {
    await uploadLecture();
    expect(screen.getByRole("navigation", { name: "Разделы" })).toBeTruthy();
    for (const title of [/Конспект лекции/, /Тест по лекции/, /Режим экзамена/, /Карточки для повторения/]) {
      expect(screen.getByRole("heading", { name: title })).toBeTruthy();
    }
  });

  it("вставка текста вручную работает, а пустое поле даёт ошибку", async () => {
    const user = userEvent.setup();
    render(<FileUploader />);
    await user.click(screen.getByText("Или вставьте текст лекции"));
    await user.click(screen.getByRole("button", { name: "Использовать этот текст" }));
    expect(await screen.findByRole("alert")).toBeTruthy();

    await user.type(screen.getByLabelText("Текст лекции"), "Алгоритм — это набор шагов.");
    await user.click(screen.getByRole("button", { name: "Использовать этот текст" }));
    await screen.findByText(/Файл успешно обработан/);
    expect(screen.getByRole("button", { name: "Вставленный текст" })).toBeTruthy();
  });

  it("неподдерживаемый файл показывает понятную ошибку", async () => {
    const user = userEvent.setup({ applyAccept: false });
    const view = render(<FileUploader />);
    const input = view.container.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(["x"], "virus.exe"));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Неподдерживаемый/);
  });

  it("лекция попадает в историю", async () => {
    await uploadLecture("моя-лекция.txt");
    expect(await screen.findByText(/Недавние лекции/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "моя-лекция.txt" })).toBeTruthy();
  });
});

describe("конспект и объяснение", () => {
  it("конспект строится и показывает кнопки копирования и скачивания", async () => {
    const { user } = await uploadLecture();
    await user.click(screen.getByRole("button", { name: "Краткий конспект" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /Копировать/ }).length).toBeGreaterThan(0));
    expect(screen.getAllByRole("button", { name: /Скачать .docx/ }).length).toBeGreaterThan(0);
  });

  it("объяснение терминов строится", async () => {
    const { user } = await uploadLecture();
    await user.click(screen.getByRole("button", { name: "Сложные термины" }));
    await waitFor(() => expect(screen.getAllByText(/Алгоритм/i).length).toBeGreaterThan(1));
  });
});

describe("источник пункта в лекции", () => {
  it("кнопка «в тексте» подсвечивает фрагмент лекции, а «Сбросить» убирает подсветку", async () => {
    const { user } = await uploadLecture();
    await user.click(screen.getByRole("button", { name: "Краткий конспект" }));
    const [first] = await screen.findAllByRole("button", { name: /Показать в тексте лекции/ });
    await user.click(first);
    const mark = document.getElementById("source-focus");
    expect(mark).not.toBeNull();
    expect(LECTURE.replace(/\s+/g, " ")).toContain(mark!.textContent!.replace(/\s+/g, " ").trim());
    await user.click(screen.getByRole("button", { name: "Сбросить" }));
    expect(document.getElementById("source-focus")).toBeNull();
  });
});

describe("тест, экзамен и карточки", () => {
  it("тест: ответ даёт обратную связь, в конце показывается результат и он сохраняется", async () => {
    const { user } = await uploadLecture();
    await user.click(screen.getByRole("button", { name: "Составить тест" }));
    const groups = await screen.findAllByRole("group");
    const quizGroups = groups.filter((g) => g.tagName === "FIELDSET" && g.closest("#quiz"));
    expect(quizGroups.length).toBeGreaterThanOrEqual(4);

    for (const g of quizGroups) {
      await user.click(within(g).getAllByRole("button")[0]);
      expect(within(g).getByRole("status").textContent).toMatch(/Верно|Неверно/);
    }
    expect(screen.getByText(/Результат: \d+ из \d+/)).toBeTruthy();
    expect(screen.getByText(/Лучший результат по этой лекции/)).toBeTruthy();
  });

  it("экзамен: завершение без ответов даёт 0 и позволяет повторить ошибки", async () => {
    const { user } = await uploadLecture();
    await user.click(screen.getByRole("button", { name: "Начать экзамен" }));
    expect(screen.getByRole("timer").textContent).toMatch(/Осталось: \d+:\d\d/);
    await user.click(screen.getByRole("button", { name: /Завершить экзамен/ }));
    expect(screen.getByText(/Результат: 0 из \d+/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Повторить только ошибки/ }));
    expect(screen.getByRole("timer")).toBeTruthy();
  });

  it("карточки: после повторения всех на сегодня предлагается «Повторить всё равно»", async () => {
    const { user } = await uploadLecture();
    await user.click(screen.getByRole("button", { name: "Составить карточки" }));
    for (let i = 0; i < 20 && screen.queryByText(/Все карточки выучены/) === null; i++) {
      await user.click(screen.getByRole("button", { name: "Показать определение" }));
      await user.click(screen.getByRole("button", { name: "Знаю" }));
    }
    expect(screen.getByText(/Все карточки выучены/)).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Начать заново" }));
    expect(screen.getByText(/На сегодня все карточки повторены/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Повторить всё равно" }));
    expect(screen.getByRole("button", { name: "Показать определение" })).toBeTruthy();
  });
});

describe("ИИ-режим без настройки", () => {
  it("показывает сообщение сервера об ошибке, а не ломается", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "ИИ-режим не настроен." }), { status: 503 })) as typeof fetch;
    try {
      const { user } = await uploadLecture();
      await user.click(screen.getByRole("button", { name: "ИИ-конспект" }));
      expect((await screen.findAllByRole("alert")).some((a) => /не настроен/.test(a.textContent ?? ""))).toBe(true);

      await user.type(screen.getByLabelText("Вопрос по лекции"), "Что такое алгоритм?");
      fireEvent.click(screen.getByRole("button", { name: "Спросить" }));
      await waitFor(() => expect(screen.getAllByRole("alert").length).toBeGreaterThan(1));
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe("доступность (axe)", () => {
  it("страница со всеми панелями не содержит нарушений разметки", async () => {
    const { user, view } = await uploadLecture();
    await user.click(screen.getByRole("button", { name: "Краткий конспект" }));
    await user.click(screen.getByRole("button", { name: "Составить тест" }));
    const results = await axe.run(view.container, {
      rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
});
