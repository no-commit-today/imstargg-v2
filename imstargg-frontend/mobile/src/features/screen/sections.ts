import { sizes, space } from "~/ds/tokens";
import { HEADER_HEIGHT } from "./headerState";

/** 절 사이. 목차와 첫 절 사이도 같다. */
export const SECTION_GAP = space[24];
/** 목차 한 줄의 높이. */
const CONTENTS_HEIGHT = sizes["control-h"];
/** 누른 절이 서는 자리. 헤더를 숨기고 목차 바로 아래에 둔다. */
const LANDING = CONTENTS_HEIGHT + space[8];
/** 제목이 상태 줄 띠의 아래 끝에서 이만큼 안에 들면 그 절을 읽는 중이다. 웹의 useActiveSection 과 같다. */
const READ_LINE = 96;

/** 절마다 내용 안에서 놓인 자리. 앞의 것의 높이를 더해 셈한다. 미리보기는 크기가 그대로면 옮겨진 자리를 알려 주지 않는다. */
export function sectionTops(headHeight: number, heights: readonly number[]): number[] {
  let next = HEADER_HEIGHT + headHeight + CONTENTS_HEIGHT + SECTION_GAP;
  return heights.map((height) => {
    const top = next;
    next += height + SECTION_GAP;
    return top;
  });
}

/** 이 자리의 절을 목차 아래에 두는 스크롤. */
export const landingY = (top: number): number => top - LANDING;

/** 읽는 절의 차례. 0 은 머리다. 끝까지 내리면 짧은 끝 절이 선에 닿지 못해도 마지막이다. */
export function currentSection(tops: readonly number[], y: number, endY: number): number {
  "worklet";
  if (endY <= 0) return 0;
  if (y >= endY - 1) return tops.length;
  return tops.filter((top) => top - y <= READ_LINE).length;
}
