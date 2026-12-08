/**
 * 앞 값 없이 실패한 쿼리인가(오류 상태를 보일 때). react-query 는 값이 없는 쿼리를 다시 받기 시작하면 상태를 `pending` 으로
 * 되돌려 `isError` 가 거짓이 된다 — 그러면 [다시 시도] 가 받는 동안 사라지고 포커스가 문서 처음으로 빠진다.
 * 이미 한 번 실패했고(`errorUpdateCount`) 다시 받는 중이면 계속 실패로 본다: 오류 상태가 남고 단추가 진행 중(busy)이 된다.
 * 값이 있는지(`data`)는 부르는 쪽이 따로 거른다.
 */
export function isFailed(query: { isError: boolean; isFetching: boolean; errorUpdateCount: number }): boolean {
  return query.isError || (query.isFetching && query.errorUpdateCount > 0);
}

/**
 * 쿼리의 값. 실패한 쿼리를 다시 받는 동안은 `keepPreviousData` 가 깔아 둔 앞 조건의 값(placeholder)을 보이지 않는다:
 * 보이면 오류 상태가 앞 표로 바뀌어 [다시 시도] 가 사라진다.
 */
export function currentData<T>(query: {
  data: T | undefined;
  isPlaceholderData: boolean;
  isError: boolean;
  isFetching: boolean;
  errorUpdateCount: number;
}): T | undefined {
  return query.isPlaceholderData && isFailed(query) ? undefined : query.data;
}
