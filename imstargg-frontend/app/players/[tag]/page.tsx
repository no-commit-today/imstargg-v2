import type { Metadata } from "next";
import { playerApi } from "@/domains/player/api";
import { renewalApi } from "@/domains/renewal/api";
import { battleApi } from "@/domains/battle/api";
import { BATTLES_PAGE_SIZE } from "@/domains/battle/queries";
import { CACHE_SECONDS } from "@/lib/cache";
import { toPlayer, toPlayerBrawler } from "@/domains/player/model";
import { NotFoundError } from "@/lib/http/errors";
import { buildMetadata } from "@/web/seo";
import { normalizeTag } from "@/lib/tag";
import { routes } from "@/lib/routes";
import { formatNumber } from "@/lib/format";
import { NotFoundView } from "@/components/shared/NotFoundView";
import { PlayerContent } from "./_components/PlayerContent";
import { SiteHeader } from "@/shell/SiteHeader";

type Params = { params: Promise<{ tag: string }> };

async function loadPlayer(tag: string) {
  return playerApi.get(tag, { next: { revalidate: CACHE_SECONDS.SHORT } });
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { tag } = await params;
  try {
    const dto = await loadPlayer(tag);
    const display = `${dto.name} (${dto.tag})`;
    return buildMetadata({
      title: `${display} | ImStarGG`,
      description: `${display} — 트로피 ${formatNumber(dto.trophies)}, ${dto.club?.name ?? "클럽 없음"}. 브롤스타즈 플레이어 통계.`,
      path: routes.player(tag),
      dynamicOg: true,
    });
  } catch {
    return buildMetadata({
      title: "플레이어를 찾을 수 없음 | ImStarGG",
      description: "요청하신 플레이어를 찾을 수 없습니다.",
      path: routes.player(tag),
      noindex: true,
    });
  }
}

export default async function PlayerPage({ params }: Params) {
  const { tag } = await params;

  // 4개 요청을 동시에 시작한다. allSettled 이므로 개별 실패가
  // unhandled rejection 이 되지 않고, 아래에서 의미론을 명시적으로 복원한다.
  const [playerResult, brawlersResult, renewalResult, battlesResult] =
    await Promise.allSettled([
      loadPlayer(tag),
      playerApi.brawlers(tag, { next: { revalidate: CACHE_SECONDS.SHORT } }),
      renewalApi.get("player", tag, { next: { revalidate: 0 } }),
      battleApi.playerBattles(
        tag,
        { offset: 0, limit: BATTLES_PAGE_SIZE },
        { next: { revalidate: CACHE_SECONDS.SHORT } },
      ),
    ]);

  // player 404 → 갱신 유도 화면 (기존 동작)
  if (playerResult.status === "rejected") {
    if (playerResult.reason instanceof NotFoundError) {
      return (
        <>
          <SiteHeader current="none" variant="root" />
          <NotFoundView kind="player" tag={normalizeTag(tag)} />
        </>
      );
    }
    throw playerResult.reason;
  }
  // player 정상인데 brawlers 실패 → 기존처럼 error.tsx 로
  if (brawlersResult.status === "rejected") throw brawlersResult.reason;

  // 404 는 api 가 null 로 돌려준다. 그 밖의 실패도 null — 클라이언트가 다시 조회한다.
  const renewal = renewalResult.status === "fulfilled" ? renewalResult.value : null;

  // 배틀 프리페치 실패는 페이지 실패로 승격하지 않는다 — 클라이언트 훅이 자체 페치
  const initialBattles =
    battlesResult.status === "fulfilled" ? battlesResult.value : undefined;

  return (
    <>
    <SiteHeader current="none" variant="root" />
    <PlayerContent
      tag={normalizeTag(tag)}
      initialPlayer={toPlayer(playerResult.value)}
      initialBrawlers={brawlersResult.value.content.map(toPlayerBrawler)}
      initialRenewal={renewal}
      initialBattles={initialBattles}
      // eslint-disable-next-line react-hooks/purity -- 서버 컴포넌트는 요청마다 한 번 렌더되므로 프리페치 시각을 여기서 잰다
      battlesFetchedAt={initialBattles ? Date.now() : undefined}
    />
    </>
  );
}
