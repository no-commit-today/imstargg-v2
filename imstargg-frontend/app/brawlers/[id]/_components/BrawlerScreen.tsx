"use client";

import { brawlerRarityKey } from "@/domains/brawler/rarityKey";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import {
  BrawlerAvatar,
  Button,
  FilterBar,
  Select,
  StateView,
  Tab,
  Tabs,
  type SelectOption,
} from "@/ds/components";
import { brawlerQueries } from "@/domains/brawler/queries";
import { formatPatchLabel } from "@/domains/statistics/patch";
import { isDefaultStatsFilter, statsQueries, toStatsFilter } from "@/domains/statistics/queries";
import {
  DEFAULT_TROPHY_RANGE,
  STATS_TIER_RANGES,
  TIER_RANGE_ICONS,
  TIER_RANGE_LABELS,
  isRankedRange,
  parseTierRange,
} from "@/domains/statistics/ranges";
import { BrawlerInfoTrigger } from "@/features/brawler-info/BrawlerInfoTrigger";
import { useStatsFilter } from "@/features/stats-filter/useStatsFilter";
import { routes } from "@/lib/routes";
import { CRUMB_LINK } from "@/shell/pageContent";
import { useActiveSection } from "@/web/useActiveSection";
import { parseEventChoice, toEventOptions } from "../_lib/eventOptions";
import { heroMeta, heroMetrics } from "../_lib/heroView";
import type { BrawlerPageData } from "../_lib/loadBrawlerPage";
import { BrawlerHero } from "./BrawlerHero";
import { BuildCard } from "./BuildCard";
import type { HeroState } from "./HeroState";
import { KeyCard } from "./KeyCard";
import { MatchupSection } from "./MatchupSection";
import { RankingCard } from "./RankingCard";
import { RecentBrawlerUpdate } from "./RecentBrawlerUpdate";
import { serverSnapshot } from "@/web/serverSnapshot";
import { StatsMetaLine } from "@/features/stats-meta/StatsMetaLine";
import { useRetry } from "@/web/queryFailed";

/** 주소 키(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절): event · tier · patch · trophy. 기본값은 주소에서 뺀다. 렌더마다 새 객체를 만들지 않게 모듈에 둔다. */
const FILTER_KEYS = { event: true, tier: true, patch: true, trophy: true } as const;
const FILTER_DEFAULTS = {};
/** 쪽 안 목차의 절. '잘 맞는 이벤트'(#maps)는 이벤트별 승률 묶음 API 가 없어 그리지 않으므로 목차에도 없다. */
const TOC_IDS = ["overview", "matchups", "build", "ranking"] as const;
const TIER_OPTIONS: readonly SelectOption[] = STATS_TIER_RANGES.map((v) => ({
  value: v,
  label: TIER_RANGE_LABELS[v],
  iconUrl: TIER_RANGE_ICONS[v],
}));

/**
 * 브롤러 상세 화면(보드 BrawlerDesktop · BrawlerMobile)의 본문. 서버가 받은 기본 조건 값을 첫 그림으로 쓰고,
 * 이벤트(머리 지표만) · 티어 구간 · 패치 · 트로피 구간(빌드만)은 주소 + 쿼리로 바꾼다(RSC 요청 없음).
 * 차례: (경로 · 머리 · 지표 카드(1024 미만) · 쪽 필터 · 목차) → 이기는 법 → 광고(이기는 법에 표가 있을 때) → 빌드 → 랭킹.
 * 744 · 1024 에서 자리가 바뀌는 것은 CSS 로만 가르고, 이벤트 셀렉트 · 지표만 두 자리(머리 · 지표 카드)에 그린다(README BrawlerHero).
 */
