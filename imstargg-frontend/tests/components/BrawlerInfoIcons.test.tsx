import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it } from "vitest";
import { BrawlerHero } from "@app/brawlers/[id]/_components/BrawlerHero";
import { BrawlerInfoIcons } from "@app/brawlers/[id]/_components/BrawlerInfoIcons";
import { toBrawlerInfo, type BrawlerInfo } from "@/domains/brawler/info";
import type { Brawler } from "@/domains/brawler/model";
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

function infoOf(document: unknown): BrawlerInfo {
  const info = toBrawlerInfo(document);
  if (!info) throw new Error("시험 자료를 화면 모델로 바꾸지 못했다");
  return info;
}

const GUS = infoOf(gus);

const brawler: Brawler = {
  id: 16000061,
  name: "거스",
  rarity: "SUPER_RARE",
  role: "SUPPORT",
  portraitImageUrl: null, pinImageUrl: null,
};

async function open(label: string) {
  const user = userEvent.setup();
  await user.hover(screen.getByRole("button", { name: label }));
}

/** 이름이 든 줄에서 값을 찾는다 */
function rowOf(name: string) {
  const row = screen.getByText(name).parentElement;
  if (!row) throw new Error(`${name} 줄이 없다`);
  return within(row);
}

describe("BrawlerInfoIcons", () => {
  it("버튼 넷이 설명, 체력, 일반 공격, 특수 공격 순으로 있다", () => {
    render(<BrawlerInfoIcons info={GUS} />);
    expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual([
      "브롤러 설명",
      "체력",
      "일반 공격",
      "특수 공격",
    ]);
  });

  it("체력 창에 체력과 이동 속도가 있다", async () => {
    render(<BrawlerInfoIcons info={GUS} />);
    await open("체력");
    expect(rowOf("체력").getByText("6600")).toBeInTheDocument();
    expect(rowOf("이동 속도").getByText("보통")).toBeInTheDocument();
  });

  it("일반 공격 창에 이름과 설명과 수치 줄이 있다", async () => {
    render(<BrawlerInfoIcons info={GUS} />);
    await open("일반 공격");
    expect(screen.getByText("오싹한 풍선")).toBeInTheDocument();
    expect(screen.getByText(/적에게 풍선을 던집니다/)).toBeInTheDocument();
    expect(rowOf("피해량").getByText("2160")).toBeInTheDocument();
    expect(rowOf("사정거리").getByText("초장거리")).toBeInTheDocument();
  });

  it("수가 있는 창에만 Lv.11 이 있다", async () => {
    const { unmount } = render(<BrawlerInfoIcons info={GUS} />);
    await open("체력");
    expect(screen.getByText("6600")).toBeInTheDocument();
    expect(screen.getByText("Lv.11")).toBeInTheDocument();
    unmount();

    render(<BrawlerInfoIcons info={GUS} />);
    await open("브롤러 설명");
    expect(screen.getByText(/이상하고 오싹한 것들을 좋아하는 거스는/)).toBeInTheDocument();
    expect(screen.queryByText("Lv.11")).not.toBeInTheDocument();
  });

  it("모르는 값은 물음표로 보인다", async () => {
    render(<BrawlerInfoIcons info={infoOf(ruffs)} />);
    await open("일반 공격");
    expect(rowOf("피해량").getByText("?")).toBeInTheDocument();
    expect(rowOf("사정거리").getByText("?")).toBeInTheDocument();
  });

  it("설명 문장이 없으면 그 버튼이 없다", () => {
    render(<BrawlerInfoIcons info={{ ...GUS, description: null }} />);
    expect(screen.queryByRole("button", { name: "브롤러 설명" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "체력" })).toBeInTheDocument();
  });

  it("attack 이 null 이면 일반 공격 버튼이 없다", () => {
    render(<BrawlerInfoIcons info={{ ...GUS, attack: null }} />);
    expect(screen.queryByRole("button", { name: "일반 공격" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "특수 공격" })).toBeInTheDocument();
  });

  it("화면에 풀이 글이 없다", async () => {
    render(<BrawlerInfoIcons info={GUS} />);
    await open("체력");
    expect(screen.getByText("Lv.11")).toBeInTheDocument();
    expect(screen.queryByText(/알 수 없|기준|레벨 11/)).not.toBeInTheDocument();
  });
});

describe("BrawlerHero", () => {
  it("정보가 null 이면 버튼이 하나도 없다", () => {
    render(<BrawlerHero brawler={brawler} info={null} />);
    expect(screen.getByRole("heading", { name: "거스" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("정보가 있으면 알약 아래에 아이콘 줄이 있다", () => {
    render(<BrawlerHero brawler={brawler} info={GUS} />);
    const pill = screen.getByText("서포터");
    const firstButton = screen.getAllByRole("button")[0];
    expect(firstButton).toHaveAccessibleName("브롤러 설명");
    expect(pill.compareDocumentPosition(firstButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pill.parentElement?.contains(firstButton)).toBe(false);
  });
});
