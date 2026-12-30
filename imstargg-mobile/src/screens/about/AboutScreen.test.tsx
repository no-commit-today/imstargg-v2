import { fireEvent, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { env } from "~/platform/env";
import { renderScreen } from "../../../tests/setup/render";
import { AboutScreen } from "./AboutScreen";

jest.mock("expo-router", () => {
  const router = { navigate: jest.fn(), canDismiss: () => false };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

beforeEach(() => jest.mocked(Linking.openURL).mockResolvedValue(undefined));

/** 화면의 글. 글 속의 링크는 그 글에 든다. */
const texts = () => screen.container.queryAll(({ type, parent }) => type === "Text" && parent?.type !== "Text");

test("제목의 차례가 소개 · 면책 안내 · 문의 · 앱 정보다", async () => {
  await renderScreen(<AboutScreen />);
  expect(screen.getAllByRole("heading").map(({ props }) => props.children)).toEqual(["소개", "면책 안내", "문의", "앱 정보"]);
});

test("글은 앱이라고 부르고 사이트라는 말이 없다", async () => {
  await renderScreen(<AboutScreen />);
  for (const said of [/만든 비공식 팬 앱이에요\./, /무관한 비공식 팬 앱이며,/, /본 앱의 콘텐츠는/, /앱의 “의견 보내기” 메뉴로도/]) {
    expect(screen.getByText(said)).toBeOnTheScreen();
  }
  expect(texts().length).toBeGreaterThan(10);
  for (const text of texts()) expect(text).not.toHaveTextContent(/사이트/);
});

test.each([
  ["팬 콘텐츠 정책", "https://www.supercell.com/fan-content-policy"],
  ["nocommittoday@gmail.com", "mailto:nocommittoday@gmail.com"],
])("정책과 메일의 링크가 바깥을 연다: %s", async (name, url) => {
  await renderScreen(<AboutScreen />);
  const link = screen.getByRole("link", { name });
  expect(link).toHaveStyle({ textDecorationLine: "underline" });
  await fireEvent.press(link);
  expect(jest.mocked(Linking.openURL).mock.calls).toEqual([[url]]);
});

test("버전을 보인다", async () => {
  jest.replaceProperty(env, "NEXT_PUBLIC_APP_VERSION", "1.2.3");
  await renderScreen(<AboutScreen />);
  expect(screen.getByText("버전 1.2.3")).toBeOnTheScreen();
});

test("문의와 하단에서 의견 보내기를 연다", async () => {
  await renderScreen(<AboutScreen />);
  for (const opener of [0, 1]) {
    await fireEvent.press(screen.getAllByRole("button", { name: "의견 보내기" })[opener]!);
    expect(screen.getByTestId("dialog")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
    expect(screen.queryByTestId("dialog")).toBeNull();
  }
});

test("앱 정보에서 라이선스를 연다", async () => {
  await renderScreen(<AboutScreen />);
  await fireEvent.press(screen.getByRole("button", { name: "오픈소스 라이선스" }));
  expect(screen.getByTestId("dialog")).toBeOnTheScreen();
  expect(screen.getByRole("heading", { name: "오픈소스 라이선스" })).toBeOnTheScreen();
});
