import { afterEach, describe, expect, it } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { keepPreviousData, QueryClient, QueryClientProvider, queryOptions, useQuery } from "@tanstack/react-query";
import { useRetry } from "./queryFailed";

/** 조건(열쇠)마다 답을 고르는 받기. 실패는 `fail` 에 든 열쇠, 지연은 ms. */
const replies = { fail: new Set<string>(), wait: new Map<string, number>(), hits: new Map<string, number>() };
const probeQuery = (key: string) =>
  queryOptions({
    queryKey: ["retry-probe", key] as const,
    queryFn: async () => {
      replies.hits.set(key, (replies.hits.get(key) ?? 0) + 1);
      await new Promise((r) => setTimeout(r, replies.wait.get(key) ?? 30));
      if (replies.fail.has(key)) throw new Error(`fail ${key}`);
      return `값 ${key}`;
    },
  });

/** 화면이 쓰는 모양: 실패면 제목은 남고 [다시 시도], 아니면 값(앞 조건 값이면 바쁨), 값이 없으면 받는 중. */
function Probe({ k }: { k: string }) {
  const query = useQuery({ ...probeQuery(k), placeholderData: keepPreviousData });
  const { failed, retrying, retry, data, focusRef } = useRetry(query);
  return (
    <section>
      <h2 ref={focusRef}>제목</h2>
      <p data-testid="state">{failed ? `실패${retrying ? " · 다시 시도 중" : ""}` : data === undefined ? "받는 중" : `${data}${query.isPlaceholderData ? " · 바쁨" : ""}`}</p>
      {failed ? (
        <button type="button" aria-busy={retrying || undefined} onClick={retrying ? undefined : retry}>
          다시 시도
        </button>
      ) : null}
      <input aria-label="다른 칸" />
    </section>
  );
}

function setup(first: string) {
  // gcTime 을 두어 떠난 조건의 쿼리(실패만 남은 것 포함)가 캐시에 남는다(운영 기본값과 같다).
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } });
  const view = render(
    <QueryClientProvider client={client}>
      <Probe k={first} />
    </QueryClientProvider>,
  );
  const go = (k: string) =>
    view.rerender(
      <QueryClientProvider client={client}>
        <Probe k={k} />
      </QueryClientProvider>,
    );
  return { client, go };
}

const state = () => screen.getByTestId("state").textContent;

/** 상태 글자를 DOM 이 바뀔 때마다 적는다(이어진 같은 값은 하나로). */
function recordStates() {
  const seen: string[] = [];
  const snap = () => {
    const now = screen.queryByTestId("state")?.textContent ?? "";
    if (seen.at(-1) !== now) seen.push(now);
  };
  snap();
  const observer = new MutationObserver(snap);
  observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  return { seen, stop: () => (snap(), observer.disconnect()) };
}

afterEach(() => {
  replies.fail.clear();
  replies.wait.clear();
  replies.hits.clear();
});