export function BrawlerScreen({
  brawler,
  items,
  info,
  patches,
  stats,
  enemy,
  pair,
  trio,
  ownership,
  ranking,
  events,
  renderedAt,
}: BrawlerPageData) {
  const { filter, setFilter } = useStatsFilter(FILTER_KEYS, FILTER_DEFAULTS, patches);
  const eventId = parseEventChoice(events, filter.eventId);
  const patchDate = filter.patchDate;
  const statsFilter = toStatsFilter(filter);
  const isDefault = isDefaultStatsFilter(statsFilter, patches);
  const ranked = isRankedRange(filter.tierRange);
  const trophy = filter.trophyRange ?? DEFAULT_TROPHY_RANGE;

  // 서버가 받은 정보 문서를 정보 창 쿼리에 넣어 둔다(같은 키 · 같은 모양): 처음 열 때 다시 받지 않는다.
  useQuery({ ...brawlerQueries.info(brawler.id), initialData: info ?? undefined, enabled: false });

  // 머리 지표는 표가 아니라 앞 조건 값을 두지 않는다(keepPreviousData 없음): 받는 동안 덩어리(aria-busy).
  const head = useQuery({
    ...statsQueries.brawlerResult(eventId, statsFilter),
    ...serverSnapshot(isDefault && eventId === null ? stats : null, renderedAt),
  });
  const headRetry = useRetry(head);
  const metrics = useMemo(
    () => (headRetry.data ? heroMetrics(headRetry.data, brawler.id) : undefined),
    [headRetry.data, brawler.id],
  );

  // 1024 이상은 머리 안, 미만은 지표 카드에 같은 단추를 둔다. 성공 뒤 포커스는 두 모양 모두 보이는 이름 제목(h1)으로 간다.
  const retry = (
    <Button variant="secondary" busy={headRetry.retrying} onClick={headRetry.retry}>
      다시 시도
    </Button>
  );
  const failed = metrics === undefined && headRetry.failed;
  const loading = statsFilter !== null && metrics === undefined && !failed;
  // 받는 중이 아닌 마지막 머리가 값(지표)을 보였는가. 그 머리를 다른 조건으로 다시 받을 때만 덩어리를 300ms 기다리지 않는다
  // (DS 결정 D `design-system/project/components/StateView/README.md`: 숫자 → 빈칸 → 덩어리 → 숫자로 끊기지 않게). 처음 진입(앞 값 없음)은 지연 그대로다. 렌더 중 상태 조정.
  const showsValues = metrics !== undefined && metrics !== null;
  const [hadValues, setHadValues] = useState(showsValues);
  if (!loading && hadValues !== showsValues) setHadValues(showsValues);

  let heroState: HeroState;
  if (statsFilter === null) heroState = { type: "preparing" };
  else if (failed) heroState = { type: "error", retry };
  else if (metrics === undefined) heroState = { type: "loading", now: hadValues };
  else if (metrics === null) heroState = { type: "insufficient" };
  else heroState = { type: "ok", metrics };

  const lastBattleAt = patches.find((p) => p.patchDate === patchDate)?.lastBattleAt ?? null;

  const eventOptions = useMemo(() => toEventOptions(events), [events]);
  const patchOptions = useMemo(
    () => patches.map((p) => ({ value: p.patchDate, label: formatPatchLabel(p.patchDate) })),
    [patches],
  );
  const active = useActiveSection(TOC_IDS);
  const current = (id: (typeof TOC_IDS)[number]) => (active === id ? ("location" as const) : undefined);
  const matchupsTitleId = useId();

  const avatar = (
    <BrawlerAvatar name={brawler.name} rarity={brawlerRarityKey(brawler.rarity)} imageUrl={brawler.portraitImageUrl} decorative />
  );
  const infoButton = info ? (
    <BrawlerInfoTrigger
      brawlerId={brawler.id}
      name={brawler.name}
      items={items}
      avatar={avatar}
      trigger={<Button variant="icon" icon={Info} label={`${brawler.name} 정보`} />}
    />
  ) : null;

  // 지표에만 걸려 그것이 바꾸는 숫자 옆(머리 · 지표 카드)에 선다. 쪽 필터 줄에 두면 상대 · 조합 표까지 거르는 것처럼 읽힌다.
  const eventSelect =
    statsFilter !== null ? (
      <Select
        label="이벤트"
        value={eventId === null ? "" : String(eventId)}
        options={eventOptions}
        onValueChange={(v) => setFilter({ eventId: v === "" ? null : Number(v) })}
      />
    ) : null;

  return (
    <>
      <RecentBrawlerUpdate brawler={brawler} />
      <div className="flex flex-col gap-12 md:gap-16">
        <nav aria-label="경로" className="max-md:hidden">
          <ol className="small m-0 flex list-none items-center gap-4 p-0 text-ink-2">
            <li>
              <Link href={routes.brawlers()} className={CRUMB_LINK}>
                브롤러
              </Link>
            </li>
            <li aria-hidden="true">›</li>
            <li>
              <span aria-current="page" className="text-ink">
                {brawler.name}
              </span>
            </li>
          </ol>
        </nav>
        <div className="contents md:flex md:flex-col md:gap-12">
          <BrawlerHero
            name={brawler.name}
            rarity={brawlerRarityKey(brawler.rarity)}
            meta={heroMeta(brawler)}
            portraitUrl={brawler.portraitImageUrl}
            infoButton={infoButton}
            eventSelect={eventSelect}
            state={heroState}
            ranked={ranked}
            titleRef={headRetry.focusRef}
          />
          <KeyCard eventSelect={eventSelect} state={heroState} ranked={ranked} lastBattleAt={lastBattleAt} renderedAt={renderedAt} />
        </div>
        {statsFilter !== null ? (
          <div className="contents lg:flex lg:items-center lg:justify-between lg:gap-12">
            <FilterBar label="통계 거르기">
              <Select
                label="티어 구간"
                value={filter.tierRange}
                options={TIER_OPTIONS}
                onValueChange={(v) => setFilter({ tierRange: parseTierRange(v) })}
              />
              <Select label="패치" value={statsFilter.patchDate} options={patchOptions} onValueChange={(v) => setFilter({ patchDate: v })} />
            </FilterBar>
            {/* 1024 미만은 지표 카드의 두 줄이 맡는다 */}
            {heroState.type === "ok" && lastBattleAt ? (
              <StatsMetaLine
                className="max-lg:hidden"
                battles={heroState.metrics.battles}
                lastBattleAt={lastBattleAt}
                renderedAt={renderedAt}
              />
            ) : null}
          </div>
        ) : null}
        <Tabs label="목차">
          <Tab href="#overview" label="개요" current={current("overview")} />
          <Tab href="#matchups" label="이기는 법" current={current("matchups")} />
          <Tab href="#build" label="빌드" current={current("build")} />
          <Tab href="#ranking" label="랭킹" current={current("ranking")} className="max-md:hidden" />
        </Tabs>
      </div>
      {statsFilter !== null ? (
        <MatchupSection brawler={brawler} filter={statsFilter} eventPicked={eventId !== null} isDefault={isDefault} initial={{ enemy, pair, trio }} renderedAt={renderedAt} />
      ) : (
        <section id="matchups" className="flex flex-col gap-12" aria-labelledby={matchupsTitleId}>
          <h2 id={matchupsTitleId} className="isg-section-title">
            이기는 법
          </h2>
          <div className="isg-card">
            <StateView type="preparing" />
          </div>
        </section>
      )}
      <BuildCard
        brawler={brawler}
        items={items}
        hasInfo={info !== null}
        trophy={trophy}
        onTrophyChange={(t) => setFilter({ trophyRange: t })}
        initial={ownership}
        renderedAt={renderedAt}
      />
      <RankingCard brawler={brawler} initial={ranking} renderedAt={renderedAt} />
    </>
  );
}
