import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { queryKeys } from "@/domains/queryKeys";
import type { RenewalType } from "@/domains/renewal/model";
import { renewalQueries, useRenewal } from "@/domains/renewal/queries";
import { announce } from "~/platform/announce";
import { useIsOnline } from "~/platform/useIsOnline";

/** 갱신이 끝난 뒤 버튼의 그림이 체크로 있는 시간. */
const CHECK_MS = 2000;
export const DONE_TEXT = "갱신했어요";

export interface RenewalView {
  /** waiting 상태를 받는 중 · unknown 받지 못함 · none 갱신한 적 없음 */
  state: "waiting" | "unknown" | "none" | "ready" | "running" | "done" | "delayed" | "failed";
  /** 완료 뒤 2초. */
  checked: boolean;
  /** 마지막으로 끝난 갱신의 시각. 진행 중에도 남는다. */
  renewedAt: string | null;
  renew: () => void;
}

/** 갱신 버튼과 문구가 함께 볼 상태 하나. 탭을 바꿔도 '갱신했어요' 가 남게 화면이 한 번만 부른다. */
export function useRenewalView(type: RenewalType, tag: string): RenewalView {
  const client = useQueryClient();
  const online = useIsOnline();
  // useRenewal 은 받는 중과 '기록 없음' 을 가르지 않는다. 같은 조회라 요청은 하나다
  const { data, errorUpdatedAt } = useQuery(renewalQueries.get(type, tag));
  const { state: renewal, trigger, triggering, triggerFailed, requestCompleted } = useRenewal(type, tag);

  // 서버는 요청을 받으면 앞의 시각을 지운다
  const [renewedAt, setRenewedAt] = useState<string | null>(null);
  if (renewal.type === "completed" && renewal.renewedAt && renewal.renewedAt !== renewedAt) setRenewedAt(renewal.renewedAt);
  /** 누른 것의 완료를 이미 보였다. */
  const [past, setPast] = useState(false);

  const read = (): RenewalView["state"] => {
    if (triggering) return "running";
    if (triggerFailed) return "failed";
    // 한 번 받지 못한 뒤에는 다시 받는 동안에도 버튼을 덩어리로 바꾸지 않는다
    if (data === undefined) return errorUpdatedAt || !online ? "unknown" : "waiting";
    if (renewal.type === "running" || renewal.type === "delayed") return renewal.type;
    if (renewal.type === "failed" || renewal.type === "notFound") return "failed";
    if (requestCompleted && !past) return "done";
    return renewedAt ? "ready" : "none";
  };
  const state = read();
  const done = state === "done";

  const [checkEnded, setCheckEnded] = useState(false);
  const told = useRef(false);
  // 화면은 떠나도 살아 있어 돌아올 때 지난 완료가 남아 있다. 떠날 때 지우면 넘어가는 동안 바뀌어 비치므로, 다시 보일 때 그리기 전에 지운다
  useLayoutEffect(() => {
    if (done && told.current) setPast(true);
  }, [done]);
  useEffect(() => {
    if (!done) return;
    // 돌아온 순간에는 지우기 전의 상태로 한 번 더 돈다
    if (!told.current) announce(DONE_TEXT);
    told.current = true;
    const timer = setTimeout(() => setCheckEnded(true), CHECK_MS);
    return () => clearTimeout(timer);
  }, [done]);

  const renew = () => {
    // 버튼은 다음 그림에서야 잠긴다. 그 전에 온 두 번째 누름은 거절되어 성공한 갱신을 실패로 보이게 한다
    if (client.isMutating({ mutationKey: queryKeys[type].renewal(tag) }) > 0) return;
    told.current = false;
    setPast(false);
    setCheckEnded(false);
    trigger();
  };
  return { state, checked: done && !checkEnded, renewedAt, renew };
}
