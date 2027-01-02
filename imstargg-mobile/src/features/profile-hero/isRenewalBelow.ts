import { CONTENT_MAX } from "~/ds/Gutter";

/** 글자 1배의 폭. 아홉 자 태그 74 와 '최근 업데이트: 23시간 전' 120 이다. */
const WORDS = 194;
/** 글자를 따라 커지지 않는 폭. 태그 옆의 복사가 28 이고 남는 8 이 문구와의 틈이다. 틈 12 에 모자라는 경계 바로 아래에서는 문구가 다음 줄로 접힌다. */
const FIXED = 36;
/** 좌우 여백 32 와 얼굴 64, 그 옆의 틈 12. */
const OUTSIDE = 108;

/**
 * 갱신 버튼과 문구를 얼굴 아래 한 줄로 내리는가. 태그와 문구가 한 줄에 들지 않을 때다.
 * 이름이나 문구를 보고 정하면 갱신하는 동안 버튼이 옮겨 다니므로 화면 폭과 글자 배율만 본다.
 */
export function isRenewalBelow(width: number, scale: number): boolean {
  return WORDS * scale + FIXED > Math.min(width, CONTENT_MAX) - OUTSIDE;
}
