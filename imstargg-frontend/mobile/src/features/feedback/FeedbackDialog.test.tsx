import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Platform } from "react-native";
import { FEEDBACK_MAX_LENGTH } from "@/domains/feedback/model";
import { env } from "~/platform/env";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { clearUnsent, CONTENT_MAX, senderLine } from "./FeedbackDialog";
import { FeedbackButton, FeedbackLink } from "./FeedbackLink";

const SEND = "POST /v1/feedback";
const SENT = "의견을 보냈어요";
const FAILED = "의견을 보내지 못했어요";
const OPINION = "콜트로 이겼는데 졌다고 나와요";

const accepted = () => Response.json({ id: 7 }, { status: 201 });
const broken = () => Response.json({}, { status: 500 });
/** 답을 붙들어 두고 나중에 준다. */
function held() {
  let answer!: (response: Response) => void;
  const reply = () => new Promise<Response>((resolve) => (answer = resolve));
  return { reply, answer: (response: Response) => act(async () => answer(response)) };
}

let api: ReturnType<typeof mockApi>;
/** 소개처럼 여는 곳이 둘인 화면. */
async function renderOpeners(reply: () => Response | Promise<Response> = accepted) {
  api = mockApi({ [SEND]: reply });
  await renderScreen(<><FeedbackLink /><FeedbackButton /></>);
}
const openers = () => screen.getAllByRole("button", { name: "의견 보내기" });
const openDialog = (from = 0) => fireEvent.press(openers()[from]!);
/** 머리의 X. 다 보낸 창에는 버튼이 하나 더 있다. */
const closeDialog = () => fireEvent.press(screen.getAllByRole("button", { name: "닫기" })[0]!);

const input = () => screen.getByLabelText("의견");
const choice = (name: string) => screen.getByRole("radio", { name });
const sendButton = () => screen.getByRole("button", { name: "보내기" });
async function write(rating: string, content: string) {
  await fireEvent.press(choice(rating));
  await fireEvent.changeText(input(), content);
}
/** 기기가 답하는 값. */
const device = (constants: object) => jest.spyOn(Platform, "constants", "get").mockReturnValue({ ...Platform.constants, ...constants } as never);
/** 보낸 것의 만족도와 글. */
const bodies = () => api.mock.calls.map(([, init]) => JSON.parse(String(init!.body)) as { rating: string; content: string });

// 남겨 둔 글은 모듈의 메모리에 있어 다음 시험에 남는다
beforeEach(() => {
  clearUnsent();
  jest.replaceProperty(env, "NEXT_PUBLIC_APP_VERSION", "1.0.0");
});

test("만족도와 글이 있어야 보낼 수 있고 빈칸뿐이면 안 된다", async () => {
  await renderOpeners();
  await openDialog();
  expect(screen.getAllByRole("radio")).toHaveLength(5);
  expect(screen.queryByRole("radio", { checked: true })).toBeNull();
  expect(sendButton()).toBeDisabled();
  await fireEvent.press(choice("만족"));
  expect(sendButton()).toBeDisabled();
  await fireEvent.changeText(input(), " \n ");
  expect(sendButton()).toBeDisabled();
  await fireEvent.changeText(input(), OPINION);
  expect(sendButton()).toBeEnabled();
  expect(screen.getByText("16 / 1,950")).toBeOnTheScreen();
  expect(requestsOf(api)).toEqual([]);
});

test("글만 적고 만족도를 고르지 않으면 보낼 수 없다", async () => {
  await renderOpeners();
  await openDialog();
  await fireEvent.changeText(input(), OPINION);
  expect(sendButton()).toBeDisabled();
});

test("앞뒤 빈칸을 떼고 한 번만 보낸다", async () => {
  await renderOpeners();
  await openDialog();
  await write("매우 불만족", `\n ${OPINION} \n`);
  await fireEvent.press(sendButton());
  await screen.findByText(SENT);
  expect(requestsOf(api)).toEqual([SEND]);
  expect(bodies()).toEqual([{ rating: "VERY_DISSATISFIED", content: expect.stringMatching(new RegExp(`^${OPINION}\\n\\[`)) }]);
});

