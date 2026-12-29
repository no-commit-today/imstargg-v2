import brawlers from "@fixtures/brawlers.json";
import clubs from "@fixtures/clubs.json";
import rotation from "@fixtures/events/rotation.json";
import playerBattles from "@fixtures/player-battles.json";
import playerBrawlers from "@fixtures/player-brawlers.json";
import playerBrawlerStats from "@fixtures/player-statistics-brawler.json";
import playerPercentile from "@fixtures/player-statistics-percentile.json";
import players from "@fixtures/players.json";
import brawlPassSeasons from "@fixtures/seasons/brawl-pass.json";
import rankedSeasons from "@fixtures/seasons/ranked.json";
import patches from "@fixtures/statistics/patches.json";
import brawlerResult from "@fixtures/statistics/result-all.json";
import tags from "@fixtures/tags.json";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { toUrlPath } from "@/lib/tag";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** 홈이 묻는 넷. 이벤트는 지금부터 한 시간 간격으로 끝난다. 그리는 동안 '59분 남음' 이 되지 않게 1분을 더 둔다. */
export function homeReplies(): Record<string, object> {
  const now = Date.now();
  const content = rotation.content.map((item, i) => ({ ...item, endTime: new Date(now + (i + 1) * HOUR + MINUTE).toISOString() }));
  return {
    "/v1/events/rotation": { content },
    "/v1/brawlers": brawlers,
    "/v1/statistics/patches": patches,
    [`/v1/statistics/brawler/result?tierRange=TROPHY_1000_PLUS&patchDate=${patches.content[0]!.patchDate}`]: brawlerResult,
  };
}

function completedRenewal(tag: string): RenewalResponse {
  const now = new Date().toISOString();
  return { tag, status: "COMPLETED", progressing: false, canRenew: true, requestedAt: now, executedAt: now, renewedAt: now };
}

const playerOf = (tag: string) => players.content.find((player) => player.tag === tag)!;

/** 전투의 픽스처는 `playerOk` 의 것이라, 픽스처 API 처럼 그 자리를 이 플레이어로 바꾼다. */
function firstBattlesOf(tag: string): typeof playerBattles.content {
  const seed = playerOf(tags.playerOk);
  const text = JSON.stringify(playerBattles.content.slice(0, 25));
  return JSON.parse(text.replaceAll(seed.tag, tag).replaceAll(seed.name, playerOf(tag).name));
}

/** 저장된 플레이어의 화면이 묻는 것. 태그는 픽스처 `tags` 의 이름으로 부른다. */
export function playerReplies(tag: string = tags.playerOk): Record<string, object> {
  const path = `/v1/players/${toUrlPath(tag)}`;
  const statistics = `/v1/statistics/players/${toUrlPath(tag)}`;
  return {
    [path]: playerOf(tag),
    [`${path}/renewal`]: completedRenewal(tag),
    [`${path}/battles?offset=0&limit=25`]: { content: firstBattlesOf(tag), hasNext: true },
    [`${path}/brawlers`]: playerBrawlers,
    [`${statistics}/percentile`]: playerPercentile,
    [`${statistics}/brawler/ranked?seasonNumber=31`]: playerBrawlerStats,
    [`${statistics}/brawler/solo-ranked?seasonId=13`]: playerBrawlerStats,
    "/v1/brawlers": brawlers,
    "/v1/seasons/brawl-pass": brawlPassSeasons,
    "/v1/seasons/ranked": rankedSeasons,
  };
}

/** 저장된 클럽의 화면이 묻는 것. */
export function clubReplies(tag: string = tags.clubOk): Record<string, object> {
  const path = `/v1/clubs/${toUrlPath(tag)}`;
  return {
    [path]: clubs.content.find((club) => club.tag === tag)!,
    [`${path}/renewal`]: completedRenewal(tag),
  };
}
