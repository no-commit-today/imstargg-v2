import type { Metadata } from "next";
import { routes } from "@/lib/routes";
import { buildMetadata } from "@/web/seo";
import { BrawlerRankingScreen } from "../_components/BrawlerRankingScreen";
import { RankingFrame } from "../_components/RankingFrame";
import { loadBrawlerRankingPage } from "../_lib/loadRankings";

export const metadata: Metadata = buildMetadata({
  title: "브롤스타즈 브롤러별 플레이어 랭킹 | ImStarGG",
  description: "브롤스타즈 브롤러마다 트로피가 가장 높은 플레이어 랭킹을 국가별로 확인하세요.",
  path: routes.brawlerRankings(),
});

/** 요청 때 그리고 CDN 에 잠깐 둔다(next.config.ts `CDN_ONLY_SOURCES`). 국가 · 브롤러(`country` · `brawler`)는 서버에서 읽지 않고 클라이언트가 읽는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). */
export const dynamic = "force-dynamic";

/** 브롤러별 랭킹. 브롤러 목록의 첫 브롤러 · 글로벌 표가 첫 HTML 에 들어간다. */
export default async function Page() {
  const data = await loadBrawlerRankingPage();
  return (
    <RankingFrame current="brawlers">
      <BrawlerRankingScreen {...data} />
    </RankingFrame>
  );
}
