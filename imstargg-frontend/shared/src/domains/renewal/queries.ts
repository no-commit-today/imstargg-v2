import { useEffect, useRef, useState } from "react";
import {
  queryOptions,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { queryKeys } from "@/domains/queryKeys";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { renewalApi } from "@/domains/renewal/api";
import {
  isRenewalActive,
  toRenewalState,
  type RenewalType,
  type RenewalState,
} from "@/domains/renewal/model";

const POLL_INTERVAL_MS = 500;

export const renewalQueries = {
  /** 캐시에는 응답 그대로(null = 404)를 둔다. 상태는 읽는 쪽에서 toRenewalState 로 만든다. */
  get: (type: RenewalType, tag: string) =>
    queryOptions({
      queryKey: queryKeys[type].renewal(tag),
      queryFn: ({ signal }) => renewalApi.get(type, tag, { signal, cache: "no-store" }),
      staleTime: 0,
    }),
};

function triggerKey(type: RenewalType, tag: string) {
  return [...queryKeys[type].renewal(tag), "trigger"] as const;
}

export interface UseRenewalOptions {
  /** 서버가 먼저 읽은 갱신 상태. 같은 키 · 같은 모양(응답 그대로)일 때만 넘긴다. null 은 404. */
  initial?: RenewalResponse | null;
  /**
   * 갱신이 완료(COMPLETED)되면 한 번 불린다: 진행 중(요청 중 · running · delayed)이던 갱신이 완료로 끝날 때다.
   * 요청 응답이 바로 완료여도 같다. 실패 · 없음으로 끝나면 부르지 않는다. 화면 새로고침은 호출자가 넘긴다.
   */
  onCompleted?: () => void;
}

/** 이 훅에서 낸 요청의 표식: 그 응답의 요청 시각. 태그가 바뀌면 버린다(scope). */
type RequestMark = { scope: string; requestedAt: string };

/**
 * 갱신 상태가 `request` 로 낸 요청의 완료인가.
 * 갱신 기록은 태그마다 한 줄이라 응답에 요청을 가리는 번호가 없다. 그래서 응답의 두 시각으로 가린다.
 * - 서버는 요청을 받을 때(앞 갱신이 끝났거나 멈췄을 때만 받는다) requestedAt 을 새로 찍고 완료 시각을 비우며,
 *   끝날 때 완료 시각(renewedAt)을 찍는다. 그러니 완료 시각이 내 요청 시각 이후인 완료는 내 요청이
 *   끝난 것이거나 그 뒤에 받은 더 새 갱신이 끝난 것이다 — 어느 쪽이든 내가 바란 새 데이터다.
 * - 내 요청 앞에 끝난 옛 완료(요청 전에 떠난 조회가 늦게 온 경우)는 완료 시각이 요청 시각보다 앞이라 걸러진다.
 * - 요청 시각이 같은지로 가리지 않는다: 다른 탭 · 사용자가 내 요청이 멈춘 뒤 다시 요청하면 requestedAt 이 바뀌고,
 *   픽스처 서버도 요청 응답과 기록의 요청 시각을 따로 찍는다.
 * - 두 시각은 서버 쪽 시계다(요청 시각은 API, 완료 시각은 워커가 찍는다). 브라우저 시계의 어긋남은 끼지 않는다. 두 서버
 *   사이 어긋남은 요청에서 완료까지 걸리는 시간(수 초)보다 작다고 본다(워커 시계가 그보다 뒤처지면 '완료'를 놓친다).
 * - 소수 자릿수가 응답마다 달라("…05Z" · "…05.5Z") 글자로 견주면 순서가 틀리므로 시각으로 바꿔 견준다.
 */
function isCompletionOf(request: RequestMark | null, scope: string, state: RenewalState): boolean {
  if (request === null || request.scope !== scope) return false;
  if (state.type !== "completed" || state.renewedAt === null) return false;
  return Date.parse(state.renewedAt) >= Date.parse(request.requestedAt);
}

export function useRenewal(type: RenewalType, tag: string, opts: UseRenewalOptions = {}) {
  const qc = useQueryClient();
  const scope = `${type}:${tag}`;

  const query = useQuery({
    ...renewalQueries.get(type, tag),
    initialData: opts.initial,
    refetchInterval: (q) =>
      isRenewalActive(toRenewalState(q.state.data ?? null)) ? POLL_INTERVAL_MS : false,
    refetchIntervalInBackground: false,
  });
  const state: RenewalState = toRenewalState(query.data ?? null);

  const onCompletedRef = useRef(opts.onCompleted);
  useEffect(() => {
    onCompletedRef.current = opts.onCompleted;
  });

  // 요청 상태는 mutationKey 로 뮤테이션 캐시에서 읽는다: 같은 태그면 이 훅의 어느 인스턴스든(다시 마운트돼도) 같은 요청 중 · 실패를 본다.
  // 지금은 화면마다 한 곳(머리의 RenewalButton 또는 EntityNotFound)에서 부른다.
  const mutationKey = triggerKey(type, tag);
  const mutation = useMutation({
    mutationKey,
    mutationFn: () => renewalApi.renew(type, tag),
    // 누르기 전에 떠난 갱신 상태 조회(마운트 때 · 폴링)를 버린다: POST 뒤에 오면 '진행 중'을 옛 완료로 덮어 완료로 잘못 넘어간다.
    onMutate: () => qc.cancelQueries({ queryKey: queryKeys[type].renewal(tag) }),
    // POST 가 실패하면 위에서 취소한 조회의 결과가 없으니 다시 읽는다(실패해도 서버 상태는 그사이 바뀌었을 수 있다).
    onError: () => void qc.invalidateQueries({ queryKey: queryKeys[type].renewal(tag) }),
    onSuccess: (data) => {
      qc.setQueryData(queryKeys[type].renewal(tag), data);
    },
  });
  const statuses = useMutationState({
    filters: { mutationKey },
    select: (m) => m.state.status,
  });
  const last = statuses[statuses.length - 1];
  const triggering = last === "pending";
  const triggerFailed = last === "error";

  // 진행 중이던 갱신이 완료로 끝나면 그 태그의 쿼리를 무효화하고 알린다. 요청 중도 진행 중으로 센다: 요청 응답이 바로
  // 완료면(그 앞이 기록 없음 · 옛 완료여도) 요청 중 → 완료로 한 번 넘어간다. 앞이 지연이어도 넘어가는 것은 한 번이다.
  // 요청 중이라서만 진행 중이던 것이 요청 실패로 끝나면 상태는 앞 그대로(옛 완료)라 완료로 보지 않는다. 앞이 진행 중이었으면
  // 요청이 실패해도 그 갱신은 이어지므로, 그 뒤 완료로 끝날 때 알린다. 실패 · 없음으로 끝나면 새 데이터가 없어 부르지 않는다.
  // 갱신 상태 쿼리도 같은 태그 아래라 한 번 더 조회되지만, 진행 여부가 바뀔 때만 보므로 다시 울리지 않는다.
  const stateActive = isRenewalActive(state);
  const active = stateActive || triggering;
  const completed = state.type === "completed";
  const prev = useRef({ scope, active, stateActive });
  useEffect(() => {
    const was = prev.current.scope === scope ? prev.current : null;
    prev.current = { scope, active, stateActive };
    const failedRequestOnly = !was?.stateActive && triggerFailed;
    if (was?.active && !active && completed && !failedRequestOnly) {
      void qc.invalidateQueries({ queryKey: queryKeys[type].byTag(tag) });
      onCompletedRef.current?.();
    }
  }, [active, stateActive, completed, triggerFailed, scope, type, tag, qc]);

  // 이 훅에서 낸 요청. 누를 때 비우고 응답을 받으면 적는다. 태그가 바뀌면 버린다(같은 태그로 돌아와도 처음 들어온 화면이다).
  // 요청 중이 아닐 때 갱신이 실패 · 없음 · 게임에 없음으로 끝나도 버린다: 그 뒤 남의 갱신 완료가 다시 조회되면
  // (진행 → 완료를 보지 않아 화면을 새로 그리지 않았는데) 완료 시각이 내 요청 뒤라 '갱신했어요'로 읽힌다.
  const [request, setRequest] = useState<RequestMark | null>(null);
  const endedWithoutCompletion = state.type === "failed" || state.type === "none" || state.type === "notFound";
  if (request !== null && (request.scope !== scope || (!triggering && endedWithoutCompletion))) setRequest(null);

  return {
    state,
    trigger: () => {
      setRequest(null);
      mutation.mutate(undefined, { onSuccess: (data) => setRequest({ scope, requestedAt: data.requestedAt }) });
    },
    /** 이 훅에서 요청을 낸 적이 있다. triggering · triggerFailed 는 캐시에서 읽어 앞 화면이 낸 요청도 보인다. */
    triggered: !mutation.isIdle,
    triggering,
    triggerFailed,
    /** 이 훅에서 누른 갱신이 완료됐다(처음부터 완료 · 서버 렌더 때 진행 중이던 갱신의 완료는 아니다). */
    requestCompleted: !triggering && isCompletionOf(request, scope, state),
  };
}
