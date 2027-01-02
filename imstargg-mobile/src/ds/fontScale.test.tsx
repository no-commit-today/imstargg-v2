import { act, renderHook } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { FontScaleProvider, useFontScale } from "./fontScale";

const setDeviceFontScale = (fontScale: number) => Dimensions.set({ window: { ...Dimensions.get("window"), fontScale } });

test("기기 배율 1.15 는 그대로, 2 는 1.3 에서 멈춘다", async () => {
  setDeviceFontScale(1.15);
  const { result } = await renderHook(useFontScale, { wrapper: FontScaleProvider });
  expect(result.current).toBe(1.15);
  await act(async () => setDeviceFontScale(2));
  expect(result.current).toBe(1.3);
});

test("기기에서 글자를 줄여도 1 보다 작아지지 않는다", async () => {
  setDeviceFontScale(0.85);
  const { result } = await renderHook(useFontScale, { wrapper: FontScaleProvider });
  expect(result.current).toBe(1);
});

test("Provider 가 없으면 1", async () => {
  setDeviceFontScale(2);
  const { result } = await renderHook(useFontScale);
  expect(result.current).toBe(1);
});
