import localFont from "next/font/local";

/** 게임 결 글자(브롤러 이름 · 모드 띠)만 쓴다. 그 글자가 없는 쪽에서 미리 받지 않게 preload 를 끈다. */
export const koBrawl = localFont({
  src: "./fonts/KoBrawlGothic-subset.woff2",
  weight: "500",
  variable: "--font-kobrawl",
  display: "swap",
  preload: false,
});

export const pretendard = localFont({
  src: "./fonts/PretendardVariable-subset.woff2",
  weight: "45 930",
  variable: "--font-pretendard",
  display: "swap",
});
