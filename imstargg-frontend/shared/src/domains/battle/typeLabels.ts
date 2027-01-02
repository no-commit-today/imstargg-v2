import type { BattleType } from "@/domains/battle/dto";

const LABELS: Partial<Record<BattleType, string>> = {
  SOLO_RANKED: "경쟁전",
  FRIENDLY: "친선",
  CHALLENGE: "챌린지",
  TOURNAMENT: "토너먼트",
  CHAMPIONSHIP_CHALLENGE: "챔피언십",
};

/** 트로피전(RANKED) 밖의 전투 유형 글자. RANKED 와 모르는 값은 null. */
export function battleTypeLabel(type: BattleType | null): string | null {
  return type ? (LABELS[type] ?? null) : null;
}
