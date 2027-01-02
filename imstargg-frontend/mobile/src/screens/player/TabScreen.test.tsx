import { fireEvent, screen } from "@testing-library/react-native";
import { useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { Button } from "~/ds/Button";
import { Text } from "~/ds/Text";
import { renderScreen } from "../../../tests/setup/render";
import { TabRows, TabScreen } from "./TabScreen";

const line = (text: string) => <Text type="body-compact">{text}</Text>;

function Battles() {
  const [count, setCount] = useState(2);
  return (
    <TabRows
      head={<Button variant="text" onPress={() => setCount(3)}>더 보기</Button>}
      data={["첫 전투", "둘째 전투", "셋째 전투"].slice(0, count)}
      keyExtractor={String}
      renderItem={({ item }) => line(item)}
    />
  );
}
const Brawlers = () => <TabRows data={[1, 2]} keyExtractor={String} renderItem={({ item }) => line(`${item}번 브롤러`)} foot={line("끝")} />;

function Player() {
  const [tab, setTab] = useState("battles");
  return (
    <TabScreen head={<Button variant="text" onPress={() => setTab("brawlers")}>브롤러</Button>} onRefresh={async () => undefined}>
      {tab === "battles" ? <Battles /> : <Brawlers />}
    </TabScreen>
  );
}
const texts = () => screen.container.queryAll(({ type }) => type === "Text").map(({ children }) => children.join("")).filter((text) => /전투|번 브롤러|끝|더 보기|^브롤러$/.test(text));

test("화면의 머리 아래에 탭의 머리와 줄이 오고, 탭의 상태가 바뀌면 줄도 바뀐다", async () => {
  await renderScreen(<Player />);
  expect(texts().slice(-4)).toEqual(["브롤러", "더 보기", "첫 전투", "둘째 전투"]);
  await fireEvent.press(screen.getByRole("button", { name: "더 보기" }));
  expect(texts().slice(-5)).toEqual(["브롤러", "더 보기", "첫 전투", "둘째 전투", "셋째 전투"]);
});

test("탭을 옮기면 줄만 바뀌고 머리와 스크롤은 그대로다", async () => {
  await renderScreen(<Player />);
  const [tab, scroll] = [screen.getByRole("button", { name: "브롤러" }), screen.getByTestId("scroll")];
  const toOffset = jest.spyOn(FlatList.prototype, "scrollToOffset");
  await fireEvent.press(tab);
  expect(texts().slice(-4)).toEqual(["브롤러", "1번 브롤러", "2번 브롤러", "끝"]);
  expect(screen.getByRole("button", { name: "브롤러" })).toBe(tab);
  expect(screen.getByTestId("scroll")).toBe(scroll);
  expect(toOffset).not.toHaveBeenCalled();
});

/** 탭의 머리를 화면의 머리 380 아래에 놓은 때의 내용의 최소 높이. */
async function minHeightWith(spots: { keepAt?: number; reachable?: number }) {
  await renderScreen(
    <TabScreen head={line("프로필")} onRefresh={async () => undefined}>
      <TabRows data={[]} keyExtractor={String} renderItem={() => null} head={<View testID="tab-head" />} {...spots} />
    </TabScreen>,
  );
  const head = screen.getByTestId("tab-head").parent!;
  expect(head).toHaveProp("collapsable", false);
  await fireEvent(head, "layout", { nativeEvent: { layout: { x: 0, y: 380, width: 412, height: 200 } } });
  return StyleSheet.flatten(screen.getByTestId("scroll").props.contentContainerStyle).minHeight;
}

test("탭이 붙잡는 자리에 화면의 머리 높이를 더한다", async () => {
  // 헤더의 자리 48 과 보이는 높이 875 까지다
  expect(await minHeightWith({ keepAt: 72 })).toBe(48 + 380 + 72 + 875);
});

// 내용이 짧은 탭으로 옮기면 스크롤이 위로 당겨져, 누른 탭이 손가락 아래에서 달아난다
test("탭의 내용이 짧아도 탭이 맨 위에 닿을 때까지 내려간 자리가 남는다", async () => {
  expect(await minHeightWith({})).toBe(48 + 380 + 875);
  await screen.unmount();
  // 탭이 더 아래를 바라면 거기까지다
  expect(await minHeightWith({ reachable: 72 })).toBe(48 + 380 + 72 + 875);
});
