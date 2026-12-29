import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import { brawlerQueries } from "@/domains/brawler/queries";
import type { Player } from "@/domains/player/model";
import { renewalQueries } from "@/domains/renewal/queries";
import { markListOpen, takeListOpen } from "@/features/renewal/listOpen";
import { recentOf, type RecentInput } from "@/features/search/recentOf";
import { routes } from "@/lib/routes";
import { isValidTag } from "@/lib/tag";
import { Gutter } from "~/ds/Gutter";
import { Tabs } from "~/ds/Tabs";
import { space } from "~/ds/tokens";
import { EntityNotFound } from "~/features/renewal/EntityNotFound";
import { useRenewalView } from "~/features/renewal/useRenewalView";
import { ScreenFailure } from "~/features/screen/ScreenFailure";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { TagGuideButton } from "~/features/tag-guide/TagGuideButton";
import { addRecent, updateRecent } from "~/platform/recents";
import { useFreshOnOpen } from "~/platform/useFreshOnOpen";
import { useIsOnline } from "~/platform/useIsOnline";
import { useRetry } from "~/platform/useRetry";
import { ownedBrawlers, playerPercentile, playerProfile } from "~/queries/player";
import { BattlesTab } from "./BattlesTab";
import { PlayerHead } from "./PlayerHead";
import { TabRows, TabScreen } from "./TabScreen";

type Tab = "battles" | "brawlers";
type Props = {
  /** normalizeTag 한 것. */
  tag: string;
  /** 처음 탭. 옮긴 뒤에는 화면이 기억한다. */
  tab: Tab;
};

/** 플레이어 화면. 탭을 옮겨도 주소는 그대로라 뒤로 가면 앞 화면이다. */
export function PlayerScreen({ tag, tab }: Props): ReactNode {
  // 태그 꼴이 아니면 조회를 만들지 않는다
  return isValidTag(tag) ? <StoredPlayer key={tag} tag={tag} tab={tab} /> : <NotFound tag={tag} />;
}

/** 내용 · 없음 화면 · 실패를 가른다. `useRenewal` 은 내용과 없음 화면 가운데 그려진 쪽에서만 부른다. */
function StoredPlayer({ tag, tab }: Props) {
  const client = useQueryClient();
  const staleTime = useFreshOnOpen();
  const profile = useQuery({ ...playerProfile(tag), staleTime });
  const renewal = useQuery(renewalQueries.get("player", tag));
  const profileRetry = useRetry(profile);
  const renewalRetry = useRetry(renewal);
  const onRequest = useRecentPlayer(tag, profile.data);
  // 받기 전에 떠나면 목록에서 눌렀다는 표시가 남는다. 두면 나중에 검색에서 연 같은 태그가 누르지 않아도 갱신을 요청한다
  useEffect(() => () => void takeListOpen("player", tag), [tag]);

  const onRefresh = () => client.invalidateQueries();
  if (profile.data === null) {
    // 갱신이 끝났는데 새 프로필을 받지 못했다. 없음 화면으로 두면 '불러오는 중…' 에 갇힌다
    if (profile.isError) return <ScreenFailure retrying={profile.isFetching} onRetry={() => void profile.refetch()} />;
    if (renewalRetry.offline || renewalRetry.failed) return <ScreenFailure retrying={renewalRetry.retrying} onRetry={renewalRetry.retry} />;
    // 갱신 상태를 알기 전에 붙이면 이미 진행 중인 태그를 또 요청해 거절된다
    if (renewal.data !== undefined) return <NotFound tag={tag} onRequest={onRequest} onRefresh={onRefresh} />;
  } else if (profileRetry.offline || profileRetry.failed) {
    return <ScreenFailure retrying={profileRetry.retrying} onRetry={profileRetry.retry} />;
  }
  return <PlayerContent tag={tag} tab={tab} staleTime={staleTime} onRefresh={onRefresh} />;
}

/** 사람이 불러오기를 누른 태그. 화면을 닫고 다시 열어도 끝나면 최근 검색에 남게 화면 밖에 둔다. */
const requested = new Set<string>();

/**
 * 최근 검색에 있으면 이름과 그림을 새것으로 고치고, 사람이 눌러 불러온 플레이어는 맨 앞에 더한다.
 * 불러오기를 누를 때 부를 함수를 돌려준다.
 */
