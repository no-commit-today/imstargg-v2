"use client";

import { RadioGroup } from "radix-ui";
import clsx from "clsx";
import { formatNumber } from "@/lib/format";
import { GameImage } from "./GameImage";

export type RoleFilterCell<V extends string = string> = {
  value: V;
  /** 역할 이름(전체 · 탱커 · 대미지 딜러 · …). */
  name: string;
  /** 역할 아이콘 24px(`icon_class_*.svg`). 전체 칸은 없다. 깨지면 img 를 빼고 자리만 남긴다. */
  iconUrl?: string | null;
  /** 승률 글자("57.7%"). 전투가 0이거나 null 이면 "–". 색을 넣지 않는다. */
  winRate: string | null;
  /** 전투 수("238전투"). */
  battles: number;
};

export type RoleFilterProps<V extends string = string> = {
  /** 칸 8개. 순서는 부르는 쪽이 역할 순서 하나로 정해 넘긴다(전체 · 탱커 · 대미지 딜러 · 어쌔신 · 저격수 · 투척수 · 컨트롤러 · 서포터). */
  cells: readonly RoleFilterCell<V>[];
  value: V;
  onValueChange: (value: V) => void;
  /** 묶음 이름. 기본 '역할'. */
  label?: string;
  className?: string;
  /** 다시 받는 중(시즌 등 조건을 바꿔 같은 통계를 받는 동안): `aria-busy`. 고르지 않은 칸의 숫자가 ink-3(CSS). */
  busy?: boolean;
};

/**
 * 역할별 승률 · 전투 수를 담은 토글 칸 묶음(README RoleFilter, 플레이어의 브롤러 화면): `div.isg-roles[role=radiogroup]`
 * 안에 `button.isg-roles__cell[role=radio][aria-checked]`. 하나만 고르고 화살표 키로 옮긴다(Radix RadioGroup).
 * 1024 미만 4열 두 줄 · 이상 8칸 한 줄은 CSS 가 정한다(data-shape 를 달지 않는다).
 */
export function RoleFilter<V extends string = string>({
  cells,
  value,
  onValueChange,
  label = "역할",
  className,
  busy,
}: RoleFilterProps<V>) {
  return (
    <RadioGroup.Root
      className={clsx("isg-roles", className)}
      aria-label={label}
      aria-busy={busy ? true : undefined}
      value={value}
      onValueChange={(next) => onValueChange(next as V)}
    >
      {cells.map((cell) => (
        <RadioGroup.Item key={cell.value} className="isg-roles__cell" value={cell.value}>
          {cell.iconUrl ? <GameImage className="isg-roles__icon" src={cell.iconUrl} alt="" /> : null}
          <span className="isg-roles__name">{cell.name}</span>
          <span className="isg-roles__wr">{cell.battles > 0 && cell.winRate != null ? cell.winRate : "–"}</span>
          <span className="isg-roles__n">{formatNumber(cell.battles)}전투</span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
