/**
 * 쪽 내용 폭과 좌우 거터(헤더 `isg-header__desktop` · 본문 · 하단의 시작선이 같아야 한다):
 * 1024 미만 거터 16 · 768 이상 최대 720 가운데(l-main-mobile), 1024 이상 거터 24 · 최대 1280(l-main-desktop).
 * 모든 쪽의 본문 틀과 하단이 이 글자 하나를 쓴다. 위아래 여백은 쓰는 쪽이 더한다.
 */
export const PAGE_CONTENT = "mx-auto w-full px-16 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24";
