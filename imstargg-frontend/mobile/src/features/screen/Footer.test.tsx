import { fireEvent, screen, within } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Linking, StyleSheet, type ViewProps } from "react-native";
import { SmallLink } from "~/ds/SmallLink";
import { colors } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { Footer } from "./Footer";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => {
  const router = { navigate: (href: string) => mockNavigate(href) };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

const LINKS = [
  ["이용약관", "https://imstargg.com/terms"],
  ["개인정보처리방침", "https://imstargg.com/privacy"],
  ["Supercell's Fan Content Policy", "https://www.supercell.com/fan-content-policy"],
] as const;

beforeEach(() => jest.mocked(Linking.openURL).mockResolvedValue(undefined));

test.each(LINKS)("%s 링크는 바깥을 연다", async (name, url) => {
  await renderScreen(<Footer feedback={null} />);
  await fireEvent.press(screen.getByRole("link", { name }));
  expect(jest.mocked(Linking.openURL).mock.calls).toEqual([[url]]);
  expect(mockNavigate).not.toHaveBeenCalled();
});

test("소개 링크는 앱 안에서 연다", async () => {
  await renderScreen(<Footer feedback={null} />);
  await fireEvent.press(screen.getByRole("link", { name: "소개" }));
  expect(mockNavigate.mock.calls).toEqual([["/about"]]);
  expect(Linking.openURL).not.toHaveBeenCalled();
});

test("의견 보내기는 개인정보처리방침 다음에 같은 줄로 놓인다", async () => {
  await renderScreen(<Footer feedback={<SmallLink role="button" spaced onPress={jest.fn()}>의견 보내기</SmallLink>} />);
  const links = screen.getByRole("link", { name: "이용약관" }).parent!;
  expect(within(links).getAllByText(/./).map(({ props }) => props.children)).toEqual(["소개", "이용약관", "개인정보처리방침", "의견 보내기"]);
});

test("비공식 팬 앱임을 알린다", async () => {
  await renderScreen(<Footer feedback={null} />);
  expect(screen.getByText("ImStarGG는 Supercell과 무관한 비공식 팬 앱입니다.")).toBeOnTheScreen();
});

test("링크는 밑줄이 있고 누르는 동안 진해진다", async () => {
  await renderScreen(<Footer feedback={null} />);
  for (const [name] of LINKS) {
    expect(screen.getByText(name)).toHaveStyle({ color: colors["ink-2"], textDecorationLine: "underline" });
    await fireEvent(screen.getByRole("link", { name }), "responderGrant", { persist: () => undefined, nativeEvent: {} });
    expect(screen.getByText(name)).toHaveStyle({ color: colors.ink });
  }
});

test("하단의 링크가 들지 않으면 다음 줄로 간다", async () => {
  await renderScreen(<Footer feedback={null} />);
  expect(screen.getByRole("link", { name: "이용약관" }).parent).toHaveStyle({ flexDirection: "row", flexWrap: "wrap" });
});

test("바탕을 제스처 막대의 자리까지 칠한다", async () => {
  await renderScreen(<Footer feedback={null} />);
  expect(screen.getByTestId("footer")).toHaveStyle({ backgroundColor: colors.surface, paddingBottom: 24 });
});

// 스크롤이 하단의 끝에서 자르므로 마지막 링크가 아래로 넓힌 만큼은 비어 있어야 한다. 최소 크기는 파일을 읽을 때 정해져 다시 읽는다
test.each([["android", 24, 24], ["android", 0, 2], ["ios", 0, 0]] as const)("%s 에서 아래 안전 영역이 %i 이면 %i 를 비운다", (os, bottom, space) => {
  jest.isolateModules(() => {
    jest.doMock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom, left: 0 }) }));
    /* eslint-disable @typescript-eslint/no-require-imports */
    jest.replaceProperty((require("react-native") as typeof import("react-native")).Platform, "OS", os);
    const { Footer: Bottom } = require("./Footer") as typeof import("./Footer");
    /* eslint-enable @typescript-eslint/no-require-imports */
    const { props } = Bottom({ feedback: null }) as ReactElement<ViewProps>;
    expect(StyleSheet.flatten(props.style)).toMatchObject({ paddingBottom: space });
  });
});
