import { describe, expect, it } from "vitest";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { toRenewalState } from "@/domains/renewal/model";

const R = "2026-12-08T00:00:00Z";
const T = "2026-12-08T00:00:05Z";

function dto(overrides: Partial<RenewalResponse>): RenewalResponse {
  return {
    tag: "#88J8Q9RPV",
    status: "COMPLETED",
    progressing: false,
    canRenew: true,
    requestedAt: R,
    executedAt: null,
    completedAt: null,
    renewedAt: null,
    ...overrides,
  };
}

describe("toRenewalState", () => {
  it.each([
    [null, { kind: "none" }],
    [
      dto({ status: "EXECUTING", progressing: true, canRenew: false }),
      { kind: "running", requestedAt: R },
    ],
    [
      dto({ status: "EXECUTING", progressing: true, canRenew: true }),
      { kind: "delayed", requestedAt: R },
    ],
    [
      dto({ status: "PENDING", progressing: true, canRenew: true }),
      { kind: "delayed", requestedAt: R },
    ],
    [
      dto({ status: "COMPLETED", progressing: false, renewedAt: T }),
      { kind: "completed", renewedAt: T },
    ],
    [dto({ status: "NOT_FOUND", progressing: false }), { kind: "notFound" }],
    [dto({ status: "FAILED", progressing: false }), { kind: "failed" }],
  ])("%o → %o", (input, expected) => {
    expect(toRenewalState(input)).toEqual(expected);
  });

  it("진행 중이 아닌데 상태가 아직 끝나지 않았으면 none 으로 본다", () => {
    expect(toRenewalState(dto({ status: "PENDING", progressing: false }))).toEqual({
      kind: "none",
    });
  });
});
