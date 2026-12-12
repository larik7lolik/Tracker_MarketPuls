/**
 * Мини-JWT (HS256) без внешних зависимостей.
 * ТЗ §10: «JWT токены с expiration».
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const secret = process.env.MP_JWT_SECRET ?? "marketpulse-dev-secret";
/** Статический токен для server-to-server интеграций (внешние системы). */
export const apiToken = process.env.MP_API_TOKEN ?? "dev-token";

function b64url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

export function signJwt(
  payload: Record<string, unknown>,
  expiresInSeconds = 3600,
): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(
    JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds }),
  );
  const signature = createHmac("sha256", secret)
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${signature}`;
}

/** Возвращает полезную нагрузку JWT, если подпись и срок валидны. */
export function verifyJwtPayload(
  token: string,
): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [header, body, signature] = parts;
  const expected = createHmac("sha256", secret)
    .update(`${header}.${body}`)
    .digest("base64url");

  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return typeof payload.exp === "number" && payload.exp > Date.now() / 1000
      ? payload
      : null;
  } catch {
    return null;
  }
}

/** Проверяет подпись и срок действия токена. */
export function verifyJwt(token: string): boolean {
  return verifyJwtPayload(token) !== null;
}

/** Authorization: Bearer <apiToken | JWT>. */
export function isAuthorized(authHeader: string | undefined): boolean {
  if (!authHeader?.startsWith("Bearer ")) return false;
  const token = authHeader.slice(7);
  if (token === apiToken) return true;
  return verifyJwt(token);
}
