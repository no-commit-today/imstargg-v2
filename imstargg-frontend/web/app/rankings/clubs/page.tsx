import type { Metadata } from "next";
import { routes } from "@/lib/routes";
import { buildMetadata } from "@/web/seo";
import { ClubRankingScreen } from "../_components/ClubRankingScreen";
import { RankingFrame } from "../_components/RankingFrame";
import { loadClubRankingPage } from "../_lib/loadRankings";

export const metadata: Metadata = buildMetadata({
  title: "브롤스타즈 클럽 트로피 랭킹 | ImStarGG",
  description: "브롤스타즈 클럽 트로피 랭킹을 국가별로 확인하세요.",
  path: routes.clubRankings(),
});

/** 요청 때 그리고 CDN 에 잠깐 둔다(next.config.ts `CDN_ONLY_SOURCES`). 국가(`country`)는 서버에서 읽지 않고 클라이언트가 읽는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). */
export const dynamic = "force-dynamic";

/** 클럽 랭킹. 글로벌 표가 첫 HTML 에 들어간다. */
export default async function Page() {
  const data = await loadClubRankingPage();
  return (
    <RankingFrame current="clubs">
      <ClubRankingScreen {...data} />
    </RankingFrame>
  );
}
