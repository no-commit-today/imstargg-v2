import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { SortDirection } from "./DataTable";
import { FilterBar, FilterSort, Filters } from "./FilterBar";

/** jsdom 은 배치를 하지 않아 크기가 0 이다. 줄의 스크롤 값을 직접 정한다. */
function setScroll(el: HTMLElement, { scrollWidth, clientWidth, scrollLeft }: Record<"scrollWidth" | "clientWidth" | "scrollLeft", number>) {
  Object.defineProperty(el, "scrollWidth", { configurable: true, value: scrollWidth });
  Object.defineProperty(el, "clientWidth", { configurable: true, value: clientWidth });
  Object.defineProperty(el, "scrollLeft", { configurable: true, writable: true, value: scrollLeft });
}

function Trigger({ children }: { children: string }) {
  return (
    <button className="isg-select" type="button">
      {children}
    </button>
  );
}

describe("FilterBar — 거르는 셀렉트 한 줄", () => {
  it("div.isg-filterbar[role=group][aria-label=거르기] 안에 받은 순서대로 둔다", () => {
    render(
      <FilterBar>
        <Trigger>트로피 1,000+</Trigger>
        <Trigger>전체 역할</Trigger>
        <Trigger>11월 11일 패치</Trigger>
      </FilterBar>,
    );
    const bar = screen.getByRole("group", { name: "거르기" });
    expect(bar.tagName.toLowerCase()).toBe("div");
    expect(bar).toHaveClass("isg-filterbar");
    expect(bar).not.toHaveAttribute("data-shape");
    expect(Array.from(bar.children).map((c) => c.textContent)).toEqual(["트로피 1,000+", "전체 역할", "11월 11일 패치"]);
  });

  it("넘치지 않으면 data-fade 가 없다", () => {
    render(
      <FilterBar>
        <Trigger>트로피 1,000+</Trigger>
      </FilterBar>,
    );
    expect(screen.getByRole("group", { name: "거르기" })).not.toHaveAttribute("data-fade");
  });

  it("넘치면 더 밀 수 있는 쪽만 data-fade(end · both · start), 넘치지 않게 되면 뗀다", () => {
    render(
      <FilterBar>
        <Trigger>트로피 1,000+</Trigger>
        <Trigger>대미지 딜러</Trigger>
      </FilterBar>,
    );
    const bar = screen.getByRole("group", { name: "거르기" });

    setScroll(bar, { scrollWidth: 500, clientWidth: 300, scrollLeft: 0 });
    fireEvent.scroll(bar);
    expect(bar).toHaveAttribute("data-fade", "end");

    setScroll(bar, { scrollWidth: 500, clientWidth: 300, scrollLeft: 100 });
    fireEvent.scroll(bar);
    expect(bar).toHaveAttribute("data-fade", "both");

    setScroll(bar, { scrollWidth: 500, clientWidth: 300, scrollLeft: 200 });
    fireEvent.scroll(bar);
    expect(bar).toHaveAttribute("data-fade", "start");

    setScroll(bar, { scrollWidth: 300, clientWidth: 300, scrollLeft: 0 });
    fireEvent(window, new Event("resize"));
    expect(bar).not.toHaveAttribute("data-fade");
  });

  it("셀렉트 값이 길어져 넘치게 되면 다시 그릴 때 흐림을 켠다", () => {
    const { rerender } = render(
      <FilterBar>
        <Trigger>전체 역할</Trigger>
      </FilterBar>,
    );
    const bar = screen.getByRole("group", { name: "거르기" });
    expect(bar).not.toHaveAttribute("data-fade");
    setScroll(bar, { scrollWidth: 420, clientWidth: 300, scrollLeft: 0 });
    rerender(
      <FilterBar>
        <Trigger>대미지 딜러</Trigger>
      </FilterBar>,
    );
    expect(bar).toHaveAttribute("data-fade", "end");
  });
});

describe("Filters — 줄 · 이름 칸 · 정렬 묶음", () => {
  it("div.isg-filters 가 줄과 이름 칸을 차례대로 감싼다", () => {
    const { container } = render(
      <Filters>
        <FilterBar>
          <Trigger>트로피 1,000+</Trigger>
        </FilterBar>
        <label className="isg-search">이름 칸</label>
      </Filters>,
    );
    const filters = container.firstElementChild!;
    expect(filters).toHaveClass("isg-filters");
    expect(filters.children[0]).toHaveClass("isg-filterbar");
    expect(filters.children[1]).toHaveClass("isg-search");
  });
});

function SortHarness({ onChange }: { onChange: (next: SortDirection) => void }) {
  const [direction, setDirection] = useState<SortDirection>("descending");
  return (
    <FilterSort
      direction={direction}
      onDirectionChange={(next) => {
        onChange(next);
        setDirection(next);
      }}
    >
      <Trigger>전투</Trigger>
    </FilterSort>
  );
}

describe("FilterSort — 정렬 묶음(셀렉트 + 방향 버튼)", () => {
  it("div.isg-filters__sort[role=group][aria-label=정렬] 안에 셀렉트 뒤 방향 버튼", () => {
    render(<SortHarness onChange={() => {}} />);
    const group = screen.getByRole("group", { name: "정렬" });
    expect(group).toHaveClass("isg-filters__sort");
    const [select, dir] = Array.from(group.children);
    expect(select.textContent).toBe("전투");
    expect(dir).toBe(screen.getByRole("button", { name: "내림차순" }));
    expect(dir).toHaveClass("isg-btn", "isg-btn--icon", "isg-filters__dir");
    expect(dir).toHaveAttribute("type", "button");
    const icons = dir.querySelectorAll("svg");
    expect(icons).toHaveLength(2);
    expect(icons[0]).toHaveClass("isg-icon", "isg-filters__dir-desc", "lucide-arrow-down-wide-narrow");
    expect(icons[1]).toHaveClass("isg-icon", "isg-filters__dir-asc", "lucide-arrow-up-narrow-wide");
    for (const icon of icons) expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  it("누름 상태 버튼: 눌림이 내림차순, 이름은 늘 '내림차순', title 은 지금 방향 낱말", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SortHarness onChange={onChange} />);
    const dir = screen.getByRole("button", { name: "내림차순" });
    expect(dir).toHaveAttribute("aria-pressed", "true");
    expect(dir).toHaveAttribute("title", "내림차순");

    await user.click(dir);
    expect(onChange).toHaveBeenLastCalledWith("ascending");
    expect(dir).toHaveAttribute("aria-pressed", "false");
    expect(dir).toHaveAttribute("title", "오름차순");
    expect(dir).toHaveAccessibleName("내림차순");

    dir.focus();
    await user.keyboard(" ");
    expect(onChange).toHaveBeenLastCalledWith("descending");
    expect(dir).toHaveAttribute("aria-pressed", "true");
    expect(dir).toHaveAttribute("title", "내림차순");
  });
});
