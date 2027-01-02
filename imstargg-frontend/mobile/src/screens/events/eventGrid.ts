export const GRID_GAP = 8;

/** 카드의 띠에서 이름 밖의 것: 왼쪽 6 · 아이콘 16 · 사이 4 · 오른쪽 8. */
export const BESIDE_NAME = 34;
/** 1배에서 잰 여섯 글자 맵 이름('플라잉 판타지')의 폭 65 와, 안드로이드가 글자 크기를 px 로 올림해 늘어나는 1. */
const SIX_LETTERS = 66;
/** 시안의 가장 좁은 카드. */
const NARROWEST = 104;

/** 한 줄에 놓는 카드의 수. 글자를 키워 여섯 글자 맵 이름이 들지 않으면 줄인다. */
export function columnsOf(width: number, scale: number): number {
  const narrowest = Math.max(NARROWEST, BESIDE_NAME + SIX_LETTERS * scale);
  return Math.max(1, Math.floor((width + GRID_GAP) / (narrowest + GRID_GAP)));
}

/** 카드 하나의 폭. 기기는 폭을 32비트로 더해 똑 나눈 값이 한 줄을 넘을 때가 있어, 보이지 않을 만큼 덜어 둔다. */
export const cardWidth = (width: number, columns: number): number => (width - GRID_GAP * (columns - 1)) / columns - 0.01;
