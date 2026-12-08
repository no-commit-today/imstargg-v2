"use client";

import { RadioGroup } from "radix-ui";
import clsx from "clsx";
import type { ChoiceOption } from "./SegmentedControl";

export type FilterChipsProps<V extends string = string> = {
  /** 묶음 이름(radiogroup aria-label, 예: "배틀 유형"). */
  label: string;
  value: V;
  /** 늘 펼쳐 보이는 4개 이상(2–3개는 SegmentedControl). 글자는 짧은 명사. 역할은 칩으로 두지 않는다(Select). */
  options: readonly ChoiceOption<V>[];
  onValueChange: (value: V) => void;
  className?: string;
};

/**
 * 목록을 좁히는 칩 묶음(README FilterChip): `div.isg-chips[role=radiogroup]` 안에
 * `button.isg-chip[role=radio][aria-checked]`. 하나만 고르고 화살표 키로 옮긴다(Radix RadioGroup).
 * 줄이 넘치면 다음 줄로 내려간다(CSS).
 */
export function FilterChips<V extends string = string>({
  label,
  value,
  options,
  onValueChange,
  className,
}: FilterChipsProps<V>) {
  return (
    <RadioGroup.Root
      className={clsx("isg-chips", className)}
      aria-label={label}
      value={value}
      onValueChange={(next) => onValueChange(next as V)}
    >
      {options.map((option) => (
        <RadioGroup.Item key={option.value} className="isg-chip" value={option.value}>
          {option.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
