import type { Metadata } from "next";
import { buildMetadata } from "@/web/seo";
import { SiteHeader } from "@/shell/SiteHeader";
import { loadBrawlersPage } from "./_lib/loadBrawlersPage";
import { BrawlersScreen } from "./_components/BrawlersScreen";
import { PAGE_CONTENT } from "@/shell/pageContent";

export const metadata: Metadata = buildMetadata({
  title: "브롤러 메타 | ImStarGG",
  description: "브롤스타즈 브롤러 메타 — 티어, 승률, 픽률을 한눈에.",
  path: "/brawlers",
});

/** ISR 60초. 주소의 조건(tier · patch · role · q)은 서버에서 읽지 않고 클라이언트가 읽는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). */
export const revalidate = 60;

/** 브롤러 목록(보드 MetaDesktop · MetaMobile). 기본 조건(트로피 1,000+ · 최신 패치)의 표가 첫 HTML 에 들어간다. */
export default async function Page() {
  const data = await loadBrawlersPage();
  return (
    <>
      <SiteHeader current="brawlers" variant="root" />
      <main className={`${PAGE_CONTENT} flex flex-1 flex-col gap-12 pt-16 pb-32 lg:gap-24 lg:pt-32 lg:pb-48`}>
        <BrawlersScreen {...data} />
      </main>
    </>
  );
}
