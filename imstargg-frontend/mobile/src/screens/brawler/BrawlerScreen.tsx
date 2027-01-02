import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import type { Brawler, BrawlerItems } from "@/domains/brawler/model";
import { brawlerQueries } from "@/domains/brawler/queries";
import { findBrawlerRow } from "@/domains/statistics/brawlerRows";
import { resolvePatchDate, type StatsPatch } from "@/domains/statistics/patch";
import { statsQueries, toStatsFilter, type StatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE, DEFAULT_TROPHY_RANGE, isRankedRange } from "@/domains/statistics/ranges";
import { recentOf } from "@/features/search/recentOf";
import { routes } from "@/lib/routes";
import { Button } from "~/ds/Button";
import { Gutter } from "~/ds/Gutter";
import { PageState } from "~/ds/StateView";
import { space } from "~/ds/tokens";
import { ScreenFailure } from "~/features/screen/ScreenFailure";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { ScreenSections } from "~/features/screen/ScreenSections";
import { useOpenMenu } from "~/features/screen/useOpenMenu";
import { StatsFilterBar } from "~/features/stats-filter/StatsFilterBar";
import { updateRecent } from "~/platform/recents";
import { useRetry, type Retry } from "~/platform/useRetry";
import { brawlerDetail, brawlerInfo } from "~/queries/brawler";
import { BrawlerHero } from "./BrawlerHero";
import { BuildCard } from "./BuildCard";
import { EventsCard } from "./EventsCard";
import { KeyCard, type KeyState } from "./KeyCard";
import { MatchupSection } from "./MatchupSection";
import { RankingCard } from "./RankingCard";

/** 브롤러 상세. 숫자가 아닌 주소의 id 는 null 이고 조회를 만들지 않는다. */
export function BrawlerScreen({ id }: { id: number | null }): ReactNode {
  return id === null ? <NotFound /> : <StoredBrawler key={id} id={id} />;
}

/** 내용 · 없음 화면 · 실패를 가른다. */
function StoredBrawler({ id }: { id: number }) {
  const client = useQueryClient();
  const detail = useQuery(brawlerDetail(id));
  const missed = useRetry(detail);
  const blocked = missed.offline || missed.failed ? missed : null;
  // 목록에서 왔으면 이름과 초상을 이미 안다. 여기서 받지는 않는다
  const { data: known } = useQuery({ ...brawlerQueries.list(), enabled: false });

  useEffect(() => {
    if (!detail.data) return;
    const { type, key, name, imageUrl, sub } = recentOf.brawler(detail.data.brawler);
    updateRecent(type, key, { name, imageUrl, sub });
  }, [detail.data]);

  const onRefresh = () => client.invalidateQueries();
  if (detail.data === null) return <NotFound onRefresh={onRefresh} />;
  const brawler = detail.data?.brawler ?? known?.find((one) => one.id === id);
  // 이름을 알면 아이템을 쓰는 빌드만 알린다. 화면을 갈면 읽던 것과 고른 것이 사라진다
  if (blocked && !brawler) return <ScreenFailure retrying={blocked.retrying} onRetry={blocked.retry} />;
  return <BrawlerContent id={id} brawler={brawler} items={detail.data?.items} itemsBlocked={blocked} onRefresh={onRefresh} />;
}

type ContentProps = {
  id: number;
  /** 이름도 모르는 동안에는 undefined. */
  brawler: Brawler | undefined;
  /** 받는 중이거나 받지 못했으면 undefined. */
  items: BrawlerItems | undefined;
  /** 아이템을 받지 못했다. */
  itemsBlocked: Retry<unknown> | null;
  onRefresh: () => Promise<unknown>;
};

