// Подготовка фото для ИИ: уменьшаем и сжимаем, чтобы запрос был быстрым и не превышал лимиты.
const MAX_SIDE = 2000;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function prepareImageForAi(file: File): Promise<{ image: string; mime: string }> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#ffffff"; // у PNG с прозрачностью фон должен быть белым
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    if (!blob) throw new Error("blob");
    return { image: await toBase64(blob), mime: "image/jpeg" };
  } catch {
    if (file.size <= 5_000_000 && ALLOWED.has(file.type)) {
      return { image: await toBase64(file), mime: file.type };
    }
    throw new Error("Не удалось подготовить изображение. Попробуйте файл JPG или PNG меньшего размера.");
  }
}
