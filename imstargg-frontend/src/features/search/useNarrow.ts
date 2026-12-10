"use client";

import { useSyncExternalStore } from "react";

const MOBILE_QUERY = "(max-width: 1023.98px)";

/** 지금 1024 미만인가(이벤트 처리기 안에서 바로 묻는다). */
export const isMobile = () => window.matchMedia(MOBILE_QUERY).matches;

function subscribeMobile(onChange: () => void): () => void {
  const media = window.matchMedia(MOBILE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
const subscribeNothing = () => () => {};

/**
 * 1024 미만인가. 마운트 뒤 matchMedia 를 따르고 서버 · 수화 첫 렌더는 거짓(데스크탑)이다. 마크업 모양은 바꾸지 않는다.
 * - home: 칸의 안내 문구 하나만 바꾼다(속성 글자는 CSS 로 바꿀 수 없다). 정적 홈의 첫 HTML 은 데스크탑 문구다.
 * - page: 검색 화면 칸의 목록(최근 검색 · 미리보기)은 1024 미만에서만 연다. 1024 이상은 목록 자리(SearchPageSlot)가 숨어 있어
 *   열면 보이지 않는 목록이 최근 검색 재검증 요청만 낸다.
 */
export function useNarrow(enabled: boolean): boolean {
  return useSyncExternalStore(
    enabled ? subscribeMobile : subscribeNothing,
    () => enabled && isMobile(),
    () => false,
  );
}
