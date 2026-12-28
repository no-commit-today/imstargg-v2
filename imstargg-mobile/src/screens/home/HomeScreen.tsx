import { useQuery } from "@tanstack/react-query";
import { ScrollView } from "react-native";
import { eventQueries } from "@/domains/event/queries";
import { Text } from "~/ds/Text";
import { useIsOnline } from "~/platform/useIsOnline";

/** 설정을 확인하는 임시 화면이다. 디자인은 홈을 만들 때 입힌다(설계 9절 4). */
export function HomeScreen() {
  const online = useIsOnline();
  const { data, isError } = useQuery(eventQueries.rotation());
  if (data) {
    return (
      <ScrollView>
        <Text type="title-section" role="heading">지금 진행 중</Text>
        {data.map(({ event }) => (
          <Text type="body-compact" key={event.id}>{`${event.mode?.name} · ${event.mapName}`}</Text>
        ))}
      </ScrollView>
    );
  }
  if (!online) return <Text type="body-compact">인터넷에 연결되지 않았어요</Text>;
  return <Text type="body-compact">{isError ? "문제가 발생했어요" : "불러오는 중"}</Text>;
}
