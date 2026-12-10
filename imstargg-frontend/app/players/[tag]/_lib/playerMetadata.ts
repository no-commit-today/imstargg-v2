import type { Metadata } from "next";
import { formatNumber } from "@/lib/format";
import { routes } from "@/lib/routes";
import { isValidTag } from "@/lib/tag";
import { buildMetadata } from "@/web/seo";
import { loadPlayerShell, type PlayerShell } from "./loadPlayerShell";

/**
 * 두 탭의 메타데이터. 같은 요청의 layout · page 와 공통 로더(React cache)를 함께 쓴다. 없는 플레이어(갱신 전)는 색인하지 않는다.
 *
 * 그림은 `[tag]` 자리의 `opengraph-image.tsx` · `twitter-image.tsx` 하나를 두 탭이 같이 쓴다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 8절). 배틀 탭은 같은 자리라
 * Next 가 파일 그림을 붙인다(`dynamicOg`). 브롤러 탭은 아래 자리에서 `openGraph` 를 새로 정하면 위 자리의 파일 그림이 빠지므로
 * (2026-12-08 픽스처 빌드에서 확인) 같은 그림 주소를 직접 넣는다. og 는 opengraph-image, 트위터는 twitter-image 다.
 */
export async function playerMetadata(rawTag: string, tab: "battles" | "brawlers"): Promise<Metadata> {
  const shell = await loadPlayerShell(rawTag);
  const meta = tabMetadata(shell, tab);
  if (tab === "brawlers" && meta.twitter) meta.twitter = { ...meta.twitter, images: [`${routes.player(shell.tag)}/twitter-image`] };
  return meta;
}

function tabMetadata(shell: PlayerShell, tab: "battles" | "brawlers"): Metadata {
  const path = tab === "battles" ? routes.player(shell.tag) : routes.playerBrawlers(shell.tag);
  const image = tab === "battles" ? { dynamicOg: true } : { image: `${routes.player(shell.tag)}/opengraph-image` };
  if (shell.type === "missing" && !isValidTag(shell.tag)) {
    // 주소의 태그가 게임 태그 꼴이 아니다(로더가 부르지 않았다): 화면과 같은 '게임에 없는 태그'.
    return buildMetadata({
      title: "게임에 없는 플레이어 태그예요 | ImStarGG",
      description: "브롤스타즈에 없는 플레이어 태그예요.",
      path,
      noindex: true,
      ...image,
    });
  }
  if (shell.type === "missing") {
    return buildMetadata({
      title: "플레이어 기록이 아직 없어요 | ImStarGG",
      description: "아직 불러오지 않은 플레이어예요.",
      path,
      noindex: true,
      ...image,
    });
  }
  const { player } = shell;
  const display = `${player.name} (${shell.tag})`;
  const club = player.club?.name ?? "클럽 없음";
  return tab === "battles"
    ? buildMetadata({
        title: `${display} | ImStarGG`,
        description: `${display} — 트로피 ${formatNumber(player.trophies)}, ${club}. 브롤스타즈 플레이어 전적.`,
        path,
        ...image,
      })
    : buildMetadata({
        title: `${display} 브롤러 | ImStarGG`,
        description: `${display}의 보유 브롤러 ${shell.owned.length}명 — 시즌 전투 · 승률 · 트로피 · 빌드.`,
        path,
        ...image,
      });
}
