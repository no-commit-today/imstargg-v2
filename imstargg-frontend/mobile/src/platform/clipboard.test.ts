import { setStringAsync } from "expo-clipboard";
import { copyText } from "./clipboard";

jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));

test("글을 고치지 않고 그대로 복사한다", async () => {
  jest.mocked(setStringAsync).mockResolvedValue(true);
  expect(await copyText(" #2pq9l8yv 가\n")).toBe(true);
  expect(jest.mocked(setStringAsync).mock.calls).toEqual([[" #2pq9l8yv 가\n"]]);
});

test("기기가 거절하거나 거짓을 주면 false 이고 던지지 않는다", async () => {
  jest.mocked(setStringAsync).mockResolvedValue(false);
  expect(await copyText("#2PQ9L8YV")).toBe(false);
  jest.mocked(setStringAsync).mockRejectedValue(new Error("clipboard unavailable"));
  expect(await copyText("#2PQ9L8YV")).toBe(false);
});
