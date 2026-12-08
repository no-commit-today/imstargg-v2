import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SearchField } from "./SearchField";
import {
  Highlight,
  SearchDropdown,
  useSearchDropdown,
  type SearchDropdownGroup,
  type SearchDropdownItem,
} from "./SearchDropdown";

const RESULTS: SearchDropdownGroup[] = [
  {
    key: "players",
    label: "플레이어",
    count: "2명",
    items: [
      { key: "p1", href: "/players/%232YQ8LCU9", name: "콜트러버", sub: "#2YQ8LCU9", end: "28,412" },
      { key: "p2", href: "/players/%239PJ0VGR2", name: "콜트장인", sub: "#9PJ0VGR2" },
    ],
  },
  { key: "clubs", label: "클럽", count: "0개", items: [], empty: "'콜트'가 들어간 클럽이 없어요" },
  {
    key: "brawlers",
    label: "브롤러",
    count: "1개",
    items: [{ key: "b1", href: "/brawlers/16000001", name: "콜트", media: <span data-testid="media" aria-hidden="true" /> }],
  },
];

type HarnessProps = {
  groups?: SearchDropdownGroup[];
  variant?: "float" | "page";
  onNavigate?: (href: string) => void;
  onSelect?: (item: SearchDropdownItem) => void;
  initialOpen?: boolean;
  headingLevel?: 2 | 3;
  summary?: string;
  busy?: boolean;
};

function Harness({
  groups = RESULTS,
  variant = "float",
  onNavigate = () => {},
  onSelect,
  initialOpen = true,
  headingLevel,
  summary,
  busy,
}: HarnessProps) {
  const [q, setQ] = useState("콜트");
  const [open, setOpen] = useState(initialOpen);
  const nav = useSearchDropdown({ groups, open, onOpenChange: setOpen, onNavigate, onSelect, busy });
  return (
    <div data-testid="host">
      <SearchField
        {...nav.inputProps}
        value={q}
        onValueChange={(v) => {
          setQ(v);
          setOpen(true);
        }}
        label="통합 검색"
        placeholder="#태그 · 플레이어 · 클럽 · 브롤러 · 맵"
      />
      <SearchDropdown
        {...nav.dropdownProps}
        variant={variant}
        label="콜트 검색 결과"
        headingLevel={headingLevel}
        summary={summary}
      />
      <button type="button">바깥</button>
    </div>
  );
}

const input = () => screen.getByRole("searchbox", { name: "통합 검색" });
const region = () => screen.getByRole("region", { name: "콜트 검색 결과" });
const rows = () => within(region()).getAllByRole("link");

