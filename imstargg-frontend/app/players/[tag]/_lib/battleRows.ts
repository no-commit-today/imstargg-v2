import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { BattleType } from "@/domains/battle/dto";
import type { Battle, BattlePlayer, BattleResult } from "@/domains/battle/model";
import { modeLabel } from "@/domains/battle/modeLabels";
import type { EventModeKey } from "@/domains/event/modeKey";
import { rankedRankImagePath, rankedRankLabel } from "@/domains/enums/rankedRank";
import type { Rarity } from "@/ds/components";
import { formatNumber } from "@/lib/format";
import { routes } from "@/lib/routes";
import { isSameTag } from "@/lib/tag";

/*
 * 전투 한 줄(보드 PlayerDesktop · PlayerMobile 의 `l-battle`, 디자인 시스템에 없는 조립)의 값.
 * 처치 · 사망 · 피해량과 밴은 응답에 없어 두지 않는다(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 1절).
 */

export type BattleResultView = { type: BattleResult } | { type: "rank"; rank: number };

export interface PinView {
  name: string;
  imageUrl: string | null;
}

export interface PanelPlayer {
  key: string;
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
}

export interface PanelTeam {
  label: "우리 팀" | "상대 팀";
  result: BattleResult | null;
  players: PanelPlayer[];
}

export type BattlePanel =
  /** 결과형: 우리 팀 · 상대 팀 카드. 경쟁전이면 트로피 열 대신 랭크 열. */
  | { type: "versus"; ranked: boolean; teams: PanelTeam[] }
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

function panelPlayer(p: BattlePlayer, battle: Battle, tag: string, index: number): PanelPlayer {
  const b = p.brawler;
  return {
    key: `${p.tag}-${index}`,
    name: p.name,
    href: routes.player(p.tag),
    me: isSameTag(p.tag, tag),
    star: battle.starPlayerTag !== null && isSameTag(p.tag, battle.starPlayerTag),
    brawlerName: b.brawler?.name ?? "",
    pinUrl: b.brawler?.pinImageUrl ?? null,
    power: `P${b.power}`,
    powerLabel: `파워 ${b.power}`,
    trophies: b.trophies === null ? null : formatNumber(b.trophies),
    rank: p.rankedRank ? { name: rankedRankLabel(p.rankedRank), iconUrl: rankedRankImagePath(p.rankedRank) } : null,
  };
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
          players: team.map((p, j) => panelPlayer(p, battle, tag, j)),
        })),
      };
    } else {
      const mine = teams[myTeamIndex];
      const others = teams.filter((_, i) => i !== myTeamIndex).flat();
      lineup = {
        type: "versus",
        mates: mine.filter((p) => !isSameTag(p.tag, tag)).map(pin),
        opponents: others.map(pin),
      };
      panel = {
        type: "versus",
        ranked: battle.type === "SOLO_RANKED",
        teams: [
          { label: "우리 팀", result, players: mine.map((p, j) => panelPlayer(p, battle, tag, j)) },
          { label: "상대 팀", result: result ? OPPOSITE[result] : null, players: others.map((p, j) => panelPlayer(p, battle, tag, j)) },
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
    lineup,
    trophyChange: battle.trophyChange,
    panel,
  };
}
