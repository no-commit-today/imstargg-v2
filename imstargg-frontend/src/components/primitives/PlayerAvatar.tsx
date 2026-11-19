import type { CSSProperties } from "react";
import Image from "next/image";

interface Props {
  name: string;
  imageUrl?: string | null;
  size?: number;
  className?: string;
}

export function PlayerAvatar({ name, imageUrl, size = 80, className = "" }: Props) {
  if (imageUrl) {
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
