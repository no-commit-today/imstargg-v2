import type { BrawlPassSeasonResponse, RankedSeasonResponse } from "@/domains/season/dto";

export interface BrawlPassSeason {
  number: number;
  startAt: string;
  endAt: string;
}

export interface RankedSeason {
  id: number;
  startAt: string;
  endAt: string;
}

export function toBrawlPassSeason(dto: BrawlPassSeasonResponse): BrawlPassSeason {
  return { number: dto.number, startAt: dto.startAt, endAt: dto.endAt };
}

export function toRankedSeason(dto: RankedSeasonResponse): RankedSeason {
  return { id: dto.id, startAt: dto.startAt, endAt: dto.endAt };
}
