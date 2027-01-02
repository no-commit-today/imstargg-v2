import type { Metadata } from "next";
import { env } from "@/lib/env";

const SITE = {
  name: "ImStarGG",
  url: env.NEXT_PUBLIC_SITE_URL,
  defaultOgImage: "/assets/og-default.png",
  squareLogo: "/assets/logo-square.png",
  locale: "ko_KR",
} as const;

type Input = {
  title: string;
  description: string;
  path: string;
  image?: string;
  noindex?: boolean;
  dynamicOg?: boolean;
};

export function buildMetadata(input: Input): Metadata {
  const url = `${SITE.url}${input.path}`;
  const meta: Metadata = {
    title: input.title,
    description: input.description,
    alternates: { canonical: url },
    robots: input.noindex ? { index: false, follow: false } : undefined,
    openGraph: {
      title: input.title,
      description: input.description,
      url,
      siteName: SITE.name,
      locale: SITE.locale,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: input.title,
      description: input.description,
    },
  };

  if (!input.dynamicOg) {
    const image = input.image ?? SITE.defaultOgImage;
    meta.openGraph!.images = [{ url: image, width: 1200, height: 630 }];
    meta.twitter!.images = [image];
  }
  return meta;
}

export type JsonLdObject = Record<string, unknown>;

const SCHEMA_CONTEXT = "https://schema.org";

/**
 * 홈의 WebSite + Organization. 확인된 사실(브랜드 이름 · 주소 · 로고)만 싣는다 — 운영 주체 · 연락처 · 소셜은 넣지 않는다.
 * `searchPath` 는 검색어 자리(`{search_term_string}`)를 둔 사이트 안 경로다.
 */
export function siteJsonLd(searchPath: string): JsonLdObject {
  const organizationId = `${SITE.url}/#organization`;
  return {
    "@context": SCHEMA_CONTEXT,
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE.url}/#website`,
        name: SITE.name,
        url: SITE.url,
        inLanguage: "ko-KR",
        publisher: { "@id": organizationId },
        potentialAction: {
          "@type": "SearchAction",
          target: { "@type": "EntryPoint", urlTemplate: `${SITE.url}${searchPath}` },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "Organization",
        "@id": organizationId,
        name: SITE.name,
        url: SITE.url,
        logo: `${SITE.url}${SITE.squareLogo}`,
      },
    ],
  };
}

/** 이동 경로. `trail` 은 홈 다음부터이고 홈은 앞에 붙인다. 마지막 항목은 그 쪽의 canonical 과 같은 경로다. */
export function breadcrumbJsonLd(trail: readonly { name: string; path: string }[]): JsonLdObject {
  const items = [{ name: "홈", path: "/" }, ...trail];
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: `${SITE.url}${item.path}`,
    })),
  };
}

/** `<script type="application/ld+json">` 에 넣을 글자. `<` 를 이스케이프해 값 속 `</script>` 가 태그를 닫지 못하게 한다. */
export function serializeJsonLd(data: JsonLdObject): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
