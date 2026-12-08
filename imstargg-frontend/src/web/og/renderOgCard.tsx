import { ImageResponse } from "next/og";
import { OgCard, type OgCardProps } from "./OgCard";
import { loadOgFonts } from "./loadOgFonts";

export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = "image/png";

/** 원시 값만 받는 OG 카드 응답. 데이터 조회는 부르는 쪽(app 의 이미지 라우트)이 한다. */
export async function renderOgCard(props: OgCardProps): Promise<Response> {
  const fonts = await loadOgFonts();
  return new ImageResponse(<OgCard {...props} />, { ...OG_SIZE, fonts });
}
