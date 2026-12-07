import { unstable_rethrow } from "next/navigation";
import { brawlerApi } from "@/domains/brawler/api";
import type { BrawlerInfoResponse } from "@/domains/brawler/dto";
import { CACHE_SECONDS } from "@/lib/cache";
import { toBrawlerInfo, type BrawlerInfo } from "@/domains/brawler/info";

/** 브롤러 정보 문서. 없거나(옛 백엔드의 404) 못 받거나 모르는 모양이면 null 이라 화면은 지금과 같다. */
export async function loadBrawlerInfo(id: number): Promise<BrawlerInfo | null> {
  let response: BrawlerInfoResponse;
  try {
    response = await brawlerApi.info(id, { next: { revalidate: CACHE_SECONDS.SHORT } });
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
  return toBrawlerInfo(response);
}
