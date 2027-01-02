import tags from "@fixtures/tags.json";
import { onlineManager, useQuery } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Activity, useLayoutEffect, useState } from "react";
import { AccessibilityInfo, Dimensions, processColor, StyleSheet } from "react-native";
import type { RenewalResponse, RenewalStatus as ServerStatus } from "@/domains/renewal/dto";
import type { RenewalType } from "@/domains/renewal/model";
import { toUrlPath } from "@/lib/tag";
import { ICONS } from "~/ds/icons";
import { colors } from "~/ds/tokens";
import { playerProfile } from "~/queries/player";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { playerReplies } from "../../../tests/setup/replies";
import { RenewalButton, RenewalStatus } from "./RenewalButton";
import { useRenewalView } from "./useRenewalView";

const TAGS = { player: tags.playerOk, club: tags.clubOk };
const PATHS = { player: `/v1/players/${toUrlPath(TAGS.player)}`, club: `/v1/clubs/${toUrlPath(TAGS.club)}` };
const MINUTE = 60_000;

const iso = (ago = 0) => new Date(Date.now() - ago).toISOString();
const missing = () => new Response(null, { status: 404 });
const broken = () => Response.json({}, { status: 500 });

/** 서버에 태그마다 한 줄 있는 갱신 기록. 없으면 null 이다. */
let record: RenewalResponse | null;
const ended = (status: ServerStatus, ago = 0): RenewalResponse => ({ tag: TAGS.player, status, progressing: false, canRenew: true, requestedAt: iso(ago + 2000), executedAt: null, renewedAt: iso(ago) });
const requested = (ago = 0): RenewalResponse => ({ tag: TAGS.player, status: "REQUESTED", progressing: true, canRenew: false, requestedAt: iso(ago), executedAt: null, renewedAt: null });
/** 워커가 그 요청을 끝낸다. */
const finish = (status: ServerStatus = "COMPLETED") => void (record = { ...record!, status, progressing: false, canRenew: true, renewedAt: iso() });
/** 요청하고 10초가 지나면 다시 받는다. */
const read = () => (record ? Response.json({ ...record, canRenew: record.canRenew || Date.now() - Date.parse(record.requestedAt) >= 10_000 }) : missing());
const accept = () => Response.json((record = requested()));

type Reply = () => Response | Promise<Response>;
/** 갱신을 읽는 답과 요청의 답만 바꾼다. */
function serve({ get = read, post = accept }: { get?: Reply; post?: Reply } = {}) {
  const renewals = Object.values(PATHS).flatMap((path) => [[`GET ${path}/renewal`, get], [`POST ${path}/renewal`, post]]);
  const api = mockApi({ [PATHS.player]: playerReplies()[PATHS.player]!, ...Object.fromEntries(renewals) });
  return (line: string) => requestsOf(api).filter((request) => request === line).length;
}
const ASK = `GET ${PATHS.player}/renewal`;
const REQUEST = `POST ${PATHS.player}/renewal`;
const PROFILE = `GET ${PATHS.player}`;

/** 그릴 때마다 그 모습을 적는다. */
const drawn = jest.fn<void, [state: string]>();
const drawnStates = () => new Set(drawn.mock.calls.map(([state]) => state));

function Head({ type }: { type: RenewalType }) {
  const view = useRenewalView(type, TAGS[type]);
  // 화면이 함께 보는 프로필. 갱신이 끝나면 다시 받는다
  useQuery(playerProfile(TAGS.player));
  useLayoutEffect(() => drawn(view.state));
  return (
    <>
      <RenewalButton type={type} view={view} />
      <RenewalStatus type={type} view={view} align="right" />
    </>
  );
}

let setShown: (shown: boolean) => void;
/** 앱의 화면처럼 떠나도 모습과 상태가 남고, 돌아올 때 안의 것을 새로 그리지 않는다. */
function Stack({ type }: { type: RenewalType }) {
  const [shown, set] = useState(true);
  const [head] = useState(<Head type={type} />);
  useLayoutEffect(() => void (setShown = set), []);
  return <Activity mode={shown ? "visible" : "hidden"}>{head}</Activity>;
}
const leave = () => act(async () => setShown(false));
const comeBack = () => act(async () => setShown(true));

