import { act, fireEvent, screen } from "@testing-library/react-native";
import { renderRouter, type MockContextConfig } from "expo-router/testing-library";
import { BackHandler } from "react-native";
import * as rootLayout from "~/app/_layout";

type Routes = Exclude<MockContextConfig, string | string[]>;

/** 뿌리 레이아웃이 이름으로 부르는 경로. 없으면 라우터가 그릴 때마다 경고한다. */
const NAMED: Routes = { search: () => null };

/** 진짜 뿌리 레이아웃에 화면을 얹어 그 주소로 연다. 가짜 시계가 켜지므로 기다릴 때는 `wait` 를 쓴다. */
export const openAt = (routes: Routes, initialUrl: string) => renderRouter({ _layout: rootLayout, ...NAMED, ...routes }, { initialUrl });

type Handler = Parameters<typeof BackHandler.addEventListener>[1];
let handlers: Handler[];
beforeEach(() => {
  handlers = [];
  jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
    handlers.push(handler);
    return { remove: () => void handlers.splice(handlers.indexOf(handler), 1) };
  });
});

/** 기기의 뒤로 가기. 나중에 등록한 것부터 부르고 받으면 멈춘다. 아무도 받지 않으면(거짓) 앱을 나간다. */
export async function goBack(): Promise<boolean> {
  let taken = false;
  await act(async () => {
    taken = handlers.toReversed().some((handler) => handler({} as Parameters<Handler>[0]));
  });
  return taken;
}

export async function press(role: "link" | "button" | "tab" | "radio", name: string | RegExp): Promise<void> {
  await act(async () => void (await fireEvent.press(screen.getByRole(role, { name }))));
}

/** 가짜 시계를 100ms 씩 보낸다. 그사이에 온 답과 그것이 부른 다음 조회까지 그려진다. */
export async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 100) {
    await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(100, left))));
  }
}
