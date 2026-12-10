"use client";

import { RadioGroup } from "radix-ui";
import clsx from "clsx";

export type ChoiceOption<V extends string = string> = { value: V; label: string };

export type SegmentedControlProps<V extends string = string> = {
  /** 묶음 이름(radiogroup aria-label, 예: "전투 유형"). */
  label: string;
  value: V;
  /** 2–3개. 4개 이상이면 FilterChips, 긴 목록은 Select. 글자는 짧은 명사 하나. */
  options: readonly ChoiceOption<V>[];
  onValueChange: (value: V) => void;
  /** 1024 미만에서 줄 폭을 채우고 칸을 똑같이 나눈다(`isg-seg--fill`). */
  fill?: boolean;
  className?: string;
};

/**
 * 둘이나 셋 중 하나를 고르는 칸 묶음(README SegmentedControl): `div.isg-seg[role=radiogroup]` 안에
 * `button.isg-seg__opt[role=radio][aria-checked]`. Radix RadioGroup 이라 화살표로 옮기면 그 칸을 고른다.
 * 주소가 바뀌는 이동에는 쓰지 않는다(Tabs).
 */
export function SegmentedControl<V extends string = string>({
  label,
  value,
  options,
  onValueChange,
  fill,
  className,
}: SegmentedControlProps<V>) {
  return (
    <RadioGroup.Root
      className={clsx("isg-seg", fill && "isg-seg--fill", className)}
      aria-label={label}
      value={value}
      onValueChange={(next) => onValueChange(next as V)}
    >
      {options.map((option) => (
        <RadioGroup.Item key={option.value} className="isg-seg__opt" value={option.value}>
          {option.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
