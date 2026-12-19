import { summarizeBattles, SUMMARY_BATTLE_LIMIT } from "@/domains/battle/summary";
import type { Battle } from "@/domains/battle/model";
import { rankedRankImagePath, rankedRankLabel, type RankedRank } from "@/domains/enums/rankedRank";
import { fameTierLabel } from "@/domains/player/fameTierLabels";
import type { Player, PlayerRanked } from "@/domains/player/model";
import { formatNumber } from "@/lib/format";
import { routes } from "@/lib/routes";
import { normalizeTag } from "@/lib/tag";
import { percentText } from "./labels";

/** 프로필 줄(보드 PlayerDesktop 프로필 카드 · PlayerMobile 이름 칸과 명성 두 줄)의 글자 · 주소 · 그림. */
export interface ProfileView {
  name: string;
  tag: string;
  iconUrl: string | null;
  level: string;
  prestige: string;
  fame: { label: string; points: string; imageUrl: string | null } | null;
  /** 3v3 · 솔로 · 듀오 승리, 쇼다운 = 솔로 + 듀오(1024 미만 줄, 데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 2절). */
  victories3vs3: string;
  victoriesSolo: string;
  victoriesDuo: string;
  victoriesShowdown: string;
  /** 클럽 배지는 응답에 없어 화면이 고정 그림을 쓴다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절). */
  club: { name: string; href: string } | null;
}

export function toProfileView(p: Player): ProfileView {
  const fame = p.fame
    ? {
        label: (p.fame.tier && p.fame.tierLevel !== null ? fameTierLabel(p.fame.tier, p.fame.tierLevel) : null) ?? p.fame.tierName,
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
    club: p.club ? { name: p.club.name, href: routes.club(p.club.tag) } : null,
  };
}

export interface RankedKpi {
  label: string;
  rank: { name: string; iconUrl: string } | null;
  /** 지금 점수의 숫자 글자뿐("9,250"). 화면은 '엘로' 같은 말을 붙이지 않는다(설계 U5). 1024 이상은 랭크 이름 옆, 미만은 첫 작은 줄 맨 앞. */
  elo: string;
  /** 시즌 최고 · 역대 최고(랭크가 있는 것만). 1024 미만은 엘로를 빼고 랭크 이름만 보인다(결정 기록 `design-mockups/project/docs/DECISIONS.md` 64장). */
  best: { rank: string; elo: string }[];
}

function rankOf(rank: RankedRank | null) {
  return rank ? { name: rankedRankLabel(rank), iconUrl: rankedRankImagePath(rank) } : null;
}

/** 경쟁전 칸: 시즌 · 지금 랭크와 점수 · 최고. 경쟁전 기록이 없으면 null. */
export function toRankedKpi(r: PlayerRanked | null): RankedKpi | null {
  if (!r) return null;
  return {
    // 시즌 번호가 0 으로 오는 계정이 있다: 없는 시즌 '시즌 0' 대신 번호를 뺀다.
    label: r.seasonId > 0 ? `경쟁전 시즌 ${r.seasonId}` : "경쟁전",
    rank: rankOf(r.current.rank),
    elo: formatNumber(r.current.elo),
    best: [r.highestSeason, r.highestAllTime]
      .filter((x): x is { rank: RankedRank; elo: number } => x.rank !== null)
      .map((x) => ({ rank: rankedRankLabel(x.rank), elo: formatNumber(x.elo) })),
  };
}

export interface RecentKpis {
  /** 승 ÷ (승 + 패), 정수 %. 승 + 패가 0 이면 null('–'). */
  winRate: string | null;
  record: string | null;
  /** 최근 25전투 트로피 변동 합("+84" · "−12" · "0"). 전투가 없으면 null. */
  trophyChange: string | null;
}

const MINUS = "−";

function signed(n: number): string {
  if (n > 0) return `+${formatNumber(n)}`;
  if (n < 0) return `${MINUS}${formatNumber(-n)}`;
  return "0";
}

/**
 * 머리 지표 둘(최근 25전투 승률 · 트로피 변동). 요약 카드와 같은 `summarizeBattles` 를 쓴다(설계 5절).
 * 전투 첫 쪽을 받지 못했으면(null) 둘 다 null('–')이다.
 */
export function toRecentKpis(battles: readonly Battle[] | null): RecentKpis {
  if (battles === null) return { winRate: null, record: null, trophyChange: null };
  const recent = battles.slice(0, SUMMARY_BATTLE_LIMIT);
  const summary = summarizeBattles(recent);
  const decided = summary.victories + summary.defeats > 0;
  return {
    winRate: decided ? percentText(summary.winRate) : null,
    record: decided ? `${summary.victories}승 ${summary.defeats}패` : null,
    trophyChange: recent.length === 0 ? null : signed(recent.reduce((sum, b) => sum + (b.trophyChange ?? 0), 0)),
  };
}
