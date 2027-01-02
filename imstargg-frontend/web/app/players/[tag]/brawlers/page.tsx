import type { Metadata } from "next";
import { PlayerBrawlersScreen } from "../_components/PlayerBrawlersScreen";
import { loadPlayerBrawlersTab } from "../_lib/loadPlayerBrawlersTab";
import { loadPlayerShell } from "../_lib/loadPlayerShell";
import { playerMetadata } from "../_lib/playerMetadata";

type Params = { params: Promise<{ tag: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { tag } = await params;
  return playerMetadata(tag, "brawlers");
}

/**
 * 브롤러 탭(보드 PlayerBrawlersDesktop · PlayerBrawlersMobile). 공통 로더의 보유 브롤러에 시즌 목록 → 시즌 통계(두 단계)를 잇는다.
 * 주소의 유형 · 시즌(`type` · `season`)은 서버에서 읽지 않고 클라이언트가 읽는다: 서버는 기본 조건(트로피전 · 최신 시즌)을 그린다.
 * 프로필이 없으면(없음 화면) 시즌 통계를 부르지 않는다(없는 플레이어의 통계는 404). 트로피 백분위는 공통 로더가 받은 값을 내린다(없으면 `{}`).
 */
export default async function Page({ params }: Params) {
  const { tag } = await params;
  const shell = await loadPlayerShell(tag);
  if (shell.type === "missing") return null;
  const data = await loadPlayerBrawlersTab(shell.tag);
  return (
    <PlayerBrawlersScreen
      tag={shell.tag}
      owned={shell.owned}
      trophyPercentiles={shell.percentile?.brawlerTrophies ?? {}}
      {...data}
    />
  );
}
