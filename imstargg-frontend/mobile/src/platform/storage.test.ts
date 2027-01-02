import { File, Paths } from "expo-file-system";
import { readStored, writeStored } from "./storage";
import * as preview from "./storage.web";

const NAME = "storage-test.json";
const stored = () => new File(Paths.document, NAME);
const fail = () => {
  throw new Error("ENOSPC");
};

beforeEach(() => {
  if (stored().exists) stored().delete();
});

test("남긴 글을 다시 읽고, 없으면 null 이다", () => {
  expect(readStored(NAME)).toBeNull();
  writeStored(NAME, '["가 👋"]');
  expect(readStored(NAME)).toBe('["가 👋"]');
  writeStored(NAME, "");
  expect(readStored(NAME)).toBe("");
  expect(readStored("other.json")).toBeNull();
});

test("읽지 못하면 null 이고 쓰지 못해도 던지지 않는다", () => {
  writeStored(NAME, "앞의 글");
  jest.spyOn(File.prototype, "textSync").mockImplementation(fail);
  expect(readStored(NAME)).toBeNull();
  jest.spyOn(File.prototype, "writeSync").mockImplementation(fail);
  expect(() => writeStored(NAME, "새 글")).not.toThrow();
});

// 기기의 write 는 비동기라 오류가 try 를 빠져나간다. Jest 의 대역에서는 드러나지 않는다
test("쓰기는 기다리지 않는 writeSync 하나다", () => {
  const write = jest.spyOn(File.prototype, "write").mockResolvedValue(undefined);
  const writeSync = jest.spyOn(File.prototype, "writeSync");
  writeStored(NAME, "글");
  expect(writeSync.mock.calls).toEqual([["글"]]);
  expect(write).not.toHaveBeenCalled();
});

describe("브라우저 미리보기", () => {
  const setLocalStorage = (get: () => unknown) => Object.defineProperty(window, "localStorage", { configurable: true, get });
  afterEach(() => void Reflect.deleteProperty(window, "localStorage"));

  test("남긴 글을 다시 읽고, 없으면 null 이다", () => {
    const items = new Map<string, string>();
    setLocalStorage(() => ({
      getItem: (name: string) => items.get(name) ?? null,
      setItem: (name: string, value: string) => void items.set(name, value),
    }));
    expect(preview.readStored(NAME)).toBeNull();
    preview.writeStored(NAME, "글");
    expect(preview.readStored(NAME)).toBe("글");
  });

  test("저장소가 막힌 브라우저에서도 던지지 않는다", () => {
    setLocalStorage(fail);
    expect(preview.readStored(NAME)).toBeNull();
    expect(() => preview.writeStored(NAME, "글")).not.toThrow();
  });
});
