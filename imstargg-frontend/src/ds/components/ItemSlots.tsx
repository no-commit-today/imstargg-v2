import { Fragment, type ComponentPropsWithRef, type ReactNode } from "react";
import clsx from "clsx";
import { GameImage } from "./GameImage";

export type ItemSlot = {
  imageUrl: string | null;
  owned: boolean;
  /** 버피가 붙은 칸: 이름 끝에 '· 버피', 보유 칸은 버피 상태 그림을 쓴다. */
  buffed?: boolean;
  /** 버피 상태 그림(테두리가 버피 색으로 바뀐 게임 그림). 없으면 기본 그림. */
  buffyImageUrl?: string | null;
};

export type BuffySlot = {
  /** 버피가 붙는 아이템 종류. */
  target: "gadget" | "star-power" | "hyper-charge";
  imageUrl: string | null;
  owned: boolean;
};

export type ItemSlotsProps = {
  /** 그 브롤러에게 없는 종류는 비우거나 빼면 칸을 그리지 않는다. */
  gadgets?: readonly ItemSlot[];
  starPowers?: readonly ItemSlot[];
  hyperCharges?: readonly ItemSlot[];
  gears?: readonly ItemSlot[];
  buffies?: readonly BuffySlot[];
  /** 표 행 안의 작은 줄(아이템 20px · 버피 14px). */
  size?: "sm";
  className?: string;
};

type SlotType = "gadget" | "star-power" | "hyper-charge" | "gear" | "buffy";

const SLOT_NAME: Record<SlotType, string> = {
  gadget: "가젯",
  "star-power": "스타파워",
  "hyper-charge": "하이퍼차지",
  gear: "기어",
  buffy: "버피",
};

type Cell = { type: SlotType; label: string; owned: boolean; src: string | null };

function itemCells(type: Exclude<SlotType, "buffy">, slots: readonly ItemSlot[] | undefined): Cell[] {
  // 하이퍼차지는 0–1 칸이라 번호를 붙이지 않는다(README: '하이퍼차지 보유').
  const numbered = type !== "hyper-charge";
  return (slots ?? []).map((slot, i) => {
    // README: 버피가 붙은 '보유' 칸만 버피 상태 그림과 '· 버피'.
    const buffed = slot.owned && !!slot.buffed;
    return {
      type,
      owned: slot.owned,
      src: buffed && slot.buffyImageUrl ? slot.buffyImageUrl : slot.imageUrl,
      label:
        [numbered ? `${SLOT_NAME[type]} ${i + 1}` : SLOT_NAME[type], slot.owned ? "보유" : "미보유"].join(" ") +
        (buffed ? " · 버피" : ""),
    };
  });
}

function buffyCells(slots: readonly BuffySlot[] | undefined): Cell[] {
  return (slots ?? []).map((slot) => ({
    type: "buffy",
    owned: slot.owned,
    src: slot.imageUrl,
    label: `버피 ${SLOT_NAME[slot.target]} ${slot.owned ? "보유" : "미보유"}`,
  }));
}

/**
 * 브롤러 빌드의 칸 줄(README ItemSlots): 가젯 · 스타파워 · 하이퍼차지 · 기어 · 버피 차례,
 * 있는 종류 사이에만 구분을 둔다. 정보 창을 열 때는 `ItemSlotsButton` 으로 감싼다.
 */
export function ItemSlots({ gadgets, starPowers, hyperCharges, gears, buffies, size, className }: ItemSlotsProps) {
  const groups = [
    itemCells("gadget", gadgets),
    itemCells("star-power", starPowers),
    itemCells("hyper-charge", hyperCharges),
    itemCells("gear", gears),
    buffyCells(buffies),
  ].filter((cells) => cells.length > 0);

  return (
    <div className={clsx("isg-items", size === "sm" && "isg-items--sm", className)}>
      {groups.map((cells, g) => (
        <Fragment key={cells[0].type}>
          {g > 0 ? <span className="isg-items__sep" /> : null}
          {cells.map((cell, i) => (
            <span
              key={i}
              className="isg-item"
              data-type={cell.type}
              data-owned={cell.owned ? "true" : "false"}
              role="img"
              aria-label={cell.label}
            >
              <GameImage src={cell.src} alt="" />
            </span>
          ))}
        </Fragment>
      ))}
    </div>
  );
}

export type ItemSlotsButtonProps = Omit<ComponentPropsWithRef<"button">, "aria-label" | "children"> & {
  /** 줄 버튼의 이름("콜트 빌드 정보"). */
  label: string;
  children: ReactNode;
};

/**
 * 칸 줄 전체를 감싸 정보 창을 여는 44px 줄 버튼(`isg-items-btn`). 칸 하나하나는 누르는 대상이 아니다.
 * 나머지 속성과 ref 를 button 에 그대로 넘기므로 Radix `Popover.Trigger asChild` 로 감쌀 수 있다.
 */
export function ItemSlotsButton({ label, children, className, type = "button", ...rest }: ItemSlotsButtonProps) {
  return (
    <button
      aria-haspopup="dialog"
      {...rest}
      type={type}
      className={clsx("isg-items-btn", className)}
      aria-label={label}
    >
      {children}
    </button>
  );
}
