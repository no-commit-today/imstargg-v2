import advance from "./fonts/gameAdvance.json";

/** 글자마다의 폭(1/1000). 적지 않은 글자는 모두 base 다. */
const others: Record<string, number> = advance.other;
const widthOf = (char: string) => (others[char] ?? advance.base) / 1000;

/** 게임 글꼴로 쓴 글의 폭. 글자 크기 1 일 때의 값이라 크기를 곱해 쓴다. */
export const gameTextWidth = (value: string): number => Array.from(value).reduce((sum, char) => sum + widthOf(char), 0);

/** 폭(글자 크기의 배수)에 들지 않으면 끝을 … 로 줄인다. SVG 글자는 스스로 줄이지 못한다. */
export function fitGameText(value: string, max: number): string {
  if (gameTextWidth(value) <= max) return value;
  let used = widthOf("…");
  let shown = "";
  for (const char of value) {
    used += widthOf(char);
    if (used > max) break;
    shown += char;
  }
  return `${shown}…`;
}
