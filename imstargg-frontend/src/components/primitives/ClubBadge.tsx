import Image from "next/image";

const FALLBACK_IMAGE = "/assets/icon_club_league_masters.webp";

interface Props {
  imageUrl: string | null;
  size: number;
  className?: string;
}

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
