import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithRouter } from "../../../tests/setup/nextRouter";
import { RankingFrame } from "./RankingFrame";

describe("RankingFrame", () => {
  it("제목 '랭킹' 앞에 꾸밈 그림(순위표)이 있다", () => {
    renderWithRouter(
      <RankingFrame current="players">
        <div />
      </RankingFrame>,
      { pathname: "/rankings" },
    );
    const heading = screen.getByRole("heading", { level: 1, name: "랭킹" }); // alt="" 라 이름은 '랭킹' 그대로다
    const img = heading.querySelector("img");
    expect(img).not.toBeNull();
    expect(img).toHaveAttribute("src", "/assets/icon_leaderboards.png");
    expect(img).toHaveAttribute("alt", "");
  });
});
