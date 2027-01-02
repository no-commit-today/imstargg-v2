import brawlers from "@fixtures/brawlers.json";
import { act } from "@testing-library/react-native";
import type { QueryClient } from "@tanstack/react-query";
import type { RecentInput } from "@/features/search/recentOf";
import { createQueryClient } from "~/platform/queryClient";
import { addRecent, clearRecents, getRecents } from "~/platform/recents";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { clubReplies, playerReplies } from "../../../tests/setup/replies";
import { refreshRecents } from "./refreshRecents";

const PLAYER = { type: "player", key: "#2LYV0CGPJ", name: "옛 이름", imageUrl: null, sub: "#2LYV0CGPJ" } as const;
const CLUB = { type: "club", key: "#CQRRY22LV", name: "옛 모임", imageUrl: null, sub: "#CQRRY22LV" } as const;
const COLT = { type: "brawler", key: "16000001", name: "옛 콜트", imageUrl: null, sub: null } as const;
const SHELLY = { type: "brawler", key: "16000000", name: "옛 쉘리", imageUrl: null, sub: null } as const;
const EVENT = { type: "event", key: "15000053", name: "옛 맵", imageUrl: null, sub: null } as const;

const ICON = "https://cdn.test/heist.webp";
const PLAYER_PATH = "/v1/players/%232LYV0CGPJ";
const CLUB_PATH = "/v1/clubs/%23CQRRY22LV";
const EVENT_PATH = "/v1/events/15000053";
const event = {
  id: 15000053,
  mode: { id: 2, name: { en: "HEIST", ko: "하이스트" }, iconImageUrl: ICON, resultType: "RESULT" },
  mapName: { en: "Hot Potato", ko: "뜨거운 감자" },
  brawlStarsMapName: "Hot Potato",
  mapImageUrl: null,
};
const REPLIES = { ...playerReplies(), ...clubReplies(), "/v1/brawlers": brawlers, [EVENT_PATH]: event };
const missing = () => new Response(null, { status: 404 });
const failing = () => new Response(null, { status: 503 });

/** 앞의 것이 맨 위인 최근 검색. */
const keep = (...entries: RecentInput[]) => entries.toReversed().forEach(addRecent);
const names = () => getRecents().map(({ name }) => name);

let client: QueryClient;
/** 받고, 실패한 것을 1초 뒤 한 번 더 받을 때까지 기다린다. */
async function refresh() {
  refreshRecents(client, getRecents());
  await act(async () => void (await jest.advanceTimersByTimeAsync(1_100)));
}

beforeEach(() => {
  jest.useFakeTimers();
  clearRecents();
  client = createQueryClient();
});
afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

test("브롤러는 목록 한 번, 나머지는 하나씩 받고, 달라진 것만 고친다", async () => {
  const [shelly, colt] = brawlers.content.map(({ portraitImageUrl }) => portraitImageUrl);
  // 저마다 이름 · 작은 글 · 그림 하나만 다르고, 넷째는 그대로, 끝은 둘이 다르다
  keep(
    { ...PLAYER, imageUrl: "https://cdn.imstargg.com/player/icon/28000000.webp" },
    { ...COLT, name: "콜트", imageUrl: colt!, sub: "옛 역할" },
    { ...EVENT, name: "뜨거운 감자", sub: "하이스트" },
    { ...SHELLY, name: "쉘리", imageUrl: shelly!, sub: "대미지 딜러" },
    CLUB,
  );
  const before = getRecents();
  const api = mockApi(REPLIES);
  await refresh();
  expect(requestsOf(api).toSorted()).toEqual(["/v1/brawlers", CLUB_PATH, EVENT_PATH, PLAYER_PATH].map((path) => `GET ${path}`));
  expect(getRecents()).toEqual([
    { ...before[0], name: "방랑하는고래" },
    { ...before[1], sub: "대미지 딜러" },
    { ...before[2], imageUrl: ICON },
    before[3],
    { ...before[4], name: "푸른 하늘 모임", imageUrl: "https://cdn.imstargg.com/club/badge/8000000.webp" },
  ]);
  // 같은 값으로 다시 쓰지 않는다
  expect(getRecents()[3]).toBe(before[3]);
});

test("없는 플레이어 · 클럽 · 이벤트와 목록에 없는 브롤러는 지우고 503 은 둔다", async () => {
  const unknown = { ...COLT, key: "16009999", name: "없는 브롤러" };
  keep(PLAYER, unknown, CLUB, EVENT, COLT);
  mockApi({ ...REPLIES, [PLAYER_PATH]: missing, [CLUB_PATH]: missing, [EVENT_PATH]: missing });
  await refresh();
  expect(names()).toEqual(["콜트"]);

  clearRecents();
  client.clear();
  keep(PLAYER, CLUB, EVENT, COLT);
  mockApi({ [PLAYER_PATH]: failing, [CLUB_PATH]: failing, [EVENT_PATH]: failing, "/v1/brawlers": failing });
  await refresh();
  expect(names()).toEqual([PLAYER, CLUB, EVENT, COLT].map(({ name }) => name));
});

test("이어 불러도 다시 묻지 않는다", async () => {
  keep(PLAYER, COLT);
  const api = mockApi(REPLIES);
  // 답이 오기 전과 온 뒤
  refreshRecents(client, getRecents());
  await refresh();
  await refresh();
  expect(requestsOf(api).toSorted()).toEqual(["GET /v1/brawlers", `GET ${PLAYER_PATH}`]);
  expect(names()).toEqual(["방랑하는고래", "콜트"]);
});
