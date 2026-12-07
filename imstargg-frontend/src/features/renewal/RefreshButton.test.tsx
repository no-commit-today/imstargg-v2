import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../tests/setup/msw";
import { renderWithRouter } from "../../../tests/setup/nextRouter";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { RefreshButton } from "./RefreshButton";

const TAG = "#88J8Q9RPV";
const URL_ = "*/v1/players/%2388J8Q9RPV/renewal";

function dto(o: Partial<RenewalResponse> = {}): RenewalResponse {
  return {
    tag: TAG,
    status: "COMPLETED",
    progressing: false,
    canRenew: true,
    requestedAt: "2026-12-08T00:00:00Z",
    executedAt: null,
    completedAt: null,
    renewedAt: new Date(Date.now() - 3 * 60_000).toISOString(),
    ...o,
  };
}
const RUNNING = dto({ status: "EXECUTING", progressing: true, canRenew: false, renewedAt: null });
const DELAYED = dto({ status: "PENDING", progressing: true, canRenew: true, renewedAt: null });
const FAILED = dto({ status: "FAILED", renewedAt: null });

describe("RefreshButton", () => {
  it("404(기록 없음)는 기본 버튼과 '최근 업데이트 없음'이다", () => {
    renderWithRouter(<RefreshButton kind="player" tag={TAG} initial={null} />);
    expect(screen.getByRole("button", { name: "전적 갱신" })).toBeEnabled();
    expect(screen.getByText("최근 업데이트 없음")).toBeInTheDocument();
    expect(document.querySelector(".isg-refresh")).toHaveAttribute("data-state", "none");
  });

  it("완료 상태는 기본 버튼과 최근 업데이트 시각이다", () => {
    renderWithRouter(<RefreshButton kind="player" tag={TAG} initial={dto()} />);
    expect(screen.getByRole("button", { name: "전적 갱신" })).toBeEnabled();
    expect(screen.getByText("최근 업데이트: 3분 전")).toBeInTheDocument();
    expect(document.querySelector(".isg-refresh")).toHaveAttribute("data-state", "ready");
  });

  it("누르면 요청 → 진행 중(잠금) → 완료에 router.refresh 가 한 번 불린다", async () => {
    const user = userEvent.setup();
    let phase: "idle" | "running" | "done" = "idle";
    let gets = 0;
    server.use(
      http.get(URL_, () => {
        if (phase === "running" && ++gets >= 2) phase = "done";
        return phase === "done" ? HttpResponse.json(dto()) : phase === "running" ? HttpResponse.json(RUNNING) : HttpResponse.json(dto());
      }),
      http.post(URL_, () => {
        phase = "running";
        return HttpResponse.json(RUNNING);
      }),
      http.get("*/v1/players/%2388J8Q9RPV", () => HttpResponse.json({})),
    );
    const { router } = renderWithRouter(<RefreshButton kind="player" tag={TAG} initial={dto()} />);
    await user.click(screen.getByRole("button", { name: "전적 갱신" }));
    const busy = await screen.findByRole("button", { name: "갱신 중…" });
    expect(busy).toHaveAttribute("aria-disabled", "true");
    expect(busy).toHaveAttribute("aria-busy", "true");
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(await screen.findByRole("button", { name: "전적 갱신" })).toBeEnabled();
  });

  it("진행 중이어도 canRenew 면 '갱신이 지연되고 있어요' 와 [다시 시도] 다", () => {
    server.use(http.get(URL_, () => HttpResponse.json(DELAYED)));
    renderWithRouter(<RefreshButton kind="player" tag={TAG} initial={DELAYED} />);
    expect(screen.getByText("갱신이 지연되고 있어요")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeEnabled();
    expect(document.querySelector(".isg-refresh")).toHaveAttribute("data-state", "delayed");
  });

  it("실패는 실패 문구와 [다시 시도] 다", () => {
    renderWithRouter(<RefreshButton kind="player" tag={TAG} initial={FAILED} />);
    expect(screen.getByText("갱신하지 못했어요")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeEnabled();
  });

  it("NOT_FOUND 는 기본 버튼이다", () => {
    renderWithRouter(<RefreshButton kind="player" tag={TAG} initial={dto({ status: "NOT_FOUND", renewedAt: null })} />);
    expect(screen.getByRole("button", { name: "전적 갱신" })).toBeEnabled();
  });

  it("요청 자체가 실패하면 실패 문구와 [다시 시도] 로 바뀐다", async () => {
    const user = userEvent.setup();
    server.use(http.post(URL_, () => new HttpResponse(null, { status: 500 })));
    renderWithRouter(<RefreshButton kind="player" tag={TAG} initial={dto()} />);
    await user.click(screen.getByRole("button", { name: "전적 갱신" }));
    expect(await screen.findByRole("button", { name: "다시 시도" })).toBeEnabled();
    expect(screen.getByText(/갱신하지 못했어요/)).toBeInTheDocument();
  });

  it("클럽은 전적이 없어 버튼 글자가 '갱신' 이다(결정 기록 42장), 상태 문구는 같다", () => {
    renderWithRouter(<RefreshButton kind="club" tag={TAG} initial={dto()} />);
    expect(screen.getByRole("button", { name: "갱신" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "전적 갱신" })).toBeNull();
    expect(screen.getByText("최근 업데이트: 3분 전")).toBeInTheDocument();
  });

  it("end 는 isg-refresh--end 를 단다", () => {
    renderWithRouter(<RefreshButton kind="club" tag={TAG} initial={null} end />);
    expect(document.querySelector(".isg-refresh")).toHaveClass("isg-refresh--end");
  });
});
