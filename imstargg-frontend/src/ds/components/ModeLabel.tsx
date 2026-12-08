import clsx from "clsx";
import { GameImage } from "./GameImage";

/** 색을 정한 모드의 `data-mode` 키(README ModeLabel). 5대5 · 2대2 같은 같은 모드의 다른 판도 같은 키다. */
export const MODE_KEYS = [
  "gem-grab",
  "heist",
  "bounty",
  "brawl-ball",
  "showdown",
  "hot-zone",
  "knockout",
  "brawl-hockey",
  "clean-out",
] as const;
export type ModeKey = (typeof MODE_KEYS)[number];

export function isModeKey(value: unknown): value is ModeKey {
  return typeof value === "string" && (MODE_KEYS as readonly string[]).includes(value);
}

/**
 * `data-mode` 속성. 아홉 키가 아니면 달지 않는다 — 그 밖의 모드는 `mode-other` 회색이고
 * 이벤트 카드는 `:not([data-mode])` 로 바탕을 섞지 않는다.
 */
export function modeAttr(mode: ModeKey | null | undefined): { "data-mode"?: ModeKey } {
  return isModeKey(mode) ? { "data-mode": mode } : {};
}

export type ModeLabelProps = {
  /** band: 이벤트 카드 맨 위 띠. tile: 상세 머리 · 표 · 목록 행의 작은 칸. */
  variant: "band" | "tile";
  mode?: ModeKey | null;
  /** 모드 이름. */
  name: string;
  /** 모드 그림. 띠 16 · 20px, 작은 칸 18px(CSS). */
  iconUrl?: string | null;
  /** 띠의 둘째 줄(이벤트 카드의 맵 이름). */
  sub?: string | null;
  className?: string;
};

/** 게임 모드를 모드 색과 이름으로 보이는 표시. 그림이 깨지면 img 만 뺀다. */
export function ModeLabel({ variant, mode, name, iconUrl, sub, className }: ModeLabelProps) {
  if (variant === "tile") {
    return (
      <span className={clsx("isg-mode", "isg-mode--tile", className)} {...modeAttr(mode)}>
        <span className="isg-mode__tile" aria-hidden="true">
          <GameImage src={iconUrl} alt="" />
        </span>
        <span>{name}</span>
      </span>
    );
  }
  return (
    <span className={clsx("isg-mode", "isg-mode--band", className)} {...modeAttr(mode)}>
      <GameImage src={iconUrl} alt="" />
      <span>{name}</span>
      {sub ? <span className="isg-mode__sub">{sub}</span> : null}
    </span>
  );
}
