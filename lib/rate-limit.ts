const MAX_PER_MINUTE = 6;
const hits = new Map<string, number[]>();

/** Простая защита бесплатного лимита: не больше 6 запросов в минуту с одного адреса. */
export function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  const limited = recent.length >= MAX_PER_MINUTE;
  if (!limited) recent.push(now);
  hits.set(ip, recent);
  return limited;
}

export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
