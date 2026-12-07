import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TrioStatsTable } from "@app/brawlers/[id]/_components/TrioStatsTable";
import type { Brawler } from "@/domains/brawler/model";
import type { TrioResultStatsItem } from "@/domains/statistics/model";

const self: Brawler = { id: 16000000, name: "브롤러", rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null };
const shelly: Brawler = { id: 16000001, name: "쉘리", rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null };
const colt: Brawler = { id: 16000002, name: "콜트", rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null };
const bull: Brawler = { id: 16000003, name: "불", rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null };

function trio(pairBrawlers: Brawler[], winRate = 0.55): TrioResultStatsItem {
  return { brawler: self, pairBrawlers, battleCount: 100, pickRate: 0.1, winRate };
}

describe("TrioStatsTable", () => {
  it("조합 브롤러 2명이 각자 상세 링크다", () => {
    render(<TrioStatsTable items={[trio([shelly, colt])]} />);
    expect(screen.getByRole("link", { name: "쉘리" })).toHaveAttribute("href", "/brawlers/16000001");
    expect(screen.getByRole("link", { name: "콜트" })).toHaveAttribute("href", "/brawlers/16000002");
  });

  it("픽률은 소수 셋째 자리까지 보인다", () => {
    render(<TrioStatsTable items={[{ ...trio([shelly, colt]), pickRate: 0.00012 }]} />);
    expect(screen.getByText("0.012%")).toBeInTheDocument();
  });

  it("pairBrawlers 가 2명이 아닌 행은 그리지 않는다", () => {
    render(<TrioStatsTable items={[trio([shelly, colt]), trio([bull], 0.5)]} />);
    expect(screen.queryByRole("link", { name: "불" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("티어 열이 없다", () => {
    render(<TrioStatsTable items={[trio([shelly, colt])]} />);
    expect(screen.queryByLabelText(/티어$/)).toBeNull();
    expect(screen.queryByRole("button", { name: /티어/ })).toBeNull();
  });

  it("승률로 정렬해도 순위 값은 응답 순서 그대로다", async () => {
    render(<TrioStatsTable items={[trio([shelly, colt], 0.45), trio([colt, bull], 0.6)]} />);
    await userEvent.click(screen.getByRole("button", { name: /승률/ }));
    const firstRow = screen.getAllByRole("link")[0].closest(".data-row") as HTMLElement;
    expect(within(firstRow).getByRole("link", { name: "불" })).toBeInTheDocument();
    expect(within(firstRow).getByText("2")).toBeInTheDocument();
  });

  it("그리지 않는 행이 있어도 순위가 1 부터 이어진다", () => {
    render(<TrioStatsTable items={[trio([shelly, colt]), trio([bull]), trio([colt, bull])]} />);
    const rows = screen.getAllByRole("link").map((l) => l.closest(".data-row") as HTMLElement);
    const uniqueRows = [...new Set(rows)];
    expect(uniqueRows).toHaveLength(2);
    expect(within(uniqueRows[0]).getByText("1")).toBeInTheDocument();
    expect(within(uniqueRows[1]).getByText("2")).toBeInTheDocument();
  });

  it("순위 머리글을 누르면 응답 순서로 돌아간다", async () => {
    render(<TrioStatsTable items={[trio([shelly, colt], 0.45), trio([colt, bull], 0.6)]} />);
    await userEvent.click(screen.getByRole("button", { name: /승률/ }));
    await userEvent.click(screen.getByRole("button", { name: /순위/ }));
    const firstRow = screen.getAllByRole("link")[0].closest(".data-row") as HTMLElement;
    expect(within(firstRow).getByRole("link", { name: "쉘리" })).toBeInTheDocument();
    expect(within(firstRow).getByText("1")).toBeInTheDocument();
  });
});
