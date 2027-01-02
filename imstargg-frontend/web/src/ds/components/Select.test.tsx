import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Select, type SelectOption } from "./Select";

const TIERS: SelectOption[] = [
  { value: "1000", label: "트로피 1,000+" },
  { value: "1500", label: "트로피 1,500+" },
  { value: "2000", label: "트로피 2,000+" },
  { value: "2500", label: "트로피 2,500+" },
];

function Harness({ initial = "1000", onValueChange }: { initial?: string; onValueChange?: (v: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <div>
      <Select
        label="티어 구간"
        value={value}
        options={TIERS}
        onValueChange={(next) => {
          onValueChange?.(next);
          setValue(next);
        }}
      />
      <button type="button">바깥</button>
    </div>
  );
}

const trigger = () => screen.getByRole("combobox", { name: /티어 구간/ });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Select — 넣는 것", () => {
  it("틀 isg-select-wrap 안의 트리거: isg-sr 이름 · isg-select__value 값 · chevron, aria-haspopup=listbox", () => {
    const { container } = render(<Harness />);
    const button = trigger();
    expect(button).toHaveClass("isg-select");
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveAttribute("aria-haspopup", "listbox");
    expect(button).toHaveAttribute("aria-expanded", "false");
    // 미리보기처럼 이름 뒤 빈칸은 isg-sr 안에 둔다(글자 사이를 띄운다)
    expect(button).toHaveAccessibleName(/^티어 구간\s*트로피 1,000\+$/);
    expect(button.parentElement).toHaveClass("isg-select-wrap");
    expect(button.parentElement).toBe(container.querySelector(".isg-select-wrap"));

    const [sr, value, icon] = Array.from(button.children);
    expect(sr).toHaveClass("isg-sr");
    expect(sr.textContent).toBe("티어 구간 ");
    expect(value).toHaveClass("isg-select__value");
    expect(value).toHaveTextContent("트로피 1,000+");
    expect(icon.tagName.toLowerCase()).toBe("svg");
    expect(icon).toHaveClass("isg-icon", "lucide-chevron-down");
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("열면 ul.isg-menu.isg-float[role=listbox] 에 li.isg-menu__opt[role=option] · id · aria-selected · check 아이콘", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(trigger());

    const list = screen.getByRole("listbox", { name: "티어 구간" });
    expect(list.tagName.toLowerCase()).toBe("ul");
    expect(list).toHaveClass("isg-menu", "isg-float");
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(trigger()).toHaveAttribute("aria-controls", list.id);

    const options = within(list).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(TIERS.map((t) => t.label));
    for (const opt of options) {
      expect(opt.tagName.toLowerCase()).toBe("li");
      expect(opt).toHaveClass("isg-menu__opt");
      expect(opt.id).not.toBe("");
      const icon = opt.querySelector("svg");
      expect(icon).toHaveClass("isg-icon", "isg-icon--sm", "lucide-check");
      expect(icon).toHaveAttribute("aria-hidden", "true");
    }
    expect(new Set(options.map((o) => o.id)).size).toBe(options.length);
    expect(options.map((o) => o.getAttribute("aria-selected"))).toEqual(["true", "false", "false", "false"]);
  });

  it("목록 최소 폭은 트리거 폭(Radix 변수)과 200px 중 큰 쪽, 맨 위 층", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(trigger());
    const list = screen.getByRole("listbox");
    expect(list.style.minWidth).toBe("max(200px, var(--radix-popover-trigger-width))");
    expect(Number(list.style.zIndex)).toBeGreaterThanOrEqual(50);
  });

  it("목록은 포털로 문서 끝에 뜬다(FilterBar 의 가로 스크롤 상자에 잘리지 않게)", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness />);
    await user.click(trigger());
    expect(container.contains(screen.getByRole("listbox"))).toBe(false);
  });

  it("className 은 틀에 더한다", () => {
    const { container } = render(
      <Select label="패치" value="a" options={[{ value: "a", label: "11월 11일 패치" }]} onValueChange={() => {}} className="extra" />,
    );
    expect(container.firstElementChild).toHaveClass("isg-select-wrap", "extra");
  });

  it("값에 맞는 줄이 없으면 값 칸이 비고 고른 줄도 없다", async () => {
    const user = userEvent.setup();
    render(<Harness initial="9999" />);
    expect(trigger().querySelector(".isg-select__value")).toHaveTextContent("");
    await user.click(trigger());
    expect(screen.getAllByRole("option").every((o) => o.getAttribute("aria-selected") === "false")).toBe(true);
  });
});

