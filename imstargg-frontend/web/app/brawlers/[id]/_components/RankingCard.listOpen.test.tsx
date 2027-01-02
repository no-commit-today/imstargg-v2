import { expect, it } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { toBrawlerRanking } from "@/domains/ranking/model";
import { isListOpen } from "@/features/renewal/listOpen";
import { renderWithPagesRouter } from "../../../../tests/setup/pagesRouter";
import { RankingCard } from "./RankingCard";

it("랭킹 TOP 5 의 행을 누르면 목록 표시를 남긴다", () => {
  const tag = "#Y2R8QPL9C";
  const row = {
    country: "global",
    brawlerId: 16000000,
    rank: 1,
    player: { tag, name: "별빛여우", nameColor: null, iconId: 28000000, iconImageUrl: null, clubName: "하늘 모임" },
    trophies: 3000,
    rankChange: null,
  };
  renderWithPagesRouter(
    <RankingCard
      brawler={{ id: 16000000, name: "쉘리", rarity: "RARE", role: "TANK", portraitImageUrl: null, pinImageUrl: null }}
      initial={[toBrawlerRanking(row)]}
      renderedAt={Date.now()}
    />,
  );
  // 접는 카드라 jsdom 에서는 안쪽이 접근성 나무에서 빠질 수 있다.
  fireEvent.click(screen.getByRole("link", { name: "별빛여우", hidden: true }));
  expect(isListOpen("player", tag)).toBe(true);
});
