import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import type { Country } from "@/domains/ranking/country";
import { markListOpen } from "@/features/renewal/listOpen";
import { routes } from "@/lib/routes";
import { ScreenFailure } from "~/features/screen/ScreenFailure";
import { RankingList } from "./RankingList";
import { useRanking, type RankingTab } from "./useRanking";

/** 처음 값이다. 그 뒤에 고른 것은 화면의 상태다. */
type Props = { tab: RankingTab; brawler?: number | null; country?: Country };

/** 랭킹 화면. 플레이어 · 클럽 · 브롤러별이 한 화면의 탭이다. */
export function RankingsScreen({ tab: firstTab, brawler: firstBrawler = null, country: firstCountry = "global" }: Props): ReactNode {
  const client = useQueryClient();
  const router = useRouter();
  const [tab, setTab] = useState(firstTab);
  const [country, setCountry] = useState(firstCountry);
  /** 고르지 않았으면 null 이고, 목록의 첫 브롤러를 보인다. */
  const [pickedBrawler, setPickedBrawler] = useState(firstBrawler);
  const { everShown, ...ranking } = useRanking(tab, country, pickedBrawler);
  const openPlayer = useCallback(
    (tag: string) => {
      markListOpen("player", tag);
      router.navigate(routes.player(tag));
    },
    [router],
  );
  const openClub = useCallback(
    (tag: string) => {
      markListOpen("club", tag);
      router.navigate(routes.club(tag));
    },
    [router],
  );

  const { failure } = ranking;
  if (failure && !everShown) return <ScreenFailure retrying={failure.retrying} onRetry={failure.retry} />;
  return (
    <RankingList
      {...ranking}
      tab={tab}
      onTabChange={setTab}
      country={country}
      onCountryChange={setCountry}
      onBrawlerChange={setPickedBrawler}
      onRefresh={() => client.invalidateQueries()}
      onPressPlayer={openPlayer}
      onPressClub={openClub}
    />
  );
}
