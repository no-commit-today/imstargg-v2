import { useInfiniteQuery, useQuery, type InfiniteData, type UseInfiniteQueryResult } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View, type HostInstance, type ListRenderItemInfo } from "react-native";
import type { Battle } from "@/domains/battle/model";
import { battleQueries } from "@/domains/battle/queries";
import { summarizeModes, summarizeRecentBattles } from "@/domains/battle/summary";
import { markListOpen } from "@/features/renewal/listOpen";
import { isNotFound } from "@/lib/http/errors";
import type { SliceResponse } from "@/lib/http/types";
import { routes } from "@/lib/routes";
import { Button } from "~/ds/Button";
import { Card, CardHead } from "~/ds/Card";
import { Gutter } from "~/ds/Gutter";
import { moveReader } from "~/ds/moveReader";
import { StateView } from "~/ds/StateView";
import { Surface } from "~/ds/Surface";
import { useExpandedRows } from "~/ds/table/useExpandedRows";
import { Text } from "~/ds/Text";
import { colors, radius, space } from "~/ds/tokens";
import { announce } from "~/platform/announce";
import { recheckOnline } from "~/platform/queryManagers";
import type { useFreshOnOpen } from "~/platform/useFreshOnOpen";
import { useIsOnline } from "~/platform/useIsOnline";
import { useRetry } from "~/platform/useRetry";
import { playerProfile } from "~/queries/player";
import { BattleRow } from "./battles/BattleRow";
import { toBattleRows, type BattleRowItem } from "./battles/battleRows";
import { LoadingBattles } from "./battles/LoadingBattles";
import { ModeWinRates } from "./battles/ModeWinRates";
import { RecentSummary } from "./battles/RecentSummary";
import { TabRows } from "./TabScreen";

const TITLE = "최근 전투";
const FAILED = "전투 기록을 불러오지 못했어요";
const OFFLINE = "인터넷에 연결되지 않았어요";

type Query = UseInfiniteQueryResult<InfiniteData<SliceResponse<Battle>>>;
type Props = {
  /** normalizeTag 한 것. */
  tag: string;
  /** 화면이 한 번 부른 것. */
  staleTime: ReturnType<typeof useFreshOnOpen>;
};

const keyOf = ({ key }: BattleRowItem) => key;

/** 배틀 탭. 요약과 모드별 승률은 목록과 같은 조회의 첫 쪽으로 센다. */
export function BattlesTab({ tag, staleTime }: Props): ReactNode {
  const router = useRouter();
  const query = useInfiniteQuery({ ...battleQueries.playerBattles(tag), staleTime });
  const { data } = query;
  const rows = useMemo(() => toBattleRows(data?.pages ?? [], tag), [data, tag]);
  const first = data?.pages[0]?.content;
  const summary = useMemo(() => first && summarizeRecentBattles(first, tag), [first, tag]);
  const modes = useMemo(() => first && summarizeModes(first), [first]);

  // 몇 분 전은 받은 시각으로 센다. 받아 둔 것으로 열면 연 시각이다. 흐르게 하면 그때마다 모든 줄이 다시 그려진다
  const [openedAt] = useState(Date.now);
  const now = Math.max(openedAt, query.dataUpdatedAt);
  const { expanded, toggle } = useExpandedRows();
  const openPlayer = useCallback(
    (other: string) => {
      markListOpen("player", other);
      router.navigate(routes.player(other));
    },
    [router],
  );
  const renderBattle = useCallback(
    ({ item }: ListRenderItemInfo<BattleRowItem>) => (
      <View style={styles.row}>
        <BattleRow item={item} now={now} open={expanded.has(item.key)} onToggle={toggle} onPressPlayer={openPlayer} />
      </View>
    ),
    [now, expanded, toggle, openPlayer],
  );

  // 줄이 목록의 칸이라 카드 하나로 감싸지 못한다. 머리와 줄과 끝이 저마다 흰 면을 칠한다
  return (
    <TabRows
      data={rows}
      keyExtractor={keyOf}
      renderItem={renderBattle}
      head={
        <Gutter style={styles.head}>
          {summary ? <RecentSummary summary={summary} /> : null}
          {rows.length > 0 ? (
            <View style={styles.cardTop}><Surface name="card"><CardHead title={TITLE} /></Surface></View>
          ) : (
            <NoBattles tag={tag} query={query} />
          )}
        </Gutter>
      }
      foot={
        rows.length > 0 ? (
          <Gutter style={styles.foot}>
            <View style={styles.cardBottom}><Surface name="card"><MoreBattles query={query} count={rows.length} /></Surface></View>
            {modes ? <ModeWinRates summary={modes} /> : null}
          </Gutter>
        ) : undefined
      }
    />
  );
}

