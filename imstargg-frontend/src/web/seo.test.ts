import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { breadcrumbJsonLd, buildMetadata, serializeJsonLd, siteJsonLd } from "@/web/seo";

const SITE = "https://imstargg.test";

describe("siteJsonLd", () => {
  it("WebSite 와 Organization 을 한 그래프로 잇고, 검색 주소는 사이트 주소에 붙인다", () => {
    const graph = siteJsonLd("/search?q={search_term_string}")["@graph"] as Record<string, unknown>[];
    const [website, organization] = graph;
    expect(website).toMatchObject({
      "@type": "WebSite",
      "@id": `${SITE}/#website`,
      inLanguage: "ko-KR",
      publisher: { "@id": `${SITE}/#organization` },
      potentialAction: { target: { urlTemplate: `${SITE}/search?q={search_term_string}` } },
    });
    expect(organization).toEqual({
      "@type": "Organization",
      "@id": `${SITE}/#organization`,
      name: "ImStarGG",
      url: SITE,
      logo: `${SITE}/assets/logo-square.png`,
    });
  });
});

/** PNG 머리(IHDR)의 폭 · 높이. */
function pngSize(publicPath: string) {
  const data = readFileSync(join(process.cwd(), "public", publicPath));
  expect(data.subarray(1, 4).toString("latin1")).toBe("PNG");
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

describe("로고 그림 파일", () => {
  it("기본 공유 그림의 실제 크기가 메타데이터에 적은 크기와 같다", () => {
    const [image] = buildMetadata({ title: "T", description: "D", path: "/p" }).openGraph!.images as {
      url: string;
      width: number;
      height: number;
    }[];
    expect(pngSize(image.url)).toEqual({ width: image.width, height: image.height });
  });

  it("Organization 로고는 정사각이다", () => {
    const [, organization] = siteJsonLd("/search")["@graph"] as { logo: string }[];
    const { width, height } = pngSize(organization.logo.replace(SITE, ""));
    expect(width).toBe(height);
  });
});

describe("breadcrumbJsonLd", () => {
  it("홈을 앞에 붙여 1, 2, 3 순서를 매기고 경로를 절대 주소로 바꾼다", () => {
    expect(
      breadcrumbJsonLd([
        { name: "브롤러", path: "/brawlers" },
        { name: "콜트", path: "/brawlers/16000001" },
      ]),
    ).toEqual({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "홈", item: `${SITE}/` },
        { "@type": "ListItem", position: 2, name: "브롤러", item: `${SITE}/brawlers` },
        { "@type": "ListItem", position: 3, name: "콜트", item: `${SITE}/brawlers/16000001` },
      ],
    });
  });
});

describe("serializeJsonLd", () => {
  it("값 속 '<' 를 이스케이프해 script 태그를 닫지 못하게 한다", () => {
    const text = serializeJsonLd({ name: "</script><b>x" });
    expect(text).not.toContain("<");
    expect(JSON.parse(text)).toEqual({ name: "</script><b>x" });
  });
});

describe("buildMetadata", () => {
  const base = {
    title: "T",
    description: "D",
    path: "/p",
  } as const;

  it("dynamicOg 미지정 시 openGraph.images 와 twitter.images 가 hasOwnProperty 로 존재한다", () => {
    const meta = buildMetadata(base);
    expect(meta.openGraph).toBeDefined();
    expect(meta.twitter).toBeDefined();
    expect(Object.prototype.hasOwnProperty.call(meta.openGraph!, "images")).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(meta.twitter!, "images")).toBe(true);
    expect(meta.openGraph!.images).toEqual([
      { url: "/assets/og-default.png", width: 1200, height: 630 },
    ]);
    expect(meta.twitter!.images).toEqual(["/assets/og-default.png"]);
  });

  it("dynamicOg=true 일 때 openGraph 와 twitter 객체에서 images 키가 omit 된다", () => {
    const meta = buildMetadata({ ...base, dynamicOg: true });
    expect(meta.openGraph).toBeDefined();
    expect(meta.twitter).toBeDefined();
    expect(Object.prototype.hasOwnProperty.call(meta.openGraph!, "images")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(meta.twitter!, "images")).toBe(false);
  });

  it("dynamicOg=true + image 옵션이 와도 images 는 omit 한다", () => {
    const meta = buildMetadata({ ...base, dynamicOg: true, image: "/x.png" });
    expect(Object.prototype.hasOwnProperty.call(meta.openGraph!, "images")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(meta.twitter!, "images")).toBe(false);
  });
});
