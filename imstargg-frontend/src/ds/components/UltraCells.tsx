import type { CSSProperties } from "react";

type CssVars = CSSProperties & Record<`--${string}`, string>;

/**
 * 울트라 전설의 무지개 칸(`isg-ultra`). 칸마다 시각이 달라 CSS 만으로는 못 그리므로 칸을 반복해 둔다.
 * 왼쪽 위부터 열 · 행을 0 부터 센다.
 */
export function UltraCells({ cols, rows }: { cols: number; rows: number }) {
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const style: CssVars = { "--c": String(c), "--r": String(r) };
      cells.push(<i key={`${c}-${r}`} style={style} />);
    }
  }
  const style: CssVars = { "--cols": String(cols), "--rows": String(rows) };
  return (
    <span className="isg-ultra" aria-hidden="true" style={style}>
      {cells}
    </span>
  );
}
