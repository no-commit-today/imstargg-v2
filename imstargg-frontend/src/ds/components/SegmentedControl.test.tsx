import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SegmentedControl } from "./SegmentedControl";

const TYPES = [
  { value: "trophy", label: "트로피전" },
  { value: "ranked", label: "경쟁전" },
] as const;

type Type = (typeof TYPES)[number]["value"];

function Harness({ onValueChange }: { onValueChange?: (v: Type) => void }) {
  const [value, setValue] = useState<Type>("trophy");
  return (
    <SegmentedControl
      label="전투 유형"
      value={value}
      options={TYPES}
      onValueChange={(next) => {
        onValueChange?.(next);
        setValue(next);
      }}
    />
  );
}

describe("SegmentedControl", () => {
  it("fill 이면 isg-seg--fill(1024 미만에서 줄 폭을 채운다)", () => {
    render(<SegmentedControl label="보기 전환" value="a" options={[{ value: "a", label: "멤버" }, { value: "b", label: "분포" }]} onValueChange={() => {}} fill />);
    expect(screen.getByRole("radiogroup", { name: "보기 전환" })).toHaveClass("isg-seg", "isg-seg--fill");
  });

  it("div.isg-seg[role=radiogroup][aria-label] 안에 button.isg-seg__opt[role=radio][aria-checked]", () => {
    render(<Harness />);
    const group = screen.getByRole("radiogroup", { name: "전투 유형" });
    expect(group.tagName.toLowerCase()).toBe("div");
    expect(group).toHaveClass("isg-seg");
    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.textContent)).toEqual(["트로피전", "경쟁전"]);
    for (const r of radios) {
      expect(r.tagName.toLowerCase()).toBe("button");
      expect(r).toHaveClass("isg-seg__opt");
      expect(r).toHaveAttribute("type", "button");
      expect(r.parentElement).toBe(group);
    }
    expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual(["true", "false"]);
  });

  it("SegmentedControl: 화살표로 다음 항목이 checked", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);
    await user.tab();
    expect(screen.getByRole("radio", { name: "트로피전" })).toHaveFocus();
    // Radix 는 화살표 키가 눌린 동안 포커스가 옮겨 간 칸을 고른다(RovingFocus 가 다음 틱에 포커스를 옮긴다). 실제 키처럼 누른 채로 본다.
    await user.keyboard("{ArrowRight>}");
    const ranked = screen.getByRole("radio", { name: "경쟁전" });
    expect(ranked).toHaveFocus();
    expect(ranked).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "트로피전" })).toHaveAttribute("aria-checked", "false");
    expect(onValueChange).toHaveBeenCalledWith("ranked");
  });

  it("누르면 그 칸이 checked, 고른 칸 하나만 Tab 순서에 있다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("radio", { name: "경쟁전" }));
    expect(screen.getByRole("radio", { name: "경쟁전" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "트로피전" })).toHaveAttribute("tabindex", "-1");
  });

  it("className 은 묶음에 더한다", () => {
    render(<SegmentedControl label="유형" value="a" options={[{ value: "a", label: "가" }]} onValueChange={() => {}} className="extra" />);
    expect(screen.getByRole("radiogroup")).toHaveClass("isg-seg", "extra");
  });
});
