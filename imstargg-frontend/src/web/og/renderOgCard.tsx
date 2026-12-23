import { ImageResponse } from "next/og";
import { OgCard, type OgCardProps } from "./OgCard";
import { loadOgFonts } from "./loadOgFonts";
import { loadOgLogo } from "./loadOgLogo";

export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = "image/png";

/** 원시 값만 받는 OG 카드 응답. 데이터 조회는 부르는 쪽(app 의 이미지 라우트)이 한다. */
export async function renderOgCard(props: Omit<OgCardProps, "logo">): Promise<Response> {
  const [fonts, logo] = await Promise.all([loadOgFonts(), loadOgLogo()]);
  return new ImageResponse(<OgCard {...props} logo={logo} />, { ...OG_SIZE, fonts });
}
