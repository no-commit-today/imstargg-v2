const NUMBER_FORMATTER = new Intl.NumberFormat("ko-KR");

export function formatNumber(n: number): string {
  return NUMBER_FORMATTER.format(n);
}

/** 비율(0~1)을 소수 한 자리 퍼센트 글자로("55.8%"). */
export function formatPercent(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}
