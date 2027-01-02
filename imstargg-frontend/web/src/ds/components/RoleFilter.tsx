"use client";

import { useRef } from "react";
import { RadioGroup } from "radix-ui";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { GameImage } from "./GameImage";

export type RoleFilterCell<V extends string = string> = {
  value: V;
  /** 역할 이름(전체 · 탱커 · 대미지 딜러 · …). */
  name: string;
  /** 접힌 줄에서 쓰는 이름(전체 칸의 "전체 역할"). 없으면 name. */
  lineName?: string;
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
  /** 다시 받는 중(시즌 등 조건을 바꿔 같은 통계를 받는 동안): `aria-busy`. 고르지 않은 칸과 접힌 줄의 숫자가 ink-3(CSS). */
  busy?: boolean;
};

/** 승률 글자. 전투가 0이면 "–". */
const winRateText = ({ battles, winRate }: RoleFilterCell) => (battles > 0 && winRate != null ? winRate : "–");

/**
 * 역할별 승률 · 전투 수를 담은 토글 칸 묶음(README RoleFilter, 플레이어의 브롤러 화면): `div.isg-roles[role=radiogroup]`
 * 안에 `button.isg-roles__cell[role=radio][aria-checked]`. 하나만 고르고 화살표 키로 옮긴다(Radix RadioGroup).
 * 744 미만은 고른 역할 한 줄(`details.isg-rolefold__line`)로 접혀 있고 누르면 4열 두 줄이 펼쳐진다. 이상은 줄 없이 8칸 한 줄이다.
 * 접힘은 닫힌 줄 뒤의 칸을 CSS 가 숨기는 것이라 화면이 폭을 재지 않는다(data-shape 도 달지 않는다).
 */
export function RoleFilter<V extends string = string>({
  cells,
  value,
  onValueChange,
  label = "역할",
  className,
  busy,
}: RoleFilterProps<V>) {
  const lineRef = useRef<HTMLDetailsElement>(null);
  // Radix 는 화살표로 포커스가 옮겨 간 칸에도 click() 을 부른다: 화살표가 눌려 있는지로 누름 · Space 와 가른다.
  const arrowPressed = useRef(false);
  const selected = cells.find((cell) => cell.value === value);

  /** 고르면(이미 고른 칸이어도) 접고, 칸이 숨기 전에 포커스를 줄로 옮긴다. 줄이 보이지 않는 744 이상에서는 옮겨지지 않는다. */
  const fold = () => {
    const line = lineRef.current;
    if (arrowPressed.current || !line?.open) return;
    line.open = false;
    line.querySelector("summary")?.focus();
  };

  return (
    <div className={clsx("isg-rolefold", className)}>
      {selected ? (
        <details ref={lineRef} className="isg-rolefold__line">
          <summary>
            <span className="isg-sr">{label} </span>
            <span className="isg-rolefold__name">{selected.lineName ?? selected.name}</span>
            <span className="isg-rolefold__wr">{winRateText(selected)}</span>
            <span className="isg-rolefold__n">{formatNumber(selected.battles)}전투</span>
            <ChevronDown className="isg-icon" aria-hidden="true" />
          </summary>
        </details>
      ) : null}
      <RadioGroup.Root
        className="isg-roles"
        aria-label={label}
        aria-busy={busy ? true : undefined}
        value={value}
        onValueChange={(next) => onValueChange(next as V)}
        onKeyDown={(e) => {
          arrowPressed.current = e.key.startsWith("Arrow");
        }}
        onKeyUp={() => {
          arrowPressed.current = false;
        }}
        // 떼는 것을 놓친 화살표(누른 채 다른 창으로 감)가 다음 누름을 막지 않게.
        onPointerDown={() => {
          arrowPressed.current = false;
        }}
      >
        {cells.map((cell) => (
          <RadioGroup.Item key={cell.value} className="isg-roles__cell" value={cell.value} onClick={fold}>
            {cell.iconUrl ? <GameImage className="isg-roles__icon" src={cell.iconUrl} alt="" /> : null}
            <span className="isg-roles__name">{cell.name}</span>
            <span className="isg-roles__wr">{winRateText(cell)}</span>
            <span className="isg-roles__n">{formatNumber(cell.battles)}전투</span>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  );
}
