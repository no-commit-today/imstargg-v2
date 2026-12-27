import { rankedRankImagePath, rankedRankLabel, type RankedRank } from "@/domains/enums/rankedRank";
import { fameTierLabel } from "@/domains/player/fameTierLabels";
import type { Player, PlayerRanked } from "@/domains/player/model";
import { formatNumber } from "@/lib/format";
import { routes } from "@/lib/routes";
import { normalizeTag } from "@/lib/tag";

/** 머리(README ProfileHero 플레이어)의 글자 · 주소 · 그림. */
export interface ProfileView {
  name: string;
  tag: string;
  iconUrl: string | null;
  level: string;
  prestige: string;
  /** label 은 줄 글자('태양 명성 II'), short 는 이름표 '명성' 아래의 값('태양 II'). */
  fame: { label: string; short: string; points: string; imageUrl: string | null } | null;
  /** 3v3 · 솔로 · 듀오 승리, 쇼다운 = 솔로 + 듀오(744 미만 줄, 데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 2절). */
  victories3vs3: string;
  victoriesSolo: string;
  victoriesDuo: string;
  victoriesShowdown: string;
  /** 클럽 배지는 응답에 없어 화면이 고정 그림을 쓴다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절). */
  club: { tag: string; name: string; href: string } | null;
}

export function toProfileView(p: Player): ProfileView {
  const fame = p.fame
    ? {
        ...((p.fame.tier && p.fame.tierLevel !== null ? fameTierLabel(p.fame.tier, p.fame.tierLevel) : null) ?? {
          label: p.fame.tierName,
          short: p.fame.tierName,
        }),
        points: formatNumber(p.fame.fame),
        imageUrl: p.fame.tierImageUrl,
      }
    : null;
  return {
    name: p.name,
    tag: normalizeTag(p.tag),
    iconUrl: p.iconImageUrl,
    level: formatNumber(p.expLevel),
    prestige: formatNumber(p.totalPrestigeLevel),
    fame,
    victories3vs3: formatNumber(p.victories3vs3),
    victoriesSolo: formatNumber(p.victoriesSolo),
    victoriesDuo: formatNumber(p.victoriesDuo),
    victoriesShowdown: formatNumber(p.victoriesSolo + p.victoriesDuo),
    club: p.club ? { tag: p.club.tag, name: p.club.name, href: routes.club(p.club.tag) } : null,
  };
}

export interface RankedRecordView {
  label: string;
  rank: { name: string; iconUrl: string };
  /** 지금 점수의 숫자 글자뿐("9,250"). 화면은 '엘로' 같은 말을 붙이지 않는다(설계 U5). 744 이상은 랭크 이름 옆, 미만은 첫 작은 줄 맨 앞. */
  elo: string;
  /** 시즌 최고 · 역대 최고(랭크가 있는 것만). 744 미만은 점수를 빼고 랭크 이름만 보인다(결정 기록 `design-mockups/project/docs/DECISIONS.md` 64장). */
  best: { rank: string; elo: string }[];
}

/** 경쟁전 칸: 시즌 · 지금 랭크와 점수 · 최고. 경쟁전 기록이 없거나 지금 랭크가 없으면 null 이고 칸을 두지 않는다(결정 기록 71장). */
export function toRankedRecord(r: PlayerRanked | null): RankedRecordView | null {
  if (!r || r.current.rank === null) return null;
  return {
    // 시즌 번호가 0 으로 오는 계정이 있다: 없는 시즌 '시즌 0' 대신 번호를 뺀다.
    label: r.seasonId > 0 ? `경쟁전 시즌 ${r.seasonId}` : "경쟁전",
    rank: { name: rankedRankLabel(r.current.rank), iconUrl: rankedRankImagePath(r.current.rank) },
    elo: formatNumber(r.current.elo),
    best: [r.highestSeason, r.highestAllTime]
      .filter((x): x is { rank: RankedRank; elo: number } => x.rank !== null)
      .map((x) => ({ rank: rankedRankLabel(x.rank), elo: formatNumber(x.elo) })),
  };
}
