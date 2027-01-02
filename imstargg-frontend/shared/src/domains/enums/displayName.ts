/**
 * 게임이 이름에 섞어 주는 색 코드: 여는 쪽 `<c5>` · 닫는 쪽 `</c>`. 짝이 깨져도 따로 지운다.
 * 운영 랭킹에서 본 여는 쪽은 `<c0>`~`<c9>` 뿐이다. 16진 색(여섯 · 여덟 자리)까지만 더 받고,
 * `<cafe>` 처럼 c 로 시작하는 낱말을 꺾쇠로 감싼 이름은 지우지 않는다.
 */
const COLOR_CODE = /<c(?:\d*|[0-9a-f]{6}|[0-9a-f]{8})>|<\/c>/gi;

/**
 * 화면에 보일 플레이어 · 클럽 이름. 색 코드를 지우고, 태그를 받았는데 보이는 글자가 없으면(전각 공백 · 한글 채움 문자만으로
 * 지은 이름) 빈 줄 · 빈 aria-label 대신 태그를 돌려준다. 그 밖의 공백 · 글자는 원문 그대로 둔다.
 */
export function displayName(name: string, tag?: string): string {
  const display = name.replace(COLOR_CODE, "");
  if (tag === undefined) return display;
  // 공백류와 폭 없는 · 채움 문자(한글 채움, 점자 빈칸, 폭 없는 공백 · 결합자 · 방향 표시, 보이지 않는 연산자, BOM, 줄표 힌트, 몽골 모음 구분자)
  return /^[\s\u3164\u115F\u1160\uFFA0\u2800\u200B-\u200F\u2060-\u2064\uFEFF\u00AD\u180E]*$/.test(display) ? tag : display;
}
