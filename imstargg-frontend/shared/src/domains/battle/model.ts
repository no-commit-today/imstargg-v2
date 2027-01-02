import type {
  BattleMode,
  BattlePlayerBrawlerResponse,
  BattlePlayerResponse,
  BattleResponse,
  BattleResultDto,
  BattleType,
} from "@/domains/battle/dto";
import type { BattleEventResponse } from "@/domains/event/dto";
import { displayName } from "@/domains/enums/displayName";
import type { RankedRank } from "@/domains/enums/rankedRank";
import { toBrawler, type Brawler } from "@/domains/brawler/model";
import { toEventModeKey, type EventModeKey } from "@/domains/event/modeKey";
import { pickName } from "@/lib/i18n";

export interface BattlePlayerBrawler {
  brawler: Brawler | null;
  power: number;
  trophies: number | null;
  trophyChange: number | null;
}

/** 전투 수치. 값이 없는 전투에는 묶음이 통째로 없다(0 은 값이다). */
export interface BattlePlayerStats {
  kills: number;
  deaths: number;
  damageDealt: number;
}

export interface BattlePlayer {
  tag: string;
  name: string;
  rankedRank: RankedRank | null;
  brawler: BattlePlayerBrawler;
  stats: BattlePlayerStats | null;
  /** 이 팀원이 밴한 브롤러. */
  bannedBrawler: Brawler | null;
}

export interface BattleEvent {
  id: number;
  /** 게임 모드 번호(모드별 묶음). 모드가 없는 이벤트는 null. */
  modeId: number | null;
  /** 모드 색 키. 색을 정하지 않은 모드 · 모드가 없는 이벤트는 null. */
  modeColorKey: EventModeKey | null;
  modeName: string | null;
  modeIconUrl: string | null;
  mapName: string;
}

/** 전투 결과(응답의 VICTORY · DEFEAT · DRAW 를 소문자로). 프런트의 결과 타입은 이것 하나다. */
export type BattleResult = "victory" | "defeat" | "draw";

const RESULT_BY_DTO: Record<BattleResultDto, BattleResult> = { VICTORY: "victory", DEFEAT: "defeat", DRAW: "draw" };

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
    name: displayName(dto.name, dto.tag),
    rankedRank: dto.rankedRank,
    brawler: toBattlePlayerBrawler(dto.brawler),
    stats: dto.stats ?? null,
    bannedBrawler: dto.bannedBrawler ? toBrawler(dto.bannedBrawler) : null,
  };
}

function toBattleEvent(dto: BattleEventResponse): BattleEvent {
  return {
    id: dto.id,
    modeId: dto.mode ? dto.mode.id : null,
    modeColorKey: dto.mode ? toEventModeKey(dto.mode.colorKey) : null,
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
    result: dto.result === null ? null : (RESULT_BY_DTO[dto.result] ?? null),
    duration: dto.duration,
    starPlayerTag: dto.starPlayerTag,
    rank: dto.rank,
    trophyChange: dto.trophyChange,
    teams: dto.teams.map((team) => team.map(toBattlePlayer)),
    resultType: dto.rank != null ? "RANK" : "RESULT",
  };
}
