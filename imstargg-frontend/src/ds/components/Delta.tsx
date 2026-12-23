import clsx from "clsx";
import { formatNumber } from "@/lib/format";

const MINUS = "−";

export type DeltaProps =
  /** 트로피 등 양: "+84" · "−12" · "0". */
  | { type?: "trophy"; value: number | null; className?: string }
  /** 순위: 양수가 오름. "new" 는 새로 든 줄. 0 이면 아무것도 그리지 않는다(바뀐 행에만 둔다). */
  | { type: "rank"; value: number | "new" | null; className?: string };

type Direction = "up" | "down" | "flat";

function direction(value: number): Direction {
  if (value > 0) return "up";
  if (value < 0) return "down";
  return "flat";
}

/** 순위가 바뀐 줄의 글자(0 은 부르기 전에 거른다). */
function rankParts(value: number | "new"): { dir: Direction; mark: string; spoken: string } {
  if (value === "new") return { dir: "flat", mark: "신규", spoken: "신규 진입" };
  const dir = direction(value);
  const n = formatNumber(Math.abs(value));
  if (dir === "up") return { dir, mark: `▲${n}`, spoken: `${n}계단 오름` };
  return { dir, mark: `▼${n}`, spoken: `${n}계단 내림` };
}

function countText(value: number): string {
  // Intl 은 빼기에 하이픈(U+002D)을 쓰므로 절댓값에 부호를 직접 붙인다.
  if (value > 0) return `+${formatNumber(value)}`;
  if (value < 0) return `${MINUS}${formatNumber(Math.abs(value))}`;
  return "0";
}

/** 오르내린 양(README Delta). 부호 · 화살표를 늘 함께 쓴다. 값이 없거나 순위가 그대로면 그리지 않는다. */
export function Delta(props: DeltaProps) {
  if (props.value === null) return null;

  if (props.type === "rank") {
    if (props.value === 0) return null;
    const { dir, mark, spoken } = rankParts(props.value);
    return (
      <span className={clsx("isg-delta", `isg-delta--${dir}`, props.className)}>
        <span aria-hidden="true">{mark}</span>
        <span className="isg-sr">{spoken}</span>
      </span>
    );
  }

  return (
    <span className={clsx("isg-delta", `isg-delta--${direction(props.value)}`, props.className)}>
      {countText(props.value)}
    </span>
  );
}
