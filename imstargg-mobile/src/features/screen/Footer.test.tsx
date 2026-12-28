import { fireEvent, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { colors } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { Footer } from "./Footer";

const LINKS = [
  ["이용약관", "https://imstargg.com/terms"],
  ["개인정보처리방침", "https://imstargg.com/privacy"],
  ["Supercell's Fan Content Policy", "https://www.supercell.com/fan-content-policy"],
] as const;

beforeEach(() => jest.mocked(Linking.openURL).mockResolvedValue(undefined));

test.each(LINKS)("%s 링크는 바깥을 연다", async (name, url) => {
  await renderScreen(<Footer />);
  await fireEvent.press(screen.getByRole("link", { name }));
  expect(jest.mocked(Linking.openURL).mock.calls).toEqual([[url]]);
});

test("비공식 팬 앱임을 알린다", async () => {
  await renderScreen(<Footer />);
  expect(screen.getByText("ImStarGG는 Supercell과 무관한 비공식 팬 앱입니다.")).toBeOnTheScreen();
});

test("링크는 밑줄이 있고 누르는 동안 진해진다", async () => {
  await renderScreen(<Footer />);
  for (const [name] of LINKS) {
    expect(screen.getByText(name)).toHaveStyle({ color: colors["ink-2"], textDecorationLine: "underline" });
    await fireEvent(screen.getByRole("link", { name }), "responderGrant", { persist: () => undefined, nativeEvent: {} });
    expect(screen.getByText(name)).toHaveStyle({ color: colors.ink });
  }
});

test("바탕을 제스처 막대의 자리까지 칠한다", async () => {
  await renderScreen(<Footer />);
  expect(screen.getByTestId("footer")).toHaveStyle({ backgroundColor: colors.surface, paddingBottom: 24 });
});
