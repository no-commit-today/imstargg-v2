import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/domains/queryKeys";
import type { RenewalType } from "@/domains/renewal/model";

/**
 * 이 태그의 갱신 요청이 답을 기다리고 있다. 누를 때마다 먼저 본다.
 * 버튼은 다음 그림에서야 잠긴다. 그 전에 온 두 번째 누름은 거절되어 성공한 갱신을 실패로 보이게 한다.
 */
export const isRequesting = (client: QueryClient, type: RenewalType, tag: string): boolean =>
  client.isMutating({ mutationKey: queryKeys[type].renewal(tag) }) > 0;
