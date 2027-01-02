import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useEffect, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import type { Club } from "@/domains/club/model";
import { renewalQueries } from "@/domains/renewal/queries";
import { markListOpen, takeListOpen } from "@/features/renewal/listOpen";
import { recentOf } from "@/features/search/recentOf";
import { routes } from "@/lib/routes";
import { isValidTag } from "@/lib/tag";
import { Gutter } from "~/ds/Gutter";
import { space } from "~/ds/tokens";
import { EntityNotFound } from "~/features/renewal/EntityNotFound";
import { useRecentEntry } from "~/features/renewal/useRecentEntry";
import { useRenewalView } from "~/features/renewal/useRenewalView";
import { ScreenFailure } from "~/features/screen/ScreenFailure";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { TagGuideButton } from "~/features/tag-guide/TagGuideButton";
import { useFreshOnOpen } from "~/platform/useFreshOnOpen";
import { useRetry } from "~/platform/useRetry";
import { clubProfile } from "~/queries/club";
import { ClubDetail } from "./ClubDetail";

type Props = {
  /** normalizeTag 한 것. */
  tag: string;
};

/** 클럽 화면. */
export function ClubScreen({ tag }: Props): ReactNode {
  // 태그 꼴이 아니면 조회를 만들지 않는다
  return isValidTag(tag) ? <StoredClub key={tag} tag={tag} /> : <NotFound tag={tag} />;
}

/** 내용 · 없음 화면 · 실패를 가른다. 차례는 플레이어 화면과 같다. 한쪽을 고치면 다른 쪽도 고친다. */
function StoredClub({ tag }: Props) {
  const client = useQueryClient();
  const club = useQuery({ ...clubProfile(tag), staleTime: useFreshOnOpen() });
  const renewal = useQuery(renewalQueries.get("club", tag));
  const clubRetry = useRetry(club);
  const renewalRetry = useRetry(renewal);
  const onRequest = useRecentEntry("club", tag, club.data, recentOf.club);
  // 받기 전에 떠나면 목록에서 눌렀다는 표시가 남는다. 두면 나중에 검색에서 연 같은 태그가 누르지 않아도 갱신을 요청한다
  useEffect(() => () => void takeListOpen("club", tag), [tag]);

  const onRefresh = () => client.invalidateQueries();
  if (club.data === null) {
    // 갱신이 끝났는데 클럽을 받지 못했다. 없음 화면으로 두면 '불러오는 중…' 에 갇힌다
    if (club.isError) return <ScreenFailure retrying={club.isFetching} onRetry={() => void club.refetch()} />;
    if (renewalRetry.offline || renewalRetry.failed) return <ScreenFailure retrying={renewalRetry.retrying} onRetry={renewalRetry.retry} />;
    // 갱신 상태를 알기 전에 붙이면 이미 진행 중인 태그를 또 요청해 거절된다
    if (renewal.data !== undefined) return <NotFound tag={tag} onRequest={onRequest} onRefresh={onRefresh} />;
  } else if (clubRetry.offline || clubRetry.failed) {
    return <ScreenFailure retrying={clubRetry.retrying} onRetry={clubRetry.retry} />;
  }
  return <ClubContent tag={tag} club={club.data ?? undefined} onRefresh={onRefresh} />;
}

type ContentProps = Props & { club: Club | undefined; onRefresh: () => Promise<unknown> };

/** 저장된 클럽. 받는 동안에는 같은 틀에 덩어리다. */
function ClubContent({ tag, club, onRefresh }: ContentProps) {
  const router = useRouter();
  const renewal = useRenewalView("club", tag);
  const openMember = useCallback(
    (member: string) => {
      markListOpen("player", member);
      router.navigate(routes.player(member));
    },
    [router],
  );
  return <ClubDetail tag={tag} club={club} renewal={renewal} onRefresh={onRefresh} onPressMember={openMember} />;
}

type NotFoundProps = Props & { onRequest?: () => void; onRefresh?: () => Promise<unknown> };

const NotFound = ({ tag, onRequest, onRefresh }: NotFoundProps) => (
  <ScreenScroll menu={null} onRefresh={onRefresh}>
    <Gutter style={styles.page}>
      <EntityNotFound type="club" tag={tag} footer={<TagGuideButton initialType="club" />} onRequest={onRequest} />
    </Gutter>
  </ScreenScroll>
);

const styles = StyleSheet.create({ page: { paddingTop: space[16] } });
