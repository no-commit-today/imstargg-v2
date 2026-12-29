import type { RecentEntry } from "@/lib/recentEntry";
import { recentGroup } from "./panelGroups";

const PLAYER = { type: "player", key: "#2PQ9L8YV", name: "가", imageUrl: "https://cdn.test/player.png", sub: "#2PQ9L8YV" } as const;
const CLUB = { type: "club", key: "#8QJ2", name: "모임", imageUrl: null, sub: "#8QJ2" } as const;
const BRAWLER = { type: "brawler", key: "16000001", name: "콜트", imageUrl: null, sub: "대미지 딜러" } as const;
const EVENT = { type: "event", key: "15000053", name: "뜨거운 감자", imageUrl: "https://cdn.test/heist.webp", sub: "하이스트" } as const;
const ALL = [PLAYER, CLUB, BRAWLER, EVENT];

const rowsOf = (...entries: Omit<RecentEntry, "addedAt">[]) => recentGroup(entries.map((entry, i) => ({ ...entry, addedAt: 1_000 - i }))).rows;

test("이벤트는 맵 이름이 위이고 모드 이름이 아래다", () => {
  expect(rowsOf(EVENT)).toEqual([expect.objectContaining({ type: "event", name: "뜨거운 감자", sub: "하이스트", imageUrl: EVENT.imageUrl, label: "뜨거운 감자, 하이스트" })]);
});

test("작은 글이 없으면 이름만 읽는다", () => {
  expect(rowsOf({ ...EVENT, sub: null })[0]).toMatchObject({ sub: null, label: "뜨거운 감자" });
});

test("종류마다 그 상세로 간다", () => {
  expect(rowsOf(...ALL).map(({ href }) => href)).toEqual(["/players/%232PQ9L8YV", "/clubs/%238QJ2", "/brawlers/16000001", "/events/15000053"]);
});

test("고르면 저장한 값 그대로 다시 더한다", () => {
  expect(rowsOf(...ALL).map(({ recent }) => recent)).toEqual(ALL);
});

test("태그가 같은 플레이어와 클럽도 다른 줄이다", () => {
  const keys = rowsOf(PLAYER, { ...CLUB, key: PLAYER.key }).map(({ key }) => key);
  expect(new Set(keys).size).toBe(2);
});
