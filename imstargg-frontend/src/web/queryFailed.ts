type FailedQuery = {
  data: unknown;
  isPlaceholderData: boolean;
  isError: boolean;
  isFetching: boolean;
  errorUpdateCount: number;
};

/**
 * 오류 상태를 보일 때인가(앞 값 없이 실패). react-query 는 값 없는 쿼리를 다시 받기 시작하면 상태를 `pending` 으로
 * 되돌려 `isError` 가 거짓이 된다 — 그러면 [다시 시도] 가 받는 동안 사라지고 포커스가 문서 처음으로 빠진다.
 * 그래서 이미 한 번 실패했고(`errorUpdateCount`, 성공해도 0 으로 돌아가지 않는다) 다시 받는 중이면 계속 실패로 본다.
 * 진짜 값이 있으면(`keepPreviousData` 의 앞 값은 값으로 치지 않는다) 거짓이라, 실패 → 성공 뒤의 다시 받기에는 결과가 남는다.
 */
export function isFailed(query: FailedQuery): boolean {
  if (query.data !== undefined && !query.isPlaceholderData) return false;
  return query.isError || (query.isFetching && query.errorUpdateCount > 0);
}

/**
 * 쿼리의 값. 실패한 쿼리를 다시 받는 동안은 `keepPreviousData` 가 깔아 둔 앞 조건의 값(placeholder)을 보이지 않는다:
 * 보이면 오류 상태가 앞 표로 바뀌어 [다시 시도] 가 사라진다.
 */
export function currentData<T>(query: FailedQuery & { data: T | undefined }): T | undefined {
  return query.isPlaceholderData && isFailed(query) ? undefined : query.data;
}
