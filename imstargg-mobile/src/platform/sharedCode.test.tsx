import { screen } from "@testing-library/react-native";
import { Text } from "react-native";
import brawlers from "@fixtures/brawlers.json";
import type { BrawlerResponse } from "@/domains/brawler/dto";
import { toBrawler } from "@/domains/brawler/model";
import { useRenewal } from "@/domains/renewal/queries";
import { roleTotals } from "@/features/owned-brawlers/ownedRows";
import { isListOpen, markListOpen } from "@/features/renewal/listOpen";
import { searchGroupEmptyText } from "@/features/search/groupText";
import { recentOf } from "@/features/search/recentOf";
import { runSearch } from "@/features/search/runSearch";
import { visibleSearchGroups } from "@/features/search/searchView";
import { mockApi } from "../../tests/setup/api";
import { renderScreen } from "../../tests/setup/render";

function Probe() {
  const renewal = useRenewal("player", "#2PP");
  return <Text>{renewal ? "훅이 돈다" : ""}</Text>;
}

// 웹의 node_modules 에도 react 와 react-query 가 있다. 공유 코드가 그쪽을 잡으면 QueryClient 를 찾지 못하거나 훅이 깨진다.
test("공유 코드의 훅은 모바일 앱의 react 와 QueryClient 를 쓴다", async () => {
  mockApi({ "/v1/players/%232PP/renewal": () => new Response(null, { status: 404 }) });
  await renderScreen(<Probe />);
  expect(screen.getByText("훅이 돈다")).toBeOnTheScreen();
});

test("웹의 `features` 여섯 파일을 앱의 이름으로 부른다", async () => {
  const colt = toBrawler(brawlers.content.find(({ name }) => name.ko === "콜트") as BrawlerResponse);
  expect(roleTotals([])[0]).toEqual({ role: null, battles: 0, winRate: null });
  markListOpen("player", "2pp");
  expect(isListOpen("player", "#2PP")).toBe(true);
  expect(searchGroupEmptyText("events", "콜트")).toBe("'콜트'가 들어간 이벤트가 없어요");
  expect(recentOf.brawler(colt)).toMatchObject({ type: "brawler", name: "콜트" });
  const none = async () => ({ items: [], hasNext: false });
  const view = await runSearch("콜트", { players: none, clubs: none, brawlers: async () => [colt], events: async () => [], brawlerStats: async () => [] }, 5);
  expect(visibleSearchGroups(view)).toEqual(["brawlers"]);
});
