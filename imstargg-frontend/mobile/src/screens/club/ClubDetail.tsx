import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View, type HostInstance, type ListRenderItemInfo } from "react-native";
import { DEFAULT_MEMBER_SORT, sortMembers, type MemberSortKey } from "@/domains/club/members";
import type { Club, ClubMember } from "@/domains/club/model";
import type { TableSort } from "@/lib/sort";
import { Button } from "~/ds/Button";
import { Card, FoldCard } from "~/ds/Card";
import { SegmentedControl } from "~/ds/choices";
import { useFontScale } from "~/ds/fontScale";
import { Gutter } from "~/ds/Gutter";
import { moveReader } from "~/ds/moveReader";
import { StateView } from "~/ds/StateView";
import { Surface } from "~/ds/Surface";
import { rowHeight } from "~/ds/table/columns";
import { TableHead } from "~/ds/table/TableHead";
import { Text } from "~/ds/Text";
import { colors, radius, space } from "~/ds/tokens";
import type { RenewalView } from "~/features/renewal/useRenewalView";
import { ScreenList } from "~/features/screen/ScreenList";
import { ClubHead } from "./ClubHead";
import { descriptionOf, distributionOf, MEMBER_COLUMNS, MEMBERS_FIRST_PAGE } from "./clubView";
import { MemberRow, WaitingRow } from "./MemberRow";
import { TrophyDistribution, WaitingDistribution } from "./TrophyDistribution";

const VIEWS = [
  { value: "members", label: "멤버" },
  { value: "distribution", label: "트로피 분포" },
] as const;

/** 받는 동안의 줄마다 이름의 폭. */
const WAITING_NAMES = [72, 90, 56, 84, 64, 92, 60, 88];
const NONE: readonly ClubMember[] = [];
const keyOf = ({ tag }: ClubMember) => tag;

type Props = {
  tag: string;
  /** 받는 중이면 undefined. 값이 와도 같은 틀이라 고른 보기와 정렬이 남는다. */
  club: Club | undefined;
  renewal: RenewalView;
  onRefresh: () => Promise<unknown>;
  /** 바뀌면 모든 줄을 다시 그린다. */
  onPressMember: (tag: string) => void;
};

/** 클럽의 머리와, 멤버의 표나 트로피 분포. */
export function ClubDetail({ tag, club, renewal, onRefresh, onPressMember }: Props): ReactNode {
  const [view, setView] = useState<(typeof VIEWS)[number]["value"]>("members");
  const [sort, setSort] = useState<TableSort<MemberSortKey>>(DEFAULT_MEMBER_SORT);
  const [expanded, setExpanded] = useState(false);
  /** 보기 전환이 끝나는 자리. 위가 띠에 가린 칸도 눌리므로 시작하는 자리로는 모자란다. */
  const [viewsEnd, setViewsEnd] = useState(0);

  const listed = view === "members";
  const members = club?.members ?? NONE;
  const empty = club !== undefined && members.length === 0;
  const hasMore = !expanded && members.length > MEMBERS_FIRST_PAGE;
  const sorted = useMemo(() => sortMembers(members, sort), [members, sort]);
  const shown = useMemo(() => (hasMore ? sorted.slice(0, MEMBERS_FIRST_PAGE) : sorted), [sorted, hasMore]);

  /** 더 보기를 눌렀다. 새로 보인 첫 줄이 놓이면 비운다. */
  const revealing = useRef(false);
  const reveal = () => {
    revealing.current = true;
    setExpanded(true);
  };
  const landReader = useCallback((row: HostInstance | null) => {
    if (!row || !revealing.current) return;
    revealing.current = false;
    moveReader({ current: row });
  }, []);
  // 줄이 놓이기 전에 화면이 가려지면 잊는다. 돌아온 순간 초점을 옮기지 않는다
  useEffect(() => () => void (revealing.current = false), []);

  // 더 보기가 있는 동안에는 보이는 줄이 여기에 닿지 않는다
  const lastIndex = members.length - 1;
  const renderMember = useCallback(
    ({ item, index }: ListRenderItemInfo<ClubMember>) => (
      <MemberRow ref={index === MEMBERS_FIRST_PAGE ? landReader : undefined} member={item} last={index === lastIndex} onPress={onPressMember} />
    ),
    [landReader, lastIndex, onPressMember],
  );

  let distribution: ReactNode = null;
  if (!listed) distribution = club ? <TrophyDistribution {...distributionOf(club)} requiredTrophies={club.requiredTrophies} /> : <WaitingDistribution />;
  const description = club ? descriptionOf(club) : null;
  return (
    <ScreenList
      menu="rankings"
      parent
      onRefresh={onRefresh}
      data={listed ? shown : NONE}
      keyExtractor={keyOf}
      renderItem={renderMember}
      rowHeight={rowHeight(useFontScale())}
      // 분포는 멤버보다 짧다. 내린 채 바꾸면 스크롤이 위로 당겨져 누른 칸이 달아난다
      reachable={viewsEnd}
      head={
        <>
          <ClubHead tag={tag} club={club} renewal={renewal} />
          <View collapsable={false} onLayout={({ nativeEvent: { layout } }) => setViewsEnd(layout.y + layout.height)}>
            <Gutter style={styles.views}><SegmentedControl fill label="보기 전환" options={VIEWS} value={view} onValueChange={setView} /></Gutter>
          </View>
          {listed ? (
            <Gutter style={styles.aboveTable}>
              <View style={styles.title}>
                <Text type="title-section" role="heading">멤버</Text>
                {club ? <Text type="caption" color="ink-2">{`${members.length}명`}</Text> : null}
              </View>
            </Gutter>
          ) : null}
        </>
      }
      renderSticky={listed && !empty ? (stuck) => <TableHead columns={MEMBER_COLUMNS} sort={sort} onSort={setSort} stuck={stuck} /> : undefined}
      foot={
        // 소개의 자리가 바뀌면 보기를 오갈 때 접힌다. 앞의 것은 없어도 null 로 자리를 지킨다
        <Gutter>
          {listed && !club ? (
            <View aria-busy>
              {WAITING_NAMES.map((width, i) => <WaitingRow key={i} width={width} last={i === WAITING_NAMES.length - 1} />)}
            </View>
          ) : null}
          {listed && empty ? <Card flush><StateView type="empty" message="클럽 멤버가 없어요" /></Card> : null}
          {listed && hasMore ? (
            <View style={styles.more}>
              <Surface name="card"><Button variant="secondary" onPress={reveal}>더 보기</Button></Surface>
            </View>
          ) : null}
          {distribution}
          {description ? (
            <View style={styles.description}>
              <FoldCard title="클럽 소개"><Text type="body-compact">{description}</Text></FoldCard>
            </View>
          ) : null}
        </Gutter>
      }
    />
  );
}

const styles = StyleSheet.create({
  views: { paddingVertical: space[16] },
  aboveTable: { paddingBottom: space[8] },
  title: { flexDirection: "row", alignItems: "baseline", gap: space[8] },
  // 줄이 목록의 칸이라 카드로 감싸지 못한다. 표의 끝을 이어 칠한다
  more: {
    alignItems: "center",
    paddingTop: space[4],
    paddingHorizontal: space[16],
    paddingBottom: space[12],
    borderBottomLeftRadius: radius[16],
    borderBottomRightRadius: radius[16],
    backgroundColor: colors.surface,
  },
  description: { marginTop: space[16] },
});
