export interface RankingPlayerResponse {
  tag: string;
  name: string;
  nameColor: string | null;
  iconId: number;
  iconImageUrl?: string | null;
  clubName: string;
}

export interface PlayerRankingResponse {
  country: string;
  rank: number;
  player: RankingPlayerResponse;
  trophies: number;
  rankChange: number | null;
}

export interface BrawlerRankingResponse {
  country: string;
  brawlerId: number;
  rank: number;
  player: RankingPlayerResponse;
  trophies: number;
  rankChange: number | null;
}

export interface ClubRankingResponse {
  country: string;
  tag: string;
  name: string;
  badgeId: number;
  badgeImageUrl?: string | null;
  trophies: number;
  rank: number;
  memberCount: number;
  rankChange: number | null;
}
