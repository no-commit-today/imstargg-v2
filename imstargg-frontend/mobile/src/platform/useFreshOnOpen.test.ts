import { act, renderHook } from "@testing-library/react-native";
import { useFreshOnOpen } from "./useFreshOnOpen";

const OPENED = Date.parse("2026-12-29T09:00:00Z");
const receivedAt = (dataUpdatedAt: number) => ({ state: { dataUpdatedAt } });

afterEach(() => void jest.useRealTimers());

test("화면을 열기 전에 받은 값은 낡았고, 연 뒤에 받은 값은 60초 동안 새것이다", async () => {
  jest.useFakeTimers({ now: OPENED });
  const { result, rerender } = await renderHook(useFreshOnOpen);
  expect(result.current(receivedAt(OPENED - 1))).toBe(0);
  expect(result.current(receivedAt(OPENED))).toBe(60_000);
  // 다시 그려도 연 시각은 그대로다. 바뀌면 그릴 때마다 다시 받는다
  await act(async () => void jest.advanceTimersByTime(30_000));
  await rerender(undefined);
  expect(result.current(receivedAt(OPENED + 1))).toBe(60_000);
});
