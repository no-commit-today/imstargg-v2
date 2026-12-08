import { describe, expect, it } from "vitest";
import { useState } from "react";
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

describe("RefreshButton — 완료", () => {
  const root = () => document.querySelector(".isg-refresh");
  const meta = () => document.querySelector(".isg-refresh__meta");
  /** 요청 응답의 요청 시각과 그 뒤의 완료(실제 서버처럼 completedAt = renewedAt). */
  const requestedAt = () => new Date(Date.now() - 10_000).toISOString();
  const running = (at: string) => ({ ...RUNNING, requestedAt: at });
  const done = (at: string) => {
    const t = new Date(Date.now() - 2_000).toISOString();
    return dto({ requestedAt: at, completedAt: t, renewedAt: t });
  };

  /** 상태 글자가 바뀐 차례(화면 낭독기는 바뀔 때만 읽는다). */
  function recordAnnouncements(node: Element) {
    const seen: string[] = [];
    const mo = new MutationObserver(() => seen.push(node.textContent ?? ""));
    mo.observe(node, { childList: true, characterData: true, subtree: true });
    return seen;
  }

  it("처음부터 완료로 들어온 화면은 '최근 업데이트' 이고, 늘 있는 화면 밖 상태 글자는 비어 있다", () => {
    renderWithRouter(<RefreshButton kind="player" tag={TAG} initial={dto()} />);
    expect(root()).toHaveAttribute("data-state", "ready");
    expect(screen.getByText("최근 업데이트: 3분 전")).toBeInTheDocument();
    const status = screen.getByRole("status");
    expect(status).toHaveClass("isg-sr");
    expect(status).toBeEmptyDOMElement();
  });

  it("누른 갱신이 완료되면 data-state=done · '갱신했어요', 화면 밖 상태 글자가 한 번 알리고 버튼은 '전적 갱신' 그대로다", async () => {
    const user = userEvent.setup();
    const at = requestedAt();
    let phase: "idle" | "running" | "done" = "idle";
    let gets = 0;
    server.use(
      http.get(URL_, () => {
        if (phase === "running" && ++gets >= 2) phase = "done";
        return HttpResponse.json(phase === "done" ? done(at) : phase === "running" ? running(at) : dto());
      }),
      http.post(URL_, () => {
        phase = "running";
        return HttpResponse.json(running(at));
      }),
      http.get("*/v1/players/%2388J8Q9RPV", () => HttpResponse.json({})),
    );
    const { router } = renderWithRouter(<RefreshButton kind="player" tag={TAG} initial={dto()} />);
    const status = screen.getByRole("status");
    const seen = recordAnnouncements(status);

    await user.click(screen.getByRole("button", { name: "전적 갱신" }));
    await waitFor(() => expect(root()).toHaveAttribute("data-state", "done"), { timeout: 5000 });
    expect(screen.getByRole("button", { name: "전적 갱신" })).toBeEnabled();
    expect(meta()).toHaveTextContent("갱신했어요");
    // 보이는 문구는 알림 자리가 아니다(두 번 읽히지 않게)
    expect(meta()).not.toHaveAttribute("role");
    expect(meta()).not.toHaveAttribute("aria-live");
    expect(status).toHaveTextContent("갱신했어요");
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    // 무효화로 갱신 상태를 한 번 더 받은 뒤에도 알림은 한 번
    await new Promise((r) => setTimeout(r, 200));
    expect(status).toHaveTextContent("갱신했어요");
    expect(seen.filter((t) => t === "갱신했어요")).toHaveLength(1);
  });

  it.each([
    ["player", "*/v1/players/%2388J8Q9RPV", "전적 갱신"],
    ["club", "*/v1/clubs/%2388J8Q9RPV", "갱신"],
  ] as const)("%s: 누르자마자 COMPLETED 로 돌아와도 완료다(서버 화면을 한 번 다시 그린다)", async (kind, base, label) => {
    const user = userEvent.setup();
    const at = requestedAt();
    let posted = false;
    server.use(
      http.get(`${base}/renewal`, () => HttpResponse.json(posted ? done(at) : dto())),
      http.post(`${base}/renewal`, () => {
        posted = true;
        return HttpResponse.json(done(at));
      }),
      http.get(base, () => HttpResponse.json({})),
    );
    const { router } = renderWithRouter(<RefreshButton kind={kind} tag={TAG} initial={dto()} />);
    await user.click(screen.getByRole("button", { name: label }));
    await waitFor(() => expect(root()).toHaveAttribute("data-state", "done"));
    expect(screen.getByRole("button", { name: label })).toBeEnabled();
    expect(screen.getByRole("status")).toHaveTextContent("갱신했어요");
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
  });

  it("다시 누르면 '갱신했어요' 를 지운다", async () => {
    const user = userEvent.setup();
    const at = requestedAt();
    let posts = 0;
    server.use(
      http.get(URL_, () => HttpResponse.json(posts === 0 ? dto() : posts === 1 ? done(at) : running(at))),
      http.post(URL_, async () => {
        posts += 1;
        if (posts === 1) return HttpResponse.json(done(at));
        await new Promise((r) => setTimeout(r, 300));
        return HttpResponse.json(running(at));
      }),
      http.get("*/v1/players/%2388J8Q9RPV", () => HttpResponse.json({})),
    );
    renderWithRouter(<RefreshButton kind="player" tag={TAG} initial={dto()} />);
    await user.click(screen.getByRole("button", { name: "전적 갱신" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("갱신했어요"));
    await user.click(screen.getByRole("button", { name: "전적 갱신" }));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(root()).toHaveAttribute("data-state", "running");
    expect(meta()).not.toHaveTextContent("갱신했어요");
  });

  it("태그가 바뀌면 '갱신했어요' 를 지우고, 돌아와도 다시 보이지 않는다", async () => {
    const user = userEvent.setup();
    const OTHER = "#22PPLL0";
    const at = requestedAt();
    server.use(
      http.get(URL_, () => HttpResponse.json(done(at))),
      http.post(URL_, () => HttpResponse.json(done(at))),
      http.get("*/v1/players/%2388J8Q9RPV", () => HttpResponse.json({})),
      http.get("*/v1/players/%2322PPLL0/renewal", () => HttpResponse.json(dto({ tag: OTHER }))),
    );
    function Switcher() {
      const [tag, setTag] = useState(TAG);
      return (
        <>
          <button type="button" onClick={() => setTag((t) => (t === TAG ? OTHER : TAG))}>
            태그 바꾸기
          </button>
          <RefreshButton kind="player" tag={tag} initial={dto({ tag })} />
        </>
      );
    }
    renderWithRouter(<Switcher />);
    await user.click(screen.getByRole("button", { name: "전적 갱신" }));
    await waitFor(() => expect(root()).toHaveAttribute("data-state", "done"));

    await user.click(screen.getByRole("button", { name: "태그 바꾸기" }));
    expect(root()).toHaveAttribute("data-state", "ready");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    await user.click(screen.getByRole("button", { name: "태그 바꾸기" }));
    expect(root()).toHaveAttribute("data-state", "ready");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("진행 중으로 들어온 화면이 완료되면 서버 화면은 다시 그리지만 '갱신했어요' 는 아니다", async () => {
    let gets = 0;
    server.use(
      http.get(URL_, () => HttpResponse.json(++gets >= 2 ? dto() : RUNNING)),
      http.get("*/v1/players/%2388J8Q9RPV", () => HttpResponse.json({})),
    );
    const { router } = renderWithRouter(<RefreshButton kind="player" tag={TAG} initial={RUNNING} />);
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(root()).toHaveAttribute("data-state", "ready");
    expect(screen.getByText("최근 업데이트: 3분 전")).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("누른 갱신이 실패로 끝나면 실패 문구이고 서버 화면을 다시 그리지 않는다", async () => {
    const user = userEvent.setup();
    const at = requestedAt();
    let phase: "idle" | "running" | "failed" = "idle";
    let gets = 0;
    server.use(
      http.get(URL_, () => {
        if (phase === "running" && ++gets >= 2) phase = "failed";
        return HttpResponse.json(phase === "failed" ? { ...FAILED, requestedAt: at } : phase === "running" ? running(at) : dto());
      }),
      http.post(URL_, () => {
        phase = "running";
        return HttpResponse.json(running(at));
      }),
      http.get("*/v1/players/%2388J8Q9RPV", () => HttpResponse.json({})),
    );
    const { router } = renderWithRouter(<RefreshButton kind="player" tag={TAG} initial={dto()} />);
    await user.click(screen.getByRole("button", { name: "전적 갱신" }));
    expect(await screen.findByText(/갱신하지 못했어요/, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(root()).toHaveAttribute("data-state", "failed");
    await new Promise((r) => setTimeout(r, 200));
    expect(router.refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
