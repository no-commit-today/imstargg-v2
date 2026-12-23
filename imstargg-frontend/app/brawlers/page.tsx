import type { Metadata } from "next";
import { routes } from "@/lib/routes";
import { breadcrumbJsonLd, buildMetadata } from "@/web/seo";
import { JsonLd } from "@/web/JsonLd";
import { SiteHeader } from "@/shell/SiteHeader";
import { loadBrawlersPage } from "./_lib/loadBrawlersPage";
import { BrawlersScreen } from "./_components/BrawlersScreen";

export const metadata: Metadata = buildMetadata({
  title: "브롤스타즈 브롤러 티어 · 승률 · 픽률 | ImStarGG",
  description: "브롤스타즈 전체 브롤러의 티어 · 승률 · 픽률을 역할별로 비교하고, 브롤러마다 상성과 잘 맞는 조합을 확인하세요.",
  path: routes.brawlers(),
});

/** 요청 때 그리고 CDN 에 잠깐 둔다(next.config.ts `CDN_ONLY_SOURCES`). 주소의 조건(tier · patch · role · q)은 서버에서 읽지 않고 클라이언트가 읽는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). */
export const dynamic = "force-dynamic";

/** 브롤러 목록(보드 MetaDesktop · MetaMobile). 기본 조건(트로피 1,000+ · 최신 패치)의 표가 첫 HTML 에 들어간다. */
export default async function Page() {
  const data = await loadBrawlersPage();
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "브롤러", path: routes.brawlers() }])} />
      <SiteHeader menu="brawlers" />
      <main className="flex-1">
        <BrawlersScreen {...data} />
      </main>
    </>
  );
}