describe("SearchDropdown — 넣는 것", () => {
  it("틀 div.isg-searchdrop.isg-float[role=region][aria-label], 맨 앞 isg-sr aria-live", () => {
    render(<Harness />);
    const root = region();
    expect(root.tagName.toLowerCase()).toBe("div");
    expect(root).toHaveClass("isg-searchdrop", "isg-float");
    expect(root).not.toHaveClass("isg-searchdrop--page");
    expect(root).not.toHaveAttribute("aria-busy");
    const live = root.firstElementChild!;
    expect(live.tagName.toLowerCase()).toBe("p");
    expect(live).toHaveClass("isg-sr");
    expect(live).toHaveAttribute("aria-live", "polite");
    // 고른 줄이 없을 때는 결과 수
    expect(live).toHaveTextContent("검색 결과 3개");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.queryByRole("option")).toBeNull();
  });

  it("묶음 section[aria-labelledby] · 머리 h3.isg-searchdrop__title-h(이름 + count) · ul.isg-searchdrop__list > li > a.isg-searchdrop__row", () => {
    render(<Harness />);
    const sections = region().querySelectorAll("section.isg-searchdrop__group");
    expect(sections).toHaveLength(3);
    const players = sections[0];
    const heading = within(players as HTMLElement).getByRole("heading", { level: 3 });
    expect(heading).toHaveClass("isg-searchdrop__title-h");
    expect(heading.parentElement).toHaveClass("isg-searchdrop__head");
    expect(players).toHaveAttribute("aria-labelledby", heading.id);
    expect(heading).toHaveTextContent("플레이어2명");
    expect(heading.querySelector(".isg-searchdrop__count")).toHaveTextContent("2명");

    const list = players.querySelector("ul.isg-searchdrop__list")!;
    const links = within(list as HTMLElement).getAllByRole("link");
    expect(links).toHaveLength(2);
    const row = links[0];
    expect(row).toHaveClass("isg-searchdrop__row");
    expect(row).toHaveAttribute("href", "/players/%232YQ8LCU9");
    expect(row.parentElement!.tagName.toLowerCase()).toBe("li");
    expect(row.querySelector(".isg-searchdrop__main .isg-searchdrop__title")).toHaveTextContent("콜트러버");
    expect(row.querySelector(".isg-searchdrop__main .isg-searchdrop__sub")).toHaveTextContent("#2YQ8LCU9");
    expect(row.querySelector(".isg-searchdrop__end")).toHaveTextContent("28,412");
    // 없는 칸은 그리지 않는다
    expect(links[1].querySelector(".isg-searchdrop__end")).toBeNull();
  });

  it("얼굴 · 칸은 행 맨 앞에 그대로 둔다", () => {
    render(<Harness />);
    const media = screen.getByTestId("media");
    expect(media.parentElement).toHaveClass("isg-searchdrop__row");
    expect(media.parentElement!.firstElementChild).toBe(media);
  });

  it("결과가 없는 묶음은 p.isg-searchdrop__empty", () => {
    render(<Harness />);
    const empty = within(region()).getByText("'콜트'가 들어간 클럽이 없어요");
    expect(empty.tagName.toLowerCase()).toBe("p");
    expect(empty).toHaveClass("isg-searchdrop__empty");
    expect(empty.closest("section")!.querySelector("ul")).toBeNull();
  });

  it("제목 단계는 headingLevel(h1 바로 아래면 2)", () => {
    render(<Harness headingLevel={2} />);
    expect(within(region()).getAllByRole("heading", { level: 2 })).toHaveLength(3);
    expect(within(region()).queryAllByRole("heading", { level: 3 })).toHaveLength(0);
  });

  it("최근 검색: 머리에 '모두 지우기' 글자 버튼, 줄은 li.isg-searchdrop__item 안에 링크와 지우기 아이콘 버튼", async () => {
    const user = userEvent.setup();
    const clear = vi.fn();
    const remove = vi.fn();
    const recents: SearchDropdownGroup[] = [
      {
        key: "recents",
        label: "최근 검색",
        action: { label: "모두 지우기", onClick: clear },
        items: [{ key: "r1", href: "/players/%2388J8Q9RPV", name: "HelloWorld", sub: "#88J8Q9RPV", onRemove: remove }],
      },
    ];
    render(<Harness groups={recents} summary="" />);
    const clearAll = within(region()).getByRole("button", { name: "모두 지우기" });
    expect(clearAll).toHaveClass("isg-btn", "isg-btn--text");
    expect(clearAll.parentElement).toHaveClass("isg-searchdrop__head");

    const removeBtn = within(region()).getByRole("button", { name: "HelloWorld 지우기" });
    expect(removeBtn).toHaveClass("isg-searchdrop__remove", "isg-btn", "isg-btn--icon");
    expect(removeBtn.querySelector("svg")).toHaveClass("isg-icon", "lucide-x");
    const item = removeBtn.parentElement!;
    expect(item.tagName.toLowerCase()).toBe("li");
    expect(item).toHaveClass("isg-searchdrop__item");
    expect(item.firstElementChild).toHaveClass("isg-searchdrop__row");

    await user.click(removeBtn);
    expect(remove).toHaveBeenCalledTimes(1);
    await user.click(clearAll);
    expect(clear).toHaveBeenCalledTimes(1);
    // summary 를 비우면 알림도 비운다
    expect(region().querySelector("[aria-live]")).toHaveTextContent("");
  });

  it("입력에 aria-controls(목록 id) · aria-expanded", async () => {
    render(<Harness />);
    expect(input()).toHaveAttribute("aria-controls", region().id);
    expect(input()).toHaveAttribute("aria-expanded", "true");
  });
});

