import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BrawlerItems } from "@app/brawlers/[id]/_components/BrawlerItems";
import { toBrawlerInfo, type BrawlerInfo } from "@/domains/brawler/info";
import type { BrawlerItems as BrawlerItemsModel } from "@/domains/brawler/model";
import type { ItemOwnership } from "@/domains/statistics/model";
import { renderWithProviders } from "../setup/renderWithProvidersLegacy";
import gus from "../fixtures/brawler-info/16000061.json";
import ruffs from "../fixtures/brawler-info/16000044.json";

// Radix Popover 가 jsdom 에 없는 ResizeObserver 와 Pointer Capture API 를 요구한다
beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(window.HTMLElement.prototype, {
    hasPointerCapture: () => false,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    scrollIntoView: () => {},
  });
});

beforeEach(() => {
  // 아이템 목록이 마운트 때 URL 의 트로피 구간을 읽는다
  window.history.replaceState(null, "", "/brawlers/16000061");
});

function infoOf(document: unknown): BrawlerInfo {
  const info = toBrawlerInfo(document);
  if (!info) throw new Error("시험 자료를 화면 모델로 바꾸지 못했다");
  return info;
}

const GUS = infoOf(gus);
const RUFFS = infoOf(ruffs);

const BUFFIES: BrawlerItemsModel["buffies"] = {
  gadget: { type: "GADGET", imageUrl: "/buffy-gadget.webp" },
  starPower: { type: "STAR_POWER", imageUrl: "/buffy-star-power.webp" },
  hyperCharge: { type: "HYPER_CHARGE", imageUrl: "/buffy-hyper-charge.webp" },
};

const GUS_ITEMS: BrawlerItemsModel = {
  gadgets: [
    { id: 23000513, name: "유령 팡팡", imageUrl: "/gadget-513.webp", rarity: null },
    { id: 23000514, name: "넉백 유령", imageUrl: "/gadget-514.webp", rarity: null },
  ],
  gears: [{ id: 62000000, name: "속도 기어", imageUrl: "/gear.webp", rarity: "SUPER_RARE" }],
  starPowers: [
    { id: 23000511, name: "유령 치유", imageUrl: "/star-power-511.webp", rarity: null },
    { id: 23000512, name: "스푸키 응원", imageUrl: "/star-power-512.webp", rarity: null },
  ],
  hyperCharge: { id: 23000919, name: "유령의 비", imageUrl: "/hyper-charge.webp", rarity: null },
  buffies: BUFFIES,
};

const RUFFS_ITEMS: BrawlerItemsModel = {
  gadgets: [{ id: 23000347, name: "모래 자루", imageUrl: "/gadget-347.webp", rarity: null }],
  gears: [],
  starPowers: [],
  hyperCharge: null,
  buffies: BUFFIES,
};

const OWNERSHIP: ItemOwnership = {
  gadgets: [{ itemId: 23000514, ownershipRate: 0.42, ownerCount: 42, totalCount: 100 }],
  gears: [],
  starPowers: [],
  hyperCharges: [],
  buffies: [],
};

function renderItems(info: BrawlerInfo | null, items: BrawlerItemsModel = GUS_ITEMS) {
  return renderWithProviders(
    <BrawlerItems items={items} brawlerId={16000061} initialOwnership={OWNERSHIP} info={info} />,
  );
}

/** 카드에 얹어 창을 열고 그 창을 돌려준다 */
async function open(name: string) {
  const user = userEvent.setup();
  await user.hover(screen.getByRole("button", { name }));
  return within(await screen.findByRole("dialog"));
}

/** 창 안의 버피 줄 */
function buffyLineOf(dialog: ReturnType<typeof within>) {
  const line = dialog.getByText("버피").parentElement;
  if (!line) throw new Error("버피 줄이 없다");
  return line;
}

