"use client";

import { useId, useState } from "react";
import { extractText } from "@/lib/extract-text";
import SummaryPanel from "./summary-panel";
import ExplainPanel from "./explain-panel";

const EMPTY_TEXT_MESSAGE =
  "Файл не содержит текста для конспектирования. Возможно, PDF является сканом без текстового слоя.";

export default function FileUploader() {
  const inputId = useId();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function handleFileChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const input = event.target;
    const file = input.files?.[0];

    if (!file) return;

    setError("");
    setText("");
    setFileName("");
    setIsLoading(true);

    try {
      const extractedText = await extractText(file);

      // Пустой текст или одни пробелы: конспектировать нечего, успех не показываем
      if (extractedText.trim() === "") {
        throw new Error(EMPTY_TEXT_MESSAGE);
      }

      setText(extractedText);
      setFileName(file.name);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Произошла ошибка при обработке файла."
      );
    } finally {
      setIsLoading(false);
      input.value = "";
    }
  }

  return (
    <section className="w-full max-w-3xl mx-auto">
      <div className="rounded-2xl border-2 border-dashed border-gray-300 p-8 text-center">
        <h2 className="text-xl font-semibold mb-2">
          Загрузите лекцию
        </h2>

        <p className="text-gray-500 mb-5">
          Поддерживаются файлы PDF и TXT размером до 10 МБ
        </p>

        <div className="relative inline-block">
          <input
            id={inputId}
            type="file"
            accept=".pdf,.txt,application/pdf,text/plain"
            onChange={handleFileChange}
            className="peer sr-only"
          />
          <label
            htmlFor={inputId}
            className="inline-block cursor-pointer rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700 peer-focus-visible:ring-4 peer-focus-visible:ring-blue-300 peer-focus-visible:ring-offset-2"
          >
            Выбрать файл
          </label>
        </div>
      </div>

      {/* Постоянная область статусов: так скринридер надёжнее озвучивает изменения */}
      <div role="status" aria-live="polite">
        {isLoading && (
          <p className="mt-4 text-center text-blue-600">
            Обрабатываем файл...
          </p>
        )}

        {fileName && (
          <div className="mt-4 rounded-lg bg-green-50 p-4 text-green-700">
            Файл успешно обработан: {fileName}
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="mt-4 rounded-lg bg-red-50 p-4 text-red-700">
          {error}
        </div>
      )}

      {text && (
        <div className="mt-4 space-y-3">
          <h3 className="text-lg font-semibold">
            Извлечённый текст
          </h3>

          <div
            role="region"
            aria-label="Извлечённый текст лекции"
            tabIndex={0}
            className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-xl border border-gray-200 bg-white p-4 text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            {text}
          </div>

          <p className="text-sm text-gray-500">
            Количество символов: {text.length}
          </p>
          <SummaryPanel text={text} />
          <ExplainPanel text={text} />
        </div>
      )}
    </section>
  );
}
