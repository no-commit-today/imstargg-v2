import { formatNumber } from "@/lib/format";
import { Text } from "./Text";

/** Intl 은 빼기에 하이픈을 쓰므로 부호(U+2212)를 따로 붙인다. */
function changeOf(value: number) {
  if (value > 0) return { sign: "+", tone: "up" } as const;
  if (value < 0) return { sign: "\u2212", tone: "down" } as const;
  return { sign: "", tone: "ink-3" } as const;
}

type Props = {
  value: number | null;
  /** 최근 전투 요약의 제목 줄에서는 label 이다. */
  type?: "data-strong" | "label";
};

/** 전투로 오르내린 트로피. 값이 없으면 그리지 않는다. */
export function Delta({ value, type = "data-strong" }: Props) {
  if (value === null) return null;
  const { sign, tone } = changeOf(value);
  return <Text type={type} color={tone}>{`${sign}${formatNumber(Math.abs(value))}`}</Text>;
}
