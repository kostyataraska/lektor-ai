"use client";

import { useState } from "react";

const BUTTON =
  "rounded-full border-2 border-emerald-200 bg-white px-4 py-1.5 text-sm font-bold text-emerald-800 transition hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300";

export default function ResultActions({
  text,
  fileName,
}: {
  text: string;
  fileName: string;
}) {
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Скопировано в буфер обмена");
    } catch {
      setMessage("Не удалось скопировать. Выделите текст вручную.");
    }
  }

  function save(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
    setMessage("Файл скачан");
  }

  function download() {
    save(new Blob([text], { type: "text/plain;charset=utf-8" }), `${fileName}.txt`);
  }

  async function downloadDocx() {
    try {
      const { Document, HeadingLevel, Packer, Paragraph } = await import("docx");
      const [title, ...rest] = text.split("\n");
      const doc = new Document({
        sections: [
          {
            children: [
              new Paragraph({ text: title, heading: HeadingLevel.HEADING_1 }),
              ...rest.map((line) => new Paragraph({ text: line })),
            ],
          },
        ],
      });
      save(await Packer.toBlob(doc), `${fileName}.docx`);
    } catch {
      setMessage("Не удалось создать файл Word.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={copy} className={BUTTON}>
        📋 Копировать
      </button>
      <button type="button" onClick={download} className={BUTTON}>
        ⬇️ Скачать .txt
      </button>
      <button type="button" onClick={downloadDocx} className={BUTTON}>
        📄 Скачать .docx
      </button>
      <span role="status" className="text-sm text-slate-500">
        {message}
      </span>
    </div>
  );
}