describe("글 끝에 앱의 버전과 기기의 버전이 붙는다", () => {
  // 모르는 버전은 빼고 적는다
  test.each([
    ["1.0.0", "android", "16", "[앱 1.0.0 · 안드로이드 16]"],
    ["1.0.0", "ios", "26.1", "[앱 1.0.0 · iOS 26.1]"],
    ["", "android", "16", "[앱 · 안드로이드 16]"],
  ])("'%s' · %s · %s", (version, os, osVersion, line) => {
    expect(senderLine(version, os, osVersion)).toBe(line);
  });

  const sent = async () => {
    await renderOpeners();
    await openDialog();
    await write("보통", OPINION);
    await fireEvent.press(sendButton());
    await screen.findByText(SENT);
    return bodies()[0]!.content;
  };

  test("iOS", async () => {
    device({ osVersion: "26.1" });
    expect(await sent()).toBe(`${OPINION}\n[앱 1.0.0 · iOS 26.1]`);
  });

  // 안드로이드의 `Version` 은 API 번호다
  test("안드로이드", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    device({ Version: 36, Release: "16" });
    expect(await sent()).toBe(`${OPINION}\n[앱 1.0.0 · 안드로이드 16]`);
  });
});

// 서버와 칸은 모두 UTF-16 으로 세어 이모지 하나가 둘이다
test.each([["한글", "가"], ["이모지", "😀"]])("끝까지 채워도 보내는 글이 2,000자를 넘지 않는다: %s", async (_name, letter) => {
  jest.replaceProperty(Platform, "OS", "android");
  device({ Version: 36, Release: "16.1.10" });
  jest.replaceProperty(env, "NEXT_PUBLIC_APP_VERSION", "100.100.100");
  await renderOpeners();
  await openDialog();
  expect(input()).toHaveProp("maxLength", CONTENT_MAX);
  const full = letter.repeat(CONTENT_MAX / letter.length);
  await write("만족", full);
  expect(screen.getByText("1,950 / 1,950")).toBeOnTheScreen();
  await fireEvent.press(sendButton());
  await screen.findByText(SENT);
  const { content } = bodies()[0]!;
  expect(content).toBe(`${full}\n[앱 100.100.100 · 안드로이드 16.1.10]`);
  expect(content.length).toBeLessThanOrEqual(FEEDBACK_MAX_LENGTH);
});

test("실패하면 쓴 것이 남고 다시 보낼 수 있다", async () => {
  const replies = [broken, accepted];
  await renderOpeners(() => replies.shift()!());
  await openDialog();
  await write("불만족", OPINION);
  await fireEvent.press(sendButton());
  // 스스로 읽힌다
  expect((await screen.findByText(FAILED)).parent).toHaveProp("aria-live", "polite");
  expect(input()).toHaveDisplayValue(OPINION);
  expect(choice("불만족")).toBeChecked();
  expect(requestsOf(api)).toEqual([SEND]);

  await fireEvent.press(sendButton());
  await screen.findByText(SENT);
  expect(screen.queryByText(FAILED)).toBeNull();
  expect(bodies()[1]).toEqual(bodies()[0]);
});

test("연결이 없으면 멈춰 있지 않고 바로 실패다", async () => {
  onlineManager.setOnline(false);
  await renderOpeners(() => Promise.reject(new TypeError("Network request failed")));
  await openDialog();
  await write("보통", OPINION);
  await fireEvent.press(sendButton());
  await screen.findByText(FAILED);
  expect(sendButton()).not.toBeBusy();
  // 연결되어도 저절로 가지 않는다
  await act(async () => onlineManager.setOnline(true));
  expect(requestsOf(api)).toEqual([SEND]);
});

test("보내는 동안 다시 눌러도 한 번이다", async () => {
  const { reply, answer } = held();
  await renderOpeners(reply);
  await openDialog();
  await write("만족", OPINION);
  // 버튼은 다음 그림에서야 잠긴다. JS 가 밀리면 두 번 누른 것이 그 전에 함께 온다
  await act(async () => {
    await fireEvent.press(sendButton());
    await fireEvent.press(sendButton());
  });
  await waitFor(() => expect(sendButton()).toBeBusy());
  await fireEvent.press(sendButton());
  expect(input()).toHaveDisplayValue(OPINION);
  expect(requestsOf(api)).toEqual([SEND]);
  await answer(accepted());
  await screen.findByText(SENT);
  expect(requestsOf(api)).toEqual([SEND]);
});

test("보내는 동안 더 적은 글은 다시 열면 남아 있다", async () => {
  const { reply, answer } = held();
  await renderOpeners(reply);
  await openDialog();
  await write("만족", OPINION);
  await fireEvent.press(sendButton());
  await fireEvent.changeText(input(), `${OPINION}. 오늘 두 번이에요`);
  await answer(accepted());
  await screen.findByText(SENT);
  await closeDialog();
  await openDialog();
  expect(input()).toHaveDisplayValue(`${OPINION}. 오늘 두 번이에요`);
  expect(choice("만족")).toBeChecked();
});

