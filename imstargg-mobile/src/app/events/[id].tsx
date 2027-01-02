import { useLocalSearchParams } from "expo-router";
import { parseTierRange } from "@/domains/statistics/ranges";
import { EventScreen } from "~/screens/event/EventScreen";

export default function EventRoute() {
  const { id, tier, patch } = useLocalSearchParams<{ id: string; tier?: string; patch?: string }>();
  return (
    <EventScreen
      // 같은 이벤트의 다른 조건으로 가면 새로 쌓이지 않고 주소만 바뀐다. 처음 조건을 다시 읽게 한다
      key={`${id} ${tier} ${patch}`}
      id={/^\d+$/.test(id) ? Number(id) : null}
      tierRange={parseTierRange(tier)}
      patchDate={patch ?? null}
    />
  );
}
