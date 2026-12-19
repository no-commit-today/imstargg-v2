import { describe, expect, it } from "vitest";
import { displayName } from "@/domains/enums/displayName";

describe("displayName", () => {
  it("색 코드를 지운다(여는 쪽 <c…> 는 숫자 또는 16진 여섯 · 여덟 자리, 닫는 쪽 </c>)", () => {
    expect(displayName("<c5>이름</c>")).toBe("이름");
    expect(displayName("앞<c3>가운데</c>뒤")).toBe("앞가운데뒤");
    expect(displayName("<cff00aa>이름</c>")).toBe("이름");
    expect(displayName("<cff00aa80>이름</c>")).toBe("이름");
    expect(displayName("<c12>이름</c>")).toBe("이름");
    expect(displayName("<c>이름</c>")).toBe("이름");
    expect(displayName("<c1>가</c><c2>나</c>")).toBe("가나");
  });

  it("짝이 맞지 않아도 여는 쪽 · 닫는 쪽을 따로 지운다", () => {
    expect(displayName("<c5>이름")).toBe("이름");
    expect(displayName("이름</c>")).toBe("이름");
  });

  it("색 코드가 아닌 꺾쇠 글자는 남긴다", () => {
    expect(displayName("<3 이름")).toBe("<3 이름");
    expect(displayName("<cz>이름")).toBe("<cz>이름");
    expect(displayName("<cafe>이름")).toBe("<cafe>이름");
    expect(displayName("<cab>")).toBe("<cab>");
  });

  it("일반 이름의 앞뒤 · 가운데 공백, 이모지, 외국 문자는 그대로 둔다", () => {
    expect(displayName(" 이름 이름 ", "#AAAA1111")).toBe(" 이름 이름 ");
    expect(displayName("\u3000이름", "#AAAA1111")).toBe("\u3000이름");
    expect(displayName("이름\u{1F525}", "#AAAA1111")).toBe("이름\u{1F525}");
    expect(displayName("名前 Ñame", "#AAAA1111")).toBe("名前 Ñame");
  });

  it("보이는 글자가 없으면 태그를 돌려준다", () => {
    const tag = "#AAAA1111";
    expect(displayName("", tag)).toBe(tag);
    expect(displayName("   ", tag)).toBe(tag);
    expect(displayName("\u3000\u3000", tag)).toBe(tag);
    expect(displayName("\u3164", tag)).toBe(tag);
    expect(displayName("\u115F\u1160\uFFA0", tag)).toBe(tag);
    expect(displayName("\u2800", tag)).toBe(tag);
    expect(displayName("\u200B\u200C\u200D\u200E\u200F", tag)).toBe(tag);
    expect(displayName("\u2060\u2061\u2062\u2063\u2064\uFEFF", tag)).toBe(tag);
    expect(displayName("\u00AD\u180E", tag)).toBe(tag);
  });

  it("빈 이름 판정은 색 코드를 지운 뒤에 한다", () => {
    expect(displayName("<c5></c>", "#AAAA1111")).toBe("#AAAA1111");
    expect(displayName("<c5>\u3164</c>", "#AAAA1111")).toBe("#AAAA1111");
  });

  it("태그 없이 부르면 색 코드만 지우고 빈 결과도 그대로 돌려준다", () => {
    expect(displayName("<c5></c>")).toBe("");
    expect(displayName("\u3164")).toBe("\u3164");
    expect(displayName("")).toBe("");
  });
});
