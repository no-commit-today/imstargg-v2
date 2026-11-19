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
    return (
      <Image
        src={imageUrl}
        alt={name}
        title={name}
        width={size}
        height={size}
        unoptimized
        className={`shrink-0 rounded-md object-cover ${className}`}
        style={{ width: size, height: size }}
      />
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
