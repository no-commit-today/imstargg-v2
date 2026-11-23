"use client";

import Image from "next/image";
import { useState } from "react";

interface Props {
  prestigeLevel: number;
  trophies: number;
  imageUrl?: string | null;
  size?: number;
}

const TROPHY_STEPS = [
  { min: 750, name: "골드", src: "/assets/icon_trophy_brawler_gold.webp" },
  { min: 500, name: "실버", src: "/assets/icon_trophy_brawler_silver.webp" },
  { min: 250, name: "브론즈", src: "/assets/icon_trophy_brawler_bronze.webp" },
];
const WOOD = { name: "우드", src: "/assets/icon_trophy_brawler_wood.webp" };

function resolveBadge(prestigeLevel: number, trophies: number) {
  if (prestigeLevel >= 1) {
    const tier = Math.min(prestigeLevel, 3);
    return {
      src: `/assets/icon_trophy_brawler_prestige_${tier}.webp`,
      label: `프레스티지 ${prestigeLevel}`,
      overlay: String(prestigeLevel),
    };
  }
  const step = TROPHY_STEPS.find((s) => trophies >= s.min) ?? WOOD;
  return { src: step.src, label: `${step.name} 트로피 배지`, overlay: null };
}

export default function PrestigeBadge({ prestigeLevel, trophies, imageUrl, size = 18 }: Props) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const fallback = resolveBadge(prestigeLevel, trophies);
  const registeredUrl = prestigeLevel >= 0 && prestigeLevel <= 10 && imageUrl !== failedUrl ? imageUrl : null;
  const overlay = registeredUrl ? null : fallback.overlay;
  const fontSize = overlay && overlay.length >= 2 ? size * 0.42 : size * 0.55;
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <Image
        src={registeredUrl || fallback.src}
        alt={fallback.label}
        title={fallback.label}
        width={size}
        height={size}
        className="size-full object-contain"
        unoptimized
        onError={registeredUrl ? () => setFailedUrl(registeredUrl) : undefined}
      />
      {overlay && (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            color: "#FFFFFF",
            fontFamily: "var(--font-num)",
            fontWeight: 800,
            fontSize,
            textShadow: "0 1px 2px rgba(0,0,0,0.5)",
          }}
        >
          {overlay}
        </span>
      )}
    </span>
  );
}