describe("SearchDropdown — 키보드(입력에 포커스를 둔 채)", () => {
  it("SearchDropdown: 입력 포커스 그대로 ↓ 로 링크를 가리키고 Enter 로 이동(onNavigate)", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    const onSelect = vi.fn();
    render(<Harness onNavigate={onNavigate} onSelect={onSelect} />);
    await user.click(input());

    await user.keyboard("{ArrowDown}");
    expect(input()).toHaveFocus();
    expect(rows()[0]).toHaveAttribute("data-active");
    expect(region().querySelector("[aria-live]")).toHaveTextContent("콜트러버, 플레이어 1/2");

    await user.keyboard("{ArrowDown}");
    expect(input()).toHaveFocus();
    expect(rows()[0]).not.toHaveAttribute("data-active");
    expect(rows()[1]).toHaveAttribute("data-active");
    expect(region().querySelector("[aria-live]")).toHaveTextContent("콜트장인, 플레이어 2/2");

    // 빈 묶음을 건너 다음 묶음으로
    await user.keyboard("{ArrowDown}");
    expect(rows()[2]).toHaveAttribute("data-active");
    expect(region().querySelector("[aria-live]")).toHaveTextContent("콜트, 브롤러 1/1");

    await user.keyboard("{Enter}");
    expect(onNavigate).toHaveBeenCalledWith("/brawlers/16000001");
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ key: "b1" }));
    expect(input()).toHaveFocus();
  });

  it("↑ 는 끝에서부터, 처음 · 끝에서 반대쪽으로 돈다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(input());
    await user.keyboard("{ArrowUp}");
    expect(rows()[2]).toHaveAttribute("data-active");
    await user.keyboard("{ArrowDown}");
    expect(rows()[0]).toHaveAttribute("data-active");
    await user.keyboard("{ArrowUp}");
    expect(rows()[2]).toHaveAttribute("data-active");
    expect(rows().filter((r) => r.hasAttribute("data-active"))).toHaveLength(1);
  });

  it("고른 줄 없이 Enter 는 검색 칸의 제출로 간다(onNavigate 없음)", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<Harness onNavigate={onNavigate} />);
    await user.click(input());
    await user.keyboard("{Enter}");
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("한글 조합 중의 ↓ · Enter 는 가로채지 않는다", async () => {
    const onNavigate = vi.fn();
    render(<Harness onNavigate={onNavigate} />);
    input().focus();
    const down = new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true, isComposing: true });
    input().dispatchEvent(down);
    expect(down.defaultPrevented).toBe(false);
    expect(rows().some((r) => r.hasAttribute("data-active"))).toBe(false);
  });

  it("Esc 는 닫고 입력에 포커스가 남는다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(input());
    await user.keyboard("{ArrowDown}{Escape}");
    await waitFor(() => expect(screen.queryByRole("region", { name: "콜트 검색 결과" })).toBeNull());
    expect(input()).toHaveFocus();
    expect(input()).toHaveAttribute("aria-expanded", "false");
    expect(input()).toHaveValue("콜트");
  });

  it("부모가 open=false 로 바로 닫으면 가리킨 줄을 잊는다(다시 열어도 가리킴 없음, ↓ 는 첫 줄부터)", async () => {
    const user = userEvent.setup();
    function Controlled({ open }: { open: boolean }) {
      const nav = useSearchDropdown({ groups: RESULTS, open, onOpenChange: () => {}, onNavigate: () => {} });
      return (
        <>
          <SearchField {...nav.inputProps} value="콜트" onValueChange={() => {}} label="통합 검색" placeholder="#태그" />
          <SearchDropdown {...nav.dropdownProps} variant="page" label="콜트 검색 결과" />
        </>
      );
    }
    const { rerender } = render(<Controlled open />);
    await user.click(input());
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(rows()[1]).toHaveAttribute("data-active");

    rerender(<Controlled open={false} />);
    rerender(<Controlled open />);
    expect(rows().some((r) => r.hasAttribute("data-active"))).toBe(false);
    await user.keyboard("{ArrowDown}");
    expect(rows()[0]).toHaveAttribute("data-active");
  });

  it("닫힌 채 ↓ 는 연다", async () => {
    const user = userEvent.setup();
    render(<Harness initialOpen={false} />);
    expect(screen.queryByRole("region", { name: "콜트 검색 결과" })).toBeNull();
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    expect(region()).toBeInTheDocument();
  });

  it("Tab 으로 행에 가고, Shift+Tab 으로 입력에 돌아와도 닫히지 않는다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(input());
    await user.tab(); // 지우기 버튼
    await user.tab();
    expect(rows()[0]).toHaveFocus();
    await user.tab({ shift: true });
    await user.tab({ shift: true });
    expect(input()).toHaveFocus();
    expect(region()).toBeInTheDocument();
  });

  it("마지막 행에서 Tab 은 목록 밖으로 나가고(가두지 않는다) 목록이 닫힌다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    rows()[2].focus();
    await user.tab();
    expect(screen.getByRole("button", { name: "바깥" })).toHaveFocus();
    await waitFor(() => expect(screen.queryByRole("region", { name: "콜트 검색 결과" })).toBeNull());
  });
});