describe("Select — 키보드(트리거에 포커스를 둔 채)", () => {
  it("Select: 트리거 포커스 유지, ↓ 로 data-active 이동, Enter 로 고르고 닫힘", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);
    trigger().focus();

    await user.keyboard("{Enter}");
    const list = screen.getByRole("listbox");
    const [opt1, opt2] = within(list).getAllByRole("option");
    expect(trigger()).toHaveFocus();
    // 열면 고른 줄을 가리킨다
    expect(trigger()).toHaveAttribute("aria-activedescendant", opt1.id);
    expect(opt1).toHaveAttribute("data-active");

    await user.keyboard("{ArrowDown}");
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveAttribute("aria-activedescendant", opt2.id);
    expect(opt2).toHaveAttribute("data-active");
    expect(opt1).not.toHaveAttribute("data-active");

    await user.keyboard("{Enter}");
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith("1500");
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(trigger()).not.toHaveAttribute("aria-activedescendant");
    expect(trigger()).toHaveAccessibleName(/트로피 1,500\+$/);
  });

  it("Select: Esc 는 닫고 값을 바꾸지 않는다", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);
    trigger().focus();
    await user.keyboard("{Enter}{ArrowDown}{ArrowDown}");
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(onValueChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveAccessibleName(/트로피 1,000\+$/);
  });

  it("닫힌 채 ↓ · ↑ 는 열고 고른 줄을 가리킨다", async () => {
    const user = userEvent.setup();
    render(<Harness initial="2000" />);
    trigger().focus();
    await user.keyboard("{ArrowDown}");
    const options = screen.getAllByRole("option");
    expect(trigger()).toHaveAttribute("aria-activedescendant", options[2].id);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    await user.keyboard("{ArrowUp}");
    expect(trigger()).toHaveAttribute("aria-activedescendant", screen.getAllByRole("option")[2].id);
  });

  it("Home · End 는 처음 · 끝 줄, ↑ ↓ 는 끝에서 멈춘다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    trigger().focus();
    await user.keyboard("{Enter}");
    const options = screen.getAllByRole("option");

    await user.keyboard("{End}");
    expect(trigger()).toHaveAttribute("aria-activedescendant", options[3].id);
    await user.keyboard("{ArrowDown}");
    expect(trigger()).toHaveAttribute("aria-activedescendant", options[3].id);

    await user.keyboard("{Home}");
    expect(trigger()).toHaveAttribute("aria-activedescendant", options[0].id);
    await user.keyboard("{ArrowUp}");
    expect(trigger()).toHaveAttribute("aria-activedescendant", options[0].id);
    expect(screen.getAllByRole("option").filter((o) => o.hasAttribute("data-active"))).toHaveLength(1);
  });

  it("Space 로도 고르고, 뗄 때의 기본 동작(Firefox 의 버튼 클릭)을 막아 다시 열리지 않는다", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);
    trigger().focus();
    await user.keyboard("{Enter}{ArrowDown}");
    fireEvent.keyDown(trigger(), { key: " " });
    expect(onValueChange).toHaveBeenCalledWith("1500");
    // fireEvent 는 기본 동작이 막혔으면 false 를 돌려준다
    expect(fireEvent.keyUp(trigger(), { key: " " })).toBe(false);
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    // 다음 keyup 은 그대로 둔다
    expect(fireEvent.keyUp(trigger(), { key: " " })).toBe(true);
  });

  it("같은 줄을 다시 고르면 onValueChange 를 부르지 않고 닫는다", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);
    trigger().focus();
    await user.keyboard("{Enter}{Enter}");
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe("Select — 마우스", () => {
  it("눌러도 버튼에 포커스를 주지 않는 브라우저(Safari)에서도 열면 포커스가 트리거에 있다", async () => {
    render(<Harness />);
    expect(trigger()).not.toHaveFocus();
    fireEvent.click(trigger());
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await waitFor(() => expect(trigger()).toHaveFocus());
  });

  it("줄을 누르면 바로 반영하고 닫으며, 포커스는 트리거에 남는다", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);
    await user.click(trigger());
    await user.click(screen.getByRole("option", { name: "트로피 2,500+" }));
    expect(onValueChange).toHaveBeenCalledWith("2500");
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(trigger()).toHaveFocus();
  });

  it("바깥을 누르면 닫히고 값은 그대로다", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);
    await user.click(trigger());
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "바깥" }));
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe("Select — 목록 위치", () => {
  function rect(left: number, width: number): DOMRect {
    return { left, width, right: left + width, top: 0, bottom: 44, height: 44, x: left, y: 0, toJSON: () => ({}) } as DOMRect;
  }

  it("왼쪽에 맞추면 내용 오른쪽 끝을 넘으면 틀에 data-align=end (열 때 잰다)", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(360);
    vi.spyOn(trigger(), "getBoundingClientRect").mockReturnValue(rect(200, 120));
    const wrap = trigger().parentElement!;
    expect(wrap).not.toHaveAttribute("data-align");

    await user.click(trigger());
    await waitFor(() => expect(wrap).toHaveAttribute("data-align", "end"));
    // Radix 배치도 트리거 오른쪽 끝(align=end)
    await waitFor(() => expect(screen.getByRole("listbox")).toHaveAttribute("data-align", "end"));
  });

  it("넘지 않으면 왼쪽 끝에 맞춘다(data-align 없음)", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(360);
    vi.spyOn(trigger(), "getBoundingClientRect").mockReturnValue(rect(16, 120));
    await user.click(trigger());
    expect(screen.getByRole("listbox")).toHaveAttribute("data-align", "start");
    expect(trigger().parentElement).not.toHaveAttribute("data-align");
  });
});

