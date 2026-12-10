import type { Messages } from "@/lib/i18n";

export type BattleEventModeResultType = "RESULT" | "RANK";

export interface BattleEventModeResponse {
  id: number;
  name: Messages;
  iconImageUrl: string | null;
  /** 통계 수집 유형. 통계를 모으지 않는 모드는 본래 결과형이어도 null. */
  resultType: BattleEventModeResultType | null;
  /** 모드 색 키(디자인 시스템 `data-mode`). 색을 정하지 않은 모드는 null. */
  colorKey: string | null;
}

export interface BattleEventResponse {
  id: number;
  mode: BattleEventModeResponse | null;
  mapName: Messages;
  /** 게임 API 가 주는 맵 이름. mapName 에 고를 언어가 없을 때 마지막으로 쓴다. */
  brawlStarsMapName: string | null;
  mapImageUrl: string | null;
}

export interface RotationBattleEventResponse {
  event: BattleEventResponse;
  startTime: string;  // OffsetDateTime serialized as ISO 8601
  endTime: string;
}
