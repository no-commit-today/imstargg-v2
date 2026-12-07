import { toUrlPath } from "@/lib/tag";

export const routes = {
  home: () => "/",
  brawlers: () => "/brawlers",
  brawler: (id: string | number) => `/brawlers/${id}`,
  events: () => "/events",
  event: (id: string | number) => `/events/${id}`,
  player: (tag: string) => `/players/${toUrlPath(tag)}`,
  playerBrawlers: (tag: string) => `/players/${toUrlPath(tag)}/brawlers`,
  club: (tag: string) => `/clubs/${toUrlPath(tag)}`,
  rankings: () => "/rankings",
  clubRankings: () => "/rankings/clubs",
  brawlerRankings: () => "/rankings/brawlers",
  search: (q?: string) => (q ? `/search?q=${encodeURIComponent(q)}` : "/search"),
  about: () => "/about",
  terms: () => "/terms",
  privacy: () => "/privacy",
} as const;