function BrawlerContent({ id, brawler, items, itemsBlocked, onRefresh }: ContentProps) {
  const patchList = useRetry(useQuery(statsQueries.patches()));
  const patches = patchList.data;
  /** 패치 목록을 받지 못했다. 통계의 자리마다 이것으로 알린다. */
  const blocked = patchList.offline || patchList.failed ? patchList : null;
  const [tierRange, setTierRange] = useState(DEFAULT_TIER_RANGE);
  // 고르지 않으면 null 이다. 날짜를 넣어 두면 새 패치가 등록돼도 옛 패치에 머문다
  const [pickedPatch, setPickedPatch] = useState<string | null>(null);
  const patchDate = patches ? resolvePatchDate(patches, pickedPatch) : null;
  const filter = toStatsFilter({ tierRange, patchDate });
  // 거의 모든 브롤러에 문서가 있다. 기다리면 버튼이 늘 뒤늦게 나타나므로, 모르는 동안에는 있는 것으로 본다
  const hasInfo = useQuery(brawlerInfo(id)).data !== null;
  const [trophy, setTrophy] = useState(DEFAULT_TROPHY_RANGE);

  return (
    <ScreenSections
      menu="brawlers"
      parent
      onRefresh={onRefresh}
      label="목차"
      first={{ key: "overview", label: "개요" }}
      head={
        <Gutter style={styles.head}>
          <BrawlerHero brawler={brawler} items={(hasInfo && items) || null} />
          <BrawlerKeyCard id={id} filter={filter} ranked={isRankedRange(tierRange)} patches={patches} blocked={blocked} />
          {patches?.length === 0 ? null : (
            <StatsFilterBar
              tierRange={tierRange}
              onTierRangeChange={setTierRange}
              patches={blocked ? [] : patches}
              patchDate={patchDate}
              onPatchDateChange={setPickedPatch}
            />
          )}
        </Gutter>
      }
      sections={[
        { key: "matchups", label: "이기는 법", body: (title) => brawler && <MatchupSection brawler={brawler} filter={patches && filter} blocked={blocked} titleRef={title} /> },
        { key: "maps", label: "이벤트", body: (title) => brawler && <EventsCard brawler={brawler} filter={filter} patches={patches} blocked={blocked} titleRef={title} /> },
        {
          key: "build",
          label: "빌드",
          body: (title) => brawler && <BuildCard brawler={brawler} items={items} blocked={itemsBlocked} hasInfo={hasInfo} trophy={trophy} onTrophyChange={setTrophy} titleRef={title} />,
        },
      ]}
    >
      {brawler ? <RankingCard brawler={brawler} /> : null}
    </ScreenSections>
  );
}

type KeyCardProps = {
  id: number;
  /** 패치를 모르거나 하나도 없으면 null. */
  filter: StatsFilter | null;
  ranked: boolean;
  patches: StatsPatch[] | undefined;
  blocked: Retry<unknown> | null;
};

/** 이 브롤러의 지표 카드. 조회를 머리 안에 두어야 아래 절의 것보다 먼저 나간다. */
function BrawlerKeyCard({ id, filter, ranked, patches, blocked }: KeyCardProps) {
  const stats = useRetry(useQuery(statsQueries.brawlerResult(null, filter)));
  const row = useMemo(() => stats.data && findBrawlerRow(stats.data.items, id), [stats.data, id]);
  const [hadValues, setHadValues] = useState(false);

  const { offline, failed, retrying, retry } = blocked ?? stats;
  let state: KeyState;
  // 패치가 없으면 통계를 부르지 않는다. 부르지 않은 조회도 연결이 끊기면 연결 없음이라 이것을 먼저 본다
  if (patches?.length === 0) state = { type: "preparing" };
  else if (offline || failed) state = { type: offline ? "offline" : "error", retrying, onRetry: retry };
  else if (row === undefined) state = { type: "loading", now: hadValues };
  else state = row ? { type: "ok", row } : { type: "insufficient" };

  const hasValues = state.type === "ok";
  if (state.type !== "loading" && hadValues !== hasValues) setHadValues(hasValues);

  const patch = patches?.find(({ patchDate }) => patchDate === filter?.patchDate);
  return <KeyCard state={state} ranked={ranked} lastBattleAt={patch?.lastBattleAt ?? null} />;
}

function NotFound({ onRefresh }: { onRefresh?: () => Promise<unknown> }) {
  const openMenu = useOpenMenu();
  return (
    <ScreenScroll menu={null} onRefresh={onRefresh}>
      <Gutter style={styles.notFound}>
        <PageState
          type="not-found"
          code="404"
          title="브롤러를 찾을 수 없어요"
          actions={<Button variant="primary" role="link" onPress={() => openMenu(routes.brawlers())}>브롤러 목록</Button>}
        />
      </Gutter>
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  head: { gap: space[12], paddingTop: space[16], paddingBottom: space[12] },
  notFound: { paddingTop: space[16] },
});
