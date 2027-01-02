import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import type { BrawlerInfoResponse } from "@/domains/brawler/dto";
import { toBrawlerWithItems } from "@/domains/brawler/model";
import { toBattleEvent, toRotationEvent } from "@/domains/event/model";
import { toBrawlerRanking } from "@/domains/ranking/model";
import {
  toBrawlerResultStats,
  toEnemyResultStatsItem,
  toEventResultStatsItem,
  toItemOwnership,
  toPairResultStatsItem,
  toTrioResultStatsItem,
} from "@/domains/statistics/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import coltDetail from "../../../../../shared/tests/fixtures/api/brawlers/16000001.json";
import brawlerInfo from "../../../../../shared/tests/fixtures/api/brawler-info.json";
import rankedEvents from "../../../../../shared/tests/fixtures/api/events/ranked.json";
import rotationEvents from "../../../../../shared/tests/fixtures/api/events/rotation.json";
import rankingFixture from "../../../../../shared/tests/fixtures/api/rankings/brawlers.json";
import enemyColt from "../../../../../shared/tests/fixtures/api/statistics/enemy/16000001.json";
import eventColt from "../../../../../shared/tests/fixtures/api/statistics/event/16000001.json";
import ownershipColt from "../../../../../shared/tests/fixtures/api/statistics/item-ownership/16000001.json";
import pairColt from "../../../../../shared/tests/fixtures/api/statistics/pair/16000001.json";
import resultAll from "../../../../../shared/tests/fixtures/api/statistics/result-all.json";
import trioColt from "../../../../../shared/tests/fixtures/api/statistics/trio/16000001.json";
import { server } from "../../../../../shared/tests/setup/msw";
import { renderWithProviders } from "../../../../tests/setup/renderWithProviders";
import type { BrawlerPageData } from "../_lib/loadBrawlerPage";
import { BrawlerScreen } from "./BrawlerScreen";

/*
 * 광고 자리(화면 관례: '데이터가 있는' 분기 안, 표 바로 뒤). 슬롯 값은 AdSense 콘솔이 발급하기 전까지 빈 글자라
 * 렌더 결과로는 광고 자리를 볼 수 없다: 이 파일에서만 운영 설정 값(슬롯 · NODE_ENV)을 채운다. 광고 부품은 그대로 쓴다.
 */
vi.mock("@/web/ads/slots", () => ({
  AD_SLOTS: {
    ranking: "slot-ranking",
    brawlerMeta: "slot-brawler-meta",
    brawlerDetail: "slot-brawler-detail",
    events: "slot-events",
    eventDetail: "slot-event-detail",
    playerDetail: "slot-player-detail",
    clubDetail: "slot-club-detail",
  },
}));

/* eslint-disable @typescript-eslint/no-explicit-any -- 픽스처 JSON 을 응답 모양으로 넘긴다 */
const PATCHES: StatsPatch[] = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T14:59:59Z" },
];
const detail = toBrawlerWithItems(coltDetail as any);

function pageData(over: Partial<BrawlerPageData> = {}): BrawlerPageData {
  return {
    brawler: detail.brawler,
    items: detail.items,
    info: brawlerInfo as unknown as BrawlerInfoResponse,
    patches: PATCHES,
    stats: toBrawlerResultStats(resultAll as any),
    enemy: enemyColt.content.map((d) => toEnemyResultStatsItem(d as any)),
    pair: pairColt.content.map((d) => toPairResultStatsItem(d as any)),
    trio: trioColt.content.map((d) => toTrioResultStatsItem(d as any)),
    ownership: toItemOwnership(ownershipColt as any),
    ranking: rankingFixture.content.map((r) => toBrawlerRanking(r as any)),
    eventStats: eventColt.content.map(toEventResultStatsItem),
    rotation: rotationEvents.content.map((r) => toRotationEvent(r as any)),
    rankedEvents: rankedEvents.content.map((e) => toBattleEvent(e as any)),
    renderedAt: Date.now(),
    ...over,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const ads = () => Array.from(document.querySelectorAll<HTMLElement>('ins.adsbygoogle[data-ad-slot="slot-brawler-detail"]'));

describe("BrawlerScreen 광고 자리", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/brawlers/16000001");
    vi.stubEnv("NODE_ENV", "production");
    // 첫 렌더에는 부르지 않는다. 불리면 드러나게 500.
    server.use(http.get("*/v1/*", () => new HttpResponse(null, { status: 500 })));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("상성 · 조합 표가 있으면 '이기는 법' 바로 뒤에 광고 하나", () => {
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    expect(ads()).toHaveLength(1);
    expect(document.getElementById("matchups")!.nextElementSibling).toContainElement(ads()[0]);
  });

  it("상성 · 조합 카드가 모두 '데이터가 부족해요' 면 광고가 없다", () => {
    renderWithProviders(<BrawlerScreen {...pageData({ enemy: [], pair: [], trio: [] })} />);
    expect(document.querySelectorAll('#matchups [data-type="insufficient"]')).toHaveLength(4);
    expect(ads()).toEqual([]);
  });

  it("통계 준비 중(패치 없음)이면 광고가 없다", () => {
    renderWithProviders(<BrawlerScreen {...pageData({ patches: [], stats: null, enemy: null, pair: null, trio: null })} />);
    expect(ads()).toEqual([]);
  });
});
