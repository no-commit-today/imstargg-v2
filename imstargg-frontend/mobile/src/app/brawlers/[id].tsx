import { useLocalSearchParams } from "expo-router";
import { BrawlerScreen } from "~/screens/brawler/BrawlerScreen";

export default function BrawlerRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BrawlerScreen id={/^\d+$/.test(id) ? Number(id) : null} />;
}
