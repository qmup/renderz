import { describe, expect, it } from "vitest";
import {
  createAdminSessionToken,
  isAdminConfigured,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from "@/lib/admin/auth";

describe("admin auth", () => {
  const secret = "super-secret-vn-pass";

  it("checks configuration threshold and verifies passwords safely", () => {
    expect(isAdminConfigured({ ADMIN_SECRET: "" })).toBe(false);
    expect(isAdminConfigured({ ADMIN_SECRET: "12345" })).toBe(false);
    expect(isAdminConfigured({ ADMIN_SECRET: "123456" })).toBe(true);
    expect(verifyAdminPassword(secret, secret)).toBe(true);
    expect(verifyAdminPassword("wrong-pass", secret)).toBe(false);
    expect(verifyAdminPassword("", secret)).toBe(false);
  });

  it("signs, verifies, and expires HMAC session tokens", () => {
    const now = 1_750_000_000_000;
    const token = createAdminSessionToken(secret, now);
    expect(verifyAdminSessionToken(token, secret, now + 1000)).toBe(true);
    expect(verifyAdminSessionToken(token, "other-secret", now + 1000)).toBe(false);
    expect(verifyAdminSessionToken(`${token}0`, secret, now + 1000)).toBe(false);
    // Expired after 15 days
    expect(
      verifyAdminSessionToken(token, secret, now + 15 * 24 * 60 * 60 * 1000),
    ).toBe(false);
  });
});
