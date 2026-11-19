import Image from "next/image";

const FALLBACK_IMAGE = "/assets/icon_club_league_masters.webp";

interface Props {
  /** 등록된 클럽 배지의 주소. 없으면 고정 그림을 그린다. */
  imageUrl: string | null;
  size: number;
  /**
   * 그림에 그대로 붙는다. 여백·정렬처럼 표시 방식과 무관한 것만 준다. `hidden`, `sm:hidden` 같은 표시 유틸리티는
   * 전역 규칙 `img { display: block }`(app/styles/app.css)에 져서 듣지 않는다. 숨겨야 하면 감싸는 요소에 준다.
   */
  className?: string;
}

/** 클럽 배지. 배지는 세로로 조금 긴 그림이라 정사각형 자리에 비율을 지켜 그린다. */
export function ClubBadge({ imageUrl, size, className = "" }: Props) {
  return (
    <Image
      src={imageUrl ?? FALLBACK_IMAGE}
      alt=""
      width={size}
      height={size}
      unoptimized
      className={`object-contain ${className}`}
    />
  );
}
