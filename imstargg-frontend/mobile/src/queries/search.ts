import { queryKeys } from "@/domains/queryKeys";
import type { RenewalType } from "@/domains/renewal/model";

/** 미리보기의 묶음마다 보이는 줄 수. 공유 쿼리 `searchPreview` 가 받는 수와 같다. */
export const PREVIEW_LIMIT = 5;
/** 결과에서 플레이어와 클럽을 한 번에 받는 수. 공유 쿼리 `search` 가 받는 수와 같다. */
export const RESULT_LIMIT = 20;

/** 태그로 찾아 받아 둔 미리보기와 결과의 키. 갱신이 끝나도 `byTag(tag)` 아래가 아니라 함께 낡지 않는다. */
export const tagSearchKeys = (type: RenewalType, tag: string) => [PREVIEW_LIMIT, RESULT_LIMIT].map((limit) => queryKeys[type].search(tag, limit));
