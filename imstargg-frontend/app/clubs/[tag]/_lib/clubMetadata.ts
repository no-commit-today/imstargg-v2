import type { Metadata } from "next";
import { CLUB_MAX_MEMBERS } from "@/domains/club/members";
import { formatNumber } from "@/lib/format";
import { routes } from "@/lib/routes";
import { isValidTag } from "@/lib/tag";
import { buildMetadata } from "@/web/seo";
import { loadClubPage } from "./loadClubPage";

/**
 * 클럽 상세의 메타데이터. 같은 요청의 page 와 로더(React cache)를 함께 쓴다. 없는 클럽(갱신 전)은 색인하지 않는다.
 * 그림은 같은 자리의 `opengraph-image.tsx` · `twitter-image.tsx` 를 Next 가 붙인다(`dynamicOg`).
 */
export async function clubMetadata(rawTag: string): Promise<Metadata> {
  const page = await loadClubPage(rawTag);
  const path = routes.club(page.tag);
  if (page.type === "missing" && !isValidTag(page.tag)) {
    // 주소의 태그가 게임 태그 꼴이 아니다(로더가 부르지 않았다): 화면과 같은 '게임에 없는 태그'.
    return buildMetadata({
      title: "게임에 없는 클럽 태그예요 | ImStarGG",
      description: "브롤스타즈에 없는 클럽 태그예요.",
      path,
      noindex: true,
      dynamicOg: true,
    });
  }
  if (page.type === "missing") {
    return buildMetadata({
      title: "클럽 기록이 아직 없어요 | ImStarGG",
      description: "아직 불러오지 않은 클럽이에요.",
      path,
      noindex: true,
      dynamicOg: true,
    });
  }
  const { club } = page;
  const display = `${club.name} (${page.tag})`;
  return buildMetadata({
    title: `${display} | ImStarGG`,
    description: `${display} — 트로피 ${formatNumber(club.trophies)}, 멤버 ${club.members.length}/${CLUB_MAX_MEMBERS}. 브롤스타즈 클럽 통계.`,
    path,
    dynamicOg: true,
  });
}