describe("SearchDropdown — 마우스 · 자리", () => {
  it("입력을 눌러도 닫히지 않고, 바깥을 누르면 닫힌다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(input());
    expect(region()).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "바깥" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "콜트 검색 결과" })).toBeNull());
  });

  it("행을 누르면 onSelect 를 부른다(이동은 링크가 한다)", async () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    // next/link 의 탐색까지는 가지 않게 클릭 이벤트만 본다
    const row = rows()[0];
    row.addEventListener("click", (e) => e.preventDefault());
    row.click();
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ key: "p1" }));
  });

  it("행을 평범하게 누르면 링크 대신 onNavigate 로 옮기고, 새 탭으로 여는 누름(Ctrl)은 링크에 맡긴다", () => {
    const onNavigate = vi.fn();
    render(<Harness onNavigate={onNavigate} />);
    const row = rows()[0];
    const notPrevented = fireEvent.click(row); // false 면 링크의 옮김을 막았다
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith(row.getAttribute("href"));
    expect(notPrevented).toBe(false);

    fireEvent.click(row, { ctrlKey: true });
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("float 는 검색 칸 폭 · 맨 위 층으로 뜨고, 입력 바로 뒤 문서 순서에 둔다(Tab 으로 행에 간다)", () => {
    render(<Harness />);
    expect(region().style.width).toBe("var(--radix-popover-trigger-width)");
    expect(Number(region().style.zIndex)).toBeGreaterThanOrEqual(50);
    expect(screen.getByTestId("host").contains(region())).toBe(true);
  });

  it("SearchDropdown variant=page 는 포털 없이 그 자리에 그린다", () => {
    render(<Harness variant="page" />);
    const root = region();
    expect(root).toHaveClass("isg-searchdrop", "isg-searchdrop--page");
    expect(root).not.toHaveClass("isg-float");
    const host = screen.getByTestId("host");
    expect(host.contains(root)).toBe(true);
    // 검색 칸 다음 자리 그대로
    expect(host.children[1]).toBe(root);
    expect(root.style.width).toBe("");
  });

  it("variant=page 도 같은 키보드: ↓ 로 가리키고 Enter 로 이동", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<Harness variant="page" onNavigate={onNavigate} />);
    await user.click(input());
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onNavigate).toHaveBeenCalledWith("/players/%232YQ8LCU9");
  });
});

