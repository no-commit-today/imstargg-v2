import clsx from "clsx";

/** 결과형 셋(victory · defeat · draw)과 순위형. */
type ResultValue = "victory" | "defeat" | "draw" | "rank";

const RESULT_TEXT = { victory: "승리", defeat: "패배", draw: "무승부" } as const;

export type ResultBadgeProps =
  | { result: "victory" | "defeat" | "draw"; className?: string }
  /** 순위형: 서비스가 승 · 패로 치더라도 승패 색을 입히지 않는다. */
  | { result: "rank"; rank: number; className?: string };

/** 전투 결과 글자(README ResultBadge): 면 · 테두리 없는 작은 색 글자. */
export function ResultBadge(props: ResultBadgeProps) {
  const text = props.result === "rank" ? `#${props.rank}` : RESULT_TEXT[props.result];
  return <span className={clsx("isg-result", `isg-result--${props.result}`, props.className)}>{text}</span>;
}

/** 전투 한 줄을 감싸는 요소의 행 면(`isg-result-row` + `data-result`). 행의 격자는 화면이 짠다. */
export function resultRowProps(result: ResultValue, className?: string) {
  return { className: clsx("isg-result-row", className), "data-result": result };
}