/** 시계를 100ms 씩 보낸다. 그사이에 온 답이 부른 것까지 그려진다. */
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 100) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(100, left))));
}
/** 막 온 답이 그려질 만큼만 보낸다. */
const settle = () => pass(10);
async function open(type: RenewalType = "player") {
  await renderScreen(<Stack type={type} />);
  await settle();
}
const button = () => screen.getByRole("button");
const press = async () => {
  await fireEvent.press(button());
  await settle();
};
/** 그려진 글. 앞이 버튼이고 뒤가 문구의 줄이다. */
const texts = () => screen.container.queryAll(({ type }) => type === "Text").map(({ children }) => children.join(""));
const icons = () => screen.container.queryAll(({ type }) => type === "RNSVGPath").map(({ props }) => props.d);
const said = () => jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions).mock.calls.map(([message]) => message);
/** 덩어리의 폭 · 높이 · 모서리. */
const blocks = () =>
  screen.container
    .queryAll(({ props }) => props["aria-hidden"] === true || props.accessibilityElementsHidden === true)
    .map(({ props }) => StyleSheet.flatten(props.style))
    .map(({ width, height, borderRadius }) => [width, height, borderRadius]);

const TIME = "최근 업데이트: 3분 전";
const NOW = "최근 업데이트: 방금 전";
const DONE = "갱신했어요";
const FAILED = "갱신하지 못했어요";

beforeEach(() => {
  jest.useFakeTimers();
  drawn.mockClear();
  record = ended("COMPLETED", 3 * MINUTE);
});
afterEach(() => void jest.useRealTimers());

describe("누르기 전", () => {
  test("상태를 받기 전에는 덩어리이고 '최근 업데이트 없음' 이 비치지 않는다", async () => {
    let answer!: (response: Response) => void;
    const count = serve({ get: () => new Promise<Response>((resolve) => (answer = resolve)) });
    await open();
    expect(screen.queryByRole("button")).toBeNull();
    expect(texts()).toEqual([]);
    expect(blocks()).toEqual([[112, 44, 12], [104, 12, 4]]);
    await act(async () => answer(read()));
    await settle();
    expect(texts()).toEqual(["전적 갱신", TIME]);
    expect(icons()).toEqual([ICONS["refresh-cw"]]);
    expect(drawnStates()).toEqual(new Set(["waiting", "ready"]));
    // 상태를 두 곳에서 읽어도 묻는 것은 한 번이고, 끝난 것은 이어 묻지 않는다
    await pass(3000);
    expect(count(ASK)).toBe(1);
    expect(count(PROFILE)).toBe(1);
  });

  test("갱신한 적이 없으면 '최근 업데이트 없음' 이다", async () => {
    record = null;
    serve();
    await open();
    expect(texts()).toEqual(["전적 갱신", "최근 업데이트 없음"]);
    expect(button()).toBeEnabled();
  });

  test("클럽의 버튼은 '갱신' 이다", async () => {
    let answer!: (response: Response) => void;
    serve({ get: () => new Promise<Response>((resolve) => (answer = resolve)) });
    await open("club");
    expect(blocks()).toEqual([[84, 44, 12], [110, 12, 4]]);
    await act(async () => answer(read()));
    await settle();
    expect(texts()).toEqual(["갱신", TIME]);
    expect(button()).toHaveAccessibleName("갱신");
  });

  test("상태만 받지 못하면 버튼은 눌리고 문구만 빈다", async () => {
    record = null;
    const count = serve({ get: broken });
    await open();
    await pass(1100);
    expect(texts()).toEqual(["전적 갱신", " "]);
    expect(drawnStates()).toEqual(new Set(["waiting", "unknown"]));
    await press();
    expect(count(REQUEST)).toBe(1);
    // 진행 중에도 모르는 것을 없다고 하지 않는다
    expect(texts()).toEqual(["갱신 중…", " "]);
  });

  test("받지 못한 상태를 돌아와 다시 받는 동안에도 버튼이 남는다", async () => {
    serve({ get: broken });
    await open();
    await pass(1100);
    drawn.mockClear();
    await leave();
    await comeBack();
    await pass(1100);
    expect(drawnStates()).toEqual(new Set(["unknown"]));
    expect(button()).toBeEnabled();
  });

  test("연결이 없어 묻지 못해도 덩어리로 남지 않는다", async () => {
    onlineManager.setOnline(false);
    const count = serve();
    await open();
    expect(texts()).toEqual(["전적 갱신", " "]);
    expect(button()).toBeEnabled();
    expect(count(ASK)).toBe(0);
    await act(async () => onlineManager.setOnline(true));
    await settle();
    expect(texts()).toEqual(["전적 갱신", TIME]);
  });

  test("30초가 지나면 '3분 전' 이 '4분 전' 이 된다", async () => {
    record = ended("COMPLETED", 3 * MINUTE + 40_000);
    serve();
    await open();
    expect(texts()).toEqual(["전적 갱신", TIME]);
    await pass(30_000);
    expect(texts()).toEqual(["전적 갱신", "최근 업데이트: 4분 전"]);
  });

  test("글자를 키워도 문구의 덩어리는 문구 한 줄과 높이가 같다", async () => {
    Dimensions.set({ window: { width: 360, height: 800, scale: 2, fontScale: 1.3 } });
    let answer!: (response: Response) => void;
    serve({ get: () => new Promise<Response>((resolve) => (answer = resolve)) });
    await open();
    const [, block] = screen.container.queryAll(({ props }) => props["aria-hidden"] === true || props.accessibilityElementsHidden === true);
    const waiting = StyleSheet.flatten(block!.props.style).height + 2 * StyleSheet.flatten(block!.parent!.props.style).paddingVertical;
    await act(async () => answer(read()));
    await settle();
    expect(waiting).toBeCloseTo(StyleSheet.flatten(screen.getByText(TIME).props.style).lineHeight);
  });
});

