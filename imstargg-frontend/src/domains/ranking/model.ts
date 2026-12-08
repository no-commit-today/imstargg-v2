import type {
  BrawlerRankingResponse,
  ClubRankingResponse,
  PlayerRankingResponse,
  RankingPlayerResponse,
} from "@/domains/ranking/dto";
import { parseCountry, type Country } from "@/domains/ranking/country";

export interface RankingPlayer {
  tag: string;
  name: string;
  nameColor: string | null;
  iconId: number;
  iconImageUrl: string | null;
  clubName: string;
}

export interface PlayerRanking {
  country: Country;
  rank: number;
  player: RankingPlayer;
  trophies: number;
  rankChange: number | null;
}

export interface BrawlerRanking {
  country: Country;
  brawlerId: number;
  rank: number;
  player: RankingPlayer;
  trophies: number;
  rankChange: number | null;
}

export interface ClubRanking {
  country: Country;
  tag: string;
  name: string;
  badgeId: number;
  badgeImageUrl: string | null;
  trophies: number;
  rank: number;
  memberCount: number;
  rankChange: number | null;
}

export function toRankingPlayer(dto: RankingPlayerResponse): RankingPlayer {
  return {
    tag: dto.tag,
    name: dto.name,
    nameColor: dto.nameColor,
    iconId: dto.iconId,
    iconImageUrl: dto.iconImageUrl ?? null,
    clubName: dto.clubName,
  };
}

export function toPlayerRanking(dto: PlayerRankingResponse): PlayerRanking {
  return {
    country: parseCountry(dto.country),
    rank: dto.rank,
    player: toRankingPlayer(dto.player),
    trophies: dto.trophies,
    rankChange: dto.rankChange,
  };
}

export function toBrawlerRanking(dto: BrawlerRankingResponse): BrawlerRanking {
  return {
    country: parseCountry(dto.country),
    brawlerId: dto.brawlerId,
    rank: dto.rank,
    player: toRankingPlayer(dto.player),
    trophies: dto.trophies,
    rankChange: dto.rankChange,
  };
}

export function toClubRanking(dto: ClubRankingResponse): ClubRanking {
  return {
    country: parseCountry(dto.country),
    tag: dto.tag,
    name: dto.name,
    badgeId: dto.badgeId,
    badgeImageUrl: dto.badgeImageUrl ?? null,
    trophies: dto.trophies,
    rank: dto.rank,
    memberCount: dto.memberCount,
    rankChange: dto.rankChange,
  };
}
