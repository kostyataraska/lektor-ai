// lib/ocr.ts
// Распознавание текста на сканах и фото прямо в браузере (tesseract.js).
// При первом запуске библиотека скачивает языковые данные, поэтому нужен интернет.

const PDF_WORKER_SRC = "/pdf.worker.min.mjs";
const MAX_OCR_PAGES = 20;
const LANGS = "rus+eng";

type Progress = (message: string) => void;

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Распознавание отменено.", "AbortError");
}

async function createOcrWorker(onProgress?: Progress) {
  onProgress?.("Загружаем модуль распознавания (при первом запуске это долго)…");
  try {
    const { createWorker } = await import("tesseract.js");
    return await createWorker(LANGS);
  } catch {
    throw new Error(
      "Не удалось загрузить модуль распознавания. Проверьте интернет: при первом запуске скачиваются языковые данные."
    );
  }
}

export async function ocrImage(
  file: File,
  onProgress?: Progress,
  signal?: AbortSignal
): Promise<string> {
  const worker = await createOcrWorker(onProgress);
  try {
    throwIfAborted(signal);
    onProgress?.("Распознаём текст на изображении…");
    const { data } = await worker.recognize(file);
    return data.text;
  } finally {
    await worker.terminate();
  }
}

export async function ocrPdf(
  file: File,
  onProgress?: Progress,
  signal?: AbortSignal
): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const worker = await createOcrWorker(onProgress);

  try {
    const pdf = await loadingTask.promise;
    const total = Math.min(pdf.numPages, MAX_OCR_PAGES);
    const pages: string[] = [];

    for (let n = 1; n <= total; n++) {
      throwIfAborted(signal);
      onProgress?.(`Распознаём страницу ${n} из ${total}…`);
      const page = await pdf.getPage(n);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Не удалось подготовить страницу для распознавания.");
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      pages.push((await worker.recognize(canvas)).data.text);
      page.cleanup();
    }
    return pages.join("\n\n");
  } finally {
    await worker.terminate();
    await loadingTask.destroy().catch(() => undefined);
  }
}
