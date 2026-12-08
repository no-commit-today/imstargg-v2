import clsx from "clsx";
import { UltraCells } from "./UltraCells";

/** `data-rarity` 값. 서비스 희귀도와의 대응(STARTING_BRAWLER → starting …)은 BrawlerAvatar README 표대로 부르는 쪽이 한다. */
export const RARITIES = ["starting", "rare", "super-rare", "epic", "mythic", "legendary", "ultra"] as const;
export type Rarity = (typeof RARITIES)[number];

const RARITY_NAME: Record<Rarity, string> = {
  starting: "기본",
  rare: "희귀",
  "super-rare": "초희귀",
  epic: "영웅",
  mythic: "신화",
  legendary: "전설",
  ultra: "울트라 전설",
};

export type RarityLabelProps = { rarity: Rarity; className?: string };

/** 희귀도를 색 칸과 이름으로 보이는 표시(README RarityLabel). 이름은 면 위 ink 글자다. */
export function RarityLabel({ rarity, className }: RarityLabelProps) {
  return (
    <span className={clsx("isg-rarity", className)} data-rarity={rarity}>
      <span className="isg-rarity__swatch" aria-hidden="true">
        {rarity === "ultra" ? <UltraCells cols={2} rows={2} /> : null}
      </span>
      {RARITY_NAME[rarity]}
    </span>
  );
}
