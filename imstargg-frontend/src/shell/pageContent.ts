/**
 * 쪽 내용 폭과 좌우 거터(헤더 `isg-header__desktop` · 본문 · 하단의 시작선이 같아야 한다):
 * 744 미만 거터 16(l-main-mobile), 744 이상 거터 24 · 최대 1280(l-main-desktop).
 * 모든 쪽의 본문 틀과 하단이 이 글자 하나를 쓴다. 위아래 여백은 쓰는 쪽이 더한다.
 */
export const PAGE_CONTENT = "mx-auto w-full px-16 md:max-w-(--content-max) md:px-24";

/** 본문 맨 위 경로 줄의 링크. 글자는 작은 줄 그대로이고, 손가락으로 쓰는 기기에서는 누르는 자리만 위아래 15 · 좌우 4 넓힌다(글자 상자 15 + 30 ≥ 44). */
export const CRUMB_LINK =
  "relative text-ink-2 pointer-coarse:after:absolute pointer-coarse:after:-inset-x-4 pointer-coarse:after:-inset-y-15 pointer-coarse:after:content-['']";
