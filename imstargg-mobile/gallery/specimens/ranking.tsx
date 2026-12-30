import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import type { Brawler } from "@/domains/brawler/model";
import type { Country } from "@/domains/ranking/country";
import { RankingList } from "~/screens/rankings/RankingList";
import type { RankingTab } from "~/screens/rankings/useRanking";
import { BRAWLERS } from ".";
import { CLUB_RANKINGS, PLAYER_RANKINGS } from "./rankingRows";

const ALL_BRAWLERS = BRAWLERS.map(({ label: name, image: pinImageUrl }, i): Brawler => ({ id: 16000000 + i, name, rarity: "RARE", role: "TANK", portraitImageUrl: null, pinImageUrl }));

/** 200줄의 랭킹. 국가와 브롤러를 바꿔도 줄은 같다. 줄을 누르면 클럽 견본이 열린다. */
export function Ranking() {
  const router = useRouter();
  const [tab, setTab] = useState<RankingTab>("players");
  const [country, setCountry] = useState<Country>("global");
  const [brawlerId, setBrawlerId] = useState(ALL_BRAWLERS[0]!.id);
  const openClub = useCallback(() => router.push("/screen/club"), [router]);
  return (
    <RankingList
      tab={tab}
      onTabChange={setTab}
      country={country}
      onCountryChange={setCountry}
      brawlers={ALL_BRAWLERS}
      brawler={ALL_BRAWLERS.find(({ id }) => id === brawlerId)!}
      onBrawlerChange={setBrawlerId}
      rankings={tab === "clubs" ? CLUB_RANKINGS : PLAYER_RANKINGS}
      busy={false}
      failure={null}
      onRefresh={async () => undefined}
      onPressPlayer={openClub}
      onPressClub={openClub}
    />
  );
}
