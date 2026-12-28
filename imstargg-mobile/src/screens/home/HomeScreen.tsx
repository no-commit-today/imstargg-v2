import { useQuery } from "@tanstack/react-query";
import { ScrollView, Text } from "react-native";
import { eventQueries } from "@/domains/event/queries";

/** 설정을 확인하는 임시 화면이다. 디자인은 홈을 만들 때 입힌다(설계 9절 4). */
export function HomeScreen() {
  const { data, isError } = useQuery(eventQueries.rotation());
  if (!data) return <Text>{isError ? "문제가 발생했어요" : "불러오는 중"}</Text>;
  return (
    <ScrollView>
      <Text accessibilityRole="header">지금 진행 중</Text>
      {data.map(({ event }) => (
        <Text key={event.id}>{`${event.mode?.name} · ${event.mapName}`}</Text>
      ))}
    </ScrollView>
  );
}
