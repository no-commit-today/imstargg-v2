import { beforeEach, describe, expect, it } from "vitest";
import {
  RECENTS_KEY,
  RECENTS_LIMIT,
  addRecent,
  clearRecents,
  readRecents,
  removeRecent,
  updateRecent,
} from "@/web/recentSearchStorage";

const V2 = "imstargg.search.recents.v2";

function entry(i: number) {
  return { kind: "player" as const, key: `#P${i}`, name: `n${i}`, imageUrl: null, sub: `#P${i}` };
}

describe("recentSearchStorage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("v2 를 v3 로 한 번 옮기고 v2 를 지운다", () => {
    window.localStorage.setItem(
      V2,
      JSON.stringify([{ kind: "player", tag: "2pp", name: "가", trophies: 1, addedAt: 5 }]),
    );
    expect(readRecents()).toEqual([
      { kind: "player", key: "#2PP", name: "가", imageUrl: null, sub: "#2PP", addedAt: 5 },
    ]);
    expect(window.localStorage.getItem(V2)).toBeNull();
    expect(window.localStorage.getItem(RECENTS_KEY)).not.toBeNull();
    expect(readRecents()).toHaveLength(1);
  });

  it("같은 kind+key 는 하나만, 최신이 앞, 10개까지", () => {
    addRecent(entry(1));
    addRecent({ ...entry(2), kind: "club" });
    addRecent({ ...entry(1), name: "새 이름" });
    const list = readRecents();
    expect(list.map((e) => `${e.kind}:${e.key}`)).toEqual(["player:#P1", "club:#P2"]);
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

  it("removeRecent 는 그 항목만 지운다", () => {
    addRecent(entry(1));
    addRecent({ ...entry(1), kind: "club" });
    removeRecent("player", "#P1");
    expect(readRecents().map((e) => e.kind)).toEqual(["club"]);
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
    const fav = JSON.stringify([{ kind: "player", tag: "#A" }]);
    window.localStorage.setItem("imstargg.search.favorites.v2", fav);
    addRecent(entry(1));
    clearRecents();
    expect(window.localStorage.getItem("imstargg.search.favorites.v2")).toBe(fav);
  });
});
