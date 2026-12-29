import colt from "@fixtures/brawlers/16000001.json";
import info from "@fixtures/brawler-info.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, type HostInstance, type ScrollViewInstance } from "react-native";
import type { BrawlerWithItemsResponse } from "@/domains/brawler/dto";
import { toBrawlerWithItems } from "@/domains/brawler/model";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { BrawlerInfoDialog } from "./BrawlerInfoDialog";

const COLT = toBrawlerWithItems(colt as BrawlerWithItemsResponse);
const INFO = "/v1/brawlers/16000001/info";
const REQUEST = `GET ${INFO}`;
const NOT_LOADED = "정보를 불러오지 못했어요";
const OFFLINE = "인터넷에 연결되지 않았어요";
const notFound = () => new Response(null, { status: 404 });
/** 서버 오류와 달리 기다리지 않고 바로 실패한다. */
const refused = () => new Response(null, { status: 403 });

function Example({ atItems }: { atItems?: boolean }) {
  const opener = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable ref={opener} role="button" aria-label="콜트 정보" onPress={() => setOpen(true)} />
      {open ? <BrawlerInfoDialog {...COLT} atItems={atItems} opener={opener} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const open = () => fireEvent.press(screen.getByRole("button", { name: "콜트 정보" }));
const close = () => fireEvent.press(screen.getByRole("button", { name: "닫기" }));
const isTall = () => StyleSheet.flatten(screen.getByTestId("dialog").props.style).height === "100%";
/** 이름의 묶음에 놓인 줄의 수. 기다리는 동안 비워 둔 'Lv.' 의 자리도 센다. */
const headLines = () => screen.getByRole("heading", { name: "콜트" }).parent!.children.length;
const layOutItems = () => fireEvent(screen.getByTestId("info-items"), "layout", { nativeEvent: { layout: { x: 0, y: 480, width: 348, height: 640 } } });
// 진짜 그림은 바쁜 기계에서 단언보다 먼저 온다. 받아 두었다가 손으로 그린다
let frames: FrameRequestCallback[];
beforeEach(() => {
  frames = [];
  jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((draw) => frames.push(draw));
});
const nextFrame = () => act(async () => frames.splice(0).forEach((draw) => draw(0)));
const spyScroll = () => jest.spyOn((ScrollView as unknown as { prototype: ScrollViewInstance }).prototype, "scrollTo");

test("받는 동안 이름은 바로 보이고 창은 처음부터 크다", async () => {
  let answer!: (response: Response) => void;
  mockApi({ [INFO]: () => new Promise<Response>((resolve) => { answer = resolve; }) });
  await renderScreen(<Example />);
  await open();
  expect(screen.getByRole("heading", { name: "콜트" })).toBeOnTheScreen();
  expect(isTall()).toBe(true);
  expect(headLines()).toBe(2);
  expect(screen.queryByText(/^Lv\./)).toBeNull();
  // 이름을 두 번 읽지 않는다
  expect(screen.queryAllByRole("img")).toEqual([]);
  const waiting = screen.container.queryAll(({ props }) => props["aria-busy"] === true || props.accessibilityState?.busy === true);
  expect(waiting).toHaveLength(1);
  const blocks = (waiting[0]!.children as typeof waiting).map(({ props }) => StyleSheet.flatten(props.style).width);
  expect(blocks).toEqual(["100%", "100%", "60%"]);

  await act(async () => answer(Response.json(info)));
  expect(await screen.findByText("Lv.11")).toBeOnTheScreen();
  expect(screen.getByText("6,200")).toBeVisible();
  expect(isTall()).toBe(true);
  expect(headLines()).toBe(2);
});

test("`atItems` 면 가젯 · 버피의 자리로 밀고, 아니면 밀지 않는다", async () => {
  mockApi({ [INFO]: info });
  const scrollTo = spyScroll();
  await renderScreen(<Example atItems />);
  await open();
  await screen.findByText("Lv.11");
  expect(screen.getByText("6,200")).not.toBeVisible();
  expect(scrollTo).not.toHaveBeenCalled();
  await layOutItems();
  // 안드로이드는 이때 본문이 아직 짧을 수 있다. 밀어도 맨 위다
  expect(scrollTo).not.toHaveBeenCalled();
  await nextFrame();
  expect(scrollTo.mock.calls).toEqual([[{ y: 480, animated: false }]]);
  expect(screen.getByText("6,200")).toBeVisible();
  await screen.unmount();

  await renderScreen(<Example />);
  await open();
  await screen.findByText("Lv.11");
  expect(screen.getByText("6,200")).toBeVisible();
  await layOutItems();
  await nextFrame();
  expect(scrollTo).toHaveBeenCalledTimes(1);
});

test.each([
  ["없는 문서", notFound],
  ["실패", refused],
  ["모르는 판", () => Response.json({ ...info, documentVersion: 2 })],
])("못 받으면 문구만 있고 창이 줄고 'Lv.' 의 자리도 없다: %s", async (_name, reply) => {
  mockApi({ [INFO]: reply });
  await renderScreen(<Example atItems />);
  await open();
  expect(await screen.findByText(NOT_LOADED)).toHaveStyle({ fontSize: 14, fontWeight: 400 });
  expect(isTall()).toBe(false);
  expect(headLines()).toBe(1);
  expect(screen.getAllByRole("button").map(({ props }) => props.accessibilityLabel)).toEqual(["닫기"]);
});

test("닫고 다시 열면, 못 받은 것은 다시 받고 받은 것은 다시 받지 않는다", async () => {
  let reply = refused;
  const api = mockApi({ [INFO]: () => reply() });
  await renderScreen(<Example />);
  await open();
  await screen.findByText(NOT_LOADED);
  await close();
  expect(screen.queryByTestId("dialog")).toBeNull();
  reply = () => Response.json(info);
  await open();
  expect(await screen.findByText("Lv.11")).toBeOnTheScreen();
  expect(requestsOf(api)).toEqual([REQUEST, REQUEST]);
  await close();
  await open();
  expect(screen.getByText("Lv.11")).toBeOnTheScreen();
  expect(requestsOf(api)).toHaveLength(2);
});

test("없는 문서는 다시 열어도 묻지 않는다", async () => {
  const api = mockApi({ [INFO]: notFound });
  await renderScreen(<Example />);
  await open();
  await screen.findByText(NOT_LOADED);
  await close();
  await open();
  expect(screen.getByText(NOT_LOADED)).toBeOnTheScreen();
  expect(requestsOf(api)).toEqual([REQUEST]);
});

test("연결이 없으면 그렇다고 알리고 이어지면 스스로 받는다", async () => {
  const api = mockApi({ [INFO]: info });
  onlineManager.setOnline(false);
  await renderScreen(<Example />);
  await open();
  expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
  expect(isTall()).toBe(false);
  expect(headLines()).toBe(1);
  expect(requestsOf(api)).toEqual([]);
  await act(async () => onlineManager.setOnline(true));
  expect(await screen.findByText("Lv.11")).toBeOnTheScreen();
  expect(isTall()).toBe(true);
  expect(requestsOf(api)).toEqual([REQUEST]);
});

test("받아 둔 것은 다시 받지 못하거나 연결이 끊겨도 그대로 보인다", async () => {
  const HOUR = 60 * 60 * 1000;
  let reply = () => Response.json(info);
  const api = mockApi({ [INFO]: () => reply() });
  await renderScreen(<Example />);
  await open();
  await screen.findByText("Lv.11");
  await close();
  jest.spyOn(Date, "now").mockReturnValue(Date.now() + HOUR + 1);
  reply = refused;
  await open();
  await waitFor(() => expect(requestsOf(api)).toHaveLength(2));
  await act(async () => onlineManager.setOnline(false));
  expect(screen.getByText("6,200")).toBeOnTheScreen();
  expect(isTall()).toBe(true);
});

test("브롤러 상세를 부르지 않는다", async () => {
  const api = mockApi({ [INFO]: info });
  await renderScreen(<Example atItems />);
  await open();
  expect(await screen.findByText("쾌속 장전기")).toBeOnTheScreen();
  expect(requestsOf(api)).toEqual([REQUEST]);
});
