// @vitest-environment node
import { describe, expect, it } from "vitest";
import { loadOgLogo } from "@/web/og/loadOgLogo";

describe("loadOgLogo", () => {
  it("헤더와 같은 워드마크 SVG 를 satori 가 받는 data URI 로 돌려준다", async () => {
    const logo = await loadOgLogo();
    const [head, body] = logo.split(",");

    expect(head).toBe("data:image/svg+xml;base64");
    expect(Buffer.from(body, "base64").toString("utf8")).toMatch(/^<svg [^>]*viewBox=/);
  });
});
