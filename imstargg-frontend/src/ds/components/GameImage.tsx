"use client";

import { useCallback, useState, type ImgHTMLAttributes } from "react";

type Src = string | null | undefined;

/**
 * 게임 그림을 불러오지 못하면 img 를 빼는 상태(디자인 시스템: 깨진 그림 표시를 남기지 않는다).
 * 후보를 차례로 쓰고(클럽 배지 → 고정 클럽 그림), 실패는 주소로 기억해 주소가 바뀌면 다시 시도한다.
 * 빈 문자열은 주소가 없는 것으로 본다.
 *
 * 서버가 그린 img 는 수화 전에 실패하면 error 이벤트를 React 가 받지 못한다. 붙는 순간 이미 끝났는데
 * 크기가 0 이면 주소를 다시 넣어 error 를 한 번 더 일으킨다(next/image 와 같은 방법).
 */
export function useImageFallback(...candidates: Src[]) {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const src = candidates.find((c): c is string => !!c && !failed.includes(c)) ?? null;
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (!img || !img.complete || img.naturalWidth !== 0) return;
    const attr = img.getAttribute("src");
    if (attr) img.setAttribute("src", attr);
  }, []);
  const onError = () => {
    if (src) setFailed((prev) => (prev.includes(src) ? prev : [...prev, src]));
  };
  return { src, imgProps: { ref, onError } };
}

export type GameImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "alt" | "onError"> & {
  src: Src;
  /** 이름이 옆 글자에 있으면 "" (꾸밈 그림). */
  alt: string;
};

/**
 * 감싸는 요소 없이 img 하나. 주소가 없거나 깨지면 아무것도 그리지 않는다.
 * 기본은 화면에 가까워질 때 받는다(lazy · async). 첫 화면의 큰 그림만 `loading="eager"` · `fetchPriority="high"` 로 연다.
 */
export function GameImage({ src: source, alt, loading = "lazy", decoding = "async", ...rest }: GameImageProps) {
  const { src, imgProps } = useImageFallback(source);
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element -- 게임 그림은 onError 로 빼야 해서 네이티브 img(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 4절 · DS 문서)
  return <img {...rest} {...imgProps} loading={loading} decoding={decoding} src={src} alt={alt} />;
}
