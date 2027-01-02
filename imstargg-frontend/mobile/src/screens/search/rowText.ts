import { roleLabel } from "@/domains/brawler/labels";
import { CLUB_MAX_MEMBERS } from "@/domains/club/members";
import type { Club } from "@/domains/club/model";
import { rankedRankLabel } from "@/domains/enums/rankedRank";
import type { BattleEvent } from "@/domains/event/model";
import type { Player } from "@/domains/player/model";
import { SEARCH_GROUP_LABEL } from "@/features/search/groupText";
import type { BrawlerSearchRow } from "@/features/search/runSearch";
import { formatNumber, formatPercent } from "@/lib/format";
import { normalizeTag } from "@/lib/tag";

/** 찾은 것 하나를 읽는 한 문장. 없는 것은 뺀다. */
const sentence = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(", ");

export function playerLabel({ name, tag, ranked, club, trophies }: Player): string {
  const rank = ranked?.current.rank;
  return sentence(name, normalizeTag(tag), rank && rankedRankLabel(rank), club?.name, `트로피 ${formatNumber(trophies)}`);
}

export const clubLabel = ({ name, tag, members, trophies }: Club): string =>
  sentence(name, normalizeTag(tag), `멤버 ${members.length}/${CLUB_MAX_MEMBERS}`, `트로피 ${formatNumber(trophies)}`);

export const brawlerLabel = ({ brawler, tier, winRate }: BrawlerSearchRow): string =>
  sentence(brawler.name, roleLabel(brawler.role), tier && `티어 ${tier}`, winRate === null ? null : `승률 ${formatPercent(winRate)}`);

export const eventLabel = ({ mapName, mode }: BattleEvent): string => sentence(mapName, mode?.name);

export const loadLabel = (type: "player" | "club", tag: string): string => `${tag} ${SEARCH_GROUP_LABEL[`${type}s`]} 불러오기`;
