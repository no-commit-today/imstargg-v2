/**
 * ISR 이 받은 서버 값을 쿼리의 첫 데이터로 넘길 때, 그 값을 받은 시각(`renderedAt`, ms)도 함께 넘긴다.
 * `initialData` 만 주면 TanStack 이 '방금 받은 값'으로 세어, 오래 남은 HTML 로 들어온 사용자가 옛 값을 신선하다고 본다.
 * 시각을 같이 주면 쿼리별 staleTime 보다 오래된 값은 마운트에 다시 받는다. 값이 없으면(조건이 달라 쓰지 않거나 서버가 못 받음) 둘 다 비운다.
 */
export function serverSnapshot<T>(value: T | null | undefined, renderedAt: number) {
  return value == null
    ? { initialData: undefined, initialDataUpdatedAt: undefined }
    : { initialData: value, initialDataUpdatedAt: renderedAt };
}
