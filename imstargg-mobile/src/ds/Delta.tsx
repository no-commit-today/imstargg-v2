import { formatNumber } from "@/lib/format";
import { Text } from "./Text";

/** Intl 은 빼기에 하이픈을 쓰므로 부호(U+2212)를 따로 붙인다. */
function changeOf(value: number) {
  if (value > 0) return { sign: "+", tone: "up" } as const;
  if (value < 0) return { sign: "\u2212", tone: "down" } as const;
  return { sign: "", tone: "ink-3" } as const;
}

/** 전투로 오르내린 트로피. 값이 없으면 그리지 않는다. */
export function Delta({ value }: { value: number | null }) {
  if (value === null) return null;
  const { sign, tone } = changeOf(value);
  return <Text type="data-strong" color={tone}>{`${sign}${formatNumber(Math.abs(value))}`}</Text>;
}
