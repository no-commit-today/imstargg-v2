/**
 * 경쟁전 밴률의 표 규칙(설계 `docs/superpowers/specs/2026-12-14-brawler-ban-rate-screen-design.md` 결정 1 · 3).
 * 브롤러 목록과 이벤트 결과형 표가 같은 규칙을 써야 해서 한 곳에 둔다.
 */

/** 밴률 자리를 둘지: 행 하나라도 값이 있으면 참. 트로피 구간 · 밴 전투가 없는 범위는 응답의 모든 값이 null 이다. */
export function hasBanRate(rows: readonly { banRate: number | null }[]): boolean {
  return rows.some((r) => r.banRate !== null);
}

/** 밴률 비교. 값이 없는 쪽은 방향(sign)과 상관없이 뒤, 둘 다 없으면 같다. */
export function compareBanRate(a: number | null, b: number | null, sign: 1 | -1): number {
  if (a === null || b === null) return (a === null ? 1 : 0) - (b === null ? 1 : 0);
  return (a - b) * sign;
}
