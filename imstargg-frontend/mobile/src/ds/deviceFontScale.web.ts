// 화면을 옮기면 주소에서 사라지므로 처음 연 주소의 값을 쓴다.
const opened = Number(new URLSearchParams(window.location.search).get("font-scale")) || 1;

/** 브라우저에는 기기의 글자 크기 설정이 없다. 미리보기 주소에 ?font-scale=1.3 을 붙여 흉내 낸다. */
export const useDeviceFontScale = () => opened;