describe("누른 것이 끝날 때", () => {
  test("누르면 잠기고 앞의 시각이 남고, 0.5초마다 묻다가 끝나면 멈추고 '갱신했어요' 다", async () => {
    const count = serve();
    await open();
    await press();
    expect(texts()).toEqual(["갱신 중…", TIME]);
    expect(icons()).toEqual([ICONS["loader-circle"]]);
    expect(button()).toBeDisabled();
    expect(button()).toBeBusy();
    await fireEvent.press(button());
    expect(count(REQUEST)).toBe(1);

    const asked = count(ASK);
    await pass(500);
    expect(count(ASK)).toBe(asked + 1);
    await pass(500);
    expect(count(ASK)).toBe(asked + 2);
    expect(count(PROFILE)).toBe(1);
    finish();
    await pass(600);
    expect(texts()).toEqual(["전적 갱신", DONE]);
    expect(button()).toBeEnabled();
    // 그 태그의 것을 한 번 다시 받는다
    expect(count(PROFILE)).toBe(2);
    const last = count(ASK);
    await pass(5000);
    expect(count(ASK)).toBe(last);
    expect(count(PROFILE)).toBe(2);
  });

  // 버튼은 다음 그림에서야 잠긴다. JS 가 밀리면 두 번 누른 것이 그 전에 함께 온다
  test("한 박자에 두 번 눌러도 요청은 한 번이고 끝나면 '갱신했어요' 다", async () => {
    const count = serve();
    await open();
    await act(async () => {
      await fireEvent.press(button());
      await fireEvent.press(button());
    });
    await settle();
    expect(count(REQUEST)).toBe(1);
    finish();
    await pass(600);
    expect(texts()).toEqual(["전적 갱신", DONE]);
  });

  test("체크는 2초이고 '갱신했어요' 는 그 뒤에도 남는다", async () => {
    serve({ post: () => Response.json((record = ended("COMPLETED"))) });
    await open();
    await press();
    expect(icons()).toEqual([ICONS.check]);
    await pass(1980);
    expect(icons()).toEqual([ICONS.check]);
    expect(texts()).toEqual(["전적 갱신", DONE]);
    await pass(20);
    expect(icons()).toEqual([ICONS["refresh-cw"]]);
    await pass(10 * MINUTE);
    expect(texts()).toEqual(["전적 갱신", DONE]);
    // 2초가 지난 뒤 다시 눌러도 또 체크다
    await press();
    expect(icons()).toEqual([ICONS.check]);
  });

  test("2초 안에 다시 눌러도 바로 진행 중이고, 끝나면 다시 2초다", async () => {
    serve();
    await open();
    await press();
    finish();
    await pass(600);
    expect(icons()).toEqual([ICONS.check]);
    drawn.mockClear();
    await fireEvent.press(button());
    expect(texts()).toEqual(["갱신 중…", NOW]);
    // 앞의 2초가 지나도 뒤의 체크를 줄이지 않는다
    await pass(3000);
    expect(texts()).toEqual(["갱신 중…", NOW]);
    finish();
    await pass(600);
    expect(icons()).toEqual([ICONS.check]);
    await pass(1300);
    expect(icons()).toEqual([ICONS.check]);
    await pass(700);
    expect(icons()).toEqual([ICONS["refresh-cw"]]);
    expect(drawnStates()).toEqual(new Set(["running", "done"]));
  });

  test("'갱신했어요' 를 한 번만 읽는다", async () => {
    serve();
    await open();
    await press();
    expect(said()).toEqual([]);
    finish();
    await pass(5000);
    expect(said()).toEqual([DONE]);
    // 다시 누른 것은 따로 읽는다
    await press();
    finish();
    await pass(5000);
    expect(said()).toEqual([DONE, DONE]);
  });

  test("처음부터 끝나 있던 것과, 진행 중으로 열어 끝난 것은 '갱신했어요' 가 아니라 시각이다", async () => {
    record = requested();
    const count = serve();
    await open();
    // 앞의 시각을 모른다
    expect(texts()).toEqual(["갱신 중…", " "]);
    finish();
    await pass(600);
    expect(texts()).toEqual(["전적 갱신", NOW]);
    expect(icons()).toEqual([ICONS["refresh-cw"]]);
    expect(count(PROFILE)).toBe(2);
    expect(drawnStates()).toEqual(new Set(["waiting", "running", "ready"]));
    expect(said()).toEqual([]);
  });

  test("요청 뒤 10초가 지나도 진행 중이면 지연이고 계속 묻는다", async () => {
    const count = serve();
    await open();
    await press();
    await pass(9000);
    expect(texts()).toEqual(["갱신 중…", TIME]);
    await pass(1500);
    expect(texts()).toEqual(["다시 시도", "갱신이 지연되고 있어요"]);
    expect(icons()).toEqual([ICONS["refresh-cw"], ICONS["circle-alert"]]);
    expect(button()).toBeEnabled();
    const asked = count(ASK);
    await pass(1000);
    expect(count(ASK)).toBe(asked + 2);
    finish();
    await pass(600);
    expect(texts()).toEqual(["전적 갱신", DONE]);
  });
});

