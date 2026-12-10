import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StatsFilterBar } from "./StatsFilterBar";
import { useStatsFilter } from "./useStatsFilter";
import type { StatsPatch } from "@/domains/statistics/patch";

const PATCHES: StatsPatch[] = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-12-01T00:00:00Z" },
  { patchDate: "2026-10-14", lastBattleAt: "2026-11-10T00:00:00Z" },
];

function Harness({ trophy }: { trophy?: boolean }) {
  const keys = trophy ? ({ tier: true, patch: true, trophy: true } as const) : ({ tier: true, patch: true } as const);
  const { filter, setFilter } = useStatsFilter(keys, {}, PATCHES);
  return (
    <>
      <StatsFilterBar
        filter={filter}
        onChange={setFilter}
        patches={PATCHES}
        trophy={trophy}
        roleSlot={<button type="button">전체 역할</button>}
      />
      <output data-testid="state">{JSON.stringify(filter)}</output>
    </>
  );
}

async function pick(user: ReturnType<typeof userEvent.setup>, name: RegExp, option: string) {
  await user.click(screen.getByRole("combobox", { name }));
  await user.click(await screen.findByRole("option", { name: option }));
}

describe("StatsFilterBar", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/brawlers#table");
  });

  it("티어 구간 → 역할 → 패치 순서로 보인다", () => {
    render(<Harness />);
    const bar = screen.getByRole("group", { name: "거르기" });
    // 셀렉트(combobox)와 역할 버튼을 문서 차례대로
    const labels = Array.from(bar.querySelectorAll("button")).map((b) => b.textContent);
    expect(labels).toEqual(["티어 구간 트로피 1,000+", "전체 역할", "패치 11월 11일 패치"]);
  });

  it("패치를 바꾸면 주소에 patch 가 들어가고 기본 패치로 돌아오면 빠지며 해시는 남는다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await pick(user, /패치/, "10월 14일 패치");
    expect(window.location.search).toBe("?patch=2026-10-14");
    expect(window.location.hash).toBe("#table");
    expect(JSON.parse(screen.getByTestId("state").textContent!).patchDate).toBe("2026-10-14");

    await pick(user, /패치/, "11월 11일 패치");
    expect(window.location.search).toBe("");
    expect(window.location.hash).toBe("#table");
  });

  it("티어 구간도 주소에 담고 기본값이면 뺀다", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await pick(user, /티어 구간/, "전설+");
    expect(window.location.search).toBe("?tier=RANKED_LEGENDARY_PLUS");
    await pick(user, /티어 구간/, "트로피 1,000+");
    expect(window.location.search).toBe("");
  });

  it("주소의 값을 읽고, 목록에 없는 패치는 기본 패치로 본다", async () => {
    window.history.replaceState(null, "", "/brawlers?tier=TROPHY_2000_PLUS&patch=1999-01-01");
    render(<Harness />);
    const state = await screen.findByTestId("state");
    await screen.findByRole("combobox", { name: /트로피 2,000\+/ });
    expect(JSON.parse(state.textContent!)).toMatchObject({ tierRange: "TROPHY_2000_PLUS", patchDate: "2026-11-11" });
  });

  it("트로피 구간은 옵션이고 키는 trophy 다", async () => {
    const user = userEvent.setup();
    render(<Harness trophy />);
    await pick(user, /트로피 구간/, "브롤러 2,000+");
    expect(window.location.search).toBe("?trophy=TROPHY_2000_PLUS");
  });

  it("티어 구간 셀렉트는 트리거와 목록 줄에 구간 그림, 트로피 구간 셀렉트에는 그림이 없다", async () => {
    const user = userEvent.setup();
    render(<Harness trophy />);
    const tier = screen.getByRole("combobox", { name: /^티어 구간/ });
    expect(tier.querySelector("img.isg-select__img")).toHaveAttribute("src", "/assets/icon_trophy.webp");
    expect(screen.getByRole("combobox", { name: /^트로피 구간/ }).querySelector("img")).toBeNull();
    await user.click(tier);
    expect(screen.getByRole("option", { name: "마스터+" }).querySelector("img.isg-menu__img")).toHaveAttribute(
      "src",
      "/assets/ranked_masters_1.png",
    );
  });
});
