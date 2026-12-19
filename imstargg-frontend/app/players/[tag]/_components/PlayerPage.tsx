import type { ReactNode } from "react";
import { EntityNotFound } from "@/features/renewal/EntityNotFound";
import { TagGuideDialog } from "@/features/tag-guide/TagGuideDialog";
import { PAGE_CONTENT } from "@/shell/pageContent";
import { loadPlayerShell } from "../_lib/loadPlayerShell";
import { PlayerHeader } from "./PlayerHeader";
import { PlayerTabs } from "./PlayerTabs";
import { RecentPlayerUpdate } from "./RecentPlayerUpdate";

/**
 * 두 탭(배틀 · 브롤러)이 함께 쓰는 쪽 몸통(layout 의 main 안). 프로필이 있으면 머리 + 탭 + 탭 내용, 404 면 머리 대신
 * 없음 화면(보드 PlayerNotFound*, HTTP 200 — 불러오기를 할 수 있는 쪽이다)이다. 없음 화면에는 탭 내용 · 광고가 없다.
 * 머리의 띠는 화면 폭을 다 쓰고 헤더에 붙어야 해 내용 묶음(PAGE_CONTENT) 밖에 둔다.
 */
export async function PlayerPage({ tag, children }: { tag: string; children: ReactNode }) {
  const shell = await loadPlayerShell(tag);
  if (shell.type === "missing") {
    return (
      <div className={`${PAGE_CONTENT} flex flex-1 flex-col pt-16 pb-32 lg:pt-32 lg:pb-48`}>
        <EntityNotFound type="player" tag={shell.tag} initial={shell.renewal} footer={<TagGuideDialog />} />
      </div>
    );
  }
  return (
    <>
      <PlayerHeader shell={shell} />
      <div className={`${PAGE_CONTENT} flex flex-1 flex-col gap-16 pt-16 pb-32 lg:gap-24 lg:pt-24 lg:pb-48`}>
        <PlayerTabs tag={shell.tag} count={`${shell.owned.length}/${shell.brawlerCount}`} />
        {children}
        <RecentPlayerUpdate tag={shell.tag} name={shell.player.name} imageUrl={shell.player.iconImageUrl} />
      </div>
    </>
  );
}
