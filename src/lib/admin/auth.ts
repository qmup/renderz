import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_SESSION_COOKIE = "fcvn_admin_session";
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const TOKEN_VERSION = "v1";

export function adminSecret(
  env: Record<string, string | undefined> = process.env,
): string {
  return env.ADMIN_SECRET?.trim() ?? "";
}

export function isAdminConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return adminSecret(env).length >= 6;
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

export function verifyAdminPassword(
  candidate: string,
  secret = adminSecret(),
): boolean {
  if (!secret || !candidate) {
    return false;
  }
  return timingSafeEqual(sha256(candidate), sha256(secret));
}

function signPayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

export function createAdminSessionToken(
  secret = adminSecret(),
  now = Date.now(),
): string {
  if (!secret) {
    throw new Error("ADMIN_SECRET is not configured");
  }
  const expiresAt = now + SESSION_TTL_MS;
  const payload = `${TOKEN_VERSION}.${expiresAt}`;
  const sig = signPayload(payload, secret);
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(
  token: string | undefined,
  secret = adminSecret(),
  now = Date.now(),
): boolean {
  if (!token || !secret) {
    return false;
  }
  const parts = token.split(".");
  if (parts.length !== 3) {
    return false;
  }
  const [version, expiresRaw, sigHex] = parts;
  if (version !== TOKEN_VERSION || !expiresRaw || !sigHex) {
    return false;
  }
  const expiresAt = Number(expiresRaw);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) {
    return false;
  }
  const expected = signPayload(`${version}.${expiresRaw}`, secret);
  if (sigHex.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(sigHex, "utf8"), Buffer.from(expected, "utf8"));
}

export function adminSessionCookieOptions(isProd = process.env.NODE_ENV === "production") {
  return {
    name: ADMIN_SESSION_COOKIE,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProd,
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  };
}

export async function isAdminAuthenticated(request?: Request): Promise<boolean> {
  const secret = adminSecret();
  if (!secret) {
    return false;
  }
  const authHeader = request?.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const bearer = authHeader.slice("Bearer ".length).trim();
    if (verifyAdminPassword(bearer, secret)) {
      return true;
    }
  }
  const jar = await cookies();
  const token = jar.get(ADMIN_SESSION_COOKIE)?.value;
  return verifyAdminSessionToken(token, secret);
}

export async function requireAdmin(
  request?: Request,
): Promise<{ ok: true } | { ok: false; response: Response }> {
  if (!isAdminConfigured()) {
    return {
      ok: false,
      response: Response.json(
        {
          error:
            "ADMIN_SECRET chưa được cấu hình (cần tối thiểu 6 ký tự trong .env.local / Vercel Env).",
          code: "ADMIN_NOT_CONFIGURED",
        },
        { status: 503 },
      ),
    };
  }
  if (!(await isAdminAuthenticated(request))) {
    return {
      ok: false,
      response: Response.json(
        { error: "Chưa đăng nhập Admin.", code: "UNAUTHORIZED" },
        { status: 401 },
      ),
    };
  }
  return { ok: true };
}
