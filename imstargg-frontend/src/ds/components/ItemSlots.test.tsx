import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Popover } from "radix-ui";
import { ItemSlots, ItemSlotsButton, type ItemSlotsProps } from "./ItemSlots";

const img = (name: string) => `https://cdn.test/items/${name}.png`;

const FULL: ItemSlotsProps = {
  gadgets: [
    { imageUrl: img("g1"), owned: true, buffed: true, buffyImageUrl: img("g1-buffy") },
    { imageUrl: img("g2"), owned: true },
  ],
  starPowers: [
    { imageUrl: img("s1"), owned: true },
    { imageUrl: img("s2"), owned: false },
  ],
  hyperCharges: [{ imageUrl: img("h"), owned: true }],
  gears: [
    { imageUrl: img("gear1"), owned: true },
    { imageUrl: img("gear2"), owned: true },
    { imageUrl: img("gear3"), owned: false },
  ],
  buffies: [
    { target: "gadget", imageUrl: img("b-g"), owned: true },
    { target: "star-power", imageUrl: img("b-s"), owned: false },
    { target: "hyper-charge", imageUrl: img("b-h"), owned: false },
  ],
};

function rowChildren(container: HTMLElement) {
  return Array.from(container.querySelector(".isg-items")?.children ?? []);
}

describe("ItemSlots", () => {
  it("가젯 · 스타파워 · 하이퍼차지 · 기어 · 버피 차례로, 종류 사이에 isg-items__sep", () => {
    const { container } = render(<ItemSlots {...FULL} />);
    const items = container.querySelector(".isg-items");
    expect(items?.tagName.toLowerCase()).toBe("div");
    const tokens = rowChildren(container).map((el) =>
      el.classList.contains("isg-items__sep") ? "|" : el.getAttribute("data-type"),
    );
    expect(tokens).toEqual([
      "gadget", "gadget", "|",
      "star-power", "star-power", "|",
      "hyper-charge", "|",
      "gear", "gear", "gear", "|",
      "buffy", "buffy", "buffy",
    ]);
  });

  it("칸마다 role=img 와 README 꼴의 이름, data-owned, 안의 그림은 alt=''", () => {
    render(<ItemSlots {...FULL} />);
    const names = screen.getAllByRole("img").map((el) => el.getAttribute("aria-label"));
    expect(names).toEqual([
      "가젯 1 보유 · 버피",
      "가젯 2 보유",
      "스타파워 1 보유",
      "스타파워 2 미보유",
      "하이퍼차지 보유",
      "기어 1 보유",
      "기어 2 보유",
      "기어 3 미보유",
      "버피 가젯 보유",
      "버피 스타파워 미보유",
      "버피 하이퍼차지 미보유",
    ]);
    const missing = screen.getByRole("img", { name: "스타파워 2 미보유" });
    expect(missing).toHaveClass("isg-item");
    expect(missing).toHaveAttribute("data-owned", "false");
    expect(missing.tagName.toLowerCase()).toBe("span");
    expect(missing.querySelector(":scope > img")).toHaveAttribute("alt", "");
    expect(screen.getByRole("img", { name: "기어 1 보유" })).toHaveAttribute("data-owned", "true");
  });

  it("버피가 붙은 보유 칸은 버피 상태 그림, 없으면 기본 그림", () => {
    render(
      <ItemSlots
        gadgets={[
          { imageUrl: img("g1"), owned: true, buffed: true, buffyImageUrl: img("g1-buffy") },
          { imageUrl: img("g2"), owned: true, buffed: true, buffyImageUrl: null },
        ]}
      />,
    );
    expect(screen.getByRole("img", { name: "가젯 1 보유 · 버피" }).querySelector("img")).toHaveAttribute(
      "src",
      img("g1-buffy"),
    );
    expect(screen.getByRole("img", { name: "가젯 2 보유 · 버피" }).querySelector("img")).toHaveAttribute(
      "src",
      img("g2"),
    );
  });

  it("미보유 칸에는 버피 표시 · 버피 그림을 쓰지 않는다", () => {
    render(
      <ItemSlots starPowers={[{ imageUrl: img("s1"), owned: false, buffed: true, buffyImageUrl: img("s1-buffy") }]} />,
    );
    const slot = screen.getByRole("img", { name: "스타파워 1 미보유" });
    expect(slot.querySelector("img")).toHaveAttribute("src", img("s1"));
  });

  it("없는 종류는 칸도 구분도 그리지 않는다(앞 · 뒤 · 겹친 구분 없음)", () => {
    const { container } = render(
      <ItemSlots
        gadgets={FULL.gadgets}
        starPowers={FULL.starPowers}
        hyperCharges={[]}
        gears={FULL.gears}
        buffies={[]}
      />,
    );
    const tokens = rowChildren(container).map((el) =>
      el.classList.contains("isg-items__sep") ? "|" : el.getAttribute("data-type"),
    );
    expect(tokens).toEqual(["gadget", "gadget", "|", "star-power", "star-power", "|", "gear", "gear", "gear"]);
  });

  it("작은 줄은 isg-items--sm", () => {
    const { container } = render(<ItemSlots {...FULL} size="sm" />);
    expect(container.querySelector(".isg-items")).toHaveClass("isg-items--sm");
  });

  it("그림이 깨지면 img 를 빼고 칸 자리는 남긴다", () => {
    render(<ItemSlots {...FULL} />);
    const slot = screen.getByRole("img", { name: "기어 2 보유" });
    fireEvent.error(slot.querySelector("img")!);
    expect(slot.querySelector("img")).toBeNull();
    expect(screen.getByRole("img", { name: "기어 2 보유" })).toBe(slot);
  });

  it("그림 주소가 없으면 빈 칸이다", () => {
    render(<ItemSlots gears={[{ imageUrl: null, owned: false }]} />);
    expect(screen.getByRole("img", { name: "기어 1 미보유" }).querySelector("img")).toBeNull();
  });
});

describe("ItemSlotsButton", () => {
  it("칸 줄 전체를 감싸는 44px 줄 버튼(isg-items-btn, aria-haspopup=dialog)", () => {
    render(
      <ItemSlotsButton label="콜트 빌드 정보">
        <ItemSlots {...FULL} />
      </ItemSlotsButton>,
    );
    const button = screen.getByRole("button", { name: "콜트 빌드 정보" });
    expect(button).toHaveClass("isg-items-btn");
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveAttribute("aria-haspopup", "dialog");
    expect(button.firstElementChild).toHaveClass("isg-items");
  });

  it("바깥에서 Radix Popover.Trigger asChild 로 감쌀 수 있다", async () => {
    render(
      <Popover.Root>
        <Popover.Trigger asChild>
          <ItemSlotsButton label="콜트 빌드 정보">
            <ItemSlots {...FULL} />
          </ItemSlotsButton>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content aria-label="콜트 정보">정보</Popover.Content>
        </Popover.Portal>
      </Popover.Root>,
    );
    const button = screen.getByRole("button", { name: "콜트 빌드 정보" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAttribute("data-state", "open");
    expect(screen.getByText("정보")).toBeInTheDocument();
  });
});