/** 줄이 없을 때 그 자리에 보이는 것: 받는 중 · 전투 없음 · 연결 없음 · 실패. */
function NoBattles({ tag, query }: { tag: string; query: Query }) {
  const { offline, failed, retrying, retry } = useRetry(query);
  // 받는 것은 화면이다
  const { data: profile } = useQuery({ ...playerProfile(tag), enabled: false });
  const notFound = isNotFound(query.error);
  // 저장된 적 없는 플레이어다. 곧 없음 화면이 덮으므로 전투가 없다고 하지 않는다
  if (notFound && !profile) return <LoadingBattles />;

  const again = <Button variant="secondary" busy={retrying} onPress={retry}>다시 시도</Button>;
  let state: ReactNode;
  if (notFound || query.data) state = <StateView type="empty" message="전투 기록이 없어요. 전적 갱신을 눌러 주세요" />;
  else if (offline) state = <StateView type="offline" message={OFFLINE} action={again} />;
  else if (failed) state = <StateView type="error" message={FAILED} action={again} />;
  else return <LoadingBattles />;
  return <Card title={TITLE} flush>{state}</Card>;
}

/** 전투 카드의 끝: 더 보기 · 받지 못함 · 끝 글. `count` 는 받은 전투의 수다. */
function MoreBattles({ query, count }: { query: Query; count: number }) {
  const [checking, setChecking] = useState(false);
  const online = useIsOnline();
  // 연결이 없으면 더 보기가 실패하지 않고 멈춘다
  const offline = !online && query.isPaused;
  // 다시 받는 동안에도 잠근다. 그때 다음 쪽을 부르면 다시 받기가 취소되고 새 전투가 빠진 채 새것으로 표시된다
  const busy = offline ? checking : query.fetchStatus !== "idle";

  /** 지금 끝에 놓인 버튼이나 글. */
  const shown = useRef<HostInstance>(null);
  /** 누른 버튼과 그때의 전투 수. 결과가 오면 비운다. */
  const pressed = useRef<{ button: HostInstance | null; count: number }>(null);
  const press = () => {
    pressed.current = { button: shown.current, count };
    if (offline) {
      // 연결되면 멈춘 것이 스스로 이어진다
      setChecking(true);
      void recheckOnline().finally(() => setChecking(false));
    } else void query.fetchNextPage({ cancelRefetch: false });
  };
  useEffect(() => {
    if (!pressed.current || busy) return;
    const { button, count: before } = pressed.current;
    if (count > before) announce(`전투 ${count - before}개를 더 불러왔어요`);
    // 누른 버튼이 사라졌으면 읽기 초점을 그 자리에 온 것으로 옮긴다
    if (shown.current !== button) moveReader(shown);
    pressed.current = offline ? { button: shown.current, count } : null;
  });
  // 화면이 가려지면 받던 것이 버려진다. 함께 잊어, 돌아온 순간 바뀐 버튼으로 초점을 옮기지 않는다
  useEffect(() => () => void (pressed.current = null), []);

  const message = offline ? OFFLINE : query.isFetchNextPageError ? FAILED : null;
  if (!query.hasNextPage) {
    return (
      <View style={styles.more}>
        <View ref={shown} accessible collapsable={false}><Text type="caption" color="ink-3">더 이상 기록이 없어요</Text></View>
      </View>
    );
  }
  return (
    <View style={styles.more}>
      {message ? <View aria-live="polite" collapsable={false}><Text type="caption" color="ink-2" align="center">{message}</Text></View> : null}
      <Button key={message ? "again" : "more"} ref={shown} variant="secondary" busy={busy} onPress={press}>{message ? "다시 시도" : "더 보기"}</Button>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: space[16], paddingTop: space[16] },
  cardTop: { borderTopLeftRadius: radius[16], borderTopRightRadius: radius[16], backgroundColor: colors.surface },
  row: { paddingHorizontal: space[8], paddingBottom: space[4], backgroundColor: colors.surface },
  cardBottom: { borderBottomLeftRadius: radius[16], borderBottomRightRadius: radius[16], backgroundColor: colors.surface },
  foot: { gap: space[16] },
  more: { alignItems: "center", gap: space[8], paddingTop: space[8], paddingBottom: space[16], paddingHorizontal: space[16] },
});
