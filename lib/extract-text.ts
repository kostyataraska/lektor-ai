// lib/extract-text.ts
// Извлечение текста из PDF и TXT прямо в браузере (без серверных API).

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 МБ
const PDF_WORKER_SRC = "/pdf.worker.min.mjs";

type FileKind = "pdf" | "txt";

function detectFileKind(file: File): FileKind | null {
  const name = file.name.toLowerCase();

  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    return "pdf";
  }
  if (name.endsWith(".txt") || file.type === "text/plain") {
    return "txt";
  }
  return null;
}

function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function extractTxtText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();

  try {
    // Строгий UTF-8: бросает ошибку, если встретились недопустимые байты
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    // Запасной вариант для русских файлов в кодировке Windows-1251
    return new TextDecoder("windows-1251").decode(buffer);
  }
}

function describePdfError(error: unknown): string {
  const name = error instanceof Error ? error.name : "";

  if (name === "PasswordException") {
    return "PDF защищён паролем. Снимите защиту и загрузите файл снова.";
  }
  if (name === "InvalidPDFException") {
    return "Файл повреждён или не является корректным PDF.";
  }
  if (name === "MissingPDFException") {
    return "Не удалось найти PDF-файл.";
  }
  return "Не удалось открыть PDF. Попробуйте другой файл.";
}

async function extractPdfText(file: File): Promise<string> {
  let pdfjs: typeof import("pdfjs-dist");

  try {
    // Динамический импорт: библиотека грузится только в браузере
    pdfjs = await import("pdfjs-dist");
  } catch {
    throw new Error(
      "Не удалось загрузить модуль чтения PDF. Обновите страницу и попробуйте снова."
    );
  }

  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;

  const data = new Uint8Array(await file.arrayBuffer());

  // loadingTask.destroy() освобождает и документ, и worker (работает во всех версиях pdfjs-dist)
  const loadingTask = pdfjs.getDocument({ data });

  let pdf;
  try {
    pdf = await loadingTask.promise;
  } catch (error) {
    await loadingTask.destroy().catch(() => undefined);
    throw new Error(describePdfError(error));
  }

  try {
    const pages: string[] = [];

    // Страницы читаем по очереди, чтобы сохранить порядок
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();

      let pageText = "";
      for (const item of content.items) {
        if ("str" in item) {
          pageText += item.str;
          pageText += item.hasEOL ? "\n" : " ";
        }
      }

      pages.push(pageText);
      page.cleanup();
    }

    return pages.join("\n\n");
  } catch {
    throw new Error(
      "Не удалось прочитать страницы PDF. Возможно, файл повреждён."
    );
  } finally {
    await loadingTask.destroy().catch(() => undefined);
  }
}

export async function extractText(file: File): Promise<string> {
  const kind = detectFileKind(file);

  if (!kind) {
    throw new Error("Неподдерживаемый формат. Загрузите файл PDF или TXT.");
  }

  if (file.size === 0) {
    throw new Error("Файл пустой.");
  }

  if (file.size > MAX_FILE_SIZE) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`Файл слишком большой (${sizeMb} МБ). Максимум — 10 МБ.`);
  }

  const rawText =
    kind === "pdf" ? await extractPdfText(file) : await extractTxtText(file);

  const text = normalizeText(rawText);

  // Нет ни одной буквы (пусто, одни пробелы, невидимые символы или только номера
  // страниц): конспектировать нечего
  if (!/\p{L}/u.test(text)) {
    throw new Error(
      kind === "pdf"
        ? "В этом PDF нет текстового слоя: похоже, это скан или набор картинок. Загрузите PDF с выделяемым текстом."
        : "Файл не содержит текста."
    );
  }

  return text;
}
