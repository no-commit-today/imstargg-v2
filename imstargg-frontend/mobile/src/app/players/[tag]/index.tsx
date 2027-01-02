import { useLocalSearchParams } from "expo-router";
import { normalizeTag } from "@/lib/tag";
import { PlayerScreen } from "~/screens/player/PlayerScreen";

export default function PlayerRoute() {
  const { tag } = useLocalSearchParams<{ tag: string }>();
  return <PlayerScreen tag={normalizeTag(tag)} tab="battles" />;
}
