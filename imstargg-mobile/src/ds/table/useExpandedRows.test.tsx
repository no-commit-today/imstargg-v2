import { act, renderHook } from "@testing-library/react-native";
import { useExpandedRows } from "./useExpandedRows";

test("줄마다 따로 펼치고, 다시 부르면 접는다", async () => {
  const { result } = await renderHook(useExpandedRows);
  expect(result.current.expanded.has("16000001")).toBe(false);
  await act(async () => result.current.toggle("16000001"));
  await act(async () => result.current.toggle("16000016"));
  expect([...result.current.expanded]).toEqual(["16000001", "16000016"]);
  await act(async () => result.current.toggle("16000001"));
  expect(result.current.expanded.has("16000001")).toBe(false);
  expect(result.current.expanded.has("16000016")).toBe(true);
});

test("`toggle` 은 그대로이고 `expanded` 는 바뀔 때마다 새것이다", async () => {
  const { result } = await renderHook(useExpandedRows);
  const { toggle, expanded } = result.current;
  await act(async () => toggle("16000001"));
  expect(result.current.toggle).toBe(toggle);
  expect(result.current.expanded).not.toBe(expanded);
  expect(expanded.size).toBe(0);
});
