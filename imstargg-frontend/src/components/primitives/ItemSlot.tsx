import Image from "next/image";
import { Zap } from "lucide-react";
import type { GearRarity } from "@/domains/brawler/dto";
import { basePlaceholder, type ItemKind } from "@/domains/brawler/itemPlaceholder";

interface Props {
  kind: ItemKind;
  imageUrl: string | null;
  owned: boolean;
  gearRarity?: GearRarity;
  size?: number;
  name?: string;
  ariaLabel?: string;
  /** 그림에 이름을 네이티브 툴팁(title)으로 붙인다. 창을 여는 카드는 툴팁이 창과 겹치지 않게 끈다. */
  showTitle?: boolean;
}

export default function ItemSlot({
  kind,
  imageUrl,
  owned,
  gearRarity,
  size = 24,
  name,
  ariaLabel,
  showTitle = true,
}: Props) {
  const title = showTitle ? name || undefined : undefined;

  if (kind === "buffy" && !imageUrl) {
    return (
      <span
        title={title}
        aria-label={ariaLabel}
        style={{
          width: size,
          height: size,
          display: "grid",
          placeItems: "center",
          opacity: owned ? 1 : 0.3,
          color: owned ? "#14161B" : "#8A90A0",
        }}
      >
        <Zap size={size * 0.7} strokeWidth={2.5} />
      </span>
    );
  }

  const src = imageUrl ?? basePlaceholder(kind, gearRarity);
  if (!src) return null;

  return (
    <Image
      src={src}
      alt=""
      role="img"
      width={size}
      height={size}
      unoptimized
      title={title}
      aria-label={ariaLabel}
      style={owned ? undefined : { opacity: 0.3, filter: "grayscale(1)" }}
    />
  );
}
