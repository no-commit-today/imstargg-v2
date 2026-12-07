import Image from "next/image";
import type { PlayerFame } from "@/domains/player/model";
import { fameTierLabel } from "@/domains/player/fameTierLabels";
import { formatNumber } from "@/lib/format";

const FAME_CLASS =
  "font-num font-bold text-[#14161B] tabular-nums [font-variant-numeric:tabular-nums]";

export function PlayerFameTier({ fame }: { fame: PlayerFame }) {
  // 명성 점수 0 은 등급 이름이 있어도 아직 얻은 명성이 없는 것이다.
  if (fame.fame === 0) {
    return <span className="text-sm text-[#8A90A0]">아직 명성 없음</span>;
  }
  // 프론트가 모르는 등급이면 API 원문 이름을 그대로 보인다.
  const name =
    fame.tier !== null && fame.tierLevel !== null
      ? (fameTierLabel(fame.tier, fame.tierLevel) ?? fame.tierName)
      : fame.tierName;
  return (
    <div className="flex flex-col gap-0.5">
      <span className="flex items-center gap-1.5 text-sm font-semibold text-[#14161B]">
        {fame.tierImageUrl !== null && (
          <Image src={fame.tierImageUrl} alt="" width={22} height={22} unoptimized />
        )}
        <span>{name}</span>
      </span>
      <span className={FAME_CLASS}>{formatNumber(fame.fame)}</span>
    </div>
  );
}