describe("실패", () => {
  test.each<[string, { post?: Reply; status?: ServerStatus }]>([
    ["요청 실패", { post: broken }],
    ["FAILED", { status: "FAILED" }],
    ["NOT_FOUND", { status: "NOT_FOUND" }],
  ])("%s 는 '갱신하지 못했어요' 이고, 아는 시각이 둘째 줄에 남는다", async (_name, { post, status }) => {
    const count = serve({ post });
    await open();
    await press();
    if (status) finish(status);
    await pass(600);
    expect(texts()).toEqual(["다시 시도", FAILED, TIME]);
    expect(icons()).toEqual([ICONS["refresh-cw"], ICONS["circle-alert"]]);
    expect(button()).toBeEnabled();
    expect(count(PROFILE)).toBe(1);
    expect(said()).toEqual([]);
  });

  test.each<ServerStatus>(["FAILED", "NOT_FOUND"])("%s 로 끝나 있던 것을 열면 시각을 몰라 한 줄이다", async (status) => {
    record = ended(status, 3 * MINUTE);
    serve();
    await open();
    expect(texts()).toEqual(["다시 시도", FAILED]);
  });

  test("409 는 실패다. 진행 중이던 것이 끝나면 그 태그의 것을 다시 받고 문구는 그대로다", async () => {
    const count = serve({
      post: () => {
        record = requested(1000);
        return Response.json({ message: "RENEWAL_ALREADY_IN_PROGRESS" }, { status: 409 });
      },
    });
    await open();
    await press();
    expect(texts()).toEqual(["다시 시도", FAILED, TIME]);
    await pass(1000);
    expect(count(PROFILE)).toBe(1);
    finish();
    await pass(600);
    expect(count(PROFILE)).toBe(2);
    expect(texts()).toEqual(["다시 시도", FAILED, NOW]);
    expect(said()).toEqual([]);
  });

  test("연결 없이 누르면 바로 '갱신하지 못했어요' 다", async () => {
    const offline = () => Promise.reject<Response>(new TypeError("Network request failed"));
    serve({ post: offline });
    await open();
    await act(async () => onlineManager.setOnline(false));
    expect(texts()).toEqual(["전적 갱신", TIME]);
    await press();
    expect(texts()).toEqual(["다시 시도", FAILED, TIME]);
  });
});

