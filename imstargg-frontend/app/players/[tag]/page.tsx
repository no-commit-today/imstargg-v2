import type { Metadata } from "next";
import { BattlesTab } from "./_components/BattlesTab";
import { loadPlayerShell } from "./_lib/loadPlayerShell";
import { playerMetadata } from "./_lib/playerMetadata";

type Params = { params: Promise<{ tag: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { tag } = await params;
  return playerMetadata(tag, "battles");
}

/**
 * 배틀 탭(보드 PlayerDesktop · PlayerMobile). 머리는 layout 이 그리고, 이 쪽은 요약 · 전투 목록 · 모드별 승률이다.
 * 같은 요청의 layout 과 공통 로더(React cache)를 함께 쓴다. 프로필이 없으면 layout 이 없음 화면을 그리므로 아무것도 그리지 않는다.
 */
export default async function Page({ params }: Params) {
  const { tag } = await params;
  const shell = await loadPlayerShell(tag);
  if (shell.kind === "missing") return null;
  return <BattlesTab tag={shell.tag} firstPage={shell.battles} />;
}
