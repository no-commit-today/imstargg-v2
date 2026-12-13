import { GameImage } from "@/ds/components";

/**
 * 머리 작은 줄의 '[순위표 그림] 상위 N%'. 값은 응답의 글자 그대로다("64.20" → 상위 64.20%). 그림은 꾸밈(alt="").
 * 앱의 preflight 가 img 를 block 으로 두어 inline-block 으로 글자와 같은 줄에 세운다.
 */
export function PercentileText({ value }: { value: string }) {
  return (
    <>
      <GameImage className="isg-kpi__sub-icon inline-block" src="/assets/icon_leaderboards.png" alt="" />
      상위 {value}%
    </>
  );
}
