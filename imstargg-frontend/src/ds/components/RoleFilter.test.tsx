import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RoleFilter, type RoleFilterCell } from "./RoleFilter";

const icon = (name: string) => `/assets/icon_class_${name}.svg`;

const CELLS: RoleFilterCell[] = [
  { value: "all", name: "전체", winRate: "57.7%", battles: 679 },
  { value: "tank", name: "탱커", iconUrl: icon("tank"), winRate: "52.4%", battles: 126 },
  { value: "damage", name: "대미지 딜러", iconUrl: icon("damage"), winRate: "61.3%", battles: 1238 },
  { value: "assassin", name: "어쌔신", iconUrl: icon("assassin"), winRate: "45.5%", battles: 33 },
  { value: "marksman", name: "저격수", iconUrl: icon("marksman"), winRate: "59.8%", battles: 132 },
  { value: "artillery", name: "투척수", iconUrl: icon("artillery"), winRate: null, battles: 0 },
  { value: "controller", name: "컨트롤러", iconUrl: icon("controller"), winRate: "57.5%", battles: 40 },
  { value: "support", name: "서포터", iconUrl: icon("support"), winRate: "57.3%", battles: 110 },
];

function Harness({ onValueChange, busy }: { onValueChange?: (v: string) => void; busy?: boolean }) {
  const [value, setValue] = useState("all");
  return (
    <RoleFilter
      value={value}
      cells={CELLS}
      busy={busy}
      onValueChange={(next) => {
        onValueChange?.(next);
        setValue(next);
      }}
    />
  );
}

describe("RoleFilter", () => {
  it("div.isg-roles[role=radiogroup][aria-label=역할] 안에 button.isg-roles__cell[role=radio][aria-checked] 8칸, data-shape 없음", () => {
    render(<Harness />);
    const group = screen.getByRole("radiogroup", { name: "역할" });
    expect(group).toHaveClass("isg-roles");
    expect(group).not.toHaveAttribute("data-shape");
    expect(group).not.toHaveAttribute("aria-busy");
    const cells = screen.getAllByRole("radio");
    expect(cells).toHaveLength(8);
    for (const c of cells) {
      expect(c.tagName.toLowerCase()).toBe("button");
      expect(c).toHaveClass("isg-roles__cell");
      expect(c).toHaveAttribute("type", "button");
    }
    expect(cells.map((c) => c.getAttribute("aria-checked"))).toEqual(["true", ...Array(7).fill("false")]);
  });

  it("다시 받는 중(busy)이면 묶음에 aria-busy=true, 칸은 그대로 고를 수 있다", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness busy onValueChange={onValueChange} />);
    const group = screen.getByRole("radiogroup", { name: "역할" });
    expect(group).toHaveClass("isg-roles");
    expect(group).toHaveAttribute("aria-busy", "true");
    await user.click(screen.getByRole("radio", { name: /탱커/ }));
    expect(onValueChange).toHaveBeenCalledWith("tank");
  });

  it("칸 안: 아이콘 img.isg-roles__icon[alt=''](전체 칸은 없음) · 이름 · 승률 · 'N전투'", () => {
    render(<Harness />);
    const [all, tank, damage] = screen.getAllByRole("radio");
    expect(all.querySelector("img")).toBeNull();
    expect(all.querySelector(".isg-roles__name")).toHaveTextContent("전체");

    const img = tank.querySelector("img")!;
    expect(img).toHaveClass("isg-roles__icon");
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("src", icon("tank"));
    expect(Array.from(tank.children).map((el) => el.className)).toEqual([
      "isg-roles__icon",
      "isg-roles__name",
      "isg-roles__wr",
      "isg-roles__n",
    ]);
    expect(tank.querySelector(".isg-roles__wr")).toHaveTextContent("52.4%");
    expect(tank.querySelector(".isg-roles__n")).toHaveTextContent("126전투");
    expect(damage.querySelector(".isg-roles__n")).toHaveTextContent("1,238전투");
  });

  it("전투가 0이면 승률은 '–'", () => {
    render(<Harness />);
    const artillery = screen.getAllByRole("radio")[5];
    expect(artillery.querySelector(".isg-roles__wr")).toHaveTextContent("–");
    expect(artillery.querySelector(".isg-roles__n")).toHaveTextContent("0전투");
  });

  it("그림을 불러오지 못하면 img 를 빼고 자리만 남긴다", () => {
    render(<Harness />);
    const tank = screen.getAllByRole("radio")[1];
    fireEvent.error(tank.querySelector("img")!);
    expect(tank.querySelector("img")).toBeNull();
    expect(tank.querySelector(".isg-roles__name")).toHaveTextContent("탱커");
  });

  it("화살표 키로 옮기며 하나만 고른다", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);
    await user.tab();
    // Radix 는 화살표 키가 눌린 동안 포커스가 옮겨 간 칸을 고른다(RovingFocus 가 다음 틱에 포커스를 옮긴다). 실제 키처럼 누른 채로 본다.
    await user.keyboard("{ArrowRight>}");
    const tank = screen.getAllByRole("radio")[1];
    expect(tank).toHaveFocus();
    expect(tank).toHaveAttribute("aria-checked", "true");
    expect(onValueChange).toHaveBeenCalledWith("tank");
    expect(screen.getAllByRole("radio").filter((c) => c.getAttribute("aria-checked") === "true")).toHaveLength(1);
  });

  it("누르면 그 역할을 고른다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const support = screen.getAllByRole("radio")[7];
    await user.click(support);
    expect(support).toHaveAttribute("aria-checked", "true");
  });
});