function useRecentPlayer(tag: string, player: Player | null | undefined): () => void {
  const last = useRef<RecentInput | null>(null);
  useEffect(() => {
    if (!player) return;
    const entry = recentOf.player(player);
    const { name, imageUrl } = entry;
    // 효과는 화면으로 돌아올 때 앞 값으로 먼저 돈다. 또 쓰면 그사이 위의 화면이 고친 이름을 되돌린다
    const changed = last.current?.name !== name || last.current.imageUrl !== imageUrl;
    last.current = entry;
    if (requested.delete(tag)) addRecent(entry);
    else if (changed) updateRecent("player", tag, { name, imageUrl });
  }, [tag, player]);
  return () => void requested.add(tag);
}

type TabProps = { tag: string; staleTime: ReturnType<typeof useFreshOnOpen> };

/** 저장된 플레이어. 받는 동안에는 같은 틀에 덩어리다. */
function PlayerContent({ tag, tab: first, staleTime, onRefresh }: Props & TabProps & { onRefresh: () => Promise<unknown> }) {
  const router = useRouter();
  const online = useIsOnline();
  const [tab, setTab] = useState(first);
  // 조회는 안쪽 부품의 것부터 적힌 차례로 나가고, 안드로이드는 한 서버에 다섯까지만 함께 보낸다.
  // 탭의 것 바로 뒤에 화면을 가르는 프로필을 여기서도 불러 두고, 개수에만 쓰는 브롤러 목록을 맨 끝에 둔다
  const { data: player } = useQuery({ ...playerProfile(tag), staleTime });
  const renewal = useRenewalView("player", tag);
  const owned = useQuery({ ...ownedBrawlers(tag), staleTime });
  const percentile = useQuery({ ...playerPercentile(tag), staleTime });
  const brawlers = useQuery(brawlerQueries.list());

  /** 화면을 막지 않는 값. 받는 중이면 undefined, 받지 못했거나 연결이 없으면 null 이다. 다시 받는 동안에도 null 이라 덩어리가 돌아오지 않는다. */
  const optional = <T,>(value: T | undefined, { isFetchedAfterMount }: { isFetchedAfterMount: boolean }) =>
    value ?? (isFetchedAfterMount || !online ? null : undefined);
  // 저장되기 전에 물은 보유 브롤러는 빈 목록이다. 받은 것으로 치지 않는다
  const own = optional(owned.data?.length || undefined, owned);
  const all = optional(brawlers.data?.length, brawlers);
  const count = own && all ? `${own}/${all}` : own === null || all === null ? "" : null;

  const openClub = (club: string) => {
    markListOpen("club", club);
    router.navigate(routes.club(club));
  };
  const head = (
    <>
      <PlayerHead tag={tag} player={player ?? undefined} percentile={optional(percentile.data, percentile)} renewal={renewal} onPressClub={openClub} />
      <Gutter style={styles.below}>
        <Tabs label="플레이어 보기" items={[{ key: "battles", label: "배틀" }, { key: "brawlers", label: "브롤러", count }]} current={tab} onPress={setTab} />
      </Gutter>
    </>
  );
  const TabContent = tab === "battles" ? BattlesTab : EmptyTab;
  return <TabScreen head={head} onRefresh={onRefresh}><TabContent key={tab} tag={tag} staleTime={staleTime} /></TabScreen>;
}

/** 브롤러 탭의 내용이 올 자리. */
const EmptyTab = (_: TabProps) => <TabRows data={[]} keyExtractor={String} renderItem={() => null} />;

type NotFoundProps = { tag: string; onRequest?: () => void; onRefresh?: () => Promise<unknown> };

const NotFound = ({ tag, onRequest, onRefresh }: NotFoundProps) => (
  <ScreenScroll menu={null} onRefresh={onRefresh}>
    <Gutter style={styles.below}>
      <EntityNotFound type="player" tag={tag} footer={<TagGuideButton />} onRequest={onRequest} />
    </Gutter>
  </ScreenScroll>
);

const styles = StyleSheet.create({
  // 클럽의 누르는 범위는 머리 아래 14 까지다
  below: { paddingTop: space[16] },
});
