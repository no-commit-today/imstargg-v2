import { beforeEach, describe, expect, it } from "vitest";
import { RECENTS_LIMIT } from "@/lib/recentEntry";
import {
  RECENTS_KEY,
  addRecent,
  clearRecents,
  readRecents,
  deleteRecent,
  updateRecent,
} from "@/web/recentSearchStorage";

const V2 = "imstargg.search.recents.v2";

function entry(i: number) {
  return { type: "player" as const, key: `#P${i}`, name: `n${i}`, imageUrl: null, sub: `#P${i}` };
}

describe("recentSearchStorage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("v3(판별자 kind)를 v4(type)로 한 번 옮기고 v3 를 지운다", () => {
    window.localStorage.setItem(
      "imstargg.search.recents.v3",
      JSON.stringify([
        { kind: "club", key: "#C1", name: "모임", imageUrl: null, sub: "#C1", addedAt: 7 },
        { kind: "nope", key: "x", name: "x", imageUrl: null, sub: null, addedAt: 1 },
      ]),
    );
    expect(readRecents()).toEqual([{ type: "club", key: "#C1", name: "모임", imageUrl: null, sub: "#C1", addedAt: 7 }]);
    expect(window.localStorage.getItem("imstargg.search.recents.v3")).toBeNull();
    expect(JSON.parse(window.localStorage.getItem(RECENTS_KEY)!)).toHaveLength(1);
  });

  it("v2 를 v4 로 한 번 옮기고 v2 를 지운다", () => {
    window.localStorage.setItem(
      V2,
      JSON.stringify([{ kind: "player", tag: "2pp", name: "가", trophies: 1, addedAt: 5 }]),
    );
    expect(readRecents()).toEqual([
      { type: "player", key: "#2PP", name: "가", imageUrl: null, sub: "#2PP", addedAt: 5 },
    ]);
    expect(window.localStorage.getItem(V2)).toBeNull();
    expect(window.localStorage.getItem(RECENTS_KEY)).not.toBeNull();
    expect(readRecents()).toHaveLength(1);
  });

  it("같은 type+key 는 하나만, 최신이 앞, 10개까지", () => {
    addRecent(entry(1));
    addRecent({ ...entry(2), type: "club" });
    addRecent({ ...entry(1), name: "새 이름" });
    const list = readRecents();
    expect(list.map((e) => `${e.type}:${e.key}`)).toEqual(["player:#P1", "club:#P2"]);
    expect(list[0].name).toBe("새 이름");
    for (let i = 10; i < 25; i++) addRecent(entry(i));
    expect(readRecents()).toHaveLength(RECENTS_LIMIT);
    expect(readRecents()[0].key).toBe("#P24");
  });

  it("updateRecent 는 순서와 addedAt 을 지키고 값만 바꾼다", () => {
    addRecent(entry(1));
    addRecent(entry(2));
    const before = readRecents();
    updateRecent("player", "#P1", { name: "바뀜", imageUrl: "https://x/y.png" });
    const after = readRecents();
    expect(after.map((e) => e.key)).toEqual(before.map((e) => e.key));
    expect(after[1]).toEqual({ ...before[1], name: "바뀜", imageUrl: "https://x/y.png" });
    expect(after[1].addedAt).toBe(before[1].addedAt);
  });

  // 값을 받는 동안 목록을 지웠을 때 빈 목록이 다시 저장되지 않게 한다
  it("없는 항목을 고치면 아무것도 저장하지 않는다", () => {
    updateRecent("player", "#P1", { name: "바뀜" });
    expect(window.localStorage.getItem(RECENTS_KEY)).toBeNull();
  });

  it("deleteRecent 는 그 항목만 지운다", () => {
    addRecent(entry(1));
    addRecent({ ...entry(1), type: "club" });
    deleteRecent("player", "#P1");
    expect(readRecents().map((e) => e.type)).toEqual(["club"]);
  });

  it("clearRecents 는 모두 지운다", () => {
    addRecent(entry(1));
    clearRecents();
    expect(readRecents()).toEqual([]);
  });

  it("깨진 JSON 은 비우고 [] 를 준다", () => {
    window.localStorage.setItem(RECENTS_KEY, "{not json");
    expect(readRecents()).toEqual([]);
    expect(window.localStorage.getItem(RECENTS_KEY)).toBeNull();
  });

  it("즐겨찾기 키는 건드리지 않는다", () => {
    const fav = JSON.stringify([{ type: "player", tag: "#A" }]);
    window.localStorage.setItem("imstargg.search.favorites.v2", fav);
    addRecent(entry(1));
    clearRecents();
    expect(window.localStorage.getItem("imstargg.search.favorites.v2")).toBe(fav);
  });
});
