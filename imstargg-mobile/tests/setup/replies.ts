import brawlers from "@fixtures/brawlers.json";
import rotation from "@fixtures/events/rotation.json";
import patches from "@fixtures/statistics/patches.json";
import brawlerResult from "@fixtures/statistics/result-all.json";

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