test("글을 지우고 닫으면 앞의 실패는 다시 보이지 않는다", async () => {
  await renderOpeners(broken);
  await openDialog();
  await write("불만족", OPINION);
  await fireEvent.press(sendButton());
  await screen.findByText(FAILED);
  await fireEvent.changeText(input(), "");
  await closeDialog();
  await openDialog();
  expect(input()).toHaveDisplayValue("");
  expect(screen.queryByText(FAILED)).toBeNull();
});

test("보내면 문구로 읽기 초점이 간다", async () => {
  const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
  const focused = () => (focus.mock.lastCall?.[0] as unknown as { props: { children?: string } } | undefined)?.props.children;
  await renderOpeners();
  await openDialog();
  await write("매우 만족", OPINION);
  await waitFor(() => expect(focused()).toBe("의견 보내기"));
  await fireEvent.press(sendButton());
  await waitFor(() => expect(focused()).toBe(SENT));
  // 다 보낸 창에는 적는 것이 없다
  expect(screen.queryByLabelText("의견")).toBeNull();
  expect(screen.queryByRole("radio")).toBeNull();
  await fireEvent.press(screen.getAllByRole("button", { name: "닫기" })[1]!);
  expect(screen.queryByTestId("dialog")).toBeNull();
});

test("닫았다 열면 이어 쓰고, 보낸 뒤에는 비어 있다", async () => {
  await renderOpeners();
  await openDialog();
  await write("불만족", OPINION);
  await closeDialog();
  expect(screen.queryByTestId("dialog")).toBeNull();
  await openDialog(1);
  expect(input()).toHaveDisplayValue(OPINION);
  expect(choice("불만족")).toBeChecked();
  expect(requestsOf(api)).toEqual([]);

  await fireEvent.press(sendButton());
  await screen.findByText(SENT);
  await closeDialog();
  await openDialog();
  expect(input()).toHaveDisplayValue("");
  expect(screen.queryByRole("radio", { checked: true })).toBeNull();
  expect(screen.queryByText(SENT)).toBeNull();
});

describe("보내는 중에 닫았다 다시 열면", () => {
  afterEach(() => void jest.useRealTimers());

  /** 보내기를 누르고 답이 오기 전에 닫는다. */
  async function leave() {
    const door = held();
    await renderOpeners(door.reply);
    await openDialog();
    await write("만족", OPINION);
    await fireEvent.press(sendButton());
    await waitFor(() => expect(sendButton()).toBeBusy());
    await closeDialog();
    return door.answer;
  }

  test("보내던 것을 이어 기다리고 두 번 보내지 않는다", async () => {
    const answer = await leave();
    await openDialog(1);
    expect(sendButton()).toBeBusy();
    expect(input()).toHaveDisplayValue(OPINION);
    await fireEvent.press(sendButton());
    await answer(accepted());
    await screen.findByText(SENT);
    expect(requestsOf(api)).toEqual([SEND]);
    await closeDialog();
    await openDialog();
    expect(input()).toHaveDisplayValue("");
  });

  // 결과가 지워지면 이미 보낸 글이 적힌 칸으로 되돌아가 또 보내게 된다
  test("다 보낸 창을 오래 두어도 그대로다", async () => {
    jest.useFakeTimers();
    const answer = await leave();
    await openDialog();
    await answer(accepted());
    await act(async () => void (await jest.advanceTimersByTimeAsync(10 * 60_000)));
    expect(screen.getByText(SENT)).toBeOnTheScreen();
    expect(screen.queryByLabelText("의견")).toBeNull();
  });

  test("그사이 다 갔으면 남겨 둔 글이 비어 있다", async () => {
    const answer = await leave();
    await answer(accepted());
    await openDialog();
    expect(input()).toHaveDisplayValue("");
    expect(screen.queryByText(SENT)).toBeNull();
    expect(requestsOf(api)).toEqual([SEND]);
  });

  test("그사이 실패했으면 글이 남고 보내지 못한 것을 알린다", async () => {
    const answer = await leave();
    await answer(broken());
    await openDialog();
    expect(input()).toHaveDisplayValue(OPINION);
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    expect(sendButton()).toBeEnabled();
    expect(requestsOf(api)).toEqual([SEND]);
  });
});
