import { brawlerRarityKey, type BrawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { Battle, BattlePlayer, BattlePlayerStats, BattleResult } from "@/domains/battle/model";
import { modeLabel } from "@/domains/battle/modeLabels";
import { playerTrophyChange } from "@/domains/battle/summary";
import { teamCountLabel, toPlayerBattle, type BattleTeam, type PlayerBattleResult, type TeamPlayer } from "@/domains/battle/teams";
import { battleTypeLabel } from "@/domains/battle/typeLabels";
import type { EventModeKey } from "@/domains/event/modeKey";
import { rankedRankImagePath, rankedRankLabel } from "@/domains/enums/rankedRank";
import { formatCompactNumber, formatNumber } from "@/lib/format";
import { routes } from "@/lib/routes";

/*
 * 전투 한 줄(보드 PlayerDesktop · PlayerMobile 의 `l-battle`, 디자인 시스템에 없는 조립)의 값.
 * 전투 수치 · 밴의 유무는 묶음의 유무로만 가른다. 숫자의 참 · 거짓이나 전투 유형 · 날짜로 가르지 않는다
 * (설계 `docs/superpowers/specs/2026-12-26-battle-player-stats-design.md` 5절).
 */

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
  result: PlayerBattleResult | null;
  mode: { name: string; key: EventModeKey | null; iconUrl: string | null };
  mapName: string | null;
  /** 트로피전(RANKED) 밖의 전투 유형 표시. */
  typeTag: string | null;
  duration: string | null;
  me: { name: string; rarity: BrawlerRarityKey | null; portraitUrl: string | null; power: string; powerLabel: string; star: boolean } | null;
  /** 내 전투 수치. 값이 없는 전투이거나 내 태그가 팀에 없으면 null. */
  stats: StatsView | null;
  /** 접힌 줄의 팀 칸: 결과형은 팀원 · 상대 핀, 순위형은 '솔로 · 10명' 같은 글자. 팀이 없으면 null. */
  lineup: { type: "versus"; mates: PinView[]; opponents: PinView[] } | { type: "count"; label: string } | null;
  /** 내 트로피 변동. 경쟁전 · 친선처럼 트로피가 걸리지 않은 전투는 null('–'). */
  trophyChange: number | null;
  panel: BattlePanel | null;
}

/** 소요 시간: "2분 31초" · "2분 04초" · "42초". */
export function formatDuration(seconds: number | null): string | null {
  if (seconds === null) return null;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m === 0 ? `${s}초` : `${m}분 ${String(s).padStart(2, "0")}초`;
}

function pin(p: BattlePlayer): PinView {
  return { name: p.brawler.brawler?.name ?? p.name, imageUrl: p.brawler.brawler?.pinImageUrl ?? null };
}

function toStatsView({ kills, deaths, damageDealt }: BattlePlayerStats): StatsView {
  const damage = formatNumber(damageDealt);
  return { kills, deaths, damage, damageCompact: formatCompactNumber(damageDealt), spoken: `처치 ${kills}, 사망 ${deaths}, 피해량 ${damage}` };
}

function panelPlayer({ player: p, me, star, damageRatio }: TeamPlayer, index: number): PanelPlayer {
  const b = p.brawler;
  return {
    key: `${p.tag}-${index}`,
    name: p.name,
    tag: p.tag,
    href: routes.player(p.tag),
    me,
    star,
    brawlerName: b.brawler?.name ?? "",
    pinUrl: b.brawler?.pinImageUrl ?? null,
    power: `P${b.power}`,
    powerLabel: `파워 ${b.power}`,
    trophies: b.trophies === null ? null : formatNumber(b.trophies),
    rank: p.rankedRank ? { name: rankedRankLabel(p.rankedRank), iconUrl: rankedRankImagePath(p.rankedRank) } : null,
    stats: p.stats ? { ...toStatsView(p.stats), damageRatio } : null,
  };
}

function panelTeam(label: PanelTeam["label"], team: BattleTeam): PanelTeam {
  return {
    label,
    result: team.result,
    bans: team.bannedBrawlers.map((b) => ({ name: b.name, imageUrl: b.pinImageUrl })),
    players: team.players.map(panelPlayer),
  };
}

export function toBattleRow(battle: Battle, tag: string): BattleRowView {
  const { result, me, mates, teams } = toPlayerBattle(battle, tag);
  const meBrawler = me?.player.brawler.brawler ?? null;

  let lineup: BattleRowView["lineup"] = null;
  let panel: BattlePanel | null = null;
  if (teams?.type === "rank") {
    lineup = { type: "count", label: teamCountLabel(teams.ranks) };
    panel = {
      type: "rank",
      cards: teams.ranks.map((r) => ({ rank: r.rank, me: r.me, players: r.players.map(panelPlayer) })),
    };
  } else if (teams?.type === "versus") {
    lineup = {
      type: "versus",
      mates: mates.map((m) => pin(m.player)),
      opponents: teams.enemyTeam.players.map((o) => pin(o.player)),
    };
    panel = {
      type: "versus",
      ranked: battle.type === "SOLO_RANKED",
      hasStats: teams.hasStats,
      teams: [panelTeam("우리 팀", teams.myTeam), panelTeam("상대 팀", teams.enemyTeam)],
    };
  }

  return {
    battleTime: battle.battleTime,
    result,
    mode: {
      name: battle.event?.modeName ?? modeLabel(battle.mode),
      key: battle.event?.modeColorKey ?? null,
      iconUrl: battle.event?.modeIconUrl ?? null,
    },
    mapName: battle.event?.mapName ?? null,
    typeTag: battleTypeLabel(battle.type),
    duration: formatDuration(battle.duration),
    me:
      me && meBrawler
        ? {
            name: meBrawler.name,
            rarity: brawlerRarityKey(meBrawler.rarity),
            portraitUrl: meBrawler.portraitImageUrl,
            power: `P${me.player.brawler.power}`,
            powerLabel: `파워 ${me.player.brawler.power}`,
            star: me.star,
          }
        : null,
    stats: me?.player.stats ? toStatsView(me.player.stats) : null,
    lineup,
    trophyChange: playerTrophyChange(battle, tag),
    panel,
  };
}
