import { roleLabel } from "@/domains/brawler/labels";
import type { Brawler } from "@/domains/brawler/model";
import type { Club } from "@/domains/club/model";
import type { BattleEvent } from "@/domains/event/model";
import type { Player } from "@/domains/player/model";
import { normalizeTag } from "@/lib/tag";
import type { RecentEntry } from "@/web/recentSearchStorage";

export type RecentInput = Omit<RecentEntry, "addedAt">;

// 저장할 보이는 값(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 2절): 이름 · 그림 · 보조 글. 랭크처럼 자주 바뀌는 값은 넣지 않는다.
export const recentOf = {
  player: (p: Player): RecentInput => {
    const tag = normalizeTag(p.tag);
    return { type: "player", key: tag, name: p.name, imageUrl: p.iconImageUrl, sub: tag };
  },
  club: (c: Club): RecentInput => {
    const tag = normalizeTag(c.tag);
    return { type: "club", key: tag, name: c.name, imageUrl: c.badgeImageUrl, sub: tag };
  },
  brawler: (b: Brawler): RecentInput => ({
    type: "brawler",
    key: String(b.id),
    name: b.name,
    imageUrl: b.portraitImageUrl,
    sub: roleLabel(b.role),
  }),
  /** 그림은 모드 그림(목록 줄의 모드 칸), 보조 글은 모드 이름. */
  event: (e: BattleEvent): RecentInput => ({
    type: "event",
    key: String(e.id),
    name: e.mapName,
    imageUrl: e.mode?.iconImageUrl ?? null,
    sub: e.mode?.name ?? null,
  }),
};
