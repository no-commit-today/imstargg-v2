import { fireEvent, render, screen } from "@testing-library/react-native";
import { createRef } from "react";
import type { HostInstance } from "react-native";
import { SMALL_LINK_HEIGHT, SmallLink } from "./SmallLink";
import { colors } from "./tokens";

test("누르면 부르고, 밑줄이 있고 누르는 동안 진해진다", async () => {
  const onPress = jest.fn();
  await render(<SmallLink onPress={onPress}>이용약관</SmallLink>);
  const link = screen.getByRole("link", { name: "이용약관" });
  expect(screen.getByText("이용약관")).toHaveStyle({ fontSize: 12, color: colors["ink-2"], textDecorationLine: "underline" });
  await fireEvent.press(link);
  expect(onPress).toHaveBeenCalledTimes(1);
  await fireEvent(link, "responderGrant", { persist: () => undefined, nativeEvent: {} });
  expect(screen.getByText("이용약관")).toHaveStyle({ color: colors.ink });
});

test("창을 여는 것은 버튼으로 읽히고, 닫힌 뒤 읽기 초점이 돌아올 자리를 준다", async () => {
  const opener = createRef<HostInstance>();
  await render(<SmallLink ref={opener} role="button" onPress={jest.fn()}>의견 보내기</SmallLink>);
  expect(screen.getByRole("button", { name: "의견 보내기" })).toBeOnTheScreen();
  expect(screen.queryByRole("link")).toBeNull();
  expect(opener.current).not.toBeNull();
});

test("보이지 않는 칸은 44 이고, `spaced` 면 옆 링크와의 사이까지 누르는 자리다", async () => {
  await render(<><SmallLink onPress={jest.fn()}>소개</SmallLink><SmallLink spaced onPress={jest.fn()}>이용약관</SmallLink></>);
  const [plain, spaced] = screen.getAllByRole("link");
  expect(SMALL_LINK_HEIGHT).toBe(44);
  expect(plain).toHaveStyle({ minHeight: SMALL_LINK_HEIGHT, alignSelf: "flex-start" });
  expect(plain).not.toHaveStyle({ paddingHorizontal: 12 });
  expect(spaced).toHaveStyle({ minHeight: SMALL_LINK_HEIGHT, paddingHorizontal: 12 });
});