describe("useRetry", () => {
  it("실패만 남은 조건으로 돌아오면(A → B 실패 → C → B) 저절로 다시 받는 동안 실패가 아니라 앞 값 바쁨이고, 다시 실패하면 그때 실패다", async () => {
    replies.fail.add("b");
    const { go } = setup("a");
    await waitFor(() => expect(state()).toBe("값 a"));
    go("b");
    await waitFor(() => expect(state()).toBe("실패"));
    go("c");
    await waitFor(() => expect(state()).toBe("값 c"));

    replies.wait.set("b", 80);
    const rec = recordStates();
    go("b");
    expect(state()).toBe("값 c · 바쁨");
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
    await waitFor(() => expect(state()).toBe("실패"));
    rec.stop();
    expect(rec.seen).toEqual(["값 c", "값 c · 바쁨", "실패"]);
    expect(replies.hits.get("b")).toBe(2);
  });

  it("[다시 시도] 동안은 실패 · 다시 시도 중이고 앞 조건 값을 보이지 않는다, 다시 실패하면 다시 시도 중만 풀린다", async () => {
    replies.fail.add("b");
    const { go } = setup("a");
    await waitFor(() => expect(state()).toBe("값 a"));
    go("b");
    await waitFor(() => expect(state()).toBe("실패"));

    replies.wait.set("b", 80);
    const rec = recordStates();
    await userEvent.setup().click(screen.getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(state()).toBe("실패 · 다시 시도 중"));
    await waitFor(() => expect(state()).toBe("실패"));
    rec.stop();
    expect(rec.seen).toEqual(["실패", "실패 · 다시 시도 중", "실패"]);
  });

  it("다시 시도 중에 조건을 바꾸면 새 조건은 실패도 다시 시도 중도 아니다(앞 값 바쁨)", async () => {
    replies.fail.add("b");
    const { go } = setup("a");
    await waitFor(() => expect(state()).toBe("값 a"));
    go("b");
    await waitFor(() => expect(state()).toBe("실패"));

    replies.wait.set("b", 200);
    await userEvent.setup().click(screen.getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(state()).toBe("실패 · 다시 시도 중"));
    replies.wait.set("c", 100);
    go("c");
    expect(state()).toBe("값 a · 바쁨");
    await waitFor(() => expect(state()).toBe("값 c"));
  });

  it("앞 조건의 다시 시도가 늦게 끝나도 새 조건의 다시 시도 중을 풀지 않는다", async () => {
    replies.fail.add("b");
    replies.fail.add("c");
    const { go } = setup("a");
    await waitFor(() => expect(state()).toBe("값 a"));
    go("b");
    await waitFor(() => expect(state()).toBe("실패"));
    const user = userEvent.setup();

    replies.wait.set("b", 150);
    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    go("c");
    await waitFor(() => expect(state()).toBe("실패"));
    replies.wait.set("c", 300);
    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(state()).toBe("실패 · 다시 시도 중");
    // b 의 다시 시도가 끝난 뒤에도 c 는 다시 시도 중이다
    await act(() => new Promise((r) => setTimeout(r, 200)));
    expect(state()).toBe("실패 · 다시 시도 중");
    await waitFor(() => expect(state()).toBe("실패"));
  });

  it("실패하지 않은 쿼리의 retry 는 받지 않는다(단추 하나가 두 쿼리를 맡는 화면)", async () => {
    function Bare({ k }: { k: string }) {
      const { failed, data, retry } = useRetry(useQuery(probeQuery(k)));
      return (
        <>
          <p data-testid="state">{failed ? "실패" : (data ?? "받는 중")}</p>
          <button type="button" onClick={retry}>
            다시 받기
          </button>
        </>
      );
    }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    render(
      <QueryClientProvider client={client}>
        <Bare k="a" />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(state()).toBe("값 a"));
    await userEvent.setup().click(screen.getByRole("button", { name: "다시 받기" }));
    await act(() => new Promise((r) => setTimeout(r, 60)));
    expect(replies.hits.get("a")).toBe(1);
    expect(state()).toBe("값 a");
  });

  it("실패 → 성공 뒤 다시 받는 동안은 받은 값이 남는다", async () => {
    replies.fail.add("b");
    const { client, go } = setup("a");
    await waitFor(() => expect(state()).toBe("값 a"));
    go("b");
    await waitFor(() => expect(state()).toBe("실패"));
    replies.fail.delete("b");
    await userEvent.setup().click(screen.getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(state()).toBe("값 b"));

    replies.wait.set("b", 80);
    const rec = recordStates();
    await act(() => client.refetchQueries({ type: "active" }));
    rec.stop();
    expect(rec.seen).toEqual(["값 b"]);
  });

  it("누른 [다시 시도] 가 성공해 단추가 사라지면(포커스가 body) 포커스를 붙인 제목으로 옮긴다", async () => {
    replies.fail.add("b");
    const { go } = setup("a");
    await waitFor(() => expect(state()).toBe("값 a"));
    go("b");
    await waitFor(() => expect(state()).toBe("실패"));
    replies.fail.delete("b");
    replies.wait.set("b", 80);
    // 제목은 마크업에 tabindex 가 없다(서버 HTML 그대로): 포커스를 옮길 때 단다
    const heading = screen.getByRole("heading", { name: "제목" });
    expect(heading).not.toHaveAttribute("tabindex");
    const retry = screen.getByRole("button", { name: "다시 시도" });
    await userEvent.setup().click(retry);
    expect(retry).toHaveFocus();
    await waitFor(() => expect(state()).toBe("값 b"));
    expect(heading).toHaveFocus();
    expect(heading).toHaveAttribute("tabindex", "-1");
  });

  it("받는 동안 다른 곳으로 옮긴 포커스는 성공 뒤에도 빼앗지 않는다", async () => {
    replies.fail.add("b");
    const { go } = setup("a");
    await waitFor(() => expect(state()).toBe("값 a"));
    go("b");
    await waitFor(() => expect(state()).toBe("실패"));
    replies.fail.delete("b");
    replies.wait.set("b", 80);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    await user.click(screen.getByRole("textbox", { name: "다른 칸" }));
    await waitFor(() => expect(state()).toBe("값 b"));
    expect(screen.getByRole("textbox", { name: "다른 칸" })).toHaveFocus();
  });

  it("저절로 받은 값(다시 시도를 누르지 않음)에는 포커스를 옮기지 않는다", async () => {
    replies.fail.add("b");
    const { go } = setup("a");
    await waitFor(() => expect(state()).toBe("값 a"));
    go("b");
    await waitFor(() => expect(state()).toBe("실패"));
    go("c");
    await waitFor(() => expect(state()).toBe("값 c"));
    replies.fail.delete("b");
    go("b");
    await waitFor(() => expect(state()).toBe("값 b"));
    expect(document.activeElement).toBe(document.body);
  });
});