describe("Select — 그림", () => {
  const WITH_ICONS: SelectOption[] = [
    { value: "TROPHY_1000_PLUS", label: "트로피 1,000+", iconUrl: "/assets/icon_trophy.webp" },
    { value: "RANKED_MYTHIC_PLUS", label: "신화+", iconUrl: "/assets/ranked/mythic_1.png" },
    { value: "PLAIN", label: "그림 없음" },
  ];
  const renderIcons = (value: string) =>
    render(<Select label="티어 구간" value={value} options={WITH_ICONS} onValueChange={() => {}} />);

  it("iconUrl 이 있으면 트리거 값 앞에 img.isg-select__img(alt 빈), 이름은 이름 + 값 글자 그대로", () => {
    renderIcons("TROPHY_1000_PLUS");
    expect(trigger()).toHaveAccessibleName(/^티어 구간\s*트로피 1,000\+$/);
    const img = trigger().querySelector("img.isg-select__img")!;
    expect(img).toHaveAttribute("src", "/assets/icon_trophy.webp");
    expect(img).toHaveAttribute("alt", "");
    expect(img.nextElementSibling).toHaveClass("isg-select__value");
  });

  it("열면 그림 있는 줄마다 check 뒤 · 글자 앞에 img.isg-menu__img, isg-icon 클래스가 아니다(고르지 않은 줄에도 있다)", async () => {
    const user = userEvent.setup();
    renderIcons("TROPHY_1000_PLUS");
    await user.click(trigger());
    const options = screen.getAllByRole("option");
    expect(options[1]).toHaveAttribute("aria-selected", "false");
    const [check, img] = Array.from(options[1].children);
    expect(check.tagName.toLowerCase()).toBe("svg");
    expect(img).toHaveClass("isg-menu__img");
    expect(img).not.toHaveClass("isg-icon");
    expect(img).toHaveAttribute("src", "/assets/ranked/mythic_1.png");
    expect(img).toHaveAttribute("alt", "");
    expect(options[1]).toHaveTextContent(/^신화\+$/);
  });

  it("iconUrl 이 없는 줄 · 값에는 img 가 없다", async () => {
    const user = userEvent.setup();
    renderIcons("PLAIN");
    expect(trigger().querySelector("img")).toBeNull();
    await user.click(trigger());
    expect(screen.getAllByRole("option")[2].querySelector("img")).toBeNull();
  });

  it("그림이 깨지면 img 를 빼고 글자는 남는다", () => {
    renderIcons("TROPHY_1000_PLUS");
    fireEvent.error(trigger().querySelector("img.isg-select__img")!);
    expect(trigger().querySelector("img")).toBeNull();
    expect(trigger()).toHaveAccessibleName(/^티어 구간\s*트로피 1,000\+$/);
  });
});
