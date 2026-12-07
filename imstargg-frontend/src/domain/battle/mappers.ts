import type { BattleResponse, BattlePlayerResponse, BattlePlayerBrawlerResponse } from "@/api/types";
import type { BattleEventResponse } from "@/domains/event/dto";
import { pickName } from "@/lib/i18n";
import { toBrawler } from "@/domains/brawler/model";
import type {
  Battle,
  BattlePlayer,
  BattlePlayerBrawler,
  BattleEvent,
} from "@/domain/battle/types";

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
