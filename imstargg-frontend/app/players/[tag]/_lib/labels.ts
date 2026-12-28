/** 승 ÷ (승 + 패). 둘 다 0 이면 null(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절: 무승부는 승패에서 뺀다). */
export function decidedRate(victories: number, defeats: number): number | null {
  const decided = victories + defeats;
  return decided === 0 ? null : victories / decided;
}
