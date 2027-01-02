import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Activity } from "react";
import { AccessibilityInfo, processColor } from "react-native";
import { ICONS } from "~/ds/icons";
import { Surface } from "~/ds/Surface";
import { surfaceColors } from "~/ds/tokens";
import { copyText } from "~/platform/clipboard";
import { TagCopyButton } from "./TagCopyButton";

jest.mock("~/platform/clipboard", () => ({ copyText: jest.fn() }));
const copy = jest.mocked(copyText);

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

const TAG = "#2YQ8L0CC";
const { "ink-2": ink, down } = surfaceColors.profile;
const COPY = { path: ICONS.copy, color: processColor(ink) };
const CHECK = { path: ICONS.check, color: processColor(ink) };
const ALERT = { path: ICONS["circle-alert"], color: processColor(down) };

const renderButton = () => render(<Surface name="profile"><TagCopyButton tag={TAG} /></Surface>);
// 그림이 바뀌어도 읽는 이름은 그대로다
const press = () => fireEvent.press(screen.getByRole("button", { name: `태그 ${TAG} 복사` }));
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const icon = () => {
  const [path] = screen.container.queryAll(({ type }) => type === "RNSVGPath");
  return { path: path!.props.d, color: path!.props.stroke.payload };
};
const said = () => jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions).mock.calls.map(([message]) => message);

test("누르면 `#` 까지 그대로 복사하고, 체크가 2초 보인 뒤 돌아오고, 한 번 읽어 준다", async () => {
  copy.mockResolvedValue(true);
  await renderButton();
  expect(icon()).toEqual(COPY);
  await press();
  expect(copy.mock.calls).toEqual([[TAG]]);
  expect(icon()).toEqual(CHECK);
  await pass(1999);
  expect(icon()).toEqual(CHECK);
  await pass(1);
  expect(icon()).toEqual(COPY);
  expect(said()).toEqual(["태그를 복사했어요"]);
});

test("실패하면 하락 색의 느낌표가 2초 보이고 실패를 읽어 준다", async () => {
  copy.mockResolvedValue(false);
  await renderButton();
  await press();
  expect(icon()).toEqual(ALERT);
  await pass(1999);
  expect(icon()).toEqual(ALERT);
  await pass(1);
  expect(icon()).toEqual(COPY);
  expect(said()).toEqual(["태그를 복사하지 못했어요"]);
});

test("2초 안에 다시 누르면 그때부터 2초를 다시 센다", async () => {
  copy.mockResolvedValue(true);
  await renderButton();
  await press();
  await pass(1500);
  await press();
  await pass(1999);
  expect(icon()).toEqual(CHECK);
  await pass(1);
  expect(icon()).toEqual(COPY);
});

test("2초 안에 화면을 떠났다 오면 체크가 남아 있지 않다", async () => {
  copy.mockResolvedValue(true);
  const button = <TagCopyButton tag={TAG} />;
  // 앱의 화면은 가려져도 모습과 상태가 남는다
  const at = (mode: "visible" | "hidden") => <Surface name="profile"><Activity mode={mode}>{button}</Activity></Surface>;
  await render(at("visible"));
  await press();
  expect(icon()).toEqual(CHECK);
  await screen.rerender(at("hidden"));
  await pass(60_000);
  await screen.rerender(at("visible"));
  expect(icon()).toEqual(COPY);
});

test("늦게 끝난 앞 시도는 나중 결과를 덮지 않고 읽어 주지도 않는다", async () => {
  let finishFirst!: (copied: boolean) => void;
  copy.mockReturnValueOnce(new Promise((resolve) => { finishFirst = resolve; })).mockResolvedValueOnce(false);
  await renderButton();
  await press();
  expect(icon()).toEqual(COPY);
  await press();
  expect(icon()).toEqual(ALERT);
  await act(async () => finishFirst(true));
  expect(icon()).toEqual(ALERT);
  expect(said()).toEqual(["태그를 복사하지 못했어요"]);
});
