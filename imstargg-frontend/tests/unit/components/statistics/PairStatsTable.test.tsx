import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PairStatsTable } from "@app/brawlers/[id]/_components/PairStatsTable";
import type { Brawler } from "@/domains/brawler/model";
import type { PairResultStatsItem } from "@/domains/statistics/model";

const self: Brawler = { id: 16000000, name: "브롤러", rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null };
const shelly: Brawler = { id: 16000001, name: "쉘리", rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null };
const colt: Brawler = { id: 16000002, name: "콜트", rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null };

function pair(pairBrawler: Brawler, winRate: number): PairResultStatsItem {
  return { brawler: self, pairBrawler, battleCount: 100, pickRate: 0.1, winRate };
}

describe("PairStatsTable", () => {
  it("티어 열이 없다", () => {
    render(<PairStatsTable items={[pair(shelly, 0.55)]} />);
    expect(screen.queryByLabelText(/티어$/)).toBeNull();
    expect(screen.queryByRole("button", { name: /티어/ })).toBeNull();
  });

  it("픽률은 소수 둘째 자리까지 보인다", () => {
    render(<PairStatsTable items={[{ ...pair(shelly, 0.55), pickRate: 0.0034 }]} />);
    expect(screen.getByText("0.34%")).toBeInTheDocument();
  });

  it("기본 순서는 응답 순서다", () => {
    render(<PairStatsTable items={[pair(shelly, 0.45), pair(colt, 0.6)]} />);
    const rows = screen.getAllByRole("link");
    expect(rows[0]).toHaveAccessibleName(/쉘리/);
    expect(rows[1]).toHaveAccessibleName(/콜트/);
  });

  it("승률로 정렬해도 순위 값은 응답 순서 그대로다", async () => {
    render(<PairStatsTable items={[pair(shelly, 0.45), pair(colt, 0.6)]} />);
    await userEvent.click(screen.getByRole("button", { name: /승률/ }));
    const rows = screen.getAllByRole("link");
    expect(rows[0]).toHaveAccessibleName(/콜트/);
    expect(within(rows[0]).getByText("2")).toBeInTheDocument();
  });

  it("순위 머리글을 누르면 응답 순서로 돌아간다", async () => {
    render(<PairStatsTable items={[pair(shelly, 0.45), pair(colt, 0.6)]} />);
    await userEvent.click(screen.getByRole("button", { name: /승률/ }));
    await userEvent.click(screen.getByRole("button", { name: /순위/ }));
    const rows = screen.getAllByRole("link");
    expect(rows[0]).toHaveAccessibleName(/쉘리/);
    expect(within(rows[0]).getByText("1")).toBeInTheDocument();
  });

  it("그리지 않는 행이 있어도 순위가 1 부터 이어진다", () => {
    render(
      <PairStatsTable
        items={[pair(shelly, 0.45), { ...pair(shelly, 0.5), pairBrawler: null }, pair(colt, 0.6)]}
      />,
    );
    const rows = screen.getAllByRole("link");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("1")).toBeInTheDocument();
    expect(within(rows[1]).getByText("2")).toBeInTheDocument();
  });
});
