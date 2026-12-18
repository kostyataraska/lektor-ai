// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HANDWRITING_GARBAGE as GARBAGE } from "./fixtures";

vi.mock("@/lib/extract-text", async () => {
  const actual = await vi.importActual<typeof import("@/lib/extract-text")>("@/lib/extract-text");
  return {
    ...actual,
    extractText: vi.fn(async (file: File) => (file.type.startsWith("image/") ? GARBAGE : "Алгоритм — это набор шагов для решения задачи.")),
  };
});
vi.mock("@/lib/image-prep", () => ({
  prepareImageForAi: vi.fn(async () => ({ image: "QUJD".repeat(40), mime: "image/jpeg" })),
}));

import FileUploader from "@/components/file-uploader";

const realFetch = globalThis.fetch;
beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  globalThis.fetch = realFetch;
});

async function uploadImage() {
  const user = userEvent.setup({ applyAccept: false });
  const view = render(<FileUploader />);
  const input = view.container.querySelector('input[type="file"]') as HTMLInputElement;
  await user.upload(input, new File(["x"], "zapiski.jpg", { type: "image/jpeg" }));
  return user;
}

describe("распознавание рукописи через ИИ", () => {
  it("при плохом OCR предлагает кнопку ИИ, а после ответа подставляет прочитанный текст", async () => {
    const calls: { url: string; body: string }[] = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, body: String(init?.body) });
      return new Response(JSON.stringify({ text: "Клеточное дыхание — это получение энергии клеткой." }), { status: 200 });
    }) as typeof fetch;

    const user = await uploadImage();
    const button = await screen.findByRole("button", { name: /Распознать с помощью ИИ/ });
    expect(screen.getByText(/Текст распознан плохо/)).toBeTruthy();

    await user.click(button);
    await waitFor(() => expect(screen.getByText(/Файл успешно обработан: zapiski.jpg \(ИИ\)/)).toBeTruthy());
    expect(screen.getAllByText(/Клеточное дыхание — это получение энергии клеткой\./).length).toBeGreaterThan(0);
    expect(screen.getByText(/Текст прочитан ИИ/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Распознать с помощью ИИ/ })).toBeNull();
    expect(calls[0].url).toBe("/api/ai/ocr");
    expect(JSON.parse(calls[0].body).mime).toBe("image/jpeg");
  });

  it("если ИИ не настроен или недоступен, показывает понятную ошибку и оставляет кнопку", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "ИИ-режим не настроен." }), { status: 503 })) as typeof fetch;
    const user = await uploadImage();
    await user.click(await screen.findByRole("button", { name: /Распознать с помощью ИИ/ }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/не настроен/);
    expect(screen.getByRole("button", { name: /Распознать с помощью ИИ/ })).toBeTruthy();
  });

  it("для фото, которое не признано плохим, остаётся постоянная ссылка «Прочитать с помощью ИИ»", async () => {
    const { extractText } = await import("@/lib/extract-text");
    vi.mocked(extractText).mockResolvedValueOnce("Алгоритм — это набор шагов для решения задачи, и он должен быть понятным.");
    globalThis.fetch = (async () => new Response(JSON.stringify({ text: "Прочитанный ИИ текст лекции про алгоритмы и шаги." }), { status: 200 })) as typeof fetch;
    const user = await uploadImage();
    await screen.findByText(/Файл успешно обработан/);
    expect(screen.queryByText(/Текст распознан плохо/)).toBeNull();
    await user.click(screen.getByRole("button", { name: /Прочитать с помощью ИИ/ }));
    await waitFor(() => expect(screen.getAllByText(/Прочитанный ИИ текст лекции/).length).toBeGreaterThan(0));
  });

  it("кнопки ИИ не отправляют мусорный текст и объясняют, что делать", async () => {
    let called = 0;
    globalThis.fetch = (async () => { called++; return new Response("{}", { status: 200 }); }) as typeof fetch;
    const user = await uploadImage();
    await screen.findByRole("button", { name: /Распознать с помощью ИИ/ });
    await user.click(screen.getByRole("button", { name: "ИИ-конспект" }));
    expect((await screen.findAllByRole("alert")).some((a) => /нераспознанный набор символов/.test(a.textContent ?? ""))).toBe(true);
    expect(called).toBe(0);
  });

  it("для обычного текстового файла кнопка ИИ не появляется", async () => {
    const user = userEvent.setup({ applyAccept: false });
    const view = render(<FileUploader />);
    const input = view.container.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(["x"], "lecture.txt", { type: "text/plain" }));
    await screen.findByText(/Файл успешно обработан/);
    expect(screen.queryByRole("button", { name: /Распознать с помощью ИИ/ })).toBeNull();
  });
});
