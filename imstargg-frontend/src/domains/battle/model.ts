import type {
  BattleMode,
  BattlePlayerBrawlerResponse,
  BattlePlayerResponse,
  BattleResponse,
  BattleResult,
  BattleType,
} from "@/domains/battle/dto";
import type { BattleEventResponse } from "@/domains/event/dto";
import type { RankedRank } from "@/domains/enums/rankedRank";
import { toBrawler, type Brawler } from "@/domains/brawler/model";
import { pickName } from "@/lib/i18n";

export interface BattlePlayerBrawler {
  brawler: Brawler | null;
  power: number;
  trophies: number | null;
  trophyChange: number | null;
}

export interface BattlePlayer {
  tag: string;
  name: string;
  rankedRank: RankedRank | null;
  brawler: BattlePlayerBrawler;
}

export interface BattleEvent {
  id: number;
  /** 게임 모드 번호(모드 색 키 `eventModeKey` · 모드별 묶음). 모드가 없는 이벤트는 null. */
  modeId: number | null;
  modeName: string | null;
  modeIconUrl: string | null;
  mapName: string;
}

export type BattleResultType = "RESULT" | "RANK";

export interface Battle {
  battleTime: string;
  event: BattleEvent | null;
  mode: BattleMode;
  type: BattleType | null;
  result: BattleResult | null;
  duration: number | null;
  starPlayerTag: string | null;
  rank: number | null;
  trophyChange: number | null;
  teams: BattlePlayer[][];
  /** 화면 분기용 파생값. rank != null 이면 RANK, 아니면 RESULT */
  resultType: BattleResultType;
}

function toBattlePlayerBrawler(dto: BattlePlayerBrawlerResponse): BattlePlayerBrawler {
  return {
    brawler: dto.brawler ? toBrawler(dto.brawler) : null,
    power: dto.power,
    trophies: dto.trophies,
    trophyChange: dto.trophyChange,
  };
}

function toBattlePlayer(dto: BattlePlayerResponse): BattlePlayer {
  return {
    tag: dto.tag,
    name: dto.name,
    rankedRank: dto.rankedRank,
    brawler: toBattlePlayerBrawler(dto.brawler),
  };
}

function toBattleEvent(dto: BattleEventResponse): BattleEvent {
  return {
    id: dto.id,
    modeId: dto.mode ? dto.mode.id : null,
    modeName: dto.mode ? pickName(dto.mode.name) : null,
    modeIconUrl: dto.mode ? dto.mode.iconImageUrl : null,
    mapName: pickName(dto.mapName, dto.brawlStarsMapName),
  };
}

export function toBattle(dto: BattleResponse): Battle {
  return {
    battleTime: dto.battleTime,
    event: dto.event ? toBattleEvent(dto.event) : null,
    mode: dto.mode,
    type: dto.type,
    result: dto.result,
    duration: dto.duration,
    starPlayerTag: dto.starPlayerTag,
    rank: dto.rank,
    trophyChange: dto.trophyChange,
    teams: dto.teams.map((team) => team.map(toBattlePlayer)),
    resultType: dto.rank != null ? "RANK" : "RESULT",
  };
}
