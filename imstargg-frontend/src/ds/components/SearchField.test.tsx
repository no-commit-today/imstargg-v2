import { createRef, useState, type ComponentProps, type FormEvent, type KeyboardEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SearchField } from "./SearchField";

type HarnessProps = Omit<ComponentProps<typeof SearchField>, "value" | "onValueChange" | "label" | "placeholder"> & {
  initial?: string;
  onValueChange?: (value: string) => void;
};

function Harness({ initial = "", onValueChange, ...rest }: HarnessProps) {
  const [value, setValue] = useState(initial);
  return (
    <SearchField
      label="통합 검색"
      placeholder="#태그 · 플레이어 · 클럽 · 브롤러 · 맵"
      {...rest}
      value={value}
      onValueChange={(next) => {
        onValueChange?.(next);
        setValue(next);
      }}
    />
  );
}

describe("SearchField — 넣는 것", () => {
  it("label.isg-search 안에 search 아이콘(아이콘 칸 span.isg-iconswap) · input.isg-search__input[type=search]", () => {
    render(<Harness />);
    const input = screen.getByRole("searchbox", { name: "통합 검색" });
    expect(input).toHaveClass("isg-search__input");
    expect(input).toHaveAttribute("type", "search");
    expect(input).toHaveAttribute("placeholder", "#태그 · 플레이어 · 클럽 · 브롤러 · 맵");
    const root = input.parentElement!;
    expect(root.tagName.toLowerCase()).toBe("label");
    expect(root).toHaveClass("isg-search");
    expect(root).not.toHaveClass("isg-search--onheader");
    expect(root).not.toHaveAttribute("aria-busy");
    // 대기 때 진행 아이콘이 같은 칸에 겹치도록 앞 아이콘은 늘 isg-iconswap 안에 둔다(README SearchField)
    const swap = root.firstElementChild!;
    expect(swap.tagName.toLowerCase()).toBe("span");
    expect(swap).toHaveClass("isg-iconswap");
    expect(swap.children).toHaveLength(1);
    const icon = swap.firstElementChild!;
    expect(icon.tagName.toLowerCase()).toBe("svg");
    expect(icon).toHaveClass("isg-icon", "lucide-search");
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(swap.nextElementSibling).toBe(input);
  });

  it("busy 면 label 에 aria-busy=true, 앞 아이콘 칸에 search 아이콘을 남긴 채 진행 아이콘(isg-icon--pending)을 더한다", () => {
    render(<Harness initial="콜트" busy />);
    const input = screen.getByRole("searchbox", { name: "통합 검색" });
    const root = input.parentElement!;
    expect(root).toHaveAttribute("aria-busy", "true");
    const swap = root.firstElementChild!;
    expect(swap).toHaveClass("isg-iconswap");
    const [search, loader] = Array.from(swap.children);
    expect(search).toHaveClass("isg-icon", "lucide-search");
    expect(search).not.toHaveClass("isg-icon--pending");
    expect(loader).toHaveClass("isg-icon", "isg-icon--pending", "lucide-loader-circle");
    expect(loader).toHaveAttribute("aria-hidden", "true");
    // 입력은 그대로 받는다
    expect(input).toBeEnabled();
    expect(input).toHaveValue("콜트");
  });

  it("busy 가 풀리면 aria-busy 와 진행 아이콘이 바로 빠진다", () => {
    const { rerender } = render(<Harness busy />);
    rerender(<Harness busy={false} />);
    const root = screen.getByRole("searchbox", { name: "통합 검색" }).parentElement!;
    expect(root).not.toHaveAttribute("aria-busy");
    expect(root.querySelector(".isg-icon--pending")).toBeNull();
    expect(root.querySelector(".isg-iconswap > .lucide-search")).not.toBeNull();
  });

  it("값이 비면 지우기 버튼이 없다", () => {
    render(<Harness />);
    expect(screen.queryByRole("button", { name: "지우기" })).toBeNull();
  });

  it("값이 있으면 입력 뒤에 button.isg-search__clear(x 아이콘)가 선다", () => {
    render(<Harness initial="콜트" />);
    const input = screen.getByRole("searchbox", { name: "통합 검색" });
    const clear = screen.getByRole("button", { name: "지우기" });
    expect(clear).toHaveClass("isg-search__clear", "isg-btn", "isg-btn--icon");
    expect(clear).toHaveAttribute("type", "button");
    expect(input.nextElementSibling).toBe(clear);
    const icon = clear.querySelector("svg");
    expect(icon).toHaveClass("isg-icon", "lucide-x");
    expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  it("입력하면 onValueChange 로 알리고 지우기 버튼이 나타난다", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);
    const input = screen.getByRole("searchbox", { name: "통합 검색" });
    await user.type(input, "콜트");
    expect(onValueChange).toHaveBeenLastCalledWith("콜트");
    expect(input).toHaveValue("콜트");
    expect(screen.getByRole("button", { name: "지우기" })).toBeInTheDocument();
  });

  it("지우기를 누르면 값을 비우고 버튼이 사라지며 포커스는 입력으로 돌아간다", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness initial="콜트" onValueChange={onValueChange} />);
    await user.click(screen.getByRole("button", { name: "지우기" }));
    expect(onValueChange).toHaveBeenLastCalledWith("");
    const input = screen.getByRole("searchbox", { name: "통합 검색" });
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
    expect(screen.queryByRole("button", { name: "지우기" })).toBeNull();
  });

  it("clearable={false} 면 값이 있어도 지우기 버튼이 없다(게임에 없는 태그 화면의 검색 칸)", () => {
    render(<Harness initial="#2YQ8L0CC" clearable={false} />);
    expect(screen.queryByRole("button", { name: "지우기" })).toBeNull();
  });

  it("헤더 위에서는 isg-search--onheader, 자리 클래스는 label 에 더한다", () => {
    render(<Harness onHeader className="isg-header__search" />);
    const root = screen.getByRole("searchbox").parentElement!;
    expect(root).toHaveClass("isg-search", "isg-search--onheader", "isg-header__search");
  });
});

