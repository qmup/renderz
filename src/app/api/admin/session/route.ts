import { cookies } from "next/headers";
import { z } from "zod";
import {
  ADMIN_SESSION_COOKIE,
  adminSessionCookieOptions,
  createAdminSessionToken,
  isAdminAuthenticated,
  isAdminConfigured,
  verifyAdminPassword,
} from "@/lib/admin/auth";

export const runtime = "nodejs";

const loginSchema = z.object({
  password: z.string().min(1),
});

export async function GET(request: Request) {
  const configured = isAdminConfigured();
  const authenticated = configured && (await isAdminAuthenticated(request));
  return Response.json({ configured, authenticated });
}

export async function POST(request: Request) {
  if (!isAdminConfigured()) {
    return Response.json(
      {
        error:
          "ADMIN_SECRET chưa được cấu hình (cần tối thiểu 6 ký tự trong .env.local hoặc Vercel Environment Variables).",
      },
      { status: 503 },
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Vui lòng nhập mật khẩu Admin." }, { status: 400 });
  }
  if (!verifyAdminPassword(parsed.data.password)) {
    return Response.json({ error: "Mật khẩu Admin không đúng." }, { status: 401 });
  }
  const token = createAdminSessionToken();
  const jar = await cookies();
  jar.set({
    ...adminSessionCookieOptions(),
    value: token,
  });
  return Response.json({ ok: true });
}

export async function DELETE() {
  const jar = await cookies();
  jar.set({
    name: ADMIN_SESSION_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return Response.json({ ok: true });
}
