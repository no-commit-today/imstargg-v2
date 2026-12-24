import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../tests/setup/msw";
import { renderWithRouter } from "../../../tests/setup/nextRouter";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { EntityNotFound } from "./EntityNotFound";

const TAG = "#88J8Q9RPV";
const URL_ = "*/v1/players/%2388J8Q9RPV/renewal";
const CLUB_URL = "*/v1/clubs/%2388J8Q9RPV/renewal";

function dto(o: Partial<RenewalResponse> = {}): RenewalResponse {
  return {
    tag: TAG,
    status: "COMPLETED",
    progressing: false,
    canRenew: true,
    requestedAt: "2026-12-08T00:00:00Z",
    executedAt: null,
    renewedAt: "2026-12-08T00:00:09Z",
    ...o,
  };
}
const RUNNING = dto({ status: "EXECUTING", progressing: true, canRenew: false, renewedAt: null });
const DELAYED = dto({ status: "PENDING", progressing: true, canRenew: true, renewedAt: null });
const NOT_FOUND = dto({ status: "NOT_FOUND", renewedAt: null });

/** 갱신을 부르면 게임에 없음(NOT_FOUND)으로 끝나는 서버. `before` 는 부르기 전의 갱신 상태(null 은 404). */
function useNotFoundApi(url: string, before: RenewalResponse | null = null) {
  let posted = false;
  server.use(
    http.get(url, () => {
      const current = posted ? NOT_FOUND : before;
      return current ? HttpResponse.json(current) : new HttpResponse(null, { status: 404 });
    }),
    http.post(url, () => {
      posted = true;
      return HttpResponse.json(RUNNING);
    }),
  );
}

