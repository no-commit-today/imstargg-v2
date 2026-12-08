import { describe, it, expect } from "vitest";
import { toPlayerBrawler } from "@/domains/player/model";
import { toBrawlerItem } from "@/domains/brawler/model";
import type { PlayerBrawlerBuffiesResponse, PlayerBrawlerItemResponse, PlayerBrawlerResponse } from "@/domains/player/dto";
import type { GadgetResponse, HyperChargeResponse, StarPowerResponse } from "@/domains/brawler/dto";

const BASE = "https://cdn.test";

function buffies(owned: {
  gadget?: boolean;
  starPower?: boolean;
  hyperCharge?: boolean;
}): PlayerBrawlerBuffiesResponse {
  const slot = (type: "GADGET" | "STAR_POWER" | "HYPER_CHARGE", o?: boolean) => ({
    item: { type, imageUrl: null },
    owned: o ?? false,
  });
  return {
    gadget: slot("GADGET", owned.gadget),
    starPower: slot("STAR_POWER", owned.starPower),
    hyperCharge: slot("HYPER_CHARGE", owned.hyperCharge),
  } as PlayerBrawlerBuffiesResponse;
}

function brawler(parts: {
  buffies: PlayerBrawlerBuffiesResponse | null;
  gadgets?: PlayerBrawlerItemResponse<GadgetResponse>[];
  starPowers?: PlayerBrawlerItemResponse<StarPowerResponse>[];
  hyperCharge?: PlayerBrawlerItemResponse<HyperChargeResponse> | null;
}): PlayerBrawlerResponse {
  return {
    brawler: null,
    power: 11,
    rank: 20,
    trophies: 500,
    highestTrophies: 600,
    prestigeLevel: 0,
    gadgets: parts.gadgets ?? [],
    gears: [],
    starPowers: parts.starPowers ?? [],
    hyperCharge: parts.hyperCharge ?? null,
    buffies: parts.buffies,
  };
}

const gadget = (id: number, buffy: boolean, owned = true) => ({
  item: {
    id,
    name: { ko: "가젯" },
    imageUrl: `${BASE}/gadget/${id}.webp`,
    ...(buffy ? { buffyStateImageUrl: `${BASE}/gadget/buffy/${id}.webp` } : {}),
  },
  owned,
});

describe("toPlayerBrawler 버피 상태 이미지", () => {
  it("가진 버피 유형의 아이템은 버피 상태 이미지로 바꾼다", () => {
    const pb = toPlayerBrawler(
      brawler({
        buffies: buffies({ gadget: true }),
        gadgets: [gadget(1, true), gadget(2, true)],
      }),
    );
    expect(pb.gadgets.map((g) => g.item.imageUrl)).toEqual([
      `${BASE}/gadget/buffy/1.webp`,
      `${BASE}/gadget/buffy/2.webp`,
    ]);
  });

  it("갖지 않은 버피 유형은 주소가 있어도 지금 그림이다", () => {
    const pb = toPlayerBrawler(
      brawler({
        buffies: buffies({ starPower: false }),
        starPowers: [
          {
            item: {
              id: 3,
              name: { ko: "스타파워" },
              imageUrl: `${BASE}/starpower/3.webp`,
              buffyStateImageUrl: `${BASE}/starpower/buffy/3.webp`,
            },
            owned: true,
          },
        ],
      }),
    );
    expect(pb.starPowers[0].item.imageUrl).toBe(`${BASE}/starpower/3.webp`);
  });

  it("버피를 가졌어도 버피 상태 이미지가 없는 아이템은 지금 그림이다", () => {
    const pb = toPlayerBrawler(
      brawler({
        buffies: buffies({ gadget: true }),
        gadgets: [gadget(1, true), gadget(2, false)],
      }),
    );
    expect(pb.gadgets[1].item.imageUrl).toBe(`${BASE}/gadget/2.webp`);
  });

  it("하이퍼차지도 같은 규칙이다", () => {
    const pb = toPlayerBrawler(
      brawler({
        buffies: buffies({ hyperCharge: true }),
        hyperCharge: {
          item: {
            id: 5,
            name: { ko: "하이퍼차지" },
            imageUrl: `${BASE}/hypercharge/5.webp`,
            buffyStateImageUrl: `${BASE}/hypercharge/buffy/5.webp`,
          },
          owned: true,
        },
      }),
    );
    expect(pb.hyperCharge?.item.imageUrl).toBe(`${BASE}/hypercharge/buffy/5.webp`);
  });

  it("가젯과 하이퍼차지 버피만 가지면 스타파워는 지금 그림으로 남는다", () => {
    const pb = toPlayerBrawler(
      brawler({
        buffies: buffies({ gadget: true, hyperCharge: true, starPower: false }),
        gadgets: [gadget(1, true)],
        starPowers: [
          {
            item: {
              id: 3,
              name: { ko: "스타파워" },
              imageUrl: `${BASE}/starpower/3.webp`,
              buffyStateImageUrl: `${BASE}/starpower/buffy/3.webp`,
            },
            owned: true,
          },
        ],
        hyperCharge: {
          item: {
            id: 5,
            name: { ko: "하이퍼차지" },
            imageUrl: `${BASE}/hypercharge/5.webp`,
            buffyStateImageUrl: `${BASE}/hypercharge/buffy/5.webp`,
          },
          owned: true,
        },
      }),
    );
    expect(pb.gadgets[0].item.imageUrl).toBe(`${BASE}/gadget/buffy/1.webp`);
    expect(pb.hyperCharge?.item.imageUrl).toBe(`${BASE}/hypercharge/buffy/5.webp`);
    expect(pb.starPowers[0].item.imageUrl).toBe(`${BASE}/starpower/3.webp`);
  });

  it("미보유 아이템도 바꾸고 보유 여부는 그대로다", () => {
    const pb = toPlayerBrawler(
      brawler({
        buffies: buffies({ gadget: true }),
        gadgets: [gadget(1, true, false)],
      }),
    );
    expect(pb.gadgets[0]).toMatchObject({
      owned: false,
      item: { imageUrl: `${BASE}/gadget/buffy/1.webp` },
    });
  });

  it("버피가 없는 브롤러와 칸이 없는 옛 응답은 지금 그림이다", () => {
    const none = toPlayerBrawler(
      brawler({ buffies: null, gadgets: [gadget(1, true)] }),
    );
    expect(none.gadgets[0].item.imageUrl).toBe(`${BASE}/gadget/1.webp`);
    const old = toPlayerBrawler(
      brawler({ buffies: buffies({ gadget: true }), gadgets: [gadget(1, false)] }),
    );
    expect(old.gadgets[0].item.imageUrl).toBe(`${BASE}/gadget/1.webp`);
  });

  it("브롤러 화면의 아이템 매퍼는 버피 상태 이미지를 쓰지 않는다", () => {
    expect(
      toBrawlerItem({
        id: 1,
        name: { ko: "가" },
        imageUrl: `${BASE}/gadget/1.webp`,
        buffyStateImageUrl: `${BASE}/gadget/buffy/1.webp`,
      }).imageUrl,
    ).toBe(`${BASE}/gadget/1.webp`);
  });
});
