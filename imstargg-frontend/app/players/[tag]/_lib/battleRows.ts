import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { BattleType } from "@/domains/battle/dto";
import type { Battle, BattlePlayer, BattlePlayerStats, BattleResult } from "@/domains/battle/model";
import { modeLabel } from "@/domains/battle/modeLabels";
import { playerTrophyChange } from "@/domains/battle/summary";
import type { EventModeKey } from "@/domains/event/modeKey";
import { rankedRankImagePath, rankedRankLabel } from "@/domains/enums/rankedRank";
import type { Rarity } from "@/ds/components";
import { formatCompactNumber, formatNumber } from "@/lib/format";
import { routes } from "@/lib/routes";
import { isSameTag } from "@/lib/tag";

/*
 * 전투 한 줄(보드 PlayerDesktop · PlayerMobile 의 `l-battle`, 디자인 시스템에 없는 조립)의 값.
 * 전투 수치 · 밴의 유무는 묶음의 유무로만 가른다. 숫자의 참 · 거짓이나 전투 유형 · 날짜로 가르지 않는다
 * (설계 `docs/superpowers/specs/2026-12-26-battle-player-stats-design.md` 5절).
 */

export type BattleResultView = { type: BattleResult } | { type: "rank"; rank: number };

export interface PinView {
  name: string;
  imageUrl: string | null;
}

export interface StatsView {
  kills: number;
  deaths: number;
  /** 원래 값("58,340"). */
  damage: string;
  /** 744 미만의 줄인 값("58.3K"). */
  damageCompact: string;
  /** 화면 낭독기가 읽는 글. 줄이지 않은 값이다. */
  spoken: string;
}

export interface PanelPlayer {
  key: string;
  tag: string;
  name: string;
  href: string;
  me: boolean;
  star: boolean;
  brawlerName: string;
  pinUrl: string | null;
  power: string;
  powerLabel: string;
  /** 그 브롤러 트로피. 없으면 null('–'). */
  trophies: string | null;
  /** 경쟁전 랭크(경쟁전 전투의 랭크 열). 없으면 null. */
  rank: { name: string; iconUrl: string } | null;
  /** damageRatio: 그 전투의 두 팀에서 가장 큰 피해량에 견준 비율(0~1). 모두 0 이면 null. */
  stats: (StatsView & { damageRatio: number | null }) | null;
}

export interface PanelTeam {
  label: "우리 팀" | "상대 팀";
  result: BattleResult | null;
  /** 이 팀이 밴한 브롤러(팀원 차례). 겹쳐도 묶지 않는다. */
  bans: PinView[];
  players: PanelPlayer[];
}

export type BattlePanel =
  /** 결과형: 우리 팀 · 상대 팀 카드. 경쟁전이면 트로피 열 대신 랭크 열. 전투 수치 열은 한 명이라도 값이 있을 때(hasStats)만 둔다. */
  | { type: "versus"; ranked: boolean; hasStats: boolean; teams: PanelTeam[] }
  /** 순위형(쇼다운): 순위 카드(팀 차례가 순위다). */
  | { type: "rank"; cards: { rank: number; me: boolean; players: PanelPlayer[] }[] };

export interface BattleRowView {
  battleTime: string;
  /** 결과도 순위도 없는 전투(알 수 없는 모드 등)는 null: 결과 글자 없이 행 면만(fill). */
  result: BattleResultView | null;
  mode: { name: string; key: EventModeKey | null; iconUrl: string | null };
  mapName: string | null;
  /** 트로피전(RANKED) 밖의 전투 유형 표시. */
  typeTag: string | null;
  duration: string | null;
  me: { name: string; rarity: Rarity | null; portraitUrl: string | null; power: string; powerLabel: string; star: boolean } | null;
  /** 내 전투 수치. 값이 없는 전투이거나 내 태그가 팀에 없으면 null. */
  stats: StatsView | null;
  /** 접힌 줄의 팀 칸: 결과형은 팀원 · 상대 핀, 순위형은 '솔로 · 10명' 같은 글자. 팀이 없으면 null. */
  lineup: { type: "versus"; mates: PinView[]; opponents: PinView[] } | { type: "count"; label: string } | null;
  /** 내 트로피 변동. 경쟁전 · 친선처럼 트로피가 걸리지 않은 전투는 null('–'). */
  trophyChange: number | null;
  panel: BattlePanel | null;
}

const TYPE_TAG: Partial<Record<BattleType, string>> = {
  SOLO_RANKED: "경쟁전",
  FRIENDLY: "친선",
  CHALLENGE: "챌린지",
  TOURNAMENT: "토너먼트",
  CHAMPIONSHIP_CHALLENGE: "챔피언십",
};

const OPPOSITE: Record<BattleResult, BattleResult> = { victory: "defeat", defeat: "victory", draw: "draw" };

/** 소요 시간: "2분 31초" · "2분 04초" · "42초". */
export function formatDuration(seconds: number | null): string | null {
  if (seconds === null) return null;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m === 0 ? `${s}초` : `${m}분 ${String(s).padStart(2, "0")}초`;
}

function teamResult(battle: Battle): BattleResult | null {
  return battle.rank === null ? battle.result : null;
}

function pin(p: BattlePlayer): PinView {
  return { name: p.brawler.brawler?.name ?? p.name, imageUrl: p.brawler.brawler?.pinImageUrl ?? null };
}

