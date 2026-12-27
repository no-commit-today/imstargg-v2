import { afterEach, describe, expect, it } from "vitest";
import { isListOpen, markListOpen, takeListOpen } from "./listOpen";

afterEach(() => {
  // 표시는 모듈에 하나뿐이라 시험마다 비운다.
  markListOpen("player", "#비움");
  takeListOpen("player", "#비움");
});

describe("listOpen", () => {
  it("남기지 않았으면 false", () => {
    expect(isListOpen("player", "#ABC")).toBe(false);
    expect(takeListOpen("player", "#ABC")).toBe(false);
  });

  it.each(["#ABC", "#abc", "abc", "%23ABC"])("태그의 모양이 달라도(%s) 같은 대상이다", (tag) => {
    markListOpen("player", tag);
    expect(isListOpen("player", "#ABC")).toBe(true);
    expect(takeListOpen("player", "#ABC")).toBe(true);
  });

  it("isListOpen 은 지우지 않고 takeListOpen 은 한 번만 준다", () => {
    markListOpen("player", "#ABC");
    expect(isListOpen("player", "#ABC")).toBe(true);
    expect(isListOpen("player", "#ABC")).toBe(true);
    expect(takeListOpen("player", "#ABC")).toBe(true);
    expect(isListOpen("player", "#ABC")).toBe(false);
    expect(takeListOpen("player", "#ABC")).toBe(false);
  });

  it("플레이어의 표시를 클럽으로 읽으면 false 이고 표시는 남는다", () => {
    markListOpen("player", "#ABC");
    expect(isListOpen("club", "#ABC")).toBe(false);
    expect(takeListOpen("club", "#ABC")).toBe(false);
    expect(isListOpen("player", "#ABC")).toBe(true);
  });

  it("새로 남기면 앞의 표시는 사라진다", () => {
    markListOpen("player", "#ABC");
    markListOpen("player", "#XYZ");
    expect(isListOpen("player", "#ABC")).toBe(false);
    expect(isListOpen("player", "#XYZ")).toBe(true);
  });
});
