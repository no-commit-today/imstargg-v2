import type { Battle, BattlePlayer } from "@/domains/battle/model";
import { modeLabel } from "@/domains/battle/modeLabels";
import { playerTrophyChange } from "@/domains/battle/summary";
import { teamCountLabel, toPlayerBattle, type PlayerBattle, type PlayerBattleResult, type TeamPlayer } from "@/domains/battle/teams";
import { battleTypeLabel } from "@/domains/battle/typeLabels";
import { rankedRankLabel } from "@/domains/enums/rankedRank";
import { formatNumber } from "@/lib/format";
import type { SliceResponse } from "@/lib/http/types";

/** 전투 한 줄이 쓰는 값. */
export interface BattleRowItem {
  /** 전투 시각. 같은 시각의 전투가 또 있으면 뒤에 #1, #2 를 붙인다. */
  key: string;
  battle: Battle;
  mine: PlayerBattle;
  /** 이벤트의 모드 이름. 없으면 전투 모드의 이름이다. */
  mode: string;
  /** 트로피전 밖의 전투 유형. */
  type: string | null;
  /** 트로피가 걸리지 않은 전투는 null. */
  trophyChange: number | null;
  /** 순위형 전투의 인원('솔로 · 10명'). */
  teamCount: string | null;
}

/** 서버가 전투를 가르는 값. 같은 시각의 다른 전투는 사람이 다르다. */
const battleId = ({ battleTime, teams }: Battle) => [battleTime, ...teams.flat().map(({ tag }) => tag)].join();

/** 보는 사이 새 전투가 붙으면 다음 쪽이 그만큼 앞에서 시작한다. 앞 쪽에 있던 것은 뺀다. */
function joinPages(pages: readonly SliceResponse<Battle>[]): Battle[] {
  const seen = new Set<string>();
  return pages.flatMap(({ content }) => {
    const added = content.filter((battle) => !seen.has(battleId(battle)));
    for (const battle of added) seen.add(battleId(battle));
    return added;
  });
}

export function toBattleRows(pages: readonly SliceResponse<Battle>[], tag: string): BattleRowItem[] {
  const counts = new Map<string, number>();
  return joinPages(pages).map((battle) => {
    const before = counts.get(battle.battleTime) ?? 0;
    counts.set(battle.battleTime, before + 1);
    const mine = toPlayerBattle(battle, tag);
    return {
      key: before ? `${battle.battleTime}#${before}` : battle.battleTime,
      battle,
      mine,
      mode: battle.event?.modeName ?? modeLabel(battle.mode),
      type: battleTypeLabel(battle.type),
      trophyChange: playerTrophyChange(battle, tag),
      teamCount: mine.teams?.type === "rank" ? teamCountLabel(mine.teams.ranks) : null,
    };
  });
}

export const RESULT_NAMES = { victory: "승리", defeat: "패배", draw: "무승부" } as const;

/** 화면에 보이는 결과('승리' · '#2'). */
export const resultText = (result: PlayerBattleResult): string => (result.type === "rank" ? `#${result.rank}` : RESULT_NAMES[result.type]);

const spokenResult = (result: PlayerBattleResult) => (result.type === "rank" ? `${result.rank}위` : RESULT_NAMES[result.type]);

/** 부호는 읽기 도구마다 다르게 읽어 말로 바꾼다. */
function spokenChange(value: number | null) {
  if (value === null) return "트로피 기록 없음";
  if (value === 0) return "트로피 그대로";
  return `트로피 ${formatNumber(Math.abs(value))} ${value > 0 ? "오름" : "내림"}`;
}

const spokenBrawler = ({ brawler: { brawler, power } }: BattlePlayer) => (brawler ? `${brawler.name} 파워 ${power}` : `파워 ${power}`);

const spokenStats = ({ stats }: BattlePlayer) => stats && `처치 ${stats.kills}, 사망 ${stats.deaths}, 피해량 ${formatNumber(stats.damageDealt)}`;

export const spokenTrophies = ({ brawler: { trophies } }: BattlePlayer): string => (trophies === null ? "트로피 기록 없음" : `트로피 ${formatNumber(trophies)}`);

export const spokenRank = ({ rankedRank }: BattlePlayer): string => (rankedRank ? `랭크 ${rankedRankLabel(rankedRank)}` : "랭크 기록 없음");

const STAR_PLAYER = "스타플레이어";

/** 있는 것만 쉼표로 잇는다. */
const sentence = (parts: readonly (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ");

/** 접힌 줄을 읽는 한 문장. 모르는 브롤러는 화면에 없으므로 별과 함께 뺀다. */
export function battleLabel({ battle, mine: { result, me }, mode, type, trophyChange, teamCount }: BattleRowItem, timeAgo: string): string {
  const known = me?.player.brawler.brawler ? me : null;
  return sentence([
    result && spokenResult(result),
    mode,
    battle.event?.mapName,
    type,
    timeAgo,
    known && spokenBrawler(known.player),
    known?.star && STAR_PLAYER,
    spokenChange(trophyChange),
    me && spokenStats(me.player),
    // 가운뎃점은 읽지 않는다
    teamCount?.replace(" · ", ", "),
  ]);
}

/** 펼친 전투의 플레이어를 읽는 한 문장. `last` 는 끝 열의 값(트로피나 랭크)이다. */
export function playerLabel({ player, star }: TeamPlayer, { rank, statsShown, last }: { rank?: number; statsShown?: boolean; last: string | null }): string {
  return sentence([
    rank !== undefined && `${rank}위`,
    player.name,
    spokenBrawler(player),
    star && STAR_PLAYER,
    statsShown && (spokenStats(player) ?? "처치 · 사망 · 피해량 기록 없음"),
    last,
  ]);
}
