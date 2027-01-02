import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { Linking, Platform } from "react-native";
import HomeRoute from "~/app";
import AboutRoute from "~/app/about";
import { clearUnsent } from "~/features/feedback/FeedbackDialog";
import { mockApi } from "./setup/api";
import { homeReplies } from "./setup/replies";
import { goBack, openAt, press, wait } from "./setup/router";

/** 연 뒤 지금 주소를 읽는 함수를 준다. */
async function open(initialUrl: string) {
  mockApi(homeReplies());
  const view = await openAt({ index: HomeRoute, about: AboutRoute }, initialUrl);
  await wait(100);
  return () => view.getPathname();
}
const heading = (name: string) => screen.queryByRole("heading", { name });

beforeEach(() => {
  clearUnsent();
  jest.replaceProperty(Platform, "OS", "android");
});

test("홈에서 소개로 갔다 뒤로 오면 홈이다", async () => {
  const pathname = await open("/");
  await press("link", "소개");
  await wait(100);
  expect(pathname()).toBe("/about");
  expect(heading("면책 안내")).toBeOnTheScreen();
  // 소개의 하단에서 다시 눌러도 쌓이지 않는다
  await press("link", "소개");
  expect(await goBack()).toBe(true);
  expect(pathname()).toBe("/");
  expect(heading("지금 진행 중")).toBeOnTheScreen();
  expect(await goBack()).toBe(false);
});

test("소개를 바로 열어도 뒤로 가면 홈이다", async () => {
  const pathname = await open("/about");
  expect(heading("소개")).toBeOnTheScreen();
  expect(await goBack()).toBe(true);
  expect(pathname()).toBe("/");
});

test("하단의 소개는 앱 안, 약관과 방침은 웹이다", async () => {
  jest.mocked(Linking.openURL).mockResolvedValue(undefined);
  const pathname = await open("/");
  await press("link", "이용약관");
  await press("link", "개인정보처리방침");
  expect(jest.mocked(Linking.openURL).mock.calls).toEqual([["https://imstargg.com/terms"], ["https://imstargg.com/privacy"]]);
  expect(pathname()).toBe("/");
  await press("link", "소개");
  expect(pathname()).toBe("/about");
  expect(Linking.openURL).toHaveBeenCalledTimes(2);
});

test("뒤로 가기는 창만 닫는다", async () => {
  const pathname = await open("/");
  await press("link", "소개");
  await wait(100);
  await act(async () => void (await fireEvent.press(within(screen.getByTestId("footer")).getByRole("button", { name: "의견 보내기" }))));
  expect(screen.getByTestId("dialog")).toBeOnTheScreen();
  expect(await goBack()).toBe(true);
  expect(screen.queryByTestId("dialog")).toBeNull();
  expect(pathname()).toBe("/about");
  expect(await goBack()).toBe(true);
  expect(pathname()).toBe("/");
});
