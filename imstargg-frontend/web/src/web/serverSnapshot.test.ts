import { describe, expect, it } from "vitest";
import { serverSnapshot } from "./serverSnapshot";

describe("serverSnapshot", () => {
  it("값이 있으면 받은 시각과 함께 넘긴다", () => {
    expect(serverSnapshot([1], 1_000)).toEqual({ initialData: [1], initialDataUpdatedAt: 1_000 });
  });
  it("값이 없으면 둘 다 비운다", () => {
    expect(serverSnapshot(null, 1_000)).toEqual({ initialData: undefined, initialDataUpdatedAt: undefined });
    expect(serverSnapshot(undefined, 1_000)).toEqual({ initialData: undefined, initialDataUpdatedAt: undefined });
  });
});
