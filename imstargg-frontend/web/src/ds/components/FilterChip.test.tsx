import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FilterChips } from "./FilterChip";

const BATTLE_TYPES = [
  { value: "all", label: "전체" },
  { value: "trophy", label: "트로피전" },
  { value: "ranked", label: "경쟁전" },
  { value: "friendly", label: "친선" },
  { value: "etc", label: "기타" },
];

function Harness({ onValueChange }: { onValueChange?: (v: string) => void }) {
  const [value, setValue] = useState("all");
  return (
    <FilterChips
      label="배틀 유형"
      value={value}
      options={BATTLE_TYPES}
      onValueChange={(next) => {
        onValueChange?.(next);
        setValue(next);
      }}
    />
  );
}

describe("FilterChips", () => {
  it("div.isg-chips[role=radiogroup][aria-label] 안에 button.isg-chip[role=radio][aria-checked]", () => {
    render(<Harness />);
    const group = screen.getByRole("radiogroup", { name: "배틀 유형" });
    expect(group.tagName.toLowerCase()).toBe("div");
    expect(group).toHaveClass("isg-chips");
    const chips = screen.getAllByRole("radio");
    expect(chips.map((c) => c.textContent)).toEqual(["전체", "트로피전", "경쟁전", "친선", "기타"]);
    for (const c of chips) {
      expect(c.tagName.toLowerCase()).toBe("button");
      expect(c).toHaveClass("isg-chip");
      expect(c).toHaveAttribute("type", "button");
      expect(c.parentElement).toBe(group);
    }
    expect(chips.map((c) => c.getAttribute("aria-checked"))).toEqual(["true", "false", "false", "false", "false"]);
  });

  it("화살표 키로 옮기며 하나만 고른다(끝에서 처음으로 돈다)", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);
    await user.tab();
    // Radix 는 화살표 키가 눌린 동안 포커스가 옮겨 간 칸을 고른다(RovingFocus 가 다음 틱에 포커스를 옮긴다). 실제 키처럼 누른 채로 본다.
    await user.keyboard("{ArrowLeft>}");
    const etc = screen.getByRole("radio", { name: "기타" });
    expect(etc).toHaveFocus();
    expect(etc).toHaveAttribute("aria-checked", "true");
    expect(onValueChange).toHaveBeenLastCalledWith("etc");
    await user.keyboard("{/ArrowLeft}{ArrowRight>}");
    expect(screen.getByRole("radio", { name: "전체" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getAllByRole("radio").filter((c) => c.getAttribute("aria-checked") === "true")).toHaveLength(1);
  });

  it("누르면 그 칩을 고른다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("radio", { name: "친선" }));
    expect(screen.getByRole("radio", { name: "친선" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "전체" })).toHaveAttribute("aria-checked", "false");
  });
});
