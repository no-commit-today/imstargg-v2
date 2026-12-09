import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  BrawlerInfoDescription,
  BrawlerInfoItem,
  BrawlerInfoPart,
  BrawlerInfoPopover,
  BrawlerInfoFigures,
} from "./BrawlerInfoPopover";
import { ItemSlots, ItemSlotsButton } from "./ItemSlots";

function Harness({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  return (
    <div>
      <button type="button">앞</button>
      <BrawlerInfoPopover
        name="콜트"
        level="Lv.11"
        avatar={<span data-testid="avatar" className="isg-avatar" />}
        onOpenChange={onOpenChange}
        trigger={
          <button className="isg-btn isg-btn--icon" type="button" aria-label="콜트 정보">
            i
          </button>
        }
      >
        <BrawlerInfoDescription>
          게임 설명 <strong>강조</strong> 문장
        </BrawlerInfoDescription>
        <BrawlerInfoFigures
          items={[
            { label: "체력", value: "5,600" },
            { label: "이동 속도", value: null },
          ]}
        />
        <BrawlerInfoPart label="가젯 · 버피">
          <BrawlerInfoItem imageUrl="https://cdn.test/g1.png" name="쾌속 장전기" meta="재사용 대기 7초" />
        </BrawlerInfoPart>
      </BrawlerInfoPopover>
      <button type="button">바깥</button>
    </div>
  );
}

const opener = () => screen.getByRole("button", { name: "콜트 정보" });

describe("BrawlerInfoPopover — 넣는 것", () => {
  it("여는 버튼에 aria-haspopup=dialog · aria-expanded, 닫힌 동안은 창이 없다", () => {
    render(<Harness />);
    expect(opener()).toHaveAttribute("aria-haspopup", "dialog");
    expect(opener()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("틀 div.isg-popover.isg-float[role=dialog][aria-labelledby=이름], aria-modal 없음", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(opener());
    const dialog = screen.getByRole("dialog", { name: "콜트" });
    expect(dialog.tagName.toLowerCase()).toBe("div");
    expect(dialog).toHaveClass("isg-popover", "isg-float");
    expect(dialog).not.toHaveAttribute("aria-modal");
    expect(opener()).toHaveAttribute("aria-expanded", "true");
    expect(opener()).toHaveAttribute("aria-controls", dialog.id);
    expect(Number(dialog.style.zIndex)).toBeGreaterThanOrEqual(50);
  });

  it("머리 .isg-popover__head: 얼굴 · .isg-popover__who(h2 이름 · Lv) · 닫기 아이콘 버튼", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(opener());
    const dialog = screen.getByRole("dialog");
    const head = dialog.firstElementChild!;
    expect(head).toHaveClass("isg-popover__head");
    const [avatar, who, close] = Array.from(head.children);
    expect(avatar).toBe(screen.getByTestId("avatar"));
    expect(who).toHaveClass("isg-popover__who");
    const name = within(who as HTMLElement).getByRole("heading", { level: 2, name: "콜트" });
    expect(name).toHaveClass("isg-popover__name");
    expect(dialog).toHaveAttribute("aria-labelledby", name.id);
    expect(who.querySelector(".isg-popover__lv")).toHaveTextContent("Lv.11");
    expect(close).toBe(within(dialog).getByRole("button", { name: "닫기" }));
    expect(close).toHaveClass("isg-btn", "isg-btn--icon");
    expect(close.querySelector("svg")).toHaveClass("isg-icon", "lucide-x");
  });

  it("설명 p.isg-popover__desc(strong 그대로) · 수치 dl.isg-popover__stats(모르는 값은 줄표 + 알 수 없음)", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(opener());
    const dialog = screen.getByRole("dialog");
    const desc = dialog.querySelector("p.isg-popover__desc")!;
    expect(desc.querySelector("strong")).toHaveTextContent("강조");

    const dl = dialog.querySelector("dl.isg-popover__stats")!;
    const pairs = Array.from(dl.children);
    expect(pairs).toHaveLength(2);
    expect(pairs[0].tagName.toLowerCase()).toBe("div");
    expect(pairs[0].querySelector("dt")).toHaveTextContent("체력");
    expect(pairs[0].querySelector("dd")).toHaveTextContent("5,600");
    const unknown = pairs[1].querySelector("dd")!;
    expect(unknown).toHaveClass("isg-popover__unknown");
    expect(unknown.querySelector('[aria-hidden="true"]')).toHaveTextContent("–");
    expect(unknown.querySelector(".isg-sr")).toHaveTextContent("알 수 없음");
  });

  it("부분 section.isg-popover__part > h3.isg-popover__label, 항목 줄 .isg-popover__item(그림 24 · 이름 · meta)", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(opener());
    const part = screen.getByRole("dialog").querySelector("section.isg-popover__part")!;
    expect(within(part as HTMLElement).getByRole("heading", { level: 3 })).toHaveClass("isg-popover__label");
    expect(within(part as HTMLElement).getByRole("heading", { level: 3 })).toHaveTextContent("가젯 · 버피");
    const item = part.querySelector(".isg-popover__item")!;
    const img = item.querySelector("img")!;
    expect(img).toHaveAttribute("alt", "");
    expect(img).not.toHaveClass("isg-mark");
    expect(item.querySelector(".isg-popover__item-name")).toHaveTextContent("쾌속 장전기");
    expect(item.querySelector(".isg-popover__meta")).toHaveTextContent("재사용 대기 7초");
  });
});

