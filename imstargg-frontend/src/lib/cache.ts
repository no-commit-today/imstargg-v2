export const CACHE_SECONDS = {
  SHORT: 60,
  HOUR: 3600,
  DAY: 86400,
} as const;

export const QUERY_STALE_TIME = {
  SHORT: 60_000,
  HOUR: 3_600_000,
} as const;
