import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { toBrawlerRanking, toClubRanking, toPlayerRanking } from "@/domains/ranking/model";
import { isListOpen, takeListOpen } from "@/features/renewal/listOpen";
import { renderWithPagesRouter } from "../../../tests/setup/pagesRouter";
import { topClubs, topPlayers, type SideRankings } from "../_lib/sideRankings";
import { BrawlerRankingScreen } from "./BrawlerRankingScreen";
import { ClubRankingScreen } from "./ClubRankingScreen";
import { PlayerRankingScreen } from "./PlayerRankingScreen";

/* 랭킹에서 누른 플레이어 · 클럽은 저장돼 있지 않으면 없음 화면이 저절로 불러온다(listOpen). 링크가 그 표시를 남기는지 본다. */

const ROW_TAG = "#2PQ9L8YV";
const CLUB_TAG = "#Q0YL8P2GC";
const SIDE_PLAYER = "#8LGCV2Q9";
const SIDE_CLUB = "#8LGCV2QY";

beforeEach(() => {
  window.history.replaceState(null, "", "/rankings");
  for (const tag of [ROW_TAG, CLUB_TAG, SIDE_PLAYER, SIDE_CLUB]) {
    takeListOpen("player", tag);
    takeListOpen("club", tag);
  }
});

const player = (tag: string, name: string) => ({ tag, name, nameColor: null, iconId: 28000000, iconImageUrl: null, clubName: "하늘 모임" });
const playerRow = (tag: string, name: string) => ({ country: "global", rank: 1, player: player(tag, name), trophies: 80000, rankChange: null });
const clubRow = (tag: string, name: string) => ({
  country: "global",
  tag,
  name,
  badgeId: 8000000,
  badgeImageUrl: null,
  trophies: 3200000,
  rank: 1,
  memberCount: 30,
  rankChange: null,
});
const sidePlayers = [toPlayerRanking(playerRow(SIDE_PLAYER, "옆칸여우"))];
const SIDE: SideRankings = {
  korea: topPlayers(sidePlayers, "kr"),
  global: topPlayers(sidePlayers, "global"),
  other: topClubs([toClubRanking(clubRow(SIDE_CLUB, "옆칸 모임"))], "global", "클럽"),
};

const playerScreen = () => <PlayerRankingScreen side={SIDE} renderedAt={Date.now()} rankings={[toPlayerRanking(playerRow(ROW_TAG, "별빛여우"))]} />;

describe("랭킹 링크가 남기는 목록 표시", () => {
  it("플레이어 랭킹의 행", () => {
    const { push } = renderWithPagesRouter(playerScreen());
    fireEvent.click(screen.getByRole("link", { name: "별빛여우" }));
    expect(push).toHaveBeenCalledTimes(1);
    expect(isListOpen("player", ROW_TAG)).toBe(true);
  });

  it("브롤러 랭킹의 행", () => {
    const brawlers = [{ id: 16000000, name: "쉘리", rarity: "RARE" as const, role: "TANK" as const, portraitImageUrl: null, pinImageUrl: null }];
    renderWithPagesRouter(
      <BrawlerRankingScreen
        side={SIDE}
        renderedAt={Date.now()}
        brawlers={brawlers}
        rankings={[toBrawlerRanking({ ...playerRow(ROW_TAG, "별빛여우"), brawlerId: 16000000 })]}
      />,
    );
    fireEvent.click(screen.getByRole("link", { name: "별빛여우" }));
    expect(isListOpen("player", ROW_TAG)).toBe(true);
  });

  it("클럽 랭킹의 행", () => {
    renderWithPagesRouter(<ClubRankingScreen side={SIDE} renderedAt={Date.now()} rankings={[toClubRanking(clubRow(CLUB_TAG, "하늘 모임"))]} />);
    fireEvent.click(screen.getByRole("link", { name: "하늘 모임" }));
    expect(isListOpen("club", CLUB_TAG)).toBe(true);
    expect(isListOpen("player", CLUB_TAG)).toBe(false);
  });

  it("옆 칸의 플레이어 카드와 클럽 카드", () => {
    renderWithPagesRouter(playerScreen());
    fireEvent.click(screen.getByRole("link", { name: "1위 옆칸여우" }));
    expect(isListOpen("player", SIDE_PLAYER)).toBe(true);
    fireEvent.click(screen.getByRole("link", { name: "1위 옆칸 모임" }));
    expect(isListOpen("club", SIDE_CLUB)).toBe(true);
  });

  // 새 탭은 이 탭의 메모리를 모른다. 여기에 남기면 나중에 같은 태그를 검색으로 열 때 저절로 불러온다.
  it.each([{ metaKey: true }, { ctrlKey: true }])("새 탭으로 여는 클릭(%o)은 표시를 남기지 않는다", (modifier) => {
    const { push } = renderWithPagesRouter(playerScreen());
    fireEvent.click(screen.getByRole("link", { name: "별빛여우" }), modifier);
    fireEvent.click(screen.getByRole("link", { name: "1위 옆칸여우" }), modifier);
    expect(push).not.toHaveBeenCalled();
    expect(isListOpen("player", ROW_TAG)).toBe(false);
    expect(isListOpen("player", SIDE_PLAYER)).toBe(false);
  });
});
