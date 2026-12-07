import { useEffect, useRef } from "react";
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
  type RenewalKind,
  type RenewalState,
} from "@/domains/renewal/model";

const POLL_INTERVAL_MS = 500;

export const renewalQueries = {
  /** 캐시에는 응답 그대로(null = 404)를 둔다. 상태는 읽는 쪽에서 toRenewalState 로 만든다. */
  get: (kind: RenewalKind, tag: string) =>
    queryOptions({
      queryKey: queryKeys[kind].renewal(tag),
      queryFn: ({ signal }) => renewalApi.get(kind, tag, { signal, cache: "no-store" }),
      staleTime: 0,
    }),
};

function triggerKey(kind: RenewalKind, tag: string) {
  return [...queryKeys[kind].renewal(tag), "trigger"] as const;
}

export interface UseRenewalOptions {
  /** 서버가 먼저 읽은 갱신 상태. 같은 키 · 같은 모양(응답 그대로)일 때만 넘긴다. null 은 404. */
  initial?: RenewalResponse | null;
  /** 진행 중(running · delayed)이던 갱신이 끝나면 한 번 불린다. 화면 새로고침은 호출자가 넘긴다. */
  onCompleted?: () => void;
}

export function useRenewal(kind: RenewalKind, tag: string, opts: UseRenewalOptions = {}) {
  const qc = useQueryClient();

  const query = useQuery({
    ...renewalQueries.get(kind, tag),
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

  // 진행 중이던 갱신이 끝나면 그 태그의 쿼리를 무효화하고 알린다.
  // 갱신 상태 쿼리도 같은 태그 아래라 한 번 더 조회되지만, 상태 종류가 바뀔 때만 보므로 다시 울리지 않는다.
  const prev = useRef({ scope: `${kind}:${tag}`, active: isRenewalActive(state) });
  const active = isRenewalActive(state);
  useEffect(() => {
    const scope = `${kind}:${tag}`;
    const wasActive = prev.current.scope === scope && prev.current.active;
    prev.current = { scope, active };
    if (wasActive && !active) {
      void qc.invalidateQueries({ queryKey: queryKeys[kind].byTag(tag) });
      onCompletedRef.current?.();
    }
  }, [active, kind, tag, qc]);

  // 한 화면에서 이 훅을 여러 컴포넌트가 호출한다(버튼과 상태 캡션 등). mutationKey 로 상태를 공유해야
  // 버튼에서 낸 요청의 실패를 캡션 쪽 인스턴스도 볼 수 있다.
  const mutationKey = triggerKey(kind, tag);
  const mutation = useMutation({
    mutationKey,
    mutationFn: () => renewalApi.renew(kind, tag),
    onSuccess: (data) => {
      qc.setQueryData(queryKeys[kind].renewal(tag), data);
    },
  });
  const statuses = useMutationState({
    filters: { mutationKey },
    select: (m) => m.state.status,
  });
  const last = statuses[statuses.length - 1];

  return {
    state,
    trigger: () => mutation.mutate(),
    triggering: last === "pending",
    triggerFailed: last === "error",
  };
}

/** 태그를 직접 입력해 갱신을 요청하는 폼용. 갱신 상태를 조회하지 않는다. */
export function useRenewalRequest(kind: RenewalKind) {
  return useMutation({ mutationFn: (tag: string) => renewalApi.renew(kind, tag) });
}
