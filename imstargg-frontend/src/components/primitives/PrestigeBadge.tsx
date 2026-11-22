import Image from "next/image";

interface Props {
  prestigeLevel: number;
  trophies: number;
  size?: number;
}

const TROPHY_STEPS = [
  { min: 750, src: "/assets/icon_trophy_brawler_gold.webp" },
  { min: 500, src: "/assets/icon_trophy_brawler_silver.webp" },
  { min: 250, src: "/assets/icon_trophy_brawler_bronze.webp" },
  { min: 0, src: "/assets/icon_trophy_brawler_wood.webp" },
];

function resolveBadge(prestigeLevel: number, trophies: number): { src: string; overlay: string | null } {
  if (prestigeLevel >= 1) {
    const tier = Math.min(prestigeLevel, 3);
    return { src: `/assets/icon_trophy_brawler_prestige_${tier}.webp`, overlay: String(prestigeLevel) };
  }
  const step = TROPHY_STEPS.find((s) => trophies >= s.min)!;
  return { src: step.src, overlay: null };
}

export default function PrestigeBadge({ prestigeLevel, trophies, size = 18 }: Props) {
  const { src, overlay } = resolveBadge(prestigeLevel, trophies);
  const fontSize = overlay && overlay.length >= 2 ? size * 0.42 : size * 0.55;
  return (
    <span style={{ position: "relative", display: "inline-block", width: size, height: size }}>
      <Image
        src={src}
        alt=""
        role="img"
        width={size}
        height={size}
        unoptimized
      />
      {overlay && (
        <span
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
