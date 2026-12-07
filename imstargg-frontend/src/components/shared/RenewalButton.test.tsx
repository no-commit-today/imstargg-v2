import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import { server } from "../../../tests/setup/msw";
import { renderWithProviders } from "../../../tests/setup/renderWithProviders";
import { RenewalButton } from "@/components/shared/RenewalButton";

const TAG = "#88J8Q9RPV";
const URL = "*/v1/players/%2388J8Q9RPV/renewal";

function body(over: Record<string, unknown>) {
  return {
    tag: TAG,
    status: "COMPLETED",
    progressing: false,
    canRenew: true,
    requestedAt: "2026-12-08T00:00:00Z",
    executedAt: null,
    completedAt: null,
    renewedAt: "2026-12-08T00:00:09Z",
    ...over,
  };
}

describe("RenewalButton 활성 규칙", () => {
  it.each([
    ["completed", body({}), false],
    ["failed", body({ status: "FAILED", renewedAt: null }), false],
    ["notFound", body({ status: "NOT_FOUND", renewedAt: null }), false],
    ["delayed", body({ status: "PENDING", progressing: true, canRenew: true }), false],
    ["running", body({ status: "EXECUTING", progressing: true, canRenew: false }), true],
  ])("%s 상태에서 비활성 여부는 %s", async (_name, payload, disabled) => {
    server.use(http.get(URL, () => HttpResponse.json(payload)));
    const { queryClient } = renderWithProviders(<RenewalButton kind="player" tag={TAG} />);
    const button = await screen.findByRole("button", { name: /갱신/ });
    // 처음엔 조회 전이라 none 으로 활성이다 — 응답이 반영된 뒤의 상태를 본다
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await waitFor(() => expect(queryClient.getQueryData(["player", TAG, "renewal"])).toBeDefined());
    await waitFor(() =>
      expect(button.textContent).toBe(disabled ? "갱신 중…" : "갱신"),
    );
    if (disabled) expect(button).toBeDisabled();
    else expect(button).not.toBeDisabled();
  });
});
