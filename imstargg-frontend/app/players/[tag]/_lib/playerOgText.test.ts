import { describe, expect, it } from "vitest";
import { playerOgFallbackText } from "./playerOgText";

describe("playerOgFallbackText", () => {
  it.each(["%23ABC!<script>", "홍길동", "%23ABC DEF", "hello world"])("게임 태그가 아니면 주소의 글자를 싣지 않는다: %s", (tag) => {
    const text = playerOgFallbackText(tag);
    expect(text).toEqual({ name: "게임에 없는 플레이어 태그예요" });
    expect(text.tag).toBeUndefined();
  });

  it("게임 태그면 기록 없음 문구와 태그 줄을 준다", () => {
    expect(playerOgFallbackText("%23cqrry22lv")).toEqual({ name: "플레이어 기록이 아직 없어요", tag: "#CQRRY22LV" });
  });
});
