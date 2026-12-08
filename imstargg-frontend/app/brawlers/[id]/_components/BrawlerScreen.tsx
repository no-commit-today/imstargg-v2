"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import {
  BrawlerAvatar,
  Button,
  FilterBar,
  KeyCell,
  KeyTierCell,
  Select,
  StateView,
  Tab,
  Tabs,
  type SelectOption,
} from "@/ds/components";
import { brawlerQueries } from "@/domains/brawler/queries";
import { formatPatchLabel } from "@/domains/statistics/patch";
import { isDefaultStatsFilter, statisticsQueries, type StatsFilter } from "@/domains/statistics/queries";
import {
  DEFAULT_TROPHY_RANGE,
  STATS_TIER_RANGES,
  TIER_RANGE_LABELS,
  parseTierRange,
} from "@/domains/statistics/ranges";
import { BrawlerInfoTrigger } from "@/features/brawler-info/BrawlerInfoTrigger";
import { useStatsFilter } from "@/features/stats-filter/useStatsFilter";
import { routes } from "@/lib/routes";
import { formatRelativeTime } from "@/lib/time";
import { useActiveSection } from "@/web/useActiveSection";
import { useNow } from "@/web/useNow";
import { parseEventChoice, toEventOptions } from "../_lib/eventOptions";
import { heroMeta, heroMetrics, rarityOf } from "../_lib/heroView";
import type { BrawlerPageData } from "../_lib/loadBrawlerPage";
import { BrawlerHero, LineSkeleton, type HeroState } from "./BrawlerHero";
import { BuildCard } from "./BuildCard";
import { MatchupSection } from "./MatchupSection";
import { RankingCard } from "./RankingCard";
import { RecentBrawlerUpdate } from "./RecentBrawlerUpdate";
import { useRetry } from "@/web/queryFailed";

/** 주소 키(설계 5절): event · tier · patch · trophy. 기본값은 주소에서 뺀다. 렌더마다 새 객체를 만들지 않게 모듈에 둔다. */
const FILTER_KEYS = { event: true, tier: true, patch: true, trophy: true } as const;
const FILTER_DEFAULTS = {};
/** 쪽 안 목차의 절. '잘 맞는 이벤트'(#maps)는 이벤트별 승률 묶음 API 가 없어 그리지 않으므로 목차에도 없다. */
const TOC_IDS = ["overview", "matchups", "build", "ranking"] as const;
const TIER_OPTIONS: readonly SelectOption[] = STATS_TIER_RANGES.map((v) => ({ value: v, label: TIER_RANGE_LABELS[v] }));

/**
 * 1024 미만의 지표 띠(티어 · 승률 · 픽률) 또는 그 자리의 상태 카드. 1024 이상은 머리 안의 띠가 맡아 CSS 로 숨긴다.
 * 받는 중의 덩어리는 값 줄의 줄 높이를 그대로 잡아 띠 높이가 값일 때와 같다.
 */
function MobileKeys({ state }: { state: HeroState }) {
  if (state.kind === "ok" || state.kind === "loading") {
    const m = state.kind === "ok" ? state.metrics : null;
    const busy = <LineSkeleton width={48} now={state.kind === "loading" && state.now} />;
    return (
      <dl className="isg-keys lg:hidden" aria-busy={m ? undefined : true}>
        {m ? <KeyTierCell tier={m.tier} points={m.tierScore} /> : <KeyCell label="티어" value={busy} />}
        <KeyCell label="승률" value={m ? m.winRate : busy} />
        <KeyCell label="픽률" value={m ? m.pickRate : busy} />
      </dl>
    );
  }
  let view: ReactNode;
  if (state.kind === "error") view = <StateView kind="season-stats-error" actions={state.retry} />;
  else view = <StateView kind={state.kind} />;
  return <div className="isg-card lg:hidden">{view}</div>;
}

/**
 * 메타 줄('n전투 · 최근 업데이트: n분 전'). 서버 · 수화 첫 그림은 renderedAt(ISR 이 그린 시각) 기준이라 HTML 과 같고,
 * 붙은 뒤에는 지금 시각으로 바뀐다(30초마다). 시계를 쓰는 가장 작은 자리라 화면 전체를 다시 그리지 않는다.
 */
