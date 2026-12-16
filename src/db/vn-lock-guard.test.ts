import { describe, expect, it } from "vitest";
import { nextVnLockedAt } from "@/db/vn-lock-guard";

describe("nextVnLockedAt", () => {
  it("returns now when existing lock is null or undefined", () => {
    expect(nextVnLockedAt(null, 1000)).toBe(1000);
    expect(nextVnLockedAt(undefined, 2000)).toBe(2000);
  });

  it("advances strictly past existing lock even within the same millisecond", () => {
    expect(nextVnLockedAt(5000, 5000)).toBe(5001);
    expect(nextVnLockedAt(5000, 4990)).toBe(5001);
    expect(nextVnLockedAt(5000, 6000)).toBe(6000);
  });
});
