import type {
  BattleEventModeResponse,
  BattleEventModeResultType,
  BattleEventResponse,
  RotationBattleEventResponse,
} from "@/domains/event/dto";
import { toEventModeKey, type EventModeKey } from "@/domains/event/modeKey";
import { pickName } from "@/lib/i18n";

export interface BattleEventMode {
  id: number;
  name: string;
  iconImageUrl: string | null;
  /** 통계 수집 유형. 통계를 모으지 않는 모드는 본래 결과형이어도 null. */
  resultType: BattleEventModeResultType | null;
  /** 모드 색 키. 색을 정하지 않은 모드는 null(회색 띠). */
  colorKey: EventModeKey | null;
}

export interface BattleEvent {
  id: number;
  mode: BattleEventMode | null;
  mapName: string;
  mapImageUrl: string | null;
}

export interface RotationEvent {
  event: BattleEvent;
  startTime: string;
  endTime: string;
}

export function toBattleEventMode(dto: BattleEventModeResponse): BattleEventMode {
  return {
    id: dto.id,
    name: pickName(dto.name),
    iconImageUrl: dto.iconImageUrl,
    resultType: dto.resultType ?? null,
    colorKey: toEventModeKey(dto.colorKey),
  };
}

export function toBattleEvent(dto: BattleEventResponse): BattleEvent {
  return {
    id: dto.id,
    mode: dto.mode ? toBattleEventMode(dto.mode) : null,
    mapName: pickName(dto.mapName, dto.brawlStarsMapName),
    mapImageUrl: dto.mapImageUrl ?? null,
  };
}

export function toRotationEvent(dto: RotationBattleEventResponse): RotationEvent {
  return {
    event: toBattleEvent(dto.event),
    startTime: dto.startTime,
    endTime: dto.endTime,
  };
}