function MetaLine({ battles, lastBattleAt, renderedAt }: { battles: string; lastBattleAt: string; renderedAt: number }) {
  const now = useNow(renderedAt);
  return <p className={META_LINE}>{`${battles}전투 · 최근 업데이트: ${formatRelativeTime(lastBattleAt, now)}`}</p>;
}

const META_LINE = "text-(length:--fs-small) leading-(--lh-small) text-ink-2";

/** 머리 지표를 받는 동안 메타 줄 자리: 같은 글자 크기 · 줄 높이의 덩어리 한 줄(앞 조건의 전투 수는 두지 않는다). */
function MetaLineSkeleton({ now }: { now: boolean }) {
  return (
    <p className={META_LINE} aria-hidden="true">
      <LineSkeleton width={160} now={now} />
    </p>
  );
}

/**
 * 브롤러 상세 화면(보드 BrawlerDesktop · BrawlerMobile)의 본문. 서버가 받은 기본 조건 값을 첫 그림으로 쓰고,
 * 이벤트(머리 지표만) · 티어 구간 · 패치 · 트로피 구간(빌드만)은 주소 + 쿼리로 바꾼다(RSC 요청 없음).
 * 차례: (경로 · 머리 · 이벤트 셀렉트 · 지표 · 메타 줄 · 쪽 필터 · 목차) → 이기는 법 → 광고(이기는 법에 표가 있을 때) → 빌드 → 랭킹.
 * 1024 에서 자리가 바뀌는 것은 CSS 로만 가르고, 지표 띠만 두 자리에 그린다(설계 6절).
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
  const statsFilter: StatsFilter | null = patchDate === null ? null : { tier: filter.tierRange, patchDate };
  const isDefault = statsFilter !== null && isDefaultStatsFilter(statsFilter, patches);
  const trophy = filter.trophyRange ?? DEFAULT_TROPHY_RANGE;

  // 서버가 받은 정보 문서를 정보 창 쿼리에 넣어 둔다(같은 키 · 같은 모양): 처음 열 때 다시 받지 않는다.
  useQuery({ ...brawlerQueries.info(brawler.id), initialData: info ?? undefined, enabled: false });

  // 머리 지표는 표가 아니라 앞 조건 값을 두지 않는다(keepPreviousData 없음): 받는 동안 덩어리(aria-busy).
  const head = useQuery({
    ...statisticsQueries.brawlerResult(eventId, statsFilter ?? { tier: filter.tierRange, patchDate: "" }),
    initialData: isDefault && eventId === null ? (stats ?? undefined) : undefined,
    // ISR 쪽이 만든 뒤 오래 남았으면 서버 값도 오래됐다: 그 나이로 세어 마운트에 다시 받는다.
    initialDataUpdatedAt: renderedAt,
    enabled: statsFilter !== null,
  });
  const headRetry = useRetry(head);
  const metrics = useMemo(
    () => (headRetry.data ? heroMetrics(headRetry.data, brawler.id) : undefined),
    [headRetry.data, brawler.id],
  );

  // 1024 이상은 머리 안, 미만은 지표 띠 자리에 같은 단추를 둔다. 성공 뒤 포커스는 두 모양 모두 보이는 이름 제목(h1)으로 간다.
  const retry = (
    <Button variant="secondary" busy={headRetry.retrying} onClick={headRetry.retry}>
      다시 시도
    </Button>
  );
  const failed = metrics === undefined && headRetry.failed;
  const loading = statsFilter !== null && metrics === undefined && !failed;
  // 받는 중이 아닌 마지막 머리가 값(지표)을 보였는가. 그 머리를 다른 조건으로 다시 받을 때만 덩어리를 300ms 기다리지 않는다
  // (DS 결정 D: 숫자 → 빈칸 → 덩어리 → 숫자로 끊기지 않게). 처음 진입(앞 값 없음)은 지연 그대로다. 렌더 중 상태 조정.
  const showsValues = metrics !== undefined && metrics !== null;
  const [hadValues, setHadValues] = useState(showsValues);
  if (!loading && hadValues !== showsValues) setHadValues(showsValues);

  let heroState: HeroState;
  if (statsFilter === null) heroState = { kind: "preparing" };
  else if (failed) heroState = { kind: "error", retry };
  else if (metrics === undefined) heroState = { kind: "loading", now: hadValues };
  else if (metrics === null) heroState = { kind: "insufficient" };
  else heroState = { kind: "ok", metrics };

  const lastBattleAt = patches.find((p) => p.patchDate === patchDate)?.lastBattleAt;
  const meta = heroState.kind === "ok" && lastBattleAt ? { battles: heroState.metrics.battles, lastBattleAt } : null;
  // 받는 동안에도 메타 줄 자리를 두어 높이가 그대로다.
  const metaSkeleton = heroState.kind === "loading" && lastBattleAt ? heroState : null;

  const eventOptions = useMemo(() => toEventOptions(events), [events]);
  const patchOptions = useMemo(
    () => patches.map((p) => ({ value: p.patchDate, label: formatPatchLabel(p.patchDate) })),
    [patches],
  );
  const active = useActiveSection(TOC_IDS);
  const current = (id: (typeof TOC_IDS)[number]) => (active === id ? ("location" as const) : undefined);
  const matchupsTitleId = useId();

  const avatar = (
    <BrawlerAvatar name={brawler.name} rarity={rarityOf(brawler.rarity)} imageUrl={brawler.portraitImageUrl} decorative />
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

  return (
    <>
      <RecentBrawlerUpdate brawler={brawler} />
      <div className="flex flex-col gap-12 lg:gap-16">
        <nav aria-label="경로" className="max-lg:hidden">
          <ol className="small m-0 flex list-none items-center gap-4 p-0 text-ink-2">
            <li>
              <Link href={routes.brawlers()} className="text-ink-2">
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
        <div className="contents lg:flex lg:flex-col lg:gap-12">
          <BrawlerHero
            name={brawler.name}
            rarity={rarityOf(brawler.rarity)}
            meta={heroMeta(brawler)}
            portraitUrl={brawler.portraitImageUrl}
            infoButton={infoButton}
            state={heroState}
            titleRef={headRetry.focusRef}
          />
          <div className="contents lg:flex lg:items-center lg:gap-12">
            {statsFilter !== null ? (
              <FilterBar label="지표 거르기">
                <Select
                  label="이벤트"
                  value={eventId === null ? "" : String(eventId)}
                  options={eventOptions}
                  onValueChange={(v) => setFilter({ eventId: v === "" ? null : Number(v) })}
                />
              </FilterBar>
            ) : null}
            <MobileKeys state={heroState} />
            {meta ? <MetaLine battles={meta.battles} lastBattleAt={meta.lastBattleAt} renderedAt={renderedAt} /> : null}
            {metaSkeleton ? <MetaLineSkeleton now={metaSkeleton.now} /> : null}
          </div>
        </div>
        {statsFilter !== null ? (
          <FilterBar label="통계 거르기">
            <Select
              label="티어 구간"
              value={filter.tierRange}
              options={TIER_OPTIONS}
              onValueChange={(v) => setFilter({ tierRange: parseTierRange(v) })}
            />
            <Select label="패치" value={statsFilter.patchDate} options={patchOptions} onValueChange={(v) => setFilter({ patchDate: v })} />
          </FilterBar>
        ) : null}
        <Tabs label="목차">
          <Tab href="#overview" label="개요" current={current("overview")} />
          <Tab href="#matchups" label="이기는 법" current={current("matchups")} />
          <Tab href="#build" label="빌드" current={current("build")} />
          <Tab href="#ranking" label="랭킹" current={current("ranking")} className="max-lg:hidden" />
        </Tabs>
      </div>
      {statsFilter !== null ? (
        <MatchupSection brawler={brawler} filter={statsFilter} isDefault={isDefault} initial={{ enemy, pair, trio }} />
      ) : (
        <section id="matchups" className="flex flex-col gap-12" aria-labelledby={matchupsTitleId}>
          <h2 id={matchupsTitleId} className="title-section m-0 lg:text-[20px]/[28px] lg:tracking-[-0.02em]">
            이기는 법
          </h2>
          <div className="isg-card">
            <StateView kind="preparing" />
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
      />
      <RankingCard brawler={brawler} initial={ranking} />
    </>
  );
}
