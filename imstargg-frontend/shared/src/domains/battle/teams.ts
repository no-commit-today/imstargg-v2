import type { Battle, BattlePlayer, BattleResult } from "@/domains/battle/model";
import type { Brawler } from "@/domains/brawler/model";
import { isSameTag } from "@/lib/tag";

/*
 * 한 전투를 내(그 태그의 플레이어) 쪽에서 본다.
 * 전투 수치 · 밴의 유무는 묶음의 유무로만 가른다. 숫자의 참 · 거짓이나 전투 유형 · 날짜로 가르지 않는다
 * (설계 `docs/superpowers/specs/2026-12-26-battle-player-stats-design.md` 5절).
 */

export interface TeamPlayer {
  player: BattlePlayer;
  /** 태그가 같으면 참이다. 듀얼은 한 사람이 같은 태그로 셋이라 세 줄이 모두 참이다. */
  me: boolean;
  star: boolean;
  /** 그 전투의 모든 팀에서 가장 큰 피해량에 견준 비율(0~1). 전투 수치가 없거나 모두 0 이면 null. */
  damageRatio: number | null;
}

export interface BattleTeam {
  result: BattleResult | null;
  players: TeamPlayer[];
  /** 이 팀이 밴한 브롤러(팀원 차례). 겹쳐도 묶지 않는다. */
  bannedBrawlers: Brawler[];
}

export type BattleTeams =
  /** 결과형: 내 팀 · 상대 팀. hasStats 는 한 명이라도 전투 수치가 있는가다. */
  | { type: "versus"; hasStats: boolean; myTeam: BattleTeam; enemyTeam: BattleTeam }
  /** 순위형(쇼다운): 팀 차례가 순위다. */
  | { type: "rank"; ranks: { rank: number; me: boolean; players: TeamPlayer[] }[] };

export type PlayerBattleResult = { type: BattleResult } | { type: "rank"; rank: number };

export interface PlayerBattle {
  /** 순위가 있으면 순위, 없으면 승패. 결과도 순위도 없는 전투(알 수 없는 모드 등)는 null. */
  result: PlayerBattleResult | null;
  /** 태그가 같은 첫 줄(듀얼은 첫 브롤러). 내 태그가 팀에 없으면 null. */
  me: TeamPlayer | null;
  /** 내 팀에서 `me` 한 줄만 뺀 나머지. */
  mates: TeamPlayer[];
  /** 팀이 없는 전투는 null. */
  teams: BattleTeams | null;
}

const OPPOSITE: Record<BattleResult, BattleResult> = { victory: "defeat", defeat: "victory", draw: "draw" };

function toTeamPlayers(battle: Battle, tag: string): TeamPlayer[][] {
  const teams = battle.teams.filter((team) => team.length > 0);
  const maxDamage = Math.max(0, ...teams.flat().map((p) => p.stats?.damageDealt ?? 0));
  return teams.map((team) =>
    team.map((player) => ({
      player,
      me: isSameTag(player.tag, tag),
      star: battle.starPlayerTag !== null && isSameTag(player.tag, battle.starPlayerTag),
      damageRatio: player.stats && maxDamage > 0 ? player.stats.damageDealt / maxDamage : null,
    })),
  );
}

function toBattleTeam(players: TeamPlayer[], result: BattleResult | null): BattleTeam {
  return { result, players, bannedBrawlers: players.flatMap(({ player }) => (player.bannedBrawler ? [player.bannedBrawler] : [])) };
}

/** 전투를 그 태그의 플레이어 쪽에서 본다. 내 태그가 팀에 없으면 결과형은 첫 팀을 내 팀으로 본다. */
export function toPlayerBattle(battle: Battle, tag: string): PlayerBattle {
  const teams = toTeamPlayers(battle, tag);
  const me = teams.flat().find((p) => p.me) ?? null;
  const teamWithMe = teams.find((team) => team.some((p) => p.me));
  // 태그로 거르지 않는다: 듀얼은 한 사람이 같은 태그로 브롤러 셋을 내, 나로 고르지 않은 둘까지 빠진다.
  const matesIn = (team: TeamPlayer[] = []) => team.filter((p) => p !== me);

  if (battle.rank !== null) {
    const ranks = teams.map((players, i) => ({ rank: i + 1, me: players.some((p) => p.me), players }));
    return {
      result: { type: "rank", rank: battle.rank },
      me,
      mates: matesIn(teamWithMe),
      teams: teams.length === 0 ? null : { type: "rank", ranks },
    };
  }

  const myResult = battle.result;
  const result: PlayerBattleResult | null = myResult ? { type: myResult } : null;
  if (teams.length === 0) return { result, me, mates: [], teams: null };
  const myTeam = teamWithMe ?? teams[0];
  const enemies = teams.filter((team) => team !== myTeam).flat();
  return {
    result,
    me,
    mates: matesIn(myTeam),
    teams: {
      type: "versus",
      hasStats: teams.flat().some(({ player }) => player.stats !== null),
      myTeam: toBattleTeam(myTeam, myResult),
      enemyTeam: toBattleTeam(enemies, myResult ? OPPOSITE[myResult] : null),
    },
  };
}

/** 순위형 전투의 인원 글자: '솔로 · 10명' · '트리오 · 4팀'. 팀 크기는 사람이 가장 많은 팀으로 센다. */
export function teamCountLabel(teams: readonly { players: readonly unknown[] }[]): string {
  const size = Math.max(...teams.map((t) => t.players.length));
  if (size <= 1) return `솔로 · ${teams.length}명`;
  return `${size === 2 ? "듀오" : size === 3 ? "트리오" : `${size}인`} · ${teams.length}팀`;
}
