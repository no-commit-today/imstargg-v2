import { describe, expect, it } from "vitest";
import {
  parseRecentEntries,
  withoutRecentEntry,
  withRecentEntry,
  withRecentPatch,
  type RecentEntry,
} from "./recentEntry";

const input = (i: number) => ({ type: "player" as const, key: `#P${i}`, name: `n${i}`, imageUrl: null, sub: `#P${i}` });
const entry = (i: number): RecentEntry => ({ ...input(i), addedAt: i });
const keysOf = (list: RecentEntry[]) => list.map((e) => `${e.type}:${e.key}`);

describe("recentEntry", () => {
  it("깨진 글자와 배열이 아닌 값은 null 이고, 모양이 다른 항목만 빠진다", () => {
    expect(parseRecentEntries("{not json")).toBeNull();
    expect(parseRecentEntries("")).toBeNull();
    expect(parseRecentEntries("{}")).toBeNull();
    expect(parseRecentEntries("null")).toBeNull();
    expect(parseRecentEntries("[]")).toEqual([]);
    const wrong = [
      null,
      "#P1",
      { ...entry(1), type: "clan" },
      { ...entry(1), key: 1 },
      { ...entry(1), name: null },
      { ...entry(1), imageUrl: undefined },
      { ...entry(1), sub: 1 },
      { ...entry(1), addedAt: "1" },
    ];
    expect(parseRecentEntries(JSON.stringify([entry(2), ...wrong, entry(3)]))).toEqual([entry(2), entry(3)]);
  });

  it("같은 것은 하나만 남고 새것이 맨 앞이며 열 개까지다", () => {
    const list = [entry(1), entry(2)];
    expect(withRecentEntry(list, { ...input(2), name: "새 이름" }, 9)).toEqual([
      { ...entry(2), name: "새 이름", addedAt: 9 },
      entry(1),
    ]);
    expect(list).toEqual([entry(1), entry(2)]);

    let full: RecentEntry[] = [];
    for (let i = 1; i <= 12; i++) full = withRecentEntry(full, input(i), i);
    expect(full.map((e) => e.addedAt)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
  });

  it("태그가 같아도 플레이어와 클럽은 다른 항목이다", () => {
    const both = withRecentEntry([entry(1)], { ...input(1), type: "club" }, 2);
    expect(keysOf(both)).toEqual(["club:#P1", "player:#P1"]);
    expect(withRecentPatch(both, "club", "#P1", { name: "모임" }).map((e) => e.name)).toEqual(["모임", "n1"]);
    expect(keysOf(withoutRecentEntry(both, "player", "#P1"))).toEqual(["club:#P1"]);
  });

  it("고쳐도 차례와 더한 시각이 그대로다", () => {
    const list = [entry(1), entry(2), entry(3)];
    const patch = { name: "바뀜", imageUrl: "https://x/y.png", sub: "보조" };
    expect(withRecentPatch(list, "player", "#P2", patch)).toEqual([entry(1), { ...entry(2), ...patch }, entry(3)]);
  });

  it("없는 항목을 고치면 받은 배열 그대로다", () => {
    const list = [entry(1)];
    expect(withRecentPatch(list, "player", "#P2", { name: "바뀜" })).toBe(list);
  });

  it("지우면 그 항목만 없다", () => {
    expect(withoutRecentEntry([entry(1), entry(2), entry(3)], "player", "#P2")).toEqual([entry(1), entry(3)]);
  });
});
