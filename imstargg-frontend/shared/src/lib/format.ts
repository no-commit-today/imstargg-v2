const NUMBER_FORMATTER = new Intl.NumberFormat("ko-KR");

export function formatNumber(n: number): string {
  return NUMBER_FORMATTER.format(n);
}

/**
 * 좁은 자리의 큰 수: "870" · "58.3K" · "329K" · "1.7M". 100K 부터는 소수를 떼어 다섯 글자를 넘지 않는다.
 * 경계는 반올림한 글자가 "100.0K" · "1000K" 가 되지 않는 값이다.
 */
export function formatCompactNumber(n: number): string {
  if (n < 1000) return String(n);
  if (n < 99_950) return `${(Math.round(n / 100) / 10).toFixed(1)}K`;
  if (n < 999_500) return `${Math.round(n / 1000)}K`;
  return `${(Math.round(n / 100_000) / 10).toFixed(1)}M`;
}

/** 비율(0~1)을 소수 한 자리 퍼센트 글자로("55.8%"). */
export function formatPercent(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}

/** 비율(0~1)을 정수 퍼센트로(0.604 → 60). 셀 수 없으면 null. 글자 · 도넛 · 이름표가 같은 반올림을 쓴다. */
export function percentInt(rate: number | null): number | null {
  return rate === null ? null : Math.round(rate * 100);
}

/** 비율(0~1)을 정수 퍼센트 글자로("60%"). 셀 수 없으면 '–'. */
export function formatPercentInt(rate: number | null): string {
  const pct = percentInt(rate);
  return pct === null ? "–" : `${pct}%`;
}
