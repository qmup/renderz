import { describe, expect, it } from "vitest";
import { parseFcmhubCodesHtml } from "@/lib/codes/fcmhub-parser";

describe("parseFcmhubCodesHtml", () => {
  it("decodes React Router turbo-stream payload with active and expired codes", () => {
    const streamPayload = JSON.stringify([
      { _1: 2, _3: -5, _4: -5 },
      "loaderData",
      { _5: 6 },
      "actionData",
      "errors",
      "routes/page",
      { _7: 8, _9: 10 },
      "page",
      "codes",
      "content",
      [11, 24],
      { _12: 13, _14: 15, _16: 17, _18: 19, _20: 21, _22: 23 },
      "id",
      "1fb06f70-d034-427e-a22b-4fd50670b2e6",
      "title",
      "WELCOMEBACK0112",
      "body",
      "1 vé quay FC",
      "link",
      "",
      "status",
      "expired",
      "updatedAt",
      "2026-12-06T06:02:47.937Z",
      { _12: 25, _14: 26, _16: 27, _18: 28, _20: 29, _22: 30 },
      "22222222-3333-4444-5555-666666666666",
      "fcmvn2026",
      "1,500 Đá Quý + Gói Cầu Thủ 115+",
      "https://fcmobile.garena.vn/",
      "active",
      "2026-12-15T12:00:00.000Z",
    ]);

    const html = `<!doctype html><html><body><script>window.__reactRouterContext.streamController.enqueue(${JSON.stringify(
      `${streamPayload}\n`,
    )});</script></body></html>`;

    const parsed = parseFcmhubCodesHtml(html);
    expect(parsed.parsedVia).toBe("turbo-stream");
    expect(parsed.codes).toHaveLength(2);
    expect(parsed.codes).toEqual([
      {
        code: "WELCOMEBACK0112",
        sourceId: "1fb06f70-d034-427e-a22b-4fd50670b2e6",
        reward: "1 vé quay FC",
        link: undefined,
        status: "expired",
        startsAt: undefined,
        endsAt: undefined,
        sourceUpdatedAt: Date.parse("2026-12-06T06:02:47.937Z"),
      },
      {
        code: "FCMVN2026",
        sourceId: "22222222-3333-4444-5555-666666666666",
        reward: "1,500 Đá Quý + Gói Cầu Thủ 115+",
        link: "https://fcmobile.garena.vn/",
        status: "active",
        startsAt: undefined,
        endsAt: undefined,
        sourceUpdatedAt: Date.parse("2026-12-15T12:00:00.000Z"),
      },
    ]);
    expect(parsed.sourceUpdatedAt).toBe(Date.parse("2026-12-15T12:00:00.000Z"));
  });

  it("falls back to HTML parsing when turbo-stream script is absent", () => {
    const html = `
      <div class="codes-page">
        <h2>Mã đang hoạt động</h2>
        <p class="code-help code-updated"><time datetime="2026-12-15T10:00:00.000Z">15/12/2026</time></p>
        <div class="code-grid">
          <article class="code-card">
            <header><code>TETVN2027</code><span class="badge">ACTIVE</span></header>
            <p>2,000 Đá Quý miễn phí</p>
            <div class="code-actions">
              <a href="https://fcmobile.garena.vn/">Garena VN</a>
            </div>
          </article>
        </div>
        <h2>Mã đã hết hạn</h2>
        <ul class="code-expired">
          <li><code>WELCOMEBACK0112</code><span>1 vé quay FC</span></li>
        </ul>
      </div>
    `;

    const parsed = parseFcmhubCodesHtml(html);
    expect(parsed.parsedVia).toBe("html");
    expect(parsed.sourceUpdatedAt).toBe(Date.parse("2026-12-15T10:00:00.000Z"));
    expect(parsed.codes).toEqual([
      {
        code: "TETVN2027",
        reward: "2,000 Đá Quý miễn phí",
        link: "https://fcmobile.garena.vn/",
        status: "active",
        sourceUpdatedAt: Date.parse("2026-12-15T10:00:00.000Z"),
      },
      {
        code: "WELCOMEBACK0112",
        reward: "1 vé quay FC",
        status: "expired",
        sourceUpdatedAt: Date.parse("2026-12-15T10:00:00.000Z"),
      },
    ]);
  });

  it("handles empty active list cleanly via HTML fallback", () => {
    const html = `
      <div class="codes-page">
        <h2>Mã đang hoạt động</h2>
        <p class="code-empty">Hiện không có mã nào còn hiệu lực.</p>
        <h2>Mã đã hết hạn</h2>
        <ul class="code-expired">
          <li><code>WELCOMEBACK0112</code><span>1 vé quay FC</span></li>
        </ul>
      </div>
    `;

    const parsed = parseFcmhubCodesHtml(html);
    expect(parsed.parsedVia).toBe("html");
    expect(parsed.codes).toHaveLength(1);
    expect(parsed.codes[0]?.code).toBe("WELCOMEBACK0112");
    expect(parsed.codes[0]?.status).toBe("expired");
  });
});