describe("EntityNotFound", () => {
  it("404 는 missing 이 아니라 ready 다: 불러오기와 홈으로", () => {
    renderWithRouter(<EntityNotFound type="player" tag={TAG} initial={null} />);
    expect(screen.getByRole("heading", { name: "플레이어 기록이 아직 없어요" })).toBeInTheDocument();
    expect(screen.getByText(TAG)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `${TAG} 플레이어 불러오기` })).toBeEnabled();
    expect(screen.getByRole("link", { name: "홈으로" })).toHaveAttribute("href", "/");
  });

  it("클럽은 클럽 문구와 클럽 갱신 주소를 쓴다", async () => {
    const user = userEvent.setup();
    let posted = false;
    server.use(
      http.post(CLUB_URL, () => {
        posted = true;
        return HttpResponse.json(RUNNING);
      }),
      http.get(CLUB_URL, () => (posted ? HttpResponse.json(RUNNING) : new HttpResponse(null, { status: 404 }))),
    );
    renderWithRouter(<EntityNotFound type="club" tag={TAG} initial={null} />);
    expect(screen.getByRole("heading", { name: "클럽 기록이 아직 없어요" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: `${TAG} 클럽 불러오기` }));
    await waitFor(() => expect(posted).toBe(true));
  });

  it("불러오기 → running(버튼 잠금) → 완료에 router.refresh 한 번", async () => {
    const user = userEvent.setup();
    let phase: "idle" | "running" | "done" = "idle";
    let gets = 0;
    server.use(
      http.get(URL_, () => {
        if (phase === "running" && ++gets >= 2) phase = "done";
        if (phase === "done") return HttpResponse.json(dto());
        if (phase === "running") return HttpResponse.json(RUNNING);
        return new HttpResponse(null, { status: 404 });
      }),
      http.post(URL_, () => {
        phase = "running";
        return HttpResponse.json(RUNNING);
      }),
      http.get("*/v1/players/%2388J8Q9RPV", () => HttpResponse.json({})),
    );
    const { router } = renderWithRouter(<EntityNotFound type="player" tag={TAG} initial={null} />);
    await user.click(screen.getByRole("button", { name: `${TAG} 플레이어 불러오기` }));
    const busy = await screen.findByRole("button", { name: "불러오는 중…" });
    expect(busy).toHaveAttribute("aria-disabled", "true");
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1), { timeout: 5000 });
  });

  it("처음부터 완료(COMPLETED)인데 프로필이 아직 없으면 불러오는 중에 멈추지 않고 [불러오기] 다", () => {
    server.use(http.get(URL_, () => HttpResponse.json(dto())));
    const { router } = renderWithRouter(<EntityNotFound type="player" tag={TAG} initial={dto()} />);
    expect(screen.getByRole("heading", { name: "플레이어 기록이 아직 없어요" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `${TAG} 플레이어 불러오기` })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "불러오는 중…" })).not.toBeInTheDocument();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("처음부터 완료여도 다시 불러오면 running → 완료까지 불러오는 중이고 완료에 refresh 한 번", async () => {
    const user = userEvent.setup();
    let phase: "idle" | "running" | "done" = "idle";
    let gets = 0;
    server.use(
      http.get(URL_, () => {
        if (phase === "running" && ++gets >= 2) phase = "done";
        if (phase === "running") return HttpResponse.json(RUNNING);
        return HttpResponse.json(dto());
      }),
      http.post(URL_, () => {
        phase = "running";
        return HttpResponse.json(RUNNING);
      }),
    );
    const { router } = renderWithRouter(<EntityNotFound type="player" tag={TAG} initial={dto()} />);
    await user.click(screen.getByRole("button", { name: `${TAG} 플레이어 불러오기` }));
    expect(await screen.findByRole("button", { name: "불러오는 중…" })).toHaveAttribute("aria-disabled", "true");
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1), { timeout: 5000 });
    // refresh 를 기다리는 동안 [불러오기] 로 되돌아가지 않는다.
    expect(screen.getByRole("button", { name: "불러오는 중…" })).toBeInTheDocument();
  });

  it.each([
    ["player", "플레이어", URL_],
    ["club", "클럽", CLUB_URL],
  ] as const)("전에 NOT_FOUND 로 끝난 %s 태그에 새로 들어오면 missing 이 아니라 [불러오기] 다", async (type, name, url) => {
    let gets = 0;
    server.use(
      http.get(url, () => {
        gets += 1;
        return HttpResponse.json(NOT_FOUND);
      }),
    );
    renderWithRouter(<EntityNotFound type={type} tag={TAG} initial={NOT_FOUND} />);
    // 마운트 때 다시 읽은 상태도 NOT_FOUND 지만 그대로다.
    await waitFor(() => expect(gets).toBeGreaterThan(0));
    expect(screen.getByRole("heading", { name: `${name} 기록이 아직 없어요` })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `${TAG} ${name} 불러오기` })).toBeEnabled();
    expect(screen.queryByRole("search")).not.toBeInTheDocument();
  });

  it("전에 NOT_FOUND 로 끝났어도 다시 불러와 또 NOT_FOUND 면 missing 이다", async () => {
    const user = userEvent.setup();
    useNotFoundApi(URL_, NOT_FOUND);
    renderWithRouter(<EntityNotFound type="player" tag={TAG} initial={NOT_FOUND} />);
    await user.click(screen.getByRole("button", { name: `${TAG} 플레이어 불러오기` }));
    expect(await screen.findByRole("heading", { name: "게임에 없는 플레이어 태그예요" }, { timeout: 5000 })).toBeInTheDocument();
  });

  // 옛 결과를 방금 누른 요청의 결과로 읽지 않는다: 요청이 닿지 못했으면 앞이 무엇이었든 실패다.
  it.each([
    ["NOT_FOUND", NOT_FOUND],
    ["COMPLETED", dto()],
  ] as const)("전에 %s 로 끝난 태그에서 요청 자체가 실패하면 불러오지 못했어요 + 다시 시도", async (_status, before) => {
    const user = userEvent.setup();
    // 요청 중 화면이 그려진 뒤에 실패가 오게 한다(바로 오면 그 화면을 건너뛴다).
    let fail = () => {};
    const gate = new Promise<void>((resolve) => (fail = resolve));
    server.use(
      http.get(URL_, () => HttpResponse.json(before)),
      http.post(URL_, async () => {
        await gate;
        return new HttpResponse(null, { status: 503 });
      }),
    );
    renderWithRouter(<EntityNotFound type="player" tag={TAG} initial={before} />);
    await user.click(screen.getByRole("button", { name: `${TAG} 플레이어 불러오기` }));
    expect(await screen.findByRole("button", { name: "불러오는 중…" })).toBeInTheDocument();
    fail();
    expect(await screen.findByText("불러오지 못했어요")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeEnabled();
  });

  it("running 의 delayed 는 같은 문구에 [다시 시도] 가 붙는다", () => {
    server.use(http.get(URL_, () => HttpResponse.json(DELAYED)));
    renderWithRouter(<EntityNotFound type="player" tag={TAG} initial={DELAYED} />);
    expect(screen.getByRole("heading", { name: "플레이어 기록이 아직 없어요" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeEnabled();
  });

  it("failed 는 불러오지 못했어요 + 다시 시도", () => {
    renderWithRouter(<EntityNotFound type="player" tag={TAG} initial={dto({ status: "FAILED", renewedAt: null })} />);
    expect(screen.getByText("불러오지 못했어요")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeEnabled();
  });

  it("불러오기 → running → NOT_FOUND 면 missing: 태그를 채운 검색 칸과 [다시 검색] 링크(/search?q=%23…)", async () => {
    const user = userEvent.setup();
    useNotFoundApi(URL_);
    renderWithRouter(<EntityNotFound type="player" tag={TAG} initial={null} />);
    await user.click(screen.getByRole("button", { name: `${TAG} 플레이어 불러오기` }));
    expect(await screen.findByRole("heading", { name: "게임에 없는 플레이어 태그예요" }, { timeout: 5000 })).toBeInTheDocument();
    const search = screen.getByRole("search");
    const input = within(search).getByRole("searchbox", { name: "플레이어 태그" });
    expect(input).toHaveValue(TAG);
    expect(within(search).getByRole("link", { name: "다시 검색" })).toHaveAttribute("href", "/search?q=%2388J8Q9RPV");
    expect(screen.queryByRole("button", { name: /불러오기/ })).not.toBeInTheDocument();
    await user.clear(input);
    await user.type(input, "#ABC");
    expect(within(search).getByRole("link", { name: "다시 검색" })).toHaveAttribute("href", "/search?q=%23ABC");
  });

  it("Enter 로도 검색으로 간다", async () => {
    const user = userEvent.setup();
    useNotFoundApi(CLUB_URL);
    const { router } = renderWithRouter(<EntityNotFound type="club" tag={TAG} initial={null} />);
    await user.click(screen.getByRole("button", { name: `${TAG} 클럽 불러오기` }));
    await user.type(await screen.findByRole("searchbox", { name: "클럽 태그" }, { timeout: 5000 }), "{Enter}");
    expect(router.push).toHaveBeenCalledWith("/search?q=%2388J8Q9RPV");
  });

  it("footer 를 버튼 줄 아래에 둔다", () => {
    renderWithRouter(<EntityNotFound type="player" tag={TAG} initial={null} footer={<button type="button">태그 찾는 법</button>} />);
    expect(screen.getByRole("button", { name: "태그 찾는 법" })).toBeInTheDocument();
  });

  // 주소로 들어온 태그가 게임 태그 꼴이 아니면 갱신 상태를 부르지 않고 불러오기도 두지 않는다(누르면 POST 가 간다).
  it.each([
    ["player", "#ABC!", "게임에 없는 플레이어 태그예요", "플레이어 태그"],
    ["club", "#PO0L", "게임에 없는 클럽 태그예요", "클럽 태그"],
  ] as const)("%s 의 잘못된 태그(%s)는 처음부터 missing: 태그를 채운 검색 칸 + [다시 검색], [불러오기] 없음, 요청 없음", async (type, tag, title, label) => {
    const calls: string[] = [];
    server.use(
      http.all("*", ({ request }) => {
        calls.push(`${request.method} ${request.url}`);
        return new HttpResponse(null, { status: 500 });
      }),
    );
    renderWithRouter(<EntityNotFound type={type} tag={tag} initial={null} footer={<button type="button">태그 찾는 법</button>} />);
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    const search = screen.getByRole("search");
    expect(within(search).getByRole("searchbox", { name: label })).toHaveValue(tag);
    expect(within(search).getByRole("link", { name: "다시 검색" })).toHaveAttribute("href", `/search?q=${encodeURIComponent(tag)}`);
    expect(screen.queryByRole("button", { name: /불러오기/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "태그 찾는 법" })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toEqual([]);
  });
});
