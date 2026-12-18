import { describe, expect, it } from "vitest";
import { extractText } from "@/lib/extract-text";

const txt = (content: BlobPart, name = "a.txt") => new File([content], name);

describe("extractText", () => {
  it("читает UTF-8 и нормализует пробелы и переносы", async () => {
    const text = await extractText(txt("Привет,  мир\r\n\r\n\r\n\r\nТекст"));
    expect(text).toBe("Привет, мир\n\nТекст");
  });

  it("читает русский текст в кодировке Windows-1251", async () => {
    const bytes = new Uint8Array([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]);
    expect(await extractText(txt(bytes))).toBe("Привет");
  });

  it("отклоняет неподдерживаемый формат", async () => {
    await expect(extractText(txt("x", "a.exe"))).rejects.toThrow(/Неподдерживаемый/);
  });

  it("отклоняет пустой файл", async () => {
    await expect(extractText(txt(""))).rejects.toThrow(/пустой/);
  });

  it("отклоняет файл больше 10 МБ", async () => {
    const big = txt(new Uint8Array(10 * 1024 * 1024 + 1), "big.txt");
    await expect(extractText(big)).rejects.toThrow(/слишком большой/);
  });

  it("отклоняет файл без букв", async () => {
    await expect(extractText(txt("123 456 !!!"))).rejects.toThrow(/не содержит текста/);
  });
});
