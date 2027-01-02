import enemies from "@fixtures/statistics/enemy/16000001.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet, View } from "react-native";
import { colors } from "~/ds/tokens";
import { mockApi } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { HardEnemies } from "./HardEnemies";

const PATH = "/v1/statistics/brawler/enemy/result?brawlerId=16000001&tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11";
const [FAILED, OFFLINE, NONE] = ["통계를 불러오지 못했어요", "인터넷에 연결되지 않았어요", "데이터가 부족해요"];
const missing = () => new Response(null, { status: 404 });

const onPress = jest.fn<void, [id: number]>();
const show = () =>
  renderScreen(
    <View testID="place">
      <HardEnemies brawlerId={16000001} filter={{ tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" }} onPress={onPress} />
    </View>,
  );
/** 상대가 서는 줄. */
const line = () => screen.getByTestId("place").children[0] as typeof screen.container;
const names = () => screen.getAllByRole("link").map(({ props }) => props.accessibilityLabel);
const again = () => screen.getByRole("button", { name: "다시 시도" });
/** 늦은 답. `open` 을 부를 때 온다. */
function gate() {
  let open!: (response: Response) => void;
  const reply = new Promise<Response>((resolve) => (open = resolve));
  return { reply: () => reply, open: (response: Response) => act(async () => open(response)) };
}

test("상대는 승률이 낮은 셋이고 전투 2,000 미만은 빠진다", async () => {
  const [thunderFrog, vince, hank, lou, ollie] = enemies.content;
  mockApi({
    [PATH]: {
      content: [
        { ...lou, winRate: 0.4, battleCount: 90_000 },
        { ...ollie, winRate: 0.39, battleCount: 90_000 },
        { ...thunderFrog, winRate: 0.1, battleCount: 1_999 },
        { ...vince, winRate: 0.38, battleCount: 90_000 },
        { ...hank, winRate: 0.2, battleCount: 2_000 },
      ],
    },
  });
  await show();
  await screen.findByRole("link", { name: "행크" });
  expect(names()).toEqual(["행크", "빈스", "올리"]);
  // 핀은 따로 읽히지 않는다
  expect(screen.queryAllByRole("img")).toEqual([]);
});

test("누르는 동안 이름이 진해진다", async () => {
  mockApi({ [PATH]: enemies });
  await show();
  const pin = await screen.findByRole("link", { name: "빈스" });
  const color = () => StyleSheet.flatten(screen.getByText("빈스", { includeHiddenElements: true }).props.style).color;
  expect(color()).toBe(colors["ink-2"]);
  await fireEvent(pin, "responderGrant", { persist: () => undefined, nativeEvent: {} });
  expect(color()).toBe(colors.ink);
});

test("받는 중 · 없음 · 실패 · 연결 없음의 높이가 핀 줄과 같다", async () => {
  const heights: Record<string, unknown> = {};
  const look = (state: string) => (heights[state] = StyleSheet.flatten(line().props.style).minHeight);

  const { reply, open } = gate();
  mockApi({ [PATH]: reply });
  let view = await show();
  expect(line()).toHaveProp("aria-busy", true);
  look("받는 중");
  await open(Response.json(enemies));
  await screen.findByRole("link", { name: "선더 프로그" });
  look("핀");
  expect(screen.getAllByRole("link").map(({ props }) => StyleSheet.flatten(props.style).height)).toEqual([44, 44, 44]);
  await view.unmount();

  for (const [answer, message] of [[() => Response.json({ content: [] }), NONE], [missing, FAILED]] as const) {
    mockApi({ [PATH]: answer });
    view = await show();
    await screen.findByText(message);
    look(message);
    await view.unmount();
  }
  onlineManager.setOnline(false);
  await show();
  expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
  look(OFFLINE);
  expect(heights).toEqual({ "받는 중": 44, 핀: 44, [NONE]: 44, [FAILED]: 44, [OFFLINE]: 44 });
});

test("상대를 받지 못하면 다시 시도로 이어진다", async () => {
  let reply: () => Response | Promise<Response> = missing;
  mockApi({ [PATH]: () => reply() });
  const view = await show();
  await screen.findByText(FAILED);
  const late = gate();
  reply = late.reply;
  await fireEvent.press(again());
  // 끝날 때까지 문구가 남는다
  expect(screen.getByText(FAILED)).toBeOnTheScreen();
  expect(again()).toBeBusy();
  await late.open(Response.json(enemies));
  await screen.findByRole("link", { name: "선더 프로그" });
  expect(screen.queryByText(FAILED)).toBeNull();
  await view.unmount();

  onlineManager.setOnline(false);
  reply = () => Response.json(enemies);
  await show();
  expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
  await fireEvent.press(again());
  await screen.findByRole("link", { name: "선더 프로그" });
  expect(screen.queryByText(OFFLINE)).toBeNull();
});
