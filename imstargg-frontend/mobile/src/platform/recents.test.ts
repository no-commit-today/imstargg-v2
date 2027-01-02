import * as fileSystem from "expo-file-system";
import type { RecentEntry } from "@/lib/recentEntry";

const { File, Paths } = fileSystem;
const stored = () => new File(Paths.document, "search-recents.v1.json");

type Recents = typeof import("./recents");

/** 앱을 다시 켠 것처럼 메모리만 비운다. 파일은 남는다. */
function restart(): Recents {
  let recents!: Recents;
  jest.isolateModules(() => {
    // 대역까지 새것이 되면 파일도 사라진다
    jest.doMock("expo-file-system", () => fileSystem);
    recents = jest.requireActual<Recents>("./recents");
  });
  return recents;
}

const NOW = Date.parse("2026-12-29T09:00:00Z");
const PLAYER = { type: "player", key: "#2PQ9L8YV", name: "가", imageUrl: null, sub: "#2PQ9L8YV" } as const;
const CLUB = { type: "club", key: "#2PQ9L8YV", name: "모임", imageUrl: "https://cdn.test/1.png", sub: "#2PQ9L8YV" } as const;
const brawler = (id: number) => ({ type: "brawler", key: String(id), name: `브롤러 ${id}`, imageUrl: null, sub: null }) as const;
const keysOf = (list: readonly RecentEntry[]) => list.map(({ key }) => key);

beforeEach(() => {
  if (stored().exists) stored().delete();
  jest.spyOn(Date, "now").mockReturnValue(NOW);
});

test("앱을 다시 켜도 남고, 같은 것은 하나만 맨 앞에, 열 개까지다", () => {
  const recents = restart();
  for (let id = 0; id < 12; id += 1) recents.addRecent(brawler(id));
  recents.addRecent(brawler(5));
  const kept = restart().getRecents();
  expect(keysOf(kept)).toEqual(["5", "11", "10", "9", "8", "7", "6", "4", "3", "2"]);
  expect(kept[0]).toEqual({ ...brawler(5), addedAt: NOW });
});

test("깨진 파일이면 빈 목록이고 다시 쓸 수 있다", () => {
  stored().writeSync('[{"type":"pla');
  const recents = restart();
  expect(recents.getRecents()).toEqual([]);
  recents.addRecent(PLAYER);
  expect(keysOf(restart().getRecents())).toEqual([PLAYER.key]);
});

test("모양이 다른 항목만 빠진다", () => {
  const entry = { ...PLAYER, addedAt: NOW };
  stored().writeSync(JSON.stringify([{ ...entry, type: "clan" }, entry, { ...entry, name: undefined }, null]));
  expect(restart().getRecents()).toEqual([entry]);
});

test("쓸 수 없는 기기에서도 던지지 않고 켜 둔 동안은 남는다", () => {
  jest.spyOn(File.prototype, "writeSync").mockImplementation(() => {
    throw new Error("ENOSPC");
  });
  const recents = restart();
  recents.addRecent(PLAYER);
  recents.addRecent(CLUB);
  expect(recents.getRecents().map(({ name }) => name)).toEqual([CLUB.name, PLAYER.name]);
  expect(restart().getRecents()).toEqual([]);
});

test("고치면 이름과 그림만 바뀌고 차례와 더한 시각은 그대로다", () => {
  const recents = restart();
  recents.addRecent(PLAYER);
  recents.addRecent(CLUB);
  jest.mocked(Date.now).mockReturnValue(NOW + 60_000);
  recents.updateRecent("player", PLAYER.key, { name: "나", imageUrl: "https://cdn.test/2.png" });
  const updated = [{ ...CLUB, addedAt: NOW }, { ...PLAYER, name: "나", imageUrl: "https://cdn.test/2.png", addedAt: NOW }];
  expect(recents.getRecents()).toEqual(updated);
  expect(restart().getRecents()).toEqual(updated);
});

test("없는 항목을 고치면 더하지 않고, 쓰지도 알리지도 않는다", () => {
  const recents = restart();
  recents.addRecent(PLAYER);
  const before = recents.getRecents();
  const listener = jest.fn();
  recents.subscribeRecents(listener);
  const writeSync = jest.spyOn(File.prototype, "writeSync");
  recents.updateRecent("club", PLAYER.key, { name: "나" });
  expect(recents.getRecents()).toBe(before);
  expect(writeSync).not.toHaveBeenCalled();
  expect(listener).not.toHaveBeenCalled();
});

test("하나를 지우거나 모두 지우면 다시 켜도 없다", () => {
  const recents = restart();
  recents.addRecent(PLAYER);
  recents.addRecent(CLUB);
  recents.deleteRecent("player", PLAYER.key);
  expect(restart().getRecents()).toEqual([{ ...CLUB, addedAt: NOW }]);
  recents.clearRecents();
  expect(recents.getRecents()).toEqual([]);
  expect(restart().getRecents()).toEqual([]);
});

// 상세를 주소로 바로 열면 목록을 보기 전에 고친다
test("보기 전에 더하거나 고치거나 지워도 앞의 것이 남는다", () => {
  const names = () => restart().getRecents().map(({ name }) => name);
  restart().addRecent(PLAYER);
  restart().addRecent(CLUB);
  restart().updateRecent("player", PLAYER.key, { name: "나" });
  expect(names()).toEqual([CLUB.name, "나"]);
  restart().deleteRecent("club", CLUB.key);
  expect(names()).toEqual(["나"]);
});

test("처음 볼 때 한 번만 읽는다", () => {
  const read = jest.spyOn(File.prototype, "textSync");
  stored().writeSync("[]");
  const recents = restart();
  expect(read).not.toHaveBeenCalled();
  expect(recents.getRecents()).toBe(recents.getRecents());
  expect(read).toHaveBeenCalledTimes(1);
});
