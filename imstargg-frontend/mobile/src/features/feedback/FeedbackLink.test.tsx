import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { renderScreen } from "../../../tests/setup/render";
import { clearUnsent } from "./FeedbackDialog";
import { FeedbackButton, FeedbackLink } from "./FeedbackLink";

const NAME = "의견 보내기";

beforeEach(() => clearUnsent());

test.each([
  ["하단", <FeedbackLink key="link" />],
  ["소개", <FeedbackButton key="button" />],
])("%s의 의견 보내기는 버튼으로 읽히고 창을 연다. 닫으면 읽기 초점이 돌아온다", async (_place, opener) => {
  const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
  await renderScreen(opener);
  expect(screen.queryByTestId("dialog")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: NAME }));
  expect(within(screen.getByTestId("dialog")).getByRole("heading", { name: NAME })).toBeOnTheScreen();
  await waitFor(() => expect(focus).toHaveBeenCalledTimes(1));

  await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
  expect(screen.queryByTestId("dialog")).toBeNull();
  await waitFor(() => expect(focus).toHaveBeenCalledTimes(2));
  expect((focus.mock.lastCall![0] as unknown as { props: { role: string } }).props.role).toBe("button");
});