describe("BrawlerInfoItem", () => {
  it("공격 줄의 흰 잉크 그림은 isg-mark isg-mark--white", () => {
    const { container } = render(<BrawlerInfoItem imageUrl="https://cdn.test/super.png" name="특수 공격" mark />);
    expect(container.querySelector("img")).toHaveClass("isg-mark", "isg-mark--white");
    expect(container.querySelector(".isg-popover__meta")).toBeNull();
  });

  it("그림을 불러오지 못하면 img 를 빼고 자리만 남긴다", () => {
    const { container } = render(<BrawlerInfoItem imageUrl="https://cdn.test/broken.png" name="가젯" />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".isg-popover__item-name")).toHaveTextContent("가젯");
  });
});

describe("BrawlerInfoPopover — 동작", () => {
  it("열면 닫기 버튼으로 포커스가 가고, 닫기를 누르면 연 버튼으로 돌아온다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(opener());
    const close = within(screen.getByRole("dialog")).getByRole("button", { name: "닫기" });
    await waitFor(() => expect(close).toHaveFocus());
    await user.click(close);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(opener()).toHaveFocus();
  });

  it("Esc 로 닫히고 연 버튼으로 포커스가 돌아온다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(opener());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(opener()).toHaveFocus();
  });

  it("BrawlerInfoPopover: 바깥 클릭에 닫힌다, 포커스를 가두지 않는다", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Harness onOpenChange={onOpenChange} />);
    await user.click(opener());
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // 창 밖의 버튼이 눌리고 포커스를 받는다(막지 않는 창)
    const outside = screen.getByRole("button", { name: "바깥" });
    await user.click(outside);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(outside).toHaveFocus();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("열린 채 바깥으로 포커스를 옮겨도 창으로 끌려오지 않는다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(opener());
    const before = screen.getByRole("button", { name: "앞" });
    before.focus();
    expect(before).toHaveFocus();
  });

  it("ItemSlotsButton 을 여는 버튼으로 쓸 수 있다(open · onOpenChange 제어)", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [open, setOpen] = useState(false);
      return (
        <BrawlerInfoPopover
          name="콜트"
          open={open}
          onOpenChange={setOpen}
          trigger={
            <ItemSlotsButton label="콜트 빌드 정보">
              <ItemSlots gadgets={[{ imageUrl: null, owned: true }]} />
            </ItemSlotsButton>
          }
        >
          <p>불러오는 중</p>
        </BrawlerInfoPopover>
      );
    }
    render(<Controlled />);
    const button = screen.getByRole("button", { name: "콜트 빌드 정보" });
    await user.click(button);
    expect(screen.getByRole("dialog", { name: "콜트" })).toHaveTextContent("불러오는 중");
    // 내용이 무엇이든 닫기 버튼이 있다
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "닫기" })).toBeInTheDocument();
    expect(screen.getByRole("dialog").querySelector(".isg-popover__lv")).toBeNull();
  });
});

describe("BrawlerInfoPart reveal", () => {
  it("reveal 이면 창 안에서 그 부분이 보이게 민다", async () => {
    const user = userEvent.setup();
    const proto = HTMLElement.prototype;
    const rectSpy = vi.spyOn(proto, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const top = this.classList.contains("isg-popover__part") ? 500 : 100;
      return { top, bottom: top + 100, left: 0, right: 0, width: 0, height: 100, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
    });
    render(
      <BrawlerInfoPopover name="콜트" trigger={<button type="button">열기</button>}>
        <BrawlerInfoDescription>설명</BrawlerInfoDescription>
        <BrawlerInfoPart label="가젯 · 버피" reveal>
          <BrawlerInfoItem imageUrl={null} name="가젯" />
        </BrawlerInfoPart>
      </BrawlerInfoPopover>,
    );
    await user.click(screen.getByRole("button", { name: "열기" }));
    const dialog = screen.getByRole("dialog");
    await waitFor(() => expect(dialog.scrollTop).toBe(400));
    rectSpy.mockRestore();
  });
});
