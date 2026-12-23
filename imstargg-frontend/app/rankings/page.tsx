import type { Metadata } from "next";
import { routes } from "@/lib/routes";
import { buildMetadata } from "@/web/seo";
import { PlayerRankingScreen } from "./_components/PlayerRankingScreen";
import { RankingFrame } from "./_components/RankingFrame";
import { loadPlayerRankingPage } from "./_lib/loadRankings";

/** canonical 은 국가 없는 주소(국가는 주소의 shallow 조건이라 쪽은 하나다, 설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 8절). */
export const metadata: Metadata = buildMetadata({
  title: "브롤스타즈 플레이어 트로피 랭킹 | ImStarGG",
  description: "브롤스타즈 플레이어 트로피 랭킹을 국가별로 확인하세요.",
  path: routes.rankings(),
});

/** 요청 때 그리고 CDN 에 잠깐 둔다(next.config.ts `CDN_ONLY_SOURCES`). 국가(`country`)는 서버에서 읽지 않고 클라이언트가 읽는다(설계 5절). */
export const dynamic = "force-dynamic";

/** 플레이어 랭킹(보드 RankingDesktop · RankingMobile). 글로벌 표가 첫 HTML 에 들어간다. */
export default async function Page() {
  const data = await loadPlayerRankingPage();
  return (
    <RankingFrame current="players">
      <PlayerRankingScreen {...data} />
    </RankingFrame>
  );
}
