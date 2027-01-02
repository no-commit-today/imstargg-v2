import { GameImage, MetricDescription } from "@/ds/components";

/**
 * 머리 작은 줄의 '[순위표 그림] 상위 N%'. 값은 응답의 글자 그대로다("64.20" → 상위 64.20%). 그림은 꾸밈(alt="").
 * 뒤의 물음표가 누구 가운데의 상위인지 말한다. 그림을 글자와 같은 줄에 세우는 것은 isg-profile__sub-icon 이 한다(앱의 preflight 는 img 를 block 으로 둔다).
 */
export function PercentileText({ value, description }: { value: string; description: string }) {
  return (
    <>
      <GameImage className="isg-profile__sub-icon" src="/assets/icon_leaderboards.png" alt="" />
      상위 {value}%
      <MetricDescription metric={`상위 ${value}%`} text={description} />
    </>
  );
}
