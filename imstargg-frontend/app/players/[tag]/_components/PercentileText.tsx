import { GameImage } from "@/ds/components";

/** 머리 작은 줄의 '[순위표 그림] 상위 N%'. 값은 응답의 글자 그대로다("64.20" → 상위 64.20%). 그림은 꾸밈(alt=""). */
export function PercentileText({ value }: { value: string }) {
  return (
    <>
      <GameImage className="isg-kpi__sub-icon" src="/assets/icon_leaderboards.png" alt="" />
      상위 {value}%
    </>
  );
}
