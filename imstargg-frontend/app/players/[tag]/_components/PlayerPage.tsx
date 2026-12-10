import type { ReactNode } from "react";
import { EntityNotFound } from "@/features/renewal/EntityNotFound";
import { TagGuideDialog } from "@/features/tag-guide/TagGuideDialog";
import { loadPlayerShell } from "../_lib/loadPlayerShell";
import { PlayerHeader } from "./PlayerHeader";
import { RecentPlayerUpdate } from "./RecentPlayerUpdate";

/**
 * 두 탭(배틀 · 브롤러)이 함께 쓰는 쪽 몸통(layout 의 main 안). 프로필이 있으면 머리 + 탭 내용, 404 면 머리 대신
 * 없음 화면(보드 PlayerNotFound*, HTTP 200 — 불러오기를 할 수 있는 쪽이다)이다. 없음 화면에는 탭 내용 · 광고가 없다.
 */
export async function PlayerPage({ tag, children }: { tag: string; children: ReactNode }) {
  const shell = await loadPlayerShell(tag);
  if (shell.type === "missing") {
    return <EntityNotFound type="player" tag={shell.tag} initial={shell.renewal} footer={<TagGuideDialog />} />;
  }
  return (
    <>
      <PlayerHeader shell={shell} />
      {children}
      <RecentPlayerUpdate tag={shell.tag} name={shell.player.name} imageUrl={shell.player.iconImageUrl} />
    </>
  );
}