describe("SearchField — 제출", () => {
  it("Enter 로 onSubmit(값)", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness initial="콜트" onSubmit={onSubmit} />);
    await user.type(screen.getByRole("searchbox"), "{Enter}");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith("콜트");
  });

  it("한글 조합 중의 Enter 는 제출하지 않는다(조합을 끝내는 Enter)", () => {
    const onSubmit = vi.fn();
    render(<Harness initial="콜" onSubmit={onSubmit} />);
    const input = screen.getByRole("searchbox");
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("Chrome 한글 IME 순서(한 번 누른 Enter 가 조합 중 keydown → 조합 끝난 keydown 둘로 온다)는 한 번만 제출한다", () => {
    const onSubmit = vi.fn();
    render(<Harness initial="콜트" onSubmit={onSubmit} />);
    const input = screen.getByRole("searchbox");
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    fireEvent.compositionEnd(input);
    fireEvent.keyDown(input, { key: "Enter", isComposing: false });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith("콜트");
  });

  it("옛 Safari 순서(compositionend 뒤 조합 아닌 keydown 하나)도 조합을 마친 글자로 한 번 제출한다", () => {
    const onSubmit = vi.fn();
    render(<Harness initial="콜트" onSubmit={onSubmit} />);
    const input = screen.getByRole("searchbox");
    fireEvent.compositionStart(input);
    fireEvent.compositionEnd(input);
    fireEvent.keyDown(input, { key: "Enter", isComposing: false });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith("콜트");
  });

  it("부르는 쪽 onKeyDown 이 먼저 받고, 기본 동작을 막으면(드롭다운의 Enter) 제출하지 않는다", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onKeyDown = vi.fn((e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") e.preventDefault();
    });
    render(<Harness initial="콜트" onSubmit={onSubmit} onKeyDown={onKeyDown} />);
    await user.type(screen.getByRole("searchbox"), "{Enter}");
    expect(onKeyDown).toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("onSubmit 이 없으면 Enter 는 감싼 form 의 제출로 간다", async () => {
    const user = userEvent.setup();
    const onFormSubmit = vi.fn((e: FormEvent) => e.preventDefault());
    render(
      <form role="search" aria-label="태그 다시 검색" onSubmit={onFormSubmit}>
        <Harness initial="#2YQ8L0CC" clearable={false} />
        <button type="submit">다시 검색</button>
      </form>,
    );
    await user.type(screen.getByRole("searchbox"), "{Enter}");
    expect(onFormSubmit).toHaveBeenCalledTimes(1);
  });
});

describe("SearchField — 입력 속성 넘기기", () => {
  it("ref 와 결과 목록 · 단축키 속성을 input 에 넘긴다", () => {
    const ref = createRef<HTMLInputElement>();
    render(<Harness ref={ref} aria-controls="search-results" aria-expanded={true} aria-keyshortcuts="/" />);
    const input = screen.getByRole("searchbox");
    expect(ref.current).toBe(input);
    expect(input).toHaveAttribute("aria-controls", "search-results");
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(input).toHaveAttribute("aria-keyshortcuts", "/");
  });
});