function toStatsView({ kills, deaths, damageDealt }: BattlePlayerStats): StatsView {
  const damage = formatNumber(damageDealt);
  return { kills, deaths, damage, damageCompact: formatCompactNumber(damageDealt), spoken: `처치 ${kills}, 사망 ${deaths}, 피해량 ${damage}` };
}

function panelPlayer(p: BattlePlayer, battle: Battle, tag: string, index: number, maxDamage: number): PanelPlayer {
  const b = p.brawler;
  return {
    key: `${p.tag}-${index}`,
    name: p.name,
    tag: p.tag,
    href: routes.player(p.tag),
    me: isSameTag(p.tag, tag),
    star: battle.starPlayerTag !== null && isSameTag(p.tag, battle.starPlayerTag),
    brawlerName: b.brawler?.name ?? "",
    pinUrl: b.brawler?.pinImageUrl ?? null,
    power: `P${b.power}`,
    powerLabel: `파워 ${b.power}`,
    trophies: b.trophies === null ? null : formatNumber(b.trophies),
    rank: p.rankedRank ? { name: rankedRankLabel(p.rankedRank), iconUrl: rankedRankImagePath(p.rankedRank) } : null,
    stats: p.stats ? { ...toStatsView(p.stats), damageRatio: maxDamage > 0 ? p.stats.damageDealt / maxDamage : null } : null,
  };
}

function teamBans(team: BattlePlayer[]): PinView[] {
  return team.flatMap((p) => (p.bannedBrawler ? [{ name: p.bannedBrawler.name, imageUrl: p.bannedBrawler.pinImageUrl }] : []));
}

function countLabel(teams: BattlePlayer[][]): string {
  const size = Math.max(...teams.map((t) => t.length));
  if (size <= 1) return `솔로 · ${teams.length}명`;
  return `${size === 2 ? "듀오" : size === 3 ? "트리오" : `${size}인`} · ${teams.length}팀`;
}

export function toBattleRow(battle: Battle, tag: string): BattleRowView {
  const teams = battle.teams.filter((t) => t.length > 0);
  const myTeamIndex = Math.max(
    0,
    teams.findIndex((t) => t.some((p) => isSameTag(p.tag, tag))),
  );
  const mePlayer = teams.flat().find((p) => isSameTag(p.tag, tag)) ?? null;
  const meBrawler = mePlayer?.brawler.brawler ?? null;
  const ranked = battle.rank !== null;
  const result = teamResult(battle);
  const maxDamage = Math.max(0, ...teams.flat().map((p) => p.stats?.damageDealt ?? 0));
  const toPanelPlayer = (p: BattlePlayer, index: number) => panelPlayer(p, battle, tag, index, maxDamage);

  let lineup: BattleRowView["lineup"] = null;
  let panel: BattlePanel | null = null;
  if (teams.length > 0) {
    if (ranked) {
      lineup = { type: "count", label: countLabel(teams) };
      panel = {
        type: "rank",
        cards: teams.map((team, i) => ({
          rank: i + 1,
          me: team.some((p) => isSameTag(p.tag, tag)),
          players: team.map(toPanelPlayer),
        })),
      };
    } else {
      const mine = teams[myTeamIndex];
      const others = teams.filter((_, i) => i !== myTeamIndex).flat();
      lineup = {
        type: "versus",
        // 태그로 거르지 않는다: 듀얼은 한 사람이 같은 태그로 브롤러 셋을 내, 내 브롤러 칸에 없는 둘까지 빠진다.
        mates: mine.filter((p) => p !== mePlayer).map(pin),
        opponents: others.map(pin),
      };
      panel = {
        type: "versus",
        ranked: battle.type === "SOLO_RANKED",
        hasStats: teams.flat().some((p) => p.stats !== null),
        teams: [
          { label: "우리 팀", result, bans: teamBans(mine), players: mine.map(toPanelPlayer) },
          { label: "상대 팀", result: result ? OPPOSITE[result] : null, bans: teamBans(others), players: others.map(toPanelPlayer) },
        ],
      };
    }
  }

  return {
    battleTime: battle.battleTime,
    result: ranked ? { type: "rank", rank: battle.rank! } : result ? { type: result } : null,
    mode: {
      name: battle.event?.modeName ?? modeLabel(battle.mode),
      key: battle.event?.modeColorKey ?? null,
      iconUrl: battle.event?.modeIconUrl ?? null,
    },
    mapName: battle.event?.mapName ?? null,
    typeTag: battle.type ? (TYPE_TAG[battle.type] ?? null) : null,
    duration: formatDuration(battle.duration),
    me:
      mePlayer && meBrawler
        ? {
            name: meBrawler.name,
            rarity: brawlerRarityKey(meBrawler.rarity),
            portraitUrl: meBrawler.portraitImageUrl,
            power: `P${mePlayer.brawler.power}`,
            powerLabel: `파워 ${mePlayer.brawler.power}`,
            star: battle.starPlayerTag !== null && isSameTag(battle.starPlayerTag, tag),
          }
        : null,
    stats: mePlayer?.stats ? toStatsView(mePlayer.stats) : null,
    lineup,
    trophyChange: playerTrophyChange(battle, tag),
    panel,
  };
}