describe("아이템 카드의 창", () => {
  it("문서에 있는 가젯의 카드는 버튼이고 얹으면 설명이 보인다", async () => {
    renderItems(GUS);
    const card = screen.getByRole("button", { name: "넉백 유령" });
    expect(within(card).getByText("42%")).toBeInTheDocument();
    expect(within(card).getByText(/42 \/ 100/)).toBeInTheDocument();

    const dialog = await open("넉백 유령");
    expect(dialog.getByText("넉백 유령")).toBeInTheDocument();
    expect(dialog.getByText(/유령을 던져 적을 뒤로 밀어내고/)).toBeInTheDocument();
    expect(dialog.getByText("520")).toBeInTheDocument();
  });

  it("모르는 값은 물음표다", async () => {
    renderItems(GUS);
    const dialog = await open("유령 팡팡");
    expect(dialog.getByText(/수집되지 않은 유령을 모두 터뜨려/)).toBeInTheDocument();
    expect(dialog.getByText("?")).toBeInTheDocument();
    const cooldown = dialog.getByText("재사용 대기 16초");
    const description = dialog.getByText(/수집되지 않은 유령을 모두 터뜨려/);
    expect(cooldown.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("재사용 대기를 모르면 물음표 초다", async () => {
    renderItems(GUS);
    const dialog = await open("넉백 유령");
    expect(dialog.getByText("재사용 대기 ?초")).toBeInTheDocument();
  });

  it("버피가 있는 아이템의 창에 달라진 점이 있다", async () => {
    renderItems(GUS);
    const dialog = await open("유령 치유");
    const line = within(buffyLineOf(dialog));
    expect(line.getByText("유령이 가장 가까운 아군에게 이동합니다.")).toBeInTheDocument();
  });

  it("버피의 재사용 대기가 기본과 같으면 버피 줄에 값을 적지 않는다", async () => {
    const gadget = GUS.gadgets[23000513];
    if (!gadget.buffy) throw new Error("시험 자료에 버피가 없다");
    renderItems({
      ...GUS,
      gadgets: { ...GUS.gadgets, 23000513: { ...gadget, buffy: { ...gadget.buffy, cooldown: "16" } } },
    });
    const dialog = await open("유령 팡팡");
    expect(dialog.getAllByText(/재사용 대기/)).toHaveLength(1);
    expect(within(buffyLineOf(dialog)).queryByText(/재사용 대기/)).not.toBeInTheDocument();
  });

  it("기본을 모르고 버피를 알면 버피 줄에 값을 적는다", async () => {
    renderItems(GUS);
    const dialog = await open("넉백 유령");
    const line = within(buffyLineOf(dialog));
    expect(line.getByText("적을 타격할 때마다 유령이 생성됩니다.")).toBeInTheDocument();
    expect(line.getByText("재사용 대기 26초")).toBeInTheDocument();
  });

  it("버피의 값을 모르면 버피 줄에 수치도 물음표도 없다", async () => {
    renderItems(GUS);
    const dialog = await open("유령 팡팡");
    const line = buffyLineOf(dialog);
    expect(within(line).getByText("주변의 적이 탄환 1개를 잃습니다.")).toBeInTheDocument();
    expect(within(line).queryByText(/재사용 대기/)).not.toBeInTheDocument();
    expect(line.textContent).not.toContain("?");
  });

  it("버피가 없는 브롤러의 창에는 버피 줄이 없다", async () => {
    renderItems(RUFFS, RUFFS_ITEMS);
    expect(screen.queryByRole("button", { name: "가젯" })).not.toBeInTheDocument();
    const dialog = await open("모래 자루");
    expect(dialog.getByText("재사용 대기 16초")).toBeInTheDocument();
    expect(dialog.queryByText("버피")).not.toBeInTheDocument();
  });

  it("하이퍼차지 창에 지속 시간과 세 증가 수치가 있다", async () => {
    renderItems(GUS);
    const dialog = await open("유령의 비");
    expect(dialog.getByText(/적중하면 거스의 특수 공격이/)).toBeInTheDocument();
    expect(dialog.getByText("지속 시간 ?초")).toBeInTheDocument();
    expect(dialog.getByText("속도 +20%")).toBeInTheDocument();
    expect(dialog.getByText("피해량 +5%")).toBeInTheDocument();
    expect(dialog.getByText("보호막 +5%")).toBeInTheDocument();
    const line = within(buffyLineOf(dialog));
    expect(line.getByText("일반 공격이 더 커지고 벽을 관통할 수 있게 됩니다!")).toBeInTheDocument();
    expect(line.getByText("지속 시간 7초")).toBeInTheDocument();
  });

  it("버피 카드를 열면 그 유형의 아이템 이름과 달라진 점이 모여 있다", async () => {
    renderItems(GUS);
    const dialog = await open("가젯");
    expect(dialog.getByText("유령 팡팡")).toBeInTheDocument();
    expect(dialog.getByText("주변의 적이 탄환 1개를 잃습니다.")).toBeInTheDocument();
    expect(dialog.getByText("넉백 유령")).toBeInTheDocument();
    expect(dialog.getByText("적을 타격할 때마다 유령이 생성됩니다.")).toBeInTheDocument();
    expect(dialog.queryByText("유령 치유")).not.toBeInTheDocument();
  });

  it("스타파워 버피 카드를 열면 스타파워의 이름과 달라진 점이 모여 있다", async () => {
    renderItems(GUS);
    const dialog = await open("스타파워");
    expect(dialog.getByText("유령 치유")).toBeInTheDocument();
    expect(dialog.getByText("유령이 가장 가까운 아군에게 이동합니다.")).toBeInTheDocument();
    expect(dialog.getByText("스푸키 응원")).toBeInTheDocument();
    expect(dialog.getByText(/초간 팀원의 이동 속도를/)).toBeInTheDocument();
    expect(dialog.queryByText("유령 팡팡")).not.toBeInTheDocument();
    expect(dialog.queryByText("유령의 비")).not.toBeInTheDocument();
  });

  it("하이퍼차지 버피 카드를 열면 하이퍼차지의 이름과 달라진 점이 있다", async () => {
    renderItems(GUS);
    const dialog = await open("하이퍼차지");
    expect(dialog.getByText("유령의 비")).toBeInTheDocument();
    expect(dialog.getByText("일반 공격이 더 커지고 벽을 관통할 수 있게 됩니다!")).toBeInTheDocument();
    expect(dialog.queryByText("유령 치유")).not.toBeInTheDocument();
  });

  it("하이퍼차지의 id 가 문서와 다르면 하이퍼차지 카드와 그 버피 카드는 버튼이 아니다", () => {
    renderItems(GUS, {
      ...GUS_ITEMS,
      hyperCharge: { id: 23009999, name: "다른 하이퍼차지", imageUrl: "/hyper-charge-9999.webp", rarity: null },
    });
    expect(screen.getByText("다른 하이퍼차지")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "다른 하이퍼차지" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "하이퍼차지" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "하이퍼차지" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "스타파워" })).toBeInTheDocument();
  });

  it("문서에 없는 아이템의 카드는 버튼이 아니고 지금 모습 그대로다", () => {
    renderItems(GUS, {
      ...GUS_ITEMS,
      gadgets: [
        ...GUS_ITEMS.gadgets,
        { id: 23009999, name: "없는 가젯", imageUrl: "/gadget-9999.webp", rarity: null },
      ],
    });
    expect(screen.queryByRole("button", { name: "없는 가젯" })).not.toBeInTheDocument();
    expect(screen.getByText("없는 가젯")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "없는 가젯" })).toHaveAttribute("title", "없는 가젯");
  });

  it("문서에만 있는 아이템은 어디에도 그려지지 않는다", async () => {
    renderItems(GUS, { ...GUS_ITEMS, gadgets: [GUS_ITEMS.gadgets[0]] });
    expect(screen.queryByRole("button", { name: "넉백 유령" })).not.toBeInTheDocument();

    const dialog = await open("가젯");
    expect(dialog.getByText("유령 팡팡")).toBeInTheDocument();
    expect(screen.queryByText("적을 타격할 때마다 유령이 생성됩니다.")).not.toBeInTheDocument();
  });

  it("기어 카드는 버튼이 아니다", () => {
    renderItems(GUS);
    expect(screen.getByText("속도 기어")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "속도 기어" })).not.toBeInTheDocument();
  });

  it("정보가 null 이면 버튼이 하나도 없다", () => {
    renderItems(null);
    expect(screen.getByText("넉백 유령")).toBeInTheDocument();
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("창이 있는 카드의 버튼은 이름과 보유율을 읽힌다", () => {
    renderItems(GUS);
    const card = screen.getByRole("button", { name: "넉백 유령" });
    expect(card).toHaveAccessibleName("넉백 유령");
    expect(card).toHaveAccessibleDescription(/42%/);
    expect(card).toHaveAccessibleDescription(/42 \/ 100/);
    expect(screen.getByRole("button", { name: "유령 팡팡" })).toHaveAccessibleDescription("데이터 없음");
  });

  it("창이 있는 카드와 없는 카드가 같은 글을 보인다", () => {
    const withInfo = renderItems(GUS);
    const text = withInfo.container.textContent;
    withInfo.unmount();

    const withoutInfo = renderItems(null);
    expect(withoutInfo.container.textContent).toBe(text);
    expect(text).toContain("넉백 유령");
    expect(text).toContain("42 / 100");
  });

  it("창이 있는 카드의 그림에는 title 이 없다", () => {
    renderItems(GUS);
    expect(screen.getByRole("img", { name: "넉백 유령" })).not.toHaveAttribute("title");
    expect(screen.getByRole("img", { name: "가젯" })).not.toHaveAttribute("title");
  });

  it("창이 없는 카드의 그림에는 title 이 그대로 있다", () => {
    renderItems(null);
    expect(screen.getByRole("img", { name: "넉백 유령" })).toHaveAttribute("title", "넉백 유령");
    expect(screen.getByRole("img", { name: "속도 기어" })).toHaveAttribute("title", "속도 기어");
  });
});
