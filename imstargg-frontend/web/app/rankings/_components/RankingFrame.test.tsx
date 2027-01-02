import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithRouter } from "../../../tests/setup/nextRouter";
import { RankingFrame } from "./RankingFrame";

describe("RankingFrame", () => {
  it("본문의 첫 자리에 목록 머리: 제목 '트로피 랭킹' 앞의 순위표 그림과 트로피 핀(꾸밈)", () => {
    renderWithRouter(
      <RankingFrame current="players">
        <p>내용</p>
      </RankingFrame>,
      { pathname: "/rankings" },
    );
    const main = screen.getByRole("main");
    const head = main.firstElementChild as HTMLElement;
    const heading = within(head).getByRole("heading", { level: 1, name: "트로피 랭킹" }); // alt="" 라 이름은 글자 그대로다
    expect(heading.querySelector("img")).toHaveAttribute("src", "/assets/icon_leaderboards.png");
    const pin = head.querySelector(".isg-pagehead__art img");
    expect(pin).toHaveAttribute("src", "/assets/champie_trophy_pin.webp");
    expect(pin).toHaveStyle({ "--h": "104px" });
    // 띠가 화면 폭을 다 쓰도록 폭을 묶는 것은 머리 아래의 내용이다
    expect(head.nextElementSibling).toContainElement(screen.getByText("내용"));
  });

  it.each([
    ["players", "트로피가 가장 많은 플레이어 200명이에요"],
    ["clubs", "트로피가 가장 많은 클럽 200곳이에요"],
    ["brawlers", "브롤러마다 트로피가 가장 높은 플레이어 200명이에요"],
  ] as const)("설명은 탭마다 다르다: %s", (tab, desc) => {
    renderWithRouter(
      <RankingFrame current={tab}>
        <p>내용</p>
      </RankingFrame>,
      { pathname: "/rankings" },
    );
    expect(screen.getByText(desc)).toHaveClass("isg-pagehead__desc");
  });
});
