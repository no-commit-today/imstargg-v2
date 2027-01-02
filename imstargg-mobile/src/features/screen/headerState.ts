import { sizes } from "~/ds/tokens";

/** 방향을 바꾼 자리에서 이보다 많이 내리면 숨는다. 맨 위의 이만큼은 헤더의 제자리라 늘 보인다. */
export const HEADER_HEIGHT = sizes["topbar-h"];
/** 이만큼 올리면 나온다. */
const SHOW_AFTER = 8;

export interface HeaderState {
  hidden: boolean;
  goingDown: boolean;
  /** 지금 스크롤 자리. */
  y: number;
  /** 방향을 바꾼 자리. 같은 방향으로 이어지는 동안은 그대로다. */
  turn: number;
}

export const INITIAL_HEADER: HeaderState = { hidden: false, goingDown: false, y: 0, turn: 0 };

interface ScrollMetrics {
  contentOffset: { y: number };
  contentSize: { height: number };
  layoutMeasurement: { height: number };
}

/** 스크롤 한 번 뒤의 헤더. 웹의 useHideOnScroll 과 같은 규칙이다. */
export function nextHeaderState(state: HeaderState, { contentOffset, contentSize, layoutMeasurement }: ScrollMetrics): HeaderState {
  "worklet";
  // 끝에서 튕기는 스크롤이 방향으로 읽히지 않게 내용 안으로 묶는다
  const last = contentSize.height - layoutMeasurement.height;
  const y = Math.max(0, Math.min(contentOffset.y, last));
  if (y === state.y) return state;
  const goingDown = y > state.y;
  const turn = goingDown === state.goingDown ? state.turn : state.y;
  const hidden = y > HEADER_HEIGHT && (state.hidden ? turn - y < SHOW_AFTER : y - turn > HEADER_HEIGHT);
  return { hidden, goingDown, y, turn };
}
