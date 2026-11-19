import type { CSSProperties } from "react";
import Image from "next/image";

interface Props {
  name: string;
  /** 등록된 플레이어 아이콘의 주소. 없으면 이름 첫 글자를 그린다. */
  imageUrl?: string | null;
  size?: number;
  className?: string;
}

export function PlayerAvatar({ name, imageUrl, size = 80, className = "" }: Props) {
  if (imageUrl) {
    // className 은 상자에 붙인다. 전역 CSS 의 `img { display: block }` 이 이미지에 직접 붙인
    // hidden·sm:hidden 같은 display 유틸리티를 이기므로, 숨김은 상자가 맡아야 한다.
    return (
      <div
        className={`shrink-0 overflow-hidden rounded-md ${className}`}
        style={{ width: size, height: size }}
        title={name}
      >
        <Image
          src={imageUrl}
          alt={name}
          width={size}
          height={size}
          unoptimized
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  const initial = (name ?? "?").slice(0, 1) || "?";
  const fontSize = Math.max(16, size * 0.4);
  const style: CSSProperties = { width: size, height: size, fontSize };
  return (
    <div
      className={`flex items-center justify-center rounded-md bg-gradient-to-br from-[#FFC60A] to-[#FF8A1F] font-display font-extrabold text-white ${className}`}
      style={style}
      title={name}
    >
      {initial}
    </div>
  );
}
