import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import type { HostInstance } from "react-native";
import type { Brawler, BrawlerItem, BrawlerItems } from "@/domains/brawler/model";
import { brawlerQueries } from "@/domains/brawler/queries";
import { Button } from "~/ds/Button";
import { BrawlerInfoDialog } from "~/features/brawler-info/BrawlerInfoDialog";

const CDN = "https://cdn.imstargg.com";

const brawlerOf = (id: number, name: string, role: Brawler["role"]): Brawler => ({
  id,
  name,
  rarity: "RARE",
  role,
  portraitImageUrl: `${CDN}/brawler/portrait/${id}.webp`,
  pinImageUrl: null,
});
const itemOf = (type: "gadget" | "starpower" | "hypercharge", id: number, name: string): BrawlerItem => ({ id, name, imageUrl: `${CDN}/${type}/${id}.webp`, rarity: null });

const NO_ITEMS: BrawlerItems = { gadgets: [], gears: [], starPowers: [], hyperCharge: null, buffies: null };
const COLT_ITEMS: BrawlerItems = {
  ...NO_ITEMS,
  gadgets: [itemOf("gadget", 23000273, "쾌속 장전기"), itemOf("gadget", 23000319, "실버 불렛")],
  starPowers: [itemOf("starpower", 23000077, "스피드 부츠"), itemOf("starpower", 23000138, "매그넘 스페셜")],
  hyperCharge: itemOf("hypercharge", 23000614, "쌍권총"),
};

/** 문서의 문장. 수와 null(모르는 값), 그 뒤의 `%` 는 굵은 토막이다. */
const say = (...parts: (string | number | null)[]) => ({
  values: Object.fromEntries(parts.map((part, i) => [i, part])),
  segments: { ko: parts.map((part, i) => (typeof part === "string" ? { text: part, emphasis: part === "%" } : { placeholder: String(i), emphasis: true })) },
});
const unknownFigures = (...names: string[]) => names.map((ko) => ({ name: { ko }, value: null }));

/** 서버가 주는 콜트의 문서에서 한국어만 옮긴 것. */
const COLT_INFO = {
  documentVersion: 1,
  level: 11,
  description: say("스타 파크의 인기 스타 콜트는 출중한 외모와 카리스마, 그리고 화려한 쌍권총 돌리기 기술로 모든 이의 마음을 사로잡습니다. 단 한 명, 쉘리만 빼고요."),
  health: 6200,
  movementSpeed: { ko: "보통" },
  attack: {
    name: { ko: "6연발 리볼버" },
    description: say("일직선으로 6발을 연속으로 발사합니다."),
    figures: unknownFigures("탄당 피해량", "재장전 속도", "사정거리"),
  },
  super: {
    name: { ko: "불렛 스톰" },
    description: say("더 먼 거리까지 대량의 탄환을 발사해 피해를 주고 지형물을 파괴합니다."),
    figures: unknownFigures("탄당 피해량"),
  },
  gadgets: [
    {
      brawlStarsId: 23000273,
      cooldown: null,
      description: say("빠르게 두 번 사격해 목표물의 속도를 늦추고 ", 640, "의 피해를 줍니다."),
      buffy: {
        cooldown: 15,
        description: say("빠르게 두 번 사격해 목표물의 속도를 늦추고 ", 640, "의 피해를 줍니다. 명중할 때마다 탄환 0.5개를 훔칩니다."),
        difference: say("명중할 때마다 탄환 0.5개를 훔칩니다."),
      },
    },
    {
      brawlStarsId: 23000319,
      cooldown: null,
      description: say("주변을 파괴하고 브롤러를 관통하는 총알을 발사해 ", 1200, "의 피해를 줍니다. 탄환이 소모됩니다."),
      buffy: {
        cooldown: 17,
        description: say("주변을 파괴하고 브롤러를 관통하는 거대한 총알을 발사해 ", null, "의 피해를 줍니다. 탄환이 소모됩니다."),
        difference: say("더 커진 총알을 발사해 더 많은 피해를 줍니다."),
      },
    },
  ],
  starPowers: [
    {
      brawlStarsId: 23000077,
      description: say("이동 속도가 ", null, "%", " 증가합니다."),
      buffy: {
        description: say("이동 속도가 ", null, "%", "\u00a0증가하며, 공격 시에는 ", null, "%", " 증가합니다."),
        difference: say("피해를 줄 때 이동 속도가 증가합니다."),
      },
    },
    {
      brawlStarsId: 23000138,
      description: say("일반 공격 사거리와 탄환 속도가 ", null, "%", " 증가합니다."),
      buffy: {
        description: say("공격 범위와 탄환 속도가 ", null, "%", "\u00a0증가하며, 멀리 있는 대상에게 추가 피해를 줍니다."),
        difference: say("멀리 있는 대상에게 더 많은 피해를 입힙니다."),
      },
    },
  ],
  hyperCharge: {
    brawlStarsId: 23000614,
    duration: null,
    description: say("불렛 스톰의 폭이 ", null, "% 더 넓어집니다."),
    buffy: {
      duration: null,
      description: say("불렛 스톰의 범위가 ", 120, "%", " 더 넓어지며, 일반 공격의 탄환이 더욱 빠르게 발사됩니다."),
      difference: say("하이퍼차지 동안 더 빠르게 총알을 발사합니다."),
    },
  },
};

type OpeningInfoProps = { brawler: Brawler; items: BrawlerItems; document: object; atItems?: boolean };

/** 누르면 이 문서로 정보 창이 열린다. */
function OpeningInfo({ brawler, items, document, atItems }: OpeningInfoProps) {
  const client = useQueryClient();
  const opener = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  const show = () => {
    client.setQueryData(brawlerQueries.info(brawler.id).queryKey, document);
    setOpen(true);
  };
  return (
    <>
      <Button ref={opener} variant="text" onPress={show}>{`${brawler.name} 정보`}</Button>
      {open ? <BrawlerInfoDialog brawler={brawler} items={items} atItems={atItems} opener={opener} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const COLT = { brawler: brawlerOf(16000001, "콜트", "DAMAGE_DEALER"), items: COLT_ITEMS, document: COLT_INFO };

export const BRAWLER_INFO: Record<string, ReactNode> = {
  top: <OpeningInfo {...COLT} />,
  items: <OpeningInfo {...COLT} atItems />,
  // 빈 문서는 모르는 판이다
  failed: <OpeningInfo brawler={brawlerOf(16000002, "불", "TANK")} items={NO_ITEMS} document={{}} />,
};
