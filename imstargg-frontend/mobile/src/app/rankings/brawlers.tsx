import { useLocalSearchParams } from "expo-router";
import { parseCountry } from "@/domains/ranking/country";
import { RankingsScreen } from "~/screens/rankings/RankingsScreen";

export default function BrawlerRankingRoute() {
  const params = useLocalSearchParams<{ brawler?: string; country?: string }>();
  const brawler = /^\d+$/.test(params.brawler ?? "") ? Number(params.brawler) : null;
  const country = parseCountry(params.country);
  // 같은 화면에서 주소만 바뀌어도 앞 브롤러가 남지 않게 새로 만든다
  return <RankingsScreen key={`${brawler}:${country}`} tab="brawlers" brawler={brawler} country={country} />;
}
