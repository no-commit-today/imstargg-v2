import { useLocalSearchParams } from "expo-router";
import { normalizeTag } from "@/lib/tag";
import { ClubScreen } from "~/screens/club/ClubScreen";

export default function ClubRoute() {
  const { tag } = useLocalSearchParams<{ tag: string }>();
  return <ClubScreen tag={normalizeTag(tag)} />;
}
