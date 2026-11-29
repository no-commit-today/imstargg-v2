import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  StatsFilterSelector,
  StatsFilterSelectorView,
} from "@app/_components/statistics/StatsFilterSelector";

const replace = vi.fn();
let search = "";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/brawlers",
  useSearchParams: () => new URLSearchParams(search),
}));

// Radix Select 가 jsdom 에 없는 Pointer Capture API 를 요구한다
beforeAll(() => {
  Object.assign(window.HTMLElement.prototype, {
    hasPointerCapture: () => false,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    scrollIntoView: () => {},
  });
});

beforeEach(() => {
  replace.mockClear();
  search = "";
});

const PATCHES = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-11-17T00:00:00Z" },
  { patchDate: "2026-10-28", lastBattleAt: "2026-11-10T00:00:00Z" },
];

async function pickPatch(label: string) {
  await userEvent.click(screen.getByRole("combobox", { name: "패치 선택" }));
  await userEvent.click(await screen.findByRole("option", { name: label }));
}

describe("StatsFilterSelectorView (controlled)", () => {
  it("지금 티어와 패치를 보인다", () => {
    render(
      <StatsFilterSelectorView
        tier="TROPHY_2000_PLUS"
        patchDate="2026-11-11"
        patches={PATCHES}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByText("트로피 2,000+")).toBeInTheDocument();
    expect(screen.getByText("11월 11일 패치")).toBeInTheDocument();
  });

  it("패치를 고르면 그 패치일을 넘긴다", async () => {
    const onSelect = vi.fn();
    render(
      <StatsFilterSelectorView
        tier="TROPHY_1000_PLUS"
        patchDate="2026-11-11"
        patches={PATCHES}
        onSelect={onSelect}
      />,
    );
    await pickPatch("10월 28일 패치");
    expect(onSelect).toHaveBeenCalledWith({
      tier: "TROPHY_1000_PLUS",
      patchDate: "2026-10-28",
    });
  });

  it("티어를 고르면 패치는 그대로 넘긴다", async () => {
    const onSelect = vi.fn();
    render(
      <StatsFilterSelectorView
        tier="TROPHY_1000_PLUS"
        patchDate="2026-10-28"
        patches={PATCHES}
        onSelect={onSelect}
      />,
    );
    await userEvent.click(screen.getByRole("combobox", { name: "티어 범위 선택" }));
    await userEvent.click(await screen.findByRole("option", { name: /트로피 3,000\+/ }));
    expect(onSelect).toHaveBeenCalledWith({
      tier: "TROPHY_3000_PLUS",
      patchDate: "2026-10-28",
    });
  });

  it("티어 선택기는 여덟 구간을 트로피 숫자 순서로 보인다", async () => {
    render(
      <StatsFilterSelectorView
        tier="TROPHY_1000_PLUS"
        patchDate="2026-11-11"
        patches={PATCHES}
        onSelect={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByRole("combobox", { name: "티어 범위 선택" }));
    const options = await screen.findAllByRole("option");
    expect(options.map((o) => o.textContent?.trim())).toEqual([
      "트로피 1,000+", "트로피 1,500+", "트로피 2,000+", "트로피 2,500+",
      "트로피 3,000+", "신화+", "전설+", "마스터+",
    ]);
  });

  it("트로피 2,500+ 를 고르면 그 구간을 넘긴다", async () => {
    const onSelect = vi.fn();
    render(
      <StatsFilterSelectorView
        tier="TROPHY_1000_PLUS"
        patchDate="2026-10-28"
        patches={PATCHES}
        onSelect={onSelect}
      />,
    );
    await userEvent.click(screen.getByRole("combobox", { name: "티어 범위 선택" }));
    await userEvent.click(await screen.findByRole("option", { name: /트로피 2,500\+/ }));
    expect(onSelect).toHaveBeenCalledWith({
      tier: "TROPHY_2500_PLUS",
      patchDate: "2026-10-28",
    });
  });

  it("고른 패치의 최근 업데이트를 보인다", () => {
    render(
      <StatsFilterSelectorView
        tier="TROPHY_1000_PLUS"
        patchDate="2026-10-28"
        patches={PATCHES}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByText(/^최근 업데이트: /)).toBeInTheDocument();
  });

  it("고른 패치가 목록에 없으면 최근 업데이트를 보이지 않는다", () => {
    render(
      <StatsFilterSelectorView
        tier="TROPHY_1000_PLUS"
        patchDate="2026-01-01"
        patches={PATCHES}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.queryByText(/최근 업데이트/)).not.toBeInTheDocument();
  });
});

describe("StatsFilterSelector (목록 페이지 래퍼)", () => {
  it("가장 최근 패치를 고르면 주소에서 patch 가 빠진다", async () => {
    search = "patch=2026-10-28";
    render(
      <StatsFilterSelector tier="TROPHY_1000_PLUS" patchDate="2026-10-28" patches={PATCHES} />,
    );
    await pickPatch("11월 11일 패치");
    expect(replace).toHaveBeenCalledWith("/brawlers", { scroll: false });
  });

  it("다른 패치를 고르면 주소에 patch 가 들어간다", async () => {
    render(
      <StatsFilterSelector tier="TROPHY_1000_PLUS" patchDate="2026-11-11" patches={PATCHES} />,
    );
    await pickPatch("10월 28일 패치");
    expect(replace).toHaveBeenCalledWith("/brawlers?patch=2026-10-28", { scroll: false });
  });

  it("주소에 남은 옛 date 는 지운다", async () => {
    search = "date=LAST_WEEK";
    render(
      <StatsFilterSelector tier="TROPHY_1000_PLUS" patchDate="2026-11-11" patches={PATCHES} />,
    );
    await pickPatch("10월 28일 패치");
    expect(replace).toHaveBeenCalledWith("/brawlers?patch=2026-10-28", { scroll: false });
  });
});
