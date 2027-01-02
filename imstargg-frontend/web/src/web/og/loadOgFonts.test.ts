// @vitest-environment node
import { describe, expect, it } from "vitest";
import { loadOgFonts } from "@/web/og/loadOgFonts";

// satori 는 woff2 를 읽지 못한다. TrueType(00 01 00 00)·OpenType CFF("OTTO") 만 받는다.
function sfntSignature(data: Buffer): string {
  return data.subarray(0, 4).toString("latin1");
}

describe("loadOgFonts", () => {
  it("KoBrawl Gothic 과 Lilita One 을 satori 가 읽을 수 있는 형식으로 돌려준다", async () => {
    const fonts = await loadOgFonts();

    expect(fonts.map((font) => font.name)).toEqual(["KoBrawl Gothic", "Lilita One"]);
    for (const font of fonts) {
      expect(["OTTO", "\u0000\u0001\u0000\u0000"]).toContain(sfntSignature(font.data));
    }
  });
});
