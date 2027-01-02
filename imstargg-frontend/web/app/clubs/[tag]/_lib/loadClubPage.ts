import { cache } from "react";
import { clubApi } from "@/domains/club/api";
import { toClub, type Club } from "@/domains/club/model";
import { renewalApi } from "@/domains/renewal/api";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { isNotFound } from "@/lib/http/errors";
import { isValidTag, normalizeTag } from "@/lib/tag";

/**
 * 클럽 상세의 첫 데이터. 클럽이 404 면 없음 화면(`missing`)이다.
 * 갱신 상태는 응답 그대로(404 는 null)라 RenewalButton · EntityNotFound 가 `useRenewal` 의 initialData 로 넘긴다.
 */
export type ClubPageData =
  | { type: "missing"; tag: string; renewal: RenewalResponse | null }
  | { type: "found"; tag: string; club: Club; renewal: RenewalResponse | null };

/** 갱신으로 바뀌는 값은 캐시하지 않는다(완료 뒤 router.refresh 가 옛 값을 받지 않게, 설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). */
const FRESH = { cache: "no-store" } as const;

/**
 * 클럽 · 갱신 상태를 함께 부른다(서로 기대지 않는다). '없음'은 클럽 404 뿐이고, 그 밖의 실패는 삼키지 않는다
 * (재시도는 apiFetch 가 한다). 주소의 태그가 게임 태그 꼴이 아니면 부르지 않고 없음이다(플레이어 로더와 같다).
 */
const load = cache(async (tag: string): Promise<ClubPageData> => {
  if (!isValidTag(tag)) return { type: "missing", tag, renewal: null };
  const [club, renewal] = await Promise.allSettled([clubApi.get(tag, FRESH), renewalApi.get("club", tag, FRESH)]);
  if (renewal.status === "rejected") throw renewal.reason;
  if (club.status === "rejected") {
    if (isNotFound(club.reason)) return { type: "missing", tag, renewal: renewal.value };
    throw club.reason;
  }
  return { type: "found", tag, club: toClub(club.value), renewal: renewal.value };
});

/**
 * page · generateMetadata 가 같은 요청 안에서 한 번만 부르게 React `cache()` 로 묶는다.
 * 키는 인자 그대로라 주소의 태그(`%23ABC` · `#abc`)를 정규화해 넘긴다.
 */
export function loadClubPage(rawTag: string): Promise<ClubPageData> {
  return load(normalizeTag(rawTag));
}