describe("SearchDropdown — 결과를 기다리는 중(busy)", () => {
  /** 틀 `.isg-searchdrop`: float 는 region(Popover 내용) 안의 div, page 는 region 자신. */
  const drop = () => (region().matches(".isg-searchdrop") ? region() : region().querySelector<HTMLElement>(".isg-searchdrop")!);

  it("float: 틀에 aria-busy=true, 묶음마다 머리 이름만(수 없이) + 덩어리 줄 div.isg-searchdrop__wait 하나, 앞 결과 · 빈 문구 · 알림 없음", () => {
    render(<Harness busy />);
    const root = drop();
    expect(root).toHaveClass("isg-searchdrop", "isg-float");
    expect(root).toHaveAttribute("aria-busy", "true");
    // 앞 결과 수를 알리지 않는다
    expect(root.querySelector("[aria-live]")).toHaveTextContent("");

    const sections = root.querySelectorAll("section.isg-searchdrop__group");
    expect(sections).toHaveLength(3);
    sections.forEach((section, i) => {
      const heading = within(section as HTMLElement).getByRole("heading", { level: 3 });
      expect(heading.textContent).toBe(["플레이어", "클럽", "브롤러"][i]);
      expect(heading.querySelector(".isg-searchdrop__count")).toBeNull();
      expect(section).toHaveAttribute("aria-labelledby", heading.id);
      const waits = section.querySelectorAll(":scope > .isg-searchdrop__wait");
      expect(waits).toHaveLength(1);
      const wait = waits[0];
      expect(wait.tagName.toLowerCase()).toBe("div");
      expect(wait).toHaveAttribute("aria-hidden", "true");
      expect(wait.previousElementSibling).toHaveClass("isg-searchdrop__head");
      const [avatar, line] = Array.from(wait.children);
      expect(avatar).toHaveClass("isg-skeleton", "isg-skeleton--avatar");
      expect(line).toHaveClass("isg-skeleton");
      expect(line).not.toHaveClass("isg-skeleton--avatar");
      expect(section.querySelector("ul, .isg-searchdrop__empty")).toBeNull();
    });
    expect(within(region()).queryAllByRole("link")).toHaveLength(0);
  });

  it("page 도 틀(region 자신)에 aria-busy=true 와 같은 덩어리 줄", () => {
    render(<Harness variant="page" busy />);
    const root = drop();
    expect(root).toBe(region());
    expect(root).toHaveClass("isg-searchdrop--page");
    expect(root).toHaveAttribute("aria-busy", "true");
    expect(root.querySelectorAll(".isg-searchdrop__wait")).toHaveLength(3);
  });

  it("기다리는 동안 ↓ 는 그리지 않은 줄을 가리키지 않고 Enter 는 옮기지 않는다", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<Harness busy onNavigate={onNavigate} />);
    await user.click(input());
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onNavigate).not.toHaveBeenCalled();
    expect(region().querySelector("[data-active]")).toBeNull();
    expect(region().querySelector("[aria-live]")).toHaveTextContent("");
  });

  it("busy 가 풀리면 aria-busy 를 떼고 결과 줄 · 수 · 알림이 돌아온다", () => {
    const { rerender } = render(<Harness busy />);
    rerender(<Harness busy={false} />);
    const root = drop();
    expect(root).not.toHaveAttribute("aria-busy");
    expect(root.querySelector(".isg-searchdrop__wait")).toBeNull();
    expect(rows()).toHaveLength(3);
    expect(root.querySelector("[aria-live]")).toHaveTextContent("검색 결과 3개");
  });
});

describe("Highlight", () => {
  it("일치하는 첫 부분만 mark(대소문자 무시)", () => {
    const { container } = render(<Highlight text="ColtLover" query="colt" />);
    expect(container.innerHTML).toBe("<mark>Colt</mark>Lover");
  });

  it("검색어가 비거나 없으면 글자 그대로", () => {
    const { container, rerender } = render(<Highlight text="콜트러버" query="" />);
    expect(container.innerHTML).toBe("콜트러버");
    rerender(<Highlight text="콜트러버" query="쉘리" />);
    expect(container.innerHTML).toBe("콜트러버");
  });

  it("#태그 는 태그 전체를 mark 하나로", () => {
    const { container } = render(<Highlight text="#2PQ9L8YV · 멤버 27/30" query="#2pq9l8yv" />);
    expect(container.innerHTML).toBe("<mark>#2PQ9L8YV</mark> · 멤버 27/30");
  });
});
