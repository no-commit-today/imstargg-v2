import { notFound } from "next/navigation";
import { describe, expect, it } from "vitest";
import { rethrowIfNextError } from "@/lib/http/rethrow";

function thrownBy(run: () => void): unknown {
  try {
    run();
  } catch (e) {
    return e;
  }
  throw new Error("던지지 않았다");
}

describe("rethrowIfNextError", () => {
  it("Next 의 내부 오류는 다시 던진다", () => {
    const internal = thrownBy(() => notFound());
    expect(thrownBy(() => rethrowIfNextError(internal))).toBe(internal);
  });

  it("다른 오류는 그대로 둔다", () => {
    expect(() => rethrowIfNextError(new Error("400"))).not.toThrow();
  });
});
