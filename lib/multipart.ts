import { randomUUID } from "node:crypto";

export interface MultipartFile {
  name: string;
  type: string;
  data: Buffer;
}

/** Собирает тело multipart/form-data (для загрузки файла в хранилище GigaChat). */
export function buildMultipart(
  fields: Record<string, string>,
  file: MultipartFile
): { body: Buffer; contentType: string } {
  const boundary = `----lektor${randomUUID().replace(/-/g, "")}`;
  const chunks: Buffer[] = [];

  for (const [name, value] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`)
    );
  }
  const safeName = file.name.replace(/[^\w.\-]/g, "_");
  chunks.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${safeName}"\r\nContent-Type: ${file.type}\r\n\r\n`
    ),
    file.data,
    Buffer.from(`\r\n--${boundary}--\r\n`)
  );
  return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
}
