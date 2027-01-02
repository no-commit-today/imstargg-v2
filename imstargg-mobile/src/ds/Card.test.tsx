import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { createRef } from "react";
import { AccessibilityInfo, StyleSheet, type HostInstance } from "react-native";
import { Button } from "./Button";
import { Card, CardHead, FoldCard } from "./Card";
import { Chip } from "./Chip";
import { moveReader } from "./moveReader";
import { Surface } from "./Surface";
import { Text } from "./Text";
import { colors, motion, surfaceColors } from "./tokens";

const inside = <Text type="body-compact">승률 55.8%</Text>;
/** 내용을 감싼 몸통. */
const body = () => StyleSheet.flatten(screen.getByText("승률 55.8%").parent!.props.style);

test("제목이 머리글로 읽히고 옆의 표시와 버튼은 따로 있다", async () => {
  const onPress = jest.fn();
  await render(
    <Card title="잘 맞는 이벤트" titleAfter={<Chip>현재 진행 중</Chip>} action={<Button variant="text" onPress={onPress}>전체 보기</Button>}>
      {inside}
    </Card>,
  );
  expect(screen.getByRole("heading", { name: "잘 맞는 이벤트" })).toBeOnTheScreen();
  expect(screen.getByText("현재 진행 중")).toBeOnTheScreen();
  await userEvent.press(screen.getByRole("button", { name: "전체 보기" }));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(body()).toMatchObject({ paddingHorizontal: 16, paddingBottom: 16 });
  expect(body().paddingTop).toBeUndefined();
});

test("`CardHead` 는 카드 밖에서도 제목이 머리글이고 버튼이 따로 눌린다", async () => {
  const onPress = jest.fn();
  await render(<CardHead title="최근 전투" titleAfter={<Chip>챌린지</Chip>} action={<Button variant="text" onPress={onPress}>전체 보기</Button>} />);
  const title = screen.getByRole("heading", { name: "최근 전투" });
  expect(screen.getByText("챌린지")).toBeOnTheScreen();
  await userEvent.press(screen.getByRole("button", { name: "전체 보기" }));
  expect(onPress).toHaveBeenCalledTimes(1);
  // 면은 부르는 쪽이 칠한다
  const head = StyleSheet.flatten(title.parent!.parent!.props.style);
  expect([head.backgroundColor, head.borderRadius]).toEqual([undefined, undefined]);
});

test("`titleRef` 는 제목에 닿고, 읽기 초점이 그 제목으로 간다", async () => {
  jest.useFakeTimers();
  const [card, head] = [createRef<HostInstance>(), createRef<HostInstance>()];
  await render(<><Card title="빌드" titleRef={card}>{inside}</Card><CardHead title="최근 전투" titleRef={head} /></>);
  for (const target of [card, head]) moveReader(target);
  jest.runOnlyPendingTimers();
  const titled = (children: string) => [expect.objectContaining({ props: expect.objectContaining({ role: "heading", children }) }), "focus"];
  expect(jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls).toEqual([titled("빌드"), titled("최근 전투")]);
  jest.useRealTimers();
});

test("제목이 없으면 머리가 없다. 몸통의 위 여백이 그 자리를 채운다", async () => {
  await render(<Card>{inside}</Card>);
  expect(screen.queryByRole("heading")).toBeNull();
  expect(body()).toMatchObject({ paddingHorizontal: 16, paddingBottom: 16, paddingTop: 16 });
});

test("`flush` 면 내용이 카드 끝까지 붙는다", async () => {
  await render(<Card flush>{inside}</Card>);
  // 몸통을 두지 않아 카드가 바로 감싼다
  expect(body()).toMatchObject({ backgroundColor: colors.surface, borderRadius: 16 });
  expect(body().paddingHorizontal).toBeUndefined();
});

// 웹의 글자는 적지 않아도 줄어들어 브라우저의 넘침 검사로는 보이지 않는다
test("제목이 길면 옆의 표시는 다음 줄로 내려가고 꺾쇠는 밀려나지 않는다", async () => {
  await render(<><Card title="잘 맞는 이벤트">{inside}</Card><FoldCard title="모드별 승률">{null}</FoldCard></>);
  expect(screen.getByRole("heading", { name: "잘 맞는 이벤트" }).parent).toHaveStyle({ flexWrap: "wrap" });
  expect(screen.getByText("모드별 승률")).toHaveStyle({ flexShrink: 1 });
});

test("어디에 놓이든 안의 부품은 카드 위의 색을 쓴다", async () => {
  await render(<Surface name="profile"><Card title="빌드"><Chip>챌린지</Chip></Card></Surface>);
  expect(screen.getByText("챌린지").parent).toHaveStyle({ backgroundColor: surfaceColors.card["control-bg"] });
  expect(screen.getByRole("heading", { name: "빌드" })).toHaveStyle({ color: colors.ink });
});

describe("접는 카드", () => {
  const head = () => screen.getByRole("button", { name: "모드별 승률" });

  test("접으면 몸통이 없고 펼침 상태가 읽힌다", async () => {
    await render(<FoldCard title="모드별 승률">{inside}</FoldCard>);
    expect(head()).toBeCollapsed();
    expect(screen.queryByText("승률 55.8%")).toBeNull();
    await userEvent.press(head());
    expect(head()).toBeExpanded();
    expect(body()).toMatchObject({ paddingHorizontal: 16, paddingBottom: 16 });
    await userEvent.press(head());
    expect(head()).toBeCollapsed();
    expect(screen.queryByText("승률 55.8%")).toBeNull();
  });

  test("펼치면 꺾쇠가 반 바퀴 돌고 접으면 돌아온다", async () => {
    jest.useFakeTimers();
    await render(<FoldCard title="모드별 승률">{inside}</FoldCard>);
    const chevron = () => head().queryAll((node) => node.props.jestAnimatedStyle)[0]!.props.jestAnimatedStyle.value;
    for (const rotate of ["180deg", "0deg"]) {
      await userEvent.press(head());
      await act(async () => jest.advanceTimersByTime(motion.state * 2));
      expect(chevron().transform).toEqual([{ rotate }]);
    }
    jest.useRealTimers();
  });

  test("누르는 동안 머리의 바탕이 바뀐다", async () => {
    await render(<FoldCard title="모드별 승률">{inside}</FoldCard>);
    expect(StyleSheet.flatten(head().props.style).backgroundColor).toBeUndefined();
    await fireEvent(head(), "responderGrant", { persist: () => undefined, nativeEvent: {} });
    expect(head()).toHaveStyle({ backgroundColor: colors["surface-hover"] });
  });

  test("안의 부품은 카드 위의 색을 쓴다", async () => {
    await render(<FoldCard title="모드별 승률"><Chip>챌린지</Chip></FoldCard>);
    await userEvent.press(head());
    expect(screen.getByText("챌린지").parent).toHaveStyle({ backgroundColor: surfaceColors.card["control-bg"] });
  });
});
