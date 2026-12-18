import { describe, expect, it } from "vitest";
import { buildMultipart } from "@/lib/multipart";

describe("buildMultipart", () => {
  const data = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x10]);
  const { body, contentType } = buildMultipart({ purpose: "general" }, { name: "рукопись 1.jpg", type: "image/jpeg", data });

  it("заголовок содержит границу, а тело ею заканчивается", () => {
    const boundary = /boundary=(.+)$/.exec(contentType)![1];
    expect(body.toString("latin1")).toContain(`--${boundary}--\r\n`);
  });

  it("содержит поле purpose=general и файл с безопасным именем", () => {
    const text = body.toString("latin1");
    expect(text).toContain('name="purpose"\r\n\r\ngeneral');
    expect(text).toContain('name="file"; filename="');
    expect(text).not.toContain("рукопись");
    expect(text).toContain("Content-Type: image/jpeg");
  });

  it("бинарные данные файла передаются без изменений", () => {
    expect(body.includes(data)).toBe(true);
  });
});