test("문구는 맞추라는 쪽에 붙고, 느낌표만 붉다", async () => {
  const view = { state: "failed", checked: false, renewedAt: iso(3 * MINUTE), renew: jest.fn() } as const;
  const lines = () => [FAILED, TIME].map((text) => StyleSheet.flatten(screen.getByText(text).props.style));
  const box = () => StyleSheet.flatten(screen.getByText(TIME).parent!.props.style);
  await renderScreen(<RenewalStatus type="player" view={view} align="right" />);
  expect(box()).toMatchObject({ alignItems: "flex-end" });
  expect(lines().map(({ textAlign }) => textAlign)).toEqual(["right", "right"]);
  expect(new Set(lines().map(({ color }) => color))).toEqual(new Set([colors["ink-2"]]));
  expect(screen.container.queryAll(({ type }) => type === "RNSVGPath").map(({ props }) => props.stroke.payload)).toEqual([processColor(colors.down)]);
  await screen.unmount();
  await renderScreen(<RenewalStatus type="player" view={view} align="left" />);
  expect(box()).toMatchObject({ alignItems: "flex-start" });
  expect(lines().map(({ textAlign }) => textAlign)).not.toContain("right");
});

describe("다른 화면에 갔다 올 때", () => {
  test("갱신이 끝난 뒤 떠났다 오면 '갱신했어요' 가 아니라 시각이다", async () => {
    const count = serve();
    await open();
    await press();
    finish();
    await pass(600);
    expect(texts()).toEqual(["전적 갱신", DONE]);
    await leave();
    // 화면이 넘어가는 동안 문구가 바뀌어 비치지 않는다
    expect(texts()).toEqual(["전적 갱신", DONE]);
    expect(icons()).toEqual([ICONS.check]);
    await pass(5 * MINUTE);
    await comeBack();
    expect(texts()).toEqual(["전적 갱신", "최근 업데이트: 5분 전"]);
    expect(icons()).toEqual([ICONS["refresh-cw"]]);
    await pass(5000);
    expect(said()).toEqual([DONE]);
    expect(count(REQUEST)).toBe(1);

    // 돌아와서 다시 눌러도 앞과 같다
    await press();
    expect(texts()).toEqual(["갱신 중…", "최근 업데이트: 5분 전"]);
    finish();
    await pass(600);
    expect(texts()).toEqual(["전적 갱신", DONE]);
    expect(icons()).toEqual([ICONS.check]);
    expect(said()).toEqual([DONE, DONE]);
  });

  test("진행 중에 떠나면 묻지 않고, 돌아와 끝난 것을 처음 보면 그때 알린다", async () => {
    const count = serve();
    await open();
    await press();
    await leave();
    const asked = count(ASK);
    finish();
    await pass(20_000);
    expect(count(ASK)).toBe(asked);
    expect(said()).toEqual([]);
    await comeBack();
    await settle();
    expect(texts()).toEqual(["전적 갱신", DONE]);
    expect(icons()).toEqual([ICONS.check]);
    expect(count(PROFILE)).toBe(2);
    await pass(2000);
    expect(icons()).toEqual([ICONS["refresh-cw"]]);
    expect(said()).toEqual([DONE]);
  });

  test("요청의 답이 오기 전에 떠났다 오면 끝나도 시각이고, 프로필은 새로 받는다", async () => {
    let answer!: (response: Response) => void;
    const count = serve({ post: () => new Promise<Response>((resolve) => (answer = resolve)) });
    await open();
    await press();
    await leave();
    await act(async () => answer(accept()));
    finish();
    await pass(20_000);
    await comeBack();
    await pass(600);
    expect(texts()).toEqual(["전적 갱신", NOW]);
    expect(count(PROFILE)).toBe(2);
    expect(said()).toEqual([]);
  });

  test("본 뒤에 남이 갱신한 것이 끝나도 '갱신했어요' 가 되살아나지 않는다", async () => {
    serve();
    await open();
    await press();
    finish();
    await pass(600);
    await leave();
    record = requested();
    await comeBack();
    await settle();
    expect(texts()).toEqual(["갱신 중…", NOW]);
    finish();
    await pass(600);
    expect(texts()).toEqual(["전적 갱신", NOW]);
    expect(said()).toEqual([DONE]);
  });
});
