import info from "@fixtures/brawler-info.json";
import playerBrawlers from "@fixtures/player-brawlers.json";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import type { PlayerBrawlerResponse } from "@/domains/player/dto";
import { toPlayerBrawler, type PlayerBrawler } from "@/domains/player/model";
import { colors } from "~/ds/tokens";
import { mockApi, requestsOf } from "../../../../tests/setup/api";
import { renderScreen } from "../../../../tests/setup/render";
import { ItemSlots } from "./ItemSlots";

const INFO = "/v1/brawlers/16000001/info";
/** 가젯 둘 · 스타파워 둘 · 하이퍼차지 · 기어 넷 · 버피 셋. 세 번째 기어와 뒤의 버피 둘은 없다. */
const COLT = toPlayerBrawler(playerBrawlers.content.find(({ brawler }) => brawler.id === 16000001) as PlayerBrawlerResponse);

const show = (over: Partial<PlayerBrawler> = {}) => renderScreen(<ItemSlots brawler={COLT.brawler!} owned={{ ...COLT, ...over }} />);
const button = () => screen.getByRole("button", { name: "콜트 빌드 정보" });

type Host = typeof screen.container;
const styleOf = (one: Host) => StyleSheet.flatten(one.props.style);
const slots = () => screen.getByTestId("item-slots").children as Host[];
const pictureOf = (slot: Host) => slot.queryAll(({ type }) => type.includes("ExpoImage"))[0]!;
/** 칸마다 그림의 폴더. 종류가 바뀌는 자리에 '|' 를 둔다. */
const kinds = () =>
  slots()
    .flatMap((slot) => [/com\/(.+)\/\d+\./.exec(pictureOf(slot).props.recyclingKey)![1], ...(styleOf(slot).marginRight ? ["|"] : [])])
    .join(" ");

test("칸의 차례가 정해져 있고 없는 종류는 사이도 없다", async () => {
  const { unmount } = await show();
  expect(kinds()).toBe(
    "gadget/buffy gadget/buffy | starpower starpower | hypercharge | gear gear gear gear | brawler/buffy_gadget brawler/buffy_starpower brawler/buffy_hypercharge",
  );
  await unmount();
  await show({ hyperCharge: null, buffies: null });
  expect(kinds()).toBe("gadget/buffy gadget/buffy | starpower starpower | gear gear gear gear");
});

test("하이퍼차지와 버피는 둥글고 버피는 작다", async () => {
  await show();
  const [gadget, , , , hyperCharge, gear, , , , buffy] = slots().map(styleOf);
  expect([gadget, hyperCharge, gear, buffy].map((style) => [style!.width, style!.height, style!.borderRadius])).toEqual([
    [22, 22, 4],
    [22, 22, 999],
    [22, 22, 4],
    [16, 16, 999],
  ]);
});

test("가지지 않은 칸은 점선이고 그림이 흐리다", async () => {
  await show();
  const look = (slot: Host) => {
    const { borderStyle, borderColor, backgroundColor } = styleOf(slot);
    return { borderStyle, borderColor, backgroundColor, opacity: styleOf(pictureOf(slot)).opacity };
  };
  const owned = { borderStyle: undefined, borderColor: colors["line-control"], backgroundColor: colors.fill, opacity: undefined };
  const missing = { borderStyle: "dashed", borderColor: colors["line-control"], backgroundColor: "transparent", opacity: 0.35 };
  expect(slots().map(look)).toEqual([owned, owned, owned, owned, owned, owned, owned, missing, owned, owned, missing, missing]);
});

test("줄 전체가 높이 44 의 단추이고 누르는 동안 바탕이 깔린다", async () => {
  await show();
  expect(button()).toHaveStyle({ minHeight: 44, marginHorizontal: -4, paddingHorizontal: 4, borderRadius: 6 });
  expect(styleOf(button()).backgroundColor).toBeUndefined();
  await fireEvent(button(), "responderGrant", { persist: () => undefined, nativeEvent: {} });
  expect(button()).toHaveStyle({ backgroundColor: colors["surface-hover"] });
  // 칸은 저마다 읽히지 않는다
  expect(screen.queryAllByRole("img")).toEqual([]);
});

test("누르기 전에는 정보를 받지 않고, 누르면 그 브롤러의 창이 열리고, 닫으면 읽기 초점이 돌아온다", async () => {
  const api = mockApi({ [INFO]: info });
  const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
  const focused = () => (focus.mock.lastCall?.[0] as unknown as { props: { accessibilityLabel?: string } } | undefined)?.props.accessibilityLabel;
  await show();
  expect(requestsOf(api)).toEqual([]);
  await fireEvent.press(button());
  expect(screen.getByRole("heading", { name: "콜트" })).toBeOnTheScreen();
  // 가젯 · 버피의 자리로 밀기 전에는 본문이 보이지 않는다
  expect(await screen.findByText("쾌속 장전기")).not.toBeVisible();
  await fireEvent(screen.getByTestId("info-items"), "layout", { nativeEvent: { layout: { x: 0, y: 480, width: 348, height: 640 } } });
  await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  expect(screen.getByText("쾌속 장전기")).toBeVisible();
  expect(requestsOf(api)).toEqual([`GET ${INFO}`]);
  await waitFor(() => expect(focus).toHaveBeenCalledTimes(1));
  await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
  expect(screen.queryByTestId("dialog")).toBeNull();
  await waitFor(() => expect(focus).toHaveBeenCalledTimes(2));
  expect(focused()).toBe("콜트 빌드 정보");
});
