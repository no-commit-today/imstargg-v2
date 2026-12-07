import Image from "next/image";
import type { BrawlerRole } from "@/domains/brawler/dto";
import { ROLE_META } from "@/domains/brawler/labels";
import { ROLE_LABEL_KO } from "@/domains/brawler/labels";

interface Props {
  role: BrawlerRole;
  size?: number;
}

export default function ClassIcon({ role, size = 18 }: Props) {
  const meta = ROLE_META[role];
  const iconSize = Math.round(size * 0.65);
  return (
    <span className="class-icon" style={{ width: size, height: size }}>
      <Image
        src={`/assets/${meta.icon}`}
        alt={ROLE_LABEL_KO[role]}
        width={iconSize}
        height={iconSize}
        unoptimized
        style={{ width: iconSize, height: iconSize }}
      />
    </span>
  );
}
