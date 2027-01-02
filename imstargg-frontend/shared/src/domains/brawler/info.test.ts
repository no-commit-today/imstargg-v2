import { describe, expect, it } from "vitest";
import { toBrawlerInfo, UNKNOWN } from "@/domains/brawler/info";
import gus from "../../../tests/fixtures/brawler-info/16000061.json";
import ruffs from "../../../tests/fixtures/brawler-info/16000044.json";

describe("toBrawlerInfo", () => {
  it("빈칸이 값의 글로 바뀐다", () => {
    const info = toBrawlerInfo(gus);

    expect(info?.gadgets[23000514].description).toEqual({
      texts: [
        { text: "유령을 던져 적을 뒤로 밀어내고 ", emphasis: false, value: false },
        { text: "520", emphasis: true, value: true },
        { text: "의 피해를 입힙니다.", emphasis: false, value: false },
      ],
      hasValue: true,
    });
  });

  it("모르는 값은 물음표다", () => {
    const info = toBrawlerInfo(gus);

    expect(info?.starPowers[23000511].description).toEqual({
      texts: [
        { text: "유령에서 얻는 회복치가 ", emphasis: false, value: false },
        { text: "?", emphasis: true, value: true },
        { text: "%", emphasis: true, value: false },
        { text: " 증가합니다.", emphasis: false, value: false },
      ],
      hasValue: true,
    });
  });

  it("values 에 키가 없는 빈칸도 물음표다", () => {
    const info = toBrawlerInfo({
      ...gus,
      description: {
        segments: { ko: [{ text: "피해 " }, { placeholder: "VALUE1", emphasis: true }] },
        values: {},
      },
    });

    expect(info?.description).toEqual({
      texts: [
        { text: "피해 ", emphasis: false, value: false },
        { text: "?", emphasis: true, value: true },
      ],
      hasValue: true,
    });
  });

  it("모름의 표시는 내보낸 UNKNOWN 이다", () => {
    const info = toBrawlerInfo(gus);

    expect(UNKNOWN).toBe("?");
    expect(info?.gadgets[23000514].cooldown).toBe(UNKNOWN);
  });

  it("한국어 토막이 없으면 영어를 쓴다", () => {
    const info = toBrawlerInfo({
      ...gus,
      description: { ...gus.description, segments: { en: gus.description.segments.en } },
    });

    expect(info?.description).toEqual({
      texts: [{ text: gus.description.segments.en[0].text, emphasis: false, value: false }],
      hasValue: false,
    });
  });

  it("수치 줄의 단계 낱말은 한국어 낱말이다", () => {
    const info = toBrawlerInfo(gus);

    expect(info?.movementSpeed).toBe("보통");
    expect(info?.attack?.figures).toEqual([
      { name: "피해량", value: "2160" },
      { name: "치유량", value: "1600" },
      { name: "재장전 속도", value: "보통" },
      { name: "사정거리", value: "초장거리" },
    ]);
  });

  it("거스 문서의 나머지 자리", () => {
    const info = toBrawlerInfo(gus);

    expect(info?.level).toBe(11);
    expect(info?.health).toBe("6600");
    expect(info?.attack?.name).toBe("오싹한 풍선");
    expect(info?.attack?.description?.hasValue).toBe(false);
    expect(info?.super).toEqual({
      name: "스푸키",
      description: {
        texts: [{ text: gus.super.description.segments.ko[0].text, emphasis: false, value: false }],
        hasValue: false,
      },
      figures: [{ name: "보호막", value: "5200" }],
    });
    expect(info?.gadgets[23000513].cooldown).toBe("16");
    expect(info?.gadgets[23000513].buffy?.cooldown).toBe("?");
    expect(info?.gadgets[23000513].buffy?.duration).toBeNull();
    expect(info?.gadgets[23000514].cooldown).toBe("?");
    expect(info?.gadgets[23000514].buffy?.cooldown).toBe("26");
    expect(info?.starPowers[23000511].buffy?.description?.texts[1]).toEqual({
      text: "50",
      emphasis: true,
      value: true,
    });
    expect(info?.starPowers[23000511].buffy?.cooldown).toBeNull();
    expect(info?.starPowers[23000511].buffy?.duration).toBeNull();
    expect(info?.hyperCharge).toMatchObject({
      id: 23000919,
      duration: "?",
      speedPercent: "20",
      damagePercent: "5",
      shieldPercent: "5",
    });
    expect(info?.hyperCharge?.buffy?.duration).toBe("7");
    expect(info?.hyperCharge?.buffy?.cooldown).toBeNull();
  });

  it("버피가 없는 문서의 아이템은 buffy 가 null 이다", () => {
    const info = toBrawlerInfo(ruffs);

    expect(info?.gadgets[23000347].buffy).toBeNull();
    expect(info?.gadgets[23000402].buffy).toBeNull();
    expect(info?.starPowers[23000345].buffy).toBeNull();
    expect(info?.starPowers[23000346].buffy).toBeNull();
    expect(info?.hyperCharge?.buffy).toBeNull();
  });

  it("아이템은 id 로 찾는다", () => {
    const info = toBrawlerInfo(ruffs);

    expect(Object.keys(info?.gadgets ?? {})).toEqual(["23000347", "23000402"]);
    expect(Object.keys(info?.starPowers ?? {})).toEqual(["23000345", "23000346"]);
    expect(info?.gadgets[23000347].cooldown).toBe("16");
    expect(info?.gadgets[23000402].cooldown).toBe("15");
    expect(info?.starPowers[23000345].description?.texts[1].text).toBe("72");
    expect(info?.hyperCharge?.id).toBe(23000860);
    expect(info?.hyperCharge?.description?.texts[1].text).toBe("25");
  });

  it("러프스의 모르는 수치 줄 값은 물음표다", () => {
    const info = toBrawlerInfo(ruffs);

    expect(info?.health).toBe("6000");
    expect(info?.attack?.figures).toEqual([
      { name: "피해량", value: "?" },
      { name: "재장전 속도", value: "?" },
      { name: "사정거리", value: "?" },
    ]);
  });

  describe("깨진 문서", () => {
    it("documentVersion 이 1 이 아니면 null 이다", () => {
      expect(toBrawlerInfo({ ...gus, documentVersion: 2 })).toBeNull();
    });

    it("객체가 아니면 null 이다", () => {
      expect(toBrawlerInfo(null)).toBeNull();
      expect(toBrawlerInfo([])).toBeNull();
      expect(toBrawlerInfo("x")).toBeNull();
    });

    it("gadgets 가 목록이 아니면 그 자리만 비고 나머지는 그대로다", () => {
      const info = toBrawlerInfo({ ...gus, gadgets: { 23000514: gus.gadgets[1] } });

      expect(info?.gadgets).toEqual({});
      expect(info?.health).toBe("6600");
      expect(Object.keys(info?.starPowers ?? {})).toEqual(["23000511", "23000512"]);
      expect(info?.hyperCharge?.id).toBe(23000919);
    });

    it("토막에 모르는 키만 있으면 그 토막을 건너뛴다", () => {
      const info = toBrawlerInfo({
        ...gus,
        description: {
          segments: { ko: [{ text: "앞" }, { icon: "skull" }, { text: "뒤" }] },
          values: {},
        },
      });

      expect(info?.description).toEqual({
        texts: [
          { text: "앞", emphasis: false, value: false },
          { text: "뒤", emphasis: false, value: false },
        ],
        hasValue: false,
      });
    });

    it("토막이 하나도 남지 않는 문장은 null 이다", () => {
      const withDescription = (description: unknown) => toBrawlerInfo({ ...gus, description });

      expect(withDescription({ segments: {}, values: {} })?.description).toBeNull();
      expect(withDescription({ segments: { ko: [], en: [] }, values: {} })?.description).toBeNull();
      expect(
        withDescription({ segments: { ko: [{ icon: "skull" }], en: [] }, values: {} })?.description,
      ).toBeNull();
      expect(
        withDescription({ segments: { ko: [], en: [{ text: "Gus" }] }, values: {} })?.description,
      ).toEqual({ texts: [{ text: "Gus", emphasis: false, value: false }], hasValue: false });
    });

    it("문장의 segments 가 없으면 그 문장은 null 이다", () => {
      const info = toBrawlerInfo({ ...gus, description: { values: {} } });

      expect(info?.description).toBeNull();
      expect(info?.attack?.name).toBe("오싹한 풍선");
    });
  });
});
