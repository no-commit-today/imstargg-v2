"use client";

import { useSyncExternalStore } from "react";

const MOBILE_QUERY = "(max-width: 743.98px)";

/** 지금 744 미만인가(이벤트 처리기 안에서 바로 묻는다). */
export const isMobile = () => window.matchMedia(MOBILE_QUERY).matches;

function subscribeMobile(onChange: () => void): () => void {
  const media = window.matchMedia(MOBILE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/**
 * 744 미만인가. 폭을 모르는 서버 · 수화 첫 렌더는 null 이고, 마운트 뒤 matchMedia 를 따른다. 마크업 모양은 바꾸지 않는다.
 * - home: 칸의 안내 문구 하나만 바꾼다(속성 글자는 CSS 로 바꿀 수 없다). 모를 때는 짧은 문구다.
 * - page: 검색 화면 본문 칸의 목록(최근 검색 · 미리보기)은 744 미만에서만 연다. 744 이상은 칸이 숨어 있어
 *   열면 보이지 않는 목록이 최근 검색 재검증 요청만 낸다.
 */
export function useNarrow(): boolean | null {
  return useSyncExternalStore<boolean | null>(subscribeMobile, isMobile, () => null);
}
