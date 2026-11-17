import { unstable_rethrow } from "next/navigation";
import { statisticsApi } from "@/api/endpoints/statistics";
import { CACHE_SECONDS } from "@/config/cache";
import { DEFAULT_TIER_RANGE } from "@/domain/statistics/enums";
import {
  toBrawlerRankStats,
  toBrawlerResultStatistics,
} from "@/domain/statistics/mappers";
import { resolvePatchDate } from "@/domain/statistics/patch";
import type { BattleEvent } from "@/domain/event/types";
import { loadStatsPatches } from "@app/_lib/loadStatsPatches";
import { EventStatsPanel } from "./EventStatsPanel";

export async function EventStatsSection({ event }: { event: BattleEvent }) {
  // null(mode 없음 포함) = 통계를 모으지 않는 모드. 통계를 요청하지 않고 안내만 보인다.
  const resultType = event.mode?.resultType ?? null;
  if (resultType === null) {
    return (
      <div className="px-4 py-12 text-center text-sm text-[#5C6271]">
        이 모드는 통계를 제공하지 않습니다
      </div>
    );
  }

  const patches = await loadStatsPatches();
  // 정적 페이지라 주소를 읽지 않는다 — 가장 최근 패치의 통계를 미리 받는다. 목록이 비면 null.
  const patchDate = resolvePatchDate(patches, null);
  const opts = { next: { revalidate: CACHE_SECONDS.SHORT } };

  // 조회 실패만 null 로 바꾼다. 매퍼는 catch 밖에서 불러 프로그래밍 오류를 감추지 않는다.
  if (resultType === "RANK") {
    const rankDto = patchDate
      ? await statisticsApi
          .brawlerRank({ eventId: event.id, tierRange: DEFAULT_TIER_RANGE, patchDate }, opts)
          .catch((e) => {
            unstable_rethrow(e);
            return null;
          })
      : null;
    const initialRank = rankDto ? rankDto.content.map(toBrawlerRankStats) : null;
    return (
      <EventStatsPanel
        eventId={event.id}
        resultType="RANK"
        patches={patches}
        initialResult={null}
        initialRank={initialRank}
      />
    );
  }

  const resultDto = patchDate
    ? await statisticsApi
        .brawlerResult({ eventId: event.id, tierRange: DEFAULT_TIER_RANGE, patchDate }, opts)
        .catch((e) => {
          unstable_rethrow(e);
          return null;
        })
    : null;
  const initialResult = resultDto ? toBrawlerResultStatistics(resultDto) : null;
  return (
    <EventStatsPanel
      eventId={event.id}
      resultType="RESULT"
      patches={patches}
      initialResult={initialResult}
      initialRank={null}
    />
  );
}
