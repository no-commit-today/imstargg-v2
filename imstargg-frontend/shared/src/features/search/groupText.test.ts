import { describe, expect, it } from "vitest";
import { searchGroupEmptyText } from "./groupText";

describe("searchGroupEmptyText", () => {
  it("검색어와 묶음 이름의 받침에 따라 이 · 가를 고른다", () => {
    expect(searchGroupEmptyText("events", "콜트")).toBe("'콜트'가 들어간 이벤트가 없어요");
    expect(searchGroupEmptyText("clubs", "팽")).toBe("'팽'이 들어간 클럽이 없어요");
  });
});
