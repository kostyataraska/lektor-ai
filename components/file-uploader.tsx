"use client";

import { useId, useRef, useState } from "react";
import { extractScanText, extractText, NoTextLayerError } from "@/lib/extract-text";
import { recognizeImageWithAi } from "@/lib/ai-client";
import { saveToHistory } from "@/lib/history";
import { isPoorOcr } from "@/lib/ocr-quality";
import AiPanel from "./ai-panel";
import ChatPanel from "./chat-panel";
import ExamPanel from "./exam-panel";
import SectionNav from "./section-nav";
import FlashcardsPanel from "./flashcards-panel";
import HistoryList from "./history-list";
import ExtractedText, { type SourceFocus } from "./extracted-text";
import { locateSentence } from "@/lib/search";
import SummaryPanel from "./summary-panel";
import ExplainPanel from "./explain-panel";
import QuizPanel from "./quiz-panel";

const isImageFile = (file: File) =>
  file.type.startsWith("image/") || /\.(png|jpe?g|webp|bmp)$/i.test(file.name);

const EMPTY_TEXT_MESSAGE =
  "Файл не содержит текста для конспектирования. Возможно, PDF является сканом без текстового слоя.";

export default function FileUploader() {
  const inputId = useId();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const [pasted, setPasted] = useState("");
  const [focus, setFocus] = useState<SourceFocus | null>(null);
  const [scanFile, setScanFile] = useState<File | null>(null);
  const [progress, setProgress] = useState("");
  const [aiImage, setAiImage] = useState<File | null>(null); // фото, текст с которого плохо распознан
  const [sourceImage, setSourceImage] = useState<File | null>(null); // любое загруженное фото
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNotice, setAiNotice] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  function newSignal() {
    abortRef.current = new AbortController();
    return abortRef.current.signal;
  }

  function describeError(err: unknown, fallback: string) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return "Распознавание отменено.";
    }
    return err instanceof Error ? err.message : fallback;
  }

  async function processFile(file: File) {
    setError("");
    setText("");
    setFileName("");
    setScanFile(null);
    setAiImage(null);
    setSourceImage(isImageFile(file) ? file : null);
    setAiNotice("");
    setIsLoading(true);

    try {
      const extractedText = await extractText(file, setProgress, newSignal());

      // Пустой текст или одни пробелы: конспектировать нечего, успех не показываем
      if (extractedText.trim() === "") {
        throw new Error(EMPTY_TEXT_MESSAGE);
      }

      setText(extractedText);
      setFileName(file.name);
      if (isImageFile(file) && isPoorOcr(extractedText)) {
        // Похоже на рукопись или нечёткое фото: предлагаем прочитать его с помощью ИИ
        setAiImage(file);
      } else {
        saveToHistory(file.name, extractedText);
      }
    } catch (err) {
      if (err instanceof NoTextLayerError) setScanFile(file);
      if (isImageFile(file)) setAiImage(file);
      setError(describeError(err, "Произошла ошибка при обработке файла."));
    } finally {
      setIsLoading(false);
      setProgress("");
    }
  }

  async function runOcr() {
    if (!scanFile) return;
    const file = scanFile;
    setError("");
    setIsLoading(true);
    try {
      const recognized = await extractScanText(file, setProgress, newSignal());
      setText(recognized);
      setFileName(`${file.name} (OCR)`);
      setScanFile(null);
      saveToHistory(`${file.name} (OCR)`, recognized);
    } catch (err) {
      setError(describeError(err, "Не удалось распознать файл."));
    } finally {
      setIsLoading(false);
      setProgress("");
    }
  }

  async function runAiRecognition() {
    const file = aiImage ?? sourceImage;
    if (!file) return;
    setError("");
    setAiBusy(true);
    try {
      const recognized = await recognizeImageWithAi(file);
      setText(recognized);
      setFileName(`${file.name} (ИИ)`);
      setAiImage(null);
      setSourceImage(null);
      setAiNotice("Текст прочитан ИИ по изображению. Возможны ошибки: сверьтесь с оригиналом.");
      saveToHistory(`${file.name} (ИИ)`, recognized);
    } catch (err) {
      setError(describeError(err, "ИИ не смог прочитать изображение."));
    } finally {
      setAiBusy(false);
    }
  }

  function locate(sentence: string) {
    const range = locateSentence(text, sentence);
    setFocus(range ? { text, ...range, id: Date.now() } : null);
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    void processFile(file).finally(() => {
      input.value = "";
    });
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void processFile(file);
  }

  function handleUsePasted() {
    setError("");
    if (pasted.trim() === "") {
      setText("");
      setFileName("");
      setError("Вставьте текст лекции в поле выше.");
      return;
    }
    setText(pasted);
    setFileName("Вставленный текст");
    saveToHistory("Вставленный текст", pasted);
  }

  return (
    <section className="w-full max-w-3xl mx-auto">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-3xl border-2 border-dashed p-8 text-center transition sm:p-10 ${
          isDragging
            ? "border-emerald-500 bg-emerald-100"
            : "border-emerald-300 bg-emerald-50/60"
        }`}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-3xl shadow-sm"
        >
          📚
        </div>

        <h2 className="mb-2 text-2xl font-extrabold text-slate-900">
          Загрузите лекцию
        </h2>

        <p className="mb-6 text-slate-600">
          Перетащите файл сюда или выберите его. PDF, DOCX, TXT или фото до 10 МБ
        </p>

        <div className="relative inline-block">
          <input
            id={inputId}
            type="file"
            accept=".pdf,.txt,.docx,.png,.jpg,.jpeg,.webp,application/pdf,text/plain,image/*"
            onChange={handleFileChange}
            className="peer sr-only"
          />
          <label
            htmlFor={inputId}
            className="inline-block cursor-pointer rounded-full bg-amber-400 px-8 py-3 text-base font-bold text-black shadow-sm transition hover:bg-amber-300 peer-focus-visible:ring-4 peer-focus-visible:ring-emerald-500 peer-focus-visible:ring-offset-2"
          >
            Выбрать файл
          </label>
        </div>
      </div>

      <details className="mt-4 rounded-2xl border-2 border-emerald-100 bg-white p-4">
        <summary className="cursor-pointer font-bold text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
          Или вставьте текст лекции
        </summary>
        <label htmlFor={`${inputId}-paste`} className="sr-only">
          Текст лекции
        </label>
        <textarea
          id={`${inputId}-paste`}
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
          rows={6}
          placeholder="Вставьте сюда текст лекции…"
          className="mt-3 w-full rounded-xl border-2 border-slate-200 p-3 text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        />
        <button
          type="button"
          onClick={handleUsePasted}
          className="mt-3 rounded-full bg-emerald-700 px-5 py-2 text-sm font-bold text-white transition hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 focus-visible:ring-offset-2"
        >
          Использовать этот текст
        </button>
      </details>

      {/* Постоянная область статусов: так скринридер надёжнее озвучивает изменения */}
      <div role="status" aria-live="polite">
        {isLoading && (
          <p className="mt-4 text-center font-semibold text-emerald-700">
            {progress || "Обрабатываем файл..."}
          </p>
        )}
        {isLoading && progress && (
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            className="mx-auto mt-2 block rounded-full border-2 border-slate-200 px-4 py-1.5 text-sm font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300"
          >
            Отменить
          </button>
        )}

        {aiBusy && (
          <p className="mt-4 text-center font-semibold text-emerald-700">
            ИИ читает изображение…
          </p>
        )}

        {fileName && (
          <div className="mt-4 rounded-2xl border-2 border-emerald-200 bg-emerald-50 p-4 font-semibold text-emerald-800">
            <span aria-hidden="true">✅ </span>
            Файл успешно обработан: {fileName}
          </div>
        )}
      </div>

      {aiImage && !isLoading && (
        <div className="mt-4 rounded-2xl border-2 border-amber-200 bg-amber-50 p-4 text-amber-800">
          <p className="font-semibold">
            Текст распознан плохо: похоже на рукописный или нечёткий. Обычное распознавание
            рукописи не читает.
          </p>
          <p className="mt-1 text-sm">
            Можно отправить само изображение в GigaChat, и ИИ прочитает его. Изображение
            уйдёт на сервер Сбера и будет удалено после распознавания.
          </p>
          <button
            type="button"
            disabled={aiBusy}
            onClick={runAiRecognition}
            className="mt-3 rounded-full bg-emerald-700 px-5 py-2 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 focus-visible:ring-offset-2"
          >
            {aiBusy ? "ИИ читает изображение…" : "✨ Распознать с помощью ИИ"}
          </button>
        </div>
      )}

      {sourceImage && !aiImage && !isLoading && !aiBusy && (
        <p className="mt-4 text-sm text-slate-600">
          Текст с фото распознан неточно или нечитаемо?{" "}
          <button
            type="button"
            onClick={runAiRecognition}
            className="font-bold text-emerald-700 underline hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            ✨ Прочитать с помощью ИИ
          </button>
        </p>
      )}

      {aiNotice && (
        <p role="status" className="mt-4 rounded-2xl border-2 border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {aiNotice}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-2xl border-2 border-red-200 bg-red-50 p-4 text-red-700"
        >
          {error}
          {scanFile && !isLoading && (
            <button
              type="button"
              onClick={runOcr}
              className="mt-3 block rounded-full bg-emerald-700 px-5 py-2 text-sm font-bold text-white transition hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 focus-visible:ring-offset-2"
            >
              Распознать скан (OCR)
            </button>
          )}
        </div>
      )}

      <HistoryList
        onSelect={(item) => {
          setError("");
          setScanFile(null);
          setAiImage(null);
          setSourceImage(null);
          setAiNotice("");
          setText(item.text);
          setFileName(item.name);
        }}
      />

      {text && (
        <div className="mt-6 space-y-3">
          <h3 className="text-lg font-bold text-slate-900">
            Извлечённый текст
          </h3>

          <ExtractedText text={text} focus={focus} onClearFocus={() => setFocus(null)} />

          <p className="text-sm text-slate-500">
            Количество символов: {text.length}
          </p>
          <SectionNav />
          <SummaryPanel text={text} onLocate={locate} />
          <ExplainPanel text={text} onLocate={locate} />
          <QuizPanel text={text} />
          <ExamPanel text={text} />
          <FlashcardsPanel text={text} />
          <AiPanel text={text} />
          <ChatPanel text={text} />
        </div>
      )}
    </section>
  );
}
