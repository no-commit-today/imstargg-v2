import { unstable_rethrow } from "next/navigation";
import { statisticsApi } from "@/api/endpoints/statistics";
import { CACHE_SECONDS } from "@/config/cache";
import { toStatsPatch, type StatsPatch } from "@/domain/statistics/patch";

/** 선택할 수 있는 패치 목록(최신순). 못 받으면 빈 배열이라 화면은 준비 안내로 내려간다. */
export async function loadStatsPatches(): Promise<StatsPatch[]> {
  try {
    const response = await statisticsApi.patches({ next: { revalidate: CACHE_SECONDS.SHORT } });
    return response.content.map(toStatsPatch);
  } catch (e) {
    unstable_rethrow(e);
    return [];
  }
}
