import { beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import type { Brawler } from "@/domains/brawler/model";
import {
  toBrawlerRanking,
  toClubRanking,
  toPlayerRanking,
  type BrawlerRanking,
  type ClubRanking,
  type PlayerRanking,
} from "@/domains/ranking/model";
import { server } from "../../../../shared/tests/setup/msw";
import { renderWithProviders } from "../../../tests/setup/renderWithProviders";
import { BrawlerRankingScreen } from "./BrawlerRankingScreen";
import { ClubRankingScreen } from "./ClubRankingScreen";
import { PlayerRankingScreen } from "./PlayerRankingScreen";
import { topClubs, topPlayers, type SideRankings } from "../_lib/sideRankings";

// 합성 값만 쓴다(태그는 게임 태그 문자 [0289CGJLPQRUVY] 로 지은 것).
const CHARS = "0289CGJLPQRUVY";
const tagOf = (i: number) => `#${CHARS[i % 14]}${CHARS[Math.floor(i / 14) % 14]}${CHARS[Math.floor(i / 196)]}PQ9L8`;
const playerDto = (i: number, prefix = "여우") => ({
  country: "global",
  rank: i + 1,
  player: { tag: tagOf(i), name: `${prefix}${i + 1}`, nameColor: null, iconId: 28000000, iconImageUrl: null, clubName: i === 2 ? "" : `모임${i + 1}` },
  trophies: 90000 - i * 10,
  rankChange: i === 0 ? null : i === 1 ? 2 : i === 3 ? -1 : 0,
});
const clubDto = (i: number) => ({
  country: "global",
  tag: tagOf(i),
  name: `클럽${i + 1}`,
  badgeId: 8000000,
  badgeImageUrl: null,
  trophies: 3000000 - i * 1000,
  rank: i + 1,
  memberCount: 30 - i,
  rankChange: i === 0 ? 1 : null,
});
const players = (n: number, prefix?: string) => Array.from({ length: n }, (_, i) => playerDto(i, prefix));
const toPlayers = (dtos: ReturnType<typeof playerDto>[]): PlayerRanking[] => dtos.map((d) => toPlayerRanking(d));
const toClubs = (n: number): ClubRanking[] => Array.from({ length: n }, (_, i) => toClubRanking(clubDto(i)));

/** 옆 칸이 비어 표만 있는 화면(표를 보는 시험). */
const NO_SIDE: SideRankings = { korea: topPlayers([], "kr"), global: topPlayers([], "global"), other: topClubs([], "global", "클럽") };

const brawler = (id: number, name: string): Brawler => ({ id, name, rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null });
const BRAWLERS = [brawler(16000000, "쉘리"), brawler(16000001, "콜트"), brawler(16000002, "불")];

const rowLinks = (table: HTMLElement) =>
  within(table)
    .getAllByRole("link")
    .filter((a) => a.classList.contains("isg-table__link"));
const rowNames = (table: HTMLElement) => rowLinks(table).map((a) => a.getAttribute("aria-label"));

/**
 * 화면에 보인 표의 (이름 · 행 수 · 첫 행)을 DOM 이 바뀔 때마다 적는다(이어진 같은 값은 하나로). 받는 동안과 받은 뒤 사이에
 * 다른 그림(예: 새 이름 + 앞 행 45행)이 끼면 여기에 남는다.
 */
function recordTables() {
  const seen: string[] = [];
  const snap = () => {
    const t = document.querySelector("table");
    const now = t ? `${t.getAttribute("aria-label")} · ${rowNames(t).length}행 · ${rowNames(t)[0]}` : "표 없음";
    if (seen.at(-1) !== now) seen.push(now);
  };
  snap();
  const observer = new MutationObserver(snap);
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  return {
    seen,
    stop: () => {
      snap();
      observer.disconnect();
    },
  };
}

/** 시험이 여는 문: `opened` 는 `open()` 을 부를 때까지 기다린다. */
function opening() {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
}

async function chooseOption(user: ReturnType<typeof userEvent.setup>, select: RegExp, option: string) {
  await user.click(screen.getByRole("combobox", { name: select }));
  await user.click(screen.getByRole("option", { name: option }));
}

beforeEach(() => {
  window.history.replaceState(null, "", "/rankings");
});

describe("랭킹 셋: 조건을 바꾸면", () => {
  it("플레이어: 국가를 바꾸는 동안 앞 표(이름 · 줄)가 그대로이고 새 표는 한 번에 선다", async () => {
    const user = userEvent.setup();
    server.use(
      http.get("*/v1/ranking/players", async () => {
        await delay(150);
        return HttpResponse.json({ content: players(30, "한국") });
      }),
    );
    renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    const rec = recordTables();

    await chooseOption(user, /국가/, "한국");
    await waitFor(() => expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true"));
    const busy = screen.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" });
    expect(rowNames(busy)).toHaveLength(45);
    expect(rowNames(busy)[0]).toBe("여우1");

    await waitFor(() => expect(screen.getByRole("table")).not.toHaveAttribute("aria-busy"));
    const table = screen.getByRole("table", { name: "한국 플레이어 트로피 랭킹" });
    expect(rowNames(table)).toHaveLength(30);
    expect(rowNames(table)[0]).toBe("한국1");
    rec.stop();
    expect(rec.seen).toEqual(["글로벌 플레이어 트로피 랭킹 · 45행 · 여우1", "한국 플레이어 트로피 랭킹 · 30행 · 한국1"]);
  });

  it("플레이어: 국가를 연달아 바꾸면 받는 동안 앞 표 그대로, 마지막 조건의 표만 서고 앞 조건의 늦은 응답은 덮지 않는다", async () => {
    const user = userEvent.setup();
    // 응답 시점은 시험이 연다(시간으로 정하면 누름이 느린 CI 에서 한국 응답이 일본을 고르기 전에 와 버린다).
    const gate = { kr: opening(), jp: opening() };
    server.use(
      http.get("*/v1/ranking/players", async ({ request }) => {
        const country = new URL(request.url).searchParams.get("country") === "kr" ? "kr" : "jp";
        await gate[country].opened;
        return HttpResponse.json({ content: players(30, country === "kr" ? "한국" : "일본") });
      }),
    );
    const { queryClient } = renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    const rec = recordTables();

    await chooseOption(user, /국가/, "한국");
    await chooseOption(user, /국가/, "일본");
    expect(rowNames(screen.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" }))).toHaveLength(45);
    gate.jp.open();
    await waitFor(() => expect(screen.getByRole("table", { name: "일본 플레이어 트로피 랭킹" })).not.toHaveAttribute("aria-busy"));
    gate.kr.open();
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await new Promise((r) => setTimeout(r, 50));
    rec.stop();
    expect(rec.seen).toEqual(["글로벌 플레이어 트로피 랭킹 · 45행 · 여우1", "일본 플레이어 트로피 랭킹 · 30행 · 일본1"]);
  });

  it("클럽: 국가를 바꾸는 동안 앞 표(이름 · 줄)가 그대로이고 새 표는 한 번에 선다", async () => {
    window.history.replaceState(null, "", "/rankings/clubs");
    const user = userEvent.setup();
    const clubs = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => ({ ...clubDto(i), name: `${prefix}${i + 1}` }));
    server.use(
      http.get("*/v1/ranking/clubs", async () => {
        await delay(150);
        return HttpResponse.json({ content: clubs(30, "한국클럽") });
      }),
    );
    renderWithProviders(<ClubRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={clubs(45, "클럽").map((d) => toClubRanking(d))} />);
    const rec = recordTables();

    await chooseOption(user, /국가/, "한국");
    await waitFor(() => expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true"));
    const busy = screen.getByRole("table", { name: "글로벌 클럽 트로피 랭킹" });
    expect(rowNames(busy)).toHaveLength(45);

    await waitFor(() => expect(screen.getByRole("table")).not.toHaveAttribute("aria-busy"));
    expect(rowNames(screen.getByRole("table", { name: "한국 클럽 트로피 랭킹" }))).toHaveLength(30);
    rec.stop();
    expect(rec.seen).toEqual(["글로벌 클럽 트로피 랭킹 · 45행 · 클럽1", "한국 클럽 트로피 랭킹 · 30행 · 한국클럽1"]);
  });

  it("브롤러별: 브롤러를 바꾸는 동안 앞 표(이름 · 줄)가 그대로이고 새 표는 한 번에 선다", async () => {
    window.history.replaceState(null, "", "/rankings/brawlers");
    const user = userEvent.setup();
    server.use(
      http.get("*/v1/ranking/brawlers/:id", async ({ params }) => {
        await delay(150);
        return HttpResponse.json({ content: players(30, "콜트장인").map((d) => ({ ...d, brawlerId: Number(params.id) })) });
      }),
    );
    const initial = players(45).map((d) => toBrawlerRanking({ ...d, brawlerId: 16000000 }));
    renderWithProviders(<BrawlerRankingScreen side={NO_SIDE} renderedAt={Date.now()} brawlers={BRAWLERS} rankings={initial} />);
    const rec = recordTables();

    await chooseOption(user, /브롤러/, "콜트");
    await waitFor(() => expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true"));
    const busy = screen.getByRole("table", { name: "글로벌 쉘리 트로피 랭킹" });
    expect(rowNames(busy)).toHaveLength(45);

    await waitFor(() => expect(screen.getByRole("table")).not.toHaveAttribute("aria-busy"));
    expect(rowNames(screen.getByRole("table", { name: "글로벌 콜트 트로피 랭킹" }))).toHaveLength(30);
    rec.stop();
    expect(rec.seen).toEqual(["글로벌 쉘리 트로피 랭킹 · 45행 · 여우1", "글로벌 콜트 트로피 랭킹 · 30행 · 콜트장인1"]);
  });
});

describe("랭킹: 새 결과로 표를 다시 세울 때의 포커스", () => {
  const slowKorea = () =>
    server.use(
      http.get("*/v1/ranking/players", async () => {
        await delay(150);
        return HttpResponse.json({ content: players(45, "한국") });
      }),
    );

  it("받는 동안 포커스가 앞 표의 행 링크에 있었으면 새 표의 첫 행 링크로 옮긴다", async () => {
    const user = userEvent.setup();
    slowKorea();
    renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    await chooseOption(user, /국가/, "한국");
    const busy = screen.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" });
    expect(busy).toHaveAttribute("aria-busy", "true");
    rowLinks(busy)[3].focus();

    const table = await screen.findByRole("table", { name: "한국 플레이어 트로피 랭킹" });
    expect(rowLinks(table)[0]).toHaveFocus();
  });

  it("포커스가 표 밖(국가 셀렉트)에 있으면 표를 다시 세워도 그대로다", async () => {
    const user = userEvent.setup();
    slowKorea();
    renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    await chooseOption(user, /국가/, "한국");
    const select = screen.getByRole("combobox", { name: /국가/ });
    select.focus();

    await screen.findByRole("table", { name: "한국 플레이어 트로피 랭킹" });
    expect(select).toHaveFocus();
  });
});

describe("랭킹: 앞 국가가 0행일 때 다른 국가를 받는 동안", () => {
  it("앞 국가가 0행이면 다른 0행 국가를 받는 동안 '랭킹 기록이 없어요' 가 아니라 받는 중이고, 0행으로 확정되면 그때 빈 화면이다", async () => {
    window.history.replaceState(null, "", "/rankings?country=de");
    const user = userEvent.setup();
    server.use(
      http.get("*/v1/ranking/players", async ({ request }) => {
        if (new URL(request.url).searchParams.get("country") === "jp") await delay(150);
        return HttpResponse.json({ content: [] });
      }),
    );
    const { container } = renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    const loading = () => container.querySelector(".isg-card[aria-busy='true']");
    expect(await screen.findByText("랭킹 기록이 없어요")).toBeInTheDocument();

    await chooseOption(user, /국가/, "일본");
    await waitFor(() => expect(loading()).not.toBeNull());
    expect(screen.queryByText("랭킹 기록이 없어요")).toBeNull();
    expect(await screen.findByText("랭킹 기록이 없어요")).toBeInTheDocument();
    expect(loading()).toBeNull();
  });

  it("앞 국가가 0행이면 행 있는 국가를 받는 동안 '랭킹 기록이 없어요' 가 아니라 받는 중이고, 확정되면 그 국가의 표다", async () => {
    window.history.replaceState(null, "", "/rankings?country=de");
    const user = userEvent.setup();
    server.use(
      http.get("*/v1/ranking/players", async ({ request }) => {
        if (new URL(request.url).searchParams.get("country") !== "kr") return HttpResponse.json({ content: [] });
        await delay(150);
        return HttpResponse.json({ content: players(3, "한국") });
      }),
    );
    const { container } = renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    const loading = () => container.querySelector(".isg-card[aria-busy='true']");
    expect(await screen.findByText("랭킹 기록이 없어요")).toBeInTheDocument();

    await chooseOption(user, /국가/, "한국");
    await waitFor(() => expect(loading()).not.toBeNull());
    expect(screen.queryByText("랭킹 기록이 없어요")).toBeNull();
    expect(rowNames(await screen.findByRole("table", { name: "한국 플레이어 트로피 랭킹" }))).toEqual(["한국1", "한국2", "한국3"]);
    expect(loading()).toBeNull();
  });
});

describe("PlayerRankingScreen", () => {
  it("첫 렌더는 서버 값(글로벌): 표 이름 · 45행 · 순위 배지 · 바뀐 줄에만 변동 · 클럽 두 자리, 다시 부르지 않는다", async () => {
    let calls = 0;
    server.use(
      http.get("*/v1/ranking/players", () => {
        calls += 1;
        return HttpResponse.json({ content: [] });
      }),
    );
    renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    const table = screen.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" });
    expect(rowNames(table)).toHaveLength(45);
    expect(rowNames(table)[0]).toBe("여우1");
    expect(rowLinks(table)[0]).toHaveAttribute("href", `/players/${encodeURIComponent(tagOf(0))}`);
    expect(within(table).getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["순위", "플레이어", "트로피", "클럽"]);

    const rows = within(table).getAllByRole("row").slice(1);
    const rankCell = (i: number) => within(rows[i]).getAllByRole("cell")[0];
    // 1 · 2 · 3 은 배지, 4위부터 숫자
    expect(within(table).getAllByRole("img", { name: /위$/ }).map((el) => el.getAttribute("aria-label"))).toEqual(["1위", "2위", "3위"]);
    expect(rankCell(4)).toHaveTextContent(/^5$/);
    // 변동은 바뀐 줄의 순위 아래에만 있다('–' · '변동 없음' 은 없다)
    expect(within(rankCell(0)).getByText("신규 진입")).toHaveClass("isg-sr");
    expect(within(rankCell(1)).getByText("2계단 오름")).toBeInTheDocument();
    expect(within(rankCell(3)).getByText("1계단 내림")).toBeInTheDocument();
    expect(rankCell(2)).toHaveTextContent(/^3$/);
    expect(table.querySelectorAll(".isg-delta")).toHaveLength(3);
    // 클럽 이름은 이름 아래(744 미만)와 끝 열(이상) 두 자리에 같은 값으로 있고 폭이 하나만 보인다
    const clubPlaces = (i: number, name: string) => within(rows[i]).getAllByText(name).map((el) => el.className);
    expect(clubPlaces(0, "모임1")).toEqual(["isg-table__sub isg-table__sub-mobile", "isg-col-club isg-col-desktop"]);
    expect(clubPlaces(2, "클럽 없음")).toEqual(["isg-table__sub isg-table__sub-mobile", "isg-col-club isg-col-desktop"]);
    expect(within(rows[0]).getByText("90,000")).toHaveClass("isg-table__strong");

    // 랭킹 갱신 시각은 응답에 없어 그리지 않는다(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md`).
    expect(screen.queryByText(/최근 업데이트/)).toBeNull();
    expect(table).not.toHaveAttribute("aria-busy");
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(0);
  });

  it("서버 값이 신선 시간(1분)보다 오래됐으면 마운트에 다시 받는다", async () => {
    let calls = 0;
    server.use(
      http.get("*/v1/ranking/players", () => {
        calls += 1;
        return HttpResponse.json({ content: [] });
      }),
    );
    renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now() - 5 * 60_000} rankings={toPlayers(players(45))} />);
    await waitFor(() => expect(calls).toBe(1));
  });

  it("받은 줄을 한 번에 다 보인다(200줄, [더 보기] 없음)", () => {
    renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(200))} />);
    const names = rowNames(screen.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" }));
    expect(names).toHaveLength(200);
    expect(names.at(-1)).toBe("여우200");
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
  });

  it("국가를 바꾸면 주소(shallow)에 country, 받는 동안 앞 표를 두고 aria-busy, 받은 뒤 그 국가의 표", async () => {
    const user = userEvent.setup();
    const asked: (string | null)[] = [];
    server.use(
      http.get("*/v1/ranking/players", async ({ request }) => {
        asked.push(new URL(request.url).searchParams.get("country"));
        await delay(150);
        return HttpResponse.json({ content: players(25, "한국") });
      }),
    );
    renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    await user.click(screen.getByRole("combobox", { name: /국가/ }));
    await user.click(screen.getByRole("option", { name: "한국" }));
    expect(window.location.search).toBe("?country=kr");
    // 받는 동안 표 이름은 보이는 줄의 조건(글로벌)이다
    const busy = screen.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" });
    expect(busy).toHaveAttribute("aria-busy", "true");
    expect(rowNames(busy)[0]).toBe("여우1");

    await waitFor(() => expect(screen.getByRole("table", { name: "한국 플레이어 트로피 랭킹" })).not.toHaveAttribute("aria-busy"));
    const table = screen.getByRole("table", { name: "한국 플레이어 트로피 랭킹" });
    expect(rowNames(table)).toHaveLength(25);
    expect(rowNames(table)[0]).toBe("한국1");
    expect(asked).toEqual(["kr"]);

    // 글로벌로 되돌리면 주소에서 뺀다(기본값).
    await user.click(screen.getByRole("combobox", { name: /국가/ }));
    await user.click(screen.getByRole("option", { name: "글로벌" }));
    expect(window.location.search).toBe("");
    expect(rowNames(screen.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" }))[0]).toBe("여우1");
  });

  it("주소에 다른 국가가 있고 받기에 실패하면 표 자리는 오류 상태 + [다시 시도](누르면 다시 받는다)", async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/rankings?country=jp");
    let fail = true;
    let hits = 0;
    server.use(
      http.get("*/v1/ranking/players", async () => {
        hits += 1;
        if (fail) return new HttpResponse(null, { status: 500 });
        await delay(100);
        return HttpResponse.json({ content: players(3, "일본") });
      }),
    );
    renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    expect(await screen.findByText("랭킹을 불러오지 못했어요")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    fail = false;
    const failedHits = hits;
    const retry = screen.getByRole("button", { name: "다시 시도" });
    await user.click(retry);
    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    await user.click(retry);
    const table = await screen.findByRole("table", { name: "일본 플레이어 트로피 랭킹" });
    expect(rowNames(table)).toEqual(["일본1", "일본2", "일본3"]);
    expect(hits).toBe(failedHits + 1);
    // 누른 단추가 사라져도 포커스가 문서 처음으로 빠지지 않고 새 표의 첫 행으로 간다(링크에 tabindex 를 달지 않는다)
    expect(rowLinks(table)[0]).toHaveFocus();
    expect(rowLinks(table)[0]).not.toHaveAttribute("tabindex");
  });

  it("[다시 시도] 가 0건으로 성공하면 포커스가 '랭킹 기록이 없어요' 카드로 간다", async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/rankings?country=jp");
    let fail = true;
    server.use(
      http.get("*/v1/ranking/players", async () => {
        if (fail) return new HttpResponse(null, { status: 500 });
        await delay(100);
        return HttpResponse.json({ content: [] });
      }),
    );
    renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    expect(await screen.findByText("랭킹을 불러오지 못했어요")).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    const empty = (await screen.findByText("랭킹 기록이 없어요")).closest<HTMLElement>(".isg-card");
    expect(empty).toHaveFocus();
  });

  it("0건 카드는 처음 그릴 때 tabindex 가 없다(서버 HTML 그대로)", async () => {
    window.history.replaceState(null, "", "/rankings?country=de");
    server.use(http.get("*/v1/ranking/players", () => HttpResponse.json({ content: [] })));
    renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    const empty = (await screen.findByText("랭킹 기록이 없어요")).closest(".isg-card");
    expect(empty).not.toHaveAttribute("tabindex");
  });

  it("실패만 남은 국가로 돌아오면(글로벌 → 일본 실패 → 한국 → 일본) 저절로 다시 받는 동안 오류 카드가 아니라 앞 표 바쁨이고, 다시 실패하면 그때 오류 카드다", async () => {
    const user = userEvent.setup();
    let jpHits = 0;
    server.use(
      http.get("*/v1/ranking/players", async ({ request }) => {
        if (new URL(request.url).searchParams.get("country") === "jp") {
          jpHits += 1;
          await delay(150);
          return new HttpResponse(null, { status: 500 });
        }
        await delay(50);
        return HttpResponse.json({ content: players(3, "한국") });
      }),
    );
    // 떠난 조건의 쿼리가 캐시에 남는다(운영 기본 gcTime 처럼)
    renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(45))} />, { gcTime: 60_000 });
    await chooseOption(user, /국가/, "일본");
    expect(await screen.findByText("랭킹을 불러오지 못했어요")).toBeInTheDocument();
    await chooseOption(user, /국가/, "한국");
    expect(rowNames(await screen.findByRole("table", { name: "한국 플레이어 트로피 랭킹" }))).toEqual(["한국1", "한국2", "한국3"]);

    await chooseOption(user, /국가/, "일본");
    await waitFor(() => expect(jpHits).toBe(2));
    expect(screen.queryByText("랭킹을 불러오지 못했어요")).toBeNull();
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
    const busy = screen.getByRole("table", { name: "한국 플레이어 트로피 랭킹" });
    expect(busy).toHaveAttribute("aria-busy", "true");
    expect(rowNames(busy)).toEqual(["한국1", "한국2", "한국3"]);
    expect(await screen.findByText("랭킹을 불러오지 못했어요")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("받는 중(앞 표 없음)은 표 자리의 덩어리(aria-busy), 0건이면 기록 없음 상태", async () => {
    window.history.replaceState(null, "", "/rankings?country=de");
    server.use(
      http.get("*/v1/ranking/players", async () => {
        await delay(100);
        return HttpResponse.json({ content: [] });
      }),
    );
    const { container } = renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    expect(container.querySelector(".isg-card[aria-busy='true']")).not.toBeNull();
    expect(await screen.findByText("랭킹 기록이 없어요")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
  });
});

describe("ClubRankingScreen", () => {
  it("열은 순위 · 클럽 · 트로피(클럽 열 없음), 작은 줄은 모든 폭에서 태그 + '· 멤버 n/30', 행은 클럽 상세로", () => {
    window.history.replaceState(null, "", "/rankings/clubs");
    renderWithProviders(<ClubRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toClubs(3)} />);
    const table = screen.getByRole("table", { name: "글로벌 클럽 트로피 랭킹" });
    expect(within(table).getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["순위", "클럽", "트로피"]);
    expect(rowNames(table)).toEqual(["클럽1", "클럽2", "클럽3"]);
    expect(rowLinks(table)[0]).toHaveAttribute("href", `/clubs/${encodeURIComponent(tagOf(0))}`);
    const first = within(table).getAllByRole("row")[1];
    expect(within(first).getByText(tagOf(0))).toHaveClass("isg-table__sub-text");
    expect(first.querySelector(".isg-table__sub")).not.toHaveClass("isg-table__sub-mobile");
    expect(within(first).getByText("· 멤버 30/30")).toHaveClass("isg-table__sub-num");
    expect(within(first).getByText("3,000,000")).toHaveClass("isg-table__strong");
    expect(within(first).getByText("1계단 오름")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
  });
});

describe("BrawlerRankingScreen", () => {
  const initial: BrawlerRanking[] = players(5).map((d) => toBrawlerRanking({ ...d, brawlerId: 16000000 }));

  it("브롤러 목록이 비면(쿼리 꺼짐) 국가를 바꿔도 받는 중이 아니라 '랭킹 기록이 없어요' 이고 요청하지 않는다", async () => {
    window.history.replaceState(null, "", "/rankings/brawlers");
    const user = userEvent.setup();
    let calls = 0;
    server.use(
      http.get("*/v1/ranking/brawlers/:id", () => {
        calls += 1;
        return HttpResponse.json({ content: [] });
      }),
    );
    const { container } = renderWithProviders(<BrawlerRankingScreen side={NO_SIDE} renderedAt={Date.now()} brawlers={[]} rankings={[]} />);
    expect(screen.getByText("랭킹 기록이 없어요")).toBeInTheDocument();

    await chooseOption(user, /국가/, "한국");
    expect(window.location.search).toBe("?country=kr");
    expect(screen.getByText("랭킹 기록이 없어요")).toBeInTheDocument();
    expect(container.querySelector("[aria-busy='true']")).toBeNull();
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(0);
  });

  it("첫 렌더는 목록의 첫 브롤러 · 글로벌(서버 값), 셀렉트는 국가 → 브롤러 차례", async () => {
    window.history.replaceState(null, "", "/rankings/brawlers");
    let calls = 0;
    server.use(
      http.get("*/v1/ranking/brawlers/:id", () => {
        calls += 1;
        return HttpResponse.json({ content: [] });
      }),
    );
    renderWithProviders(<BrawlerRankingScreen side={NO_SIDE} renderedAt={Date.now()} brawlers={BRAWLERS} rankings={initial} />);
    const table = screen.getByRole("table", { name: "글로벌 쉘리 트로피 랭킹" });
    expect(rowNames(table)).toHaveLength(5);
    const selects = within(screen.getByRole("group", { name: "거르기" })).getAllByRole("combobox");
    expect(selects.map((b) => b.textContent)).toEqual(["국가 글로벌", "브롤러 쉘리"]);
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(0);
  });

  it("브롤러를 바꾸면 주소에 brawler=id, 그 브롤러의 랭킹을 받는다. 첫 브롤러로 돌아오면 주소에서 뺀다", async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/rankings/brawlers");
    const asked: string[] = [];
    server.use(
      http.get("*/v1/ranking/brawlers/:id", ({ request, params }) => {
        asked.push(`${params.id}:${new URL(request.url).searchParams.get("country")}`);
        return HttpResponse.json({ content: players(2, "콜트장인").map((d) => ({ ...d, brawlerId: Number(params.id) })) });
      }),
    );
    renderWithProviders(<BrawlerRankingScreen side={NO_SIDE} renderedAt={Date.now()} brawlers={BRAWLERS} rankings={initial} />);
    await user.click(screen.getByRole("combobox", { name: /브롤러/ }));
    await user.click(screen.getByRole("option", { name: "콜트" }));
    expect(window.location.search).toBe("?brawler=16000001");
    await waitFor(() => expect(rowNames(screen.getByRole("table", { name: "글로벌 콜트 트로피 랭킹" }))).toEqual(["콜트장인1", "콜트장인2"]));
    expect(asked).toEqual(["16000001:global"]);

    await user.click(screen.getByRole("combobox", { name: /브롤러/ }));
    await user.click(screen.getByRole("option", { name: "쉘리" }));
    expect(window.location.search).toBe("");
    expect(rowNames(screen.getByRole("table", { name: "글로벌 쉘리 트로피 랭킹" }))).toHaveLength(5);
  });

  it("주소의 brawler · country 를 읽는다(브롤러 상세의 '전체 랭킹' 링크), 모르는 brawler 는 첫 브롤러", async () => {
    window.history.replaceState(null, "", "/rankings/brawlers?brawler=16000002&country=kr");
    const asked: string[] = [];
    server.use(
      http.get("*/v1/ranking/brawlers/:id", ({ request, params }) => {
        asked.push(`${params.id}:${new URL(request.url).searchParams.get("country")}`);
        return HttpResponse.json({ content: players(1, "불꽃").map((d) => ({ ...d, brawlerId: Number(params.id) })) });
      }),
    );
    const view = renderWithProviders(<BrawlerRankingScreen side={NO_SIDE} renderedAt={Date.now()} brawlers={BRAWLERS} rankings={initial} />);
    expect(rowNames(await screen.findByRole("table", { name: "한국 불 트로피 랭킹" }))).toEqual(["불꽃1"]);
    expect(asked).toEqual(["16000002:kr"]);
    view.unmount();

    window.history.replaceState(null, "", "/rankings/brawlers?brawler=99");
    renderWithProviders(<BrawlerRankingScreen side={NO_SIDE} renderedAt={Date.now()} brawlers={BRAWLERS} rankings={initial} />);
    expect(rowNames(screen.getByRole("table", { name: "글로벌 쉘리 트로피 랭킹" }))).toHaveLength(5);
  });
});

describe("탭과 거르기의 자리", () => {
  const tabNames = () => within(screen.getByRole("navigation", { name: "랭킹 종류" })).getAllByRole("link").map((a) => a.textContent);

  it("플레이어 · 클럽: 국가 셀렉트 하나라 탭과 한 줄에 있다", () => {
    const view = renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(3))} />);
    const inRow = () => screen.getByRole("group", { name: "거르기" }).parentElement;
    expect(tabNames()).toEqual(["플레이어", "클럽", "브롤러별"]);
    expect(inRow()).toHaveClass("isg-tabrow");
    expect(inRow()).toContainElement(screen.getByRole("navigation", { name: "랭킹 종류" }));
    view.unmount();

    renderWithProviders(<ClubRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toClubs(3)} />);
    expect(inRow()).toHaveClass("isg-tabrow");
  });

  it("브롤러별: 셀렉트가 둘이라 탭 아래에 거르기 줄을 따로 둔다", () => {
    const { container } = renderWithProviders(<BrawlerRankingScreen side={NO_SIDE} renderedAt={Date.now()} brawlers={BRAWLERS} rankings={[]} />);
    // 탭은 다른 두 주소와 같은 줄 모양이라 옮겨도 자리가 그대로다.
    const tabRow = container.querySelector(".isg-tabrow")!;
    expect(Array.from(tabRow.children)).toEqual([screen.getByRole("navigation", { name: "랭킹 종류" })]);
    expect(tabRow.nextElementSibling).toBe(screen.getByRole("group", { name: "거르기" }));
  });
});

describe("옆 칸", () => {
  const korea = toPlayers(players(5, "한국"));
  const global = toPlayers(players(5));
  const playerSide: SideRankings = {
    korea: topPlayers(korea, "kr"),
    global: topPlayers(global, "global"),
    other: topClubs(toClubs(5), "global", "클럽"),
  };
  const clubSide: SideRankings = {
    korea: topClubs(toClubs(5), "kr"),
    global: topClubs(toClubs(5), "global"),
    other: topPlayers(global, "global", "플레이어"),
  };
  const side = () => screen.getByRole("complementary", { name: "다른 랭킹" });
  const titles = () => within(side()).getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
  const card = (name: string) => within(within(side()).getByRole("region", { name }));
  const allHref = (name: string) => card(name).getByRole("link", { name: `${name} 전체 보기` }).getAttribute("href");

  it("플레이어: 한국 TOP 5 · 클럽 TOP 5, 줄마다 순위 · 이름 · 트로피와 상세 링크, 머리의 '전체 보기'", () => {
    renderWithProviders(<PlayerRankingScreen side={playerSide} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    expect(titles()).toEqual(["한국 TOP 5", "클럽 TOP 5"]);
    const lines = card("한국 TOP 5").getAllByRole("listitem");
    expect(lines.map((li) => li.querySelector(".isg-toplist__rank")?.textContent)).toEqual(["1", "2", "3", "4", "5"]);
    expect(within(lines[0]).getByText("한국1")).toBeInTheDocument();
    expect(within(lines[0]).getByText("90,000")).toBeInTheDocument();
    expect(within(lines[0]).getByRole("link", { name: "1위 한국1" })).toHaveAttribute("href", `/players/${encodeURIComponent(tagOf(0))}`);
    expect(card("클럽 TOP 5").getByRole("link", { name: "1위 클럽1" })).toHaveAttribute("href", `/clubs/${encodeURIComponent(tagOf(0))}`);
    expect(allHref("한국 TOP 5")).toBe("/rankings?country=kr");
    expect(allHref("클럽 TOP 5")).toBe("/rankings/clubs");
  });

  it("클럽: 첫 칸은 한국 클럽, 둘째 칸은 겹치지 않게 플레이어 TOP 5", () => {
    window.history.replaceState(null, "", "/rankings/clubs");
    renderWithProviders(<ClubRankingScreen side={clubSide} renderedAt={Date.now()} rankings={toClubs(5)} />);
    expect(titles()).toEqual(["한국 TOP 5", "플레이어 TOP 5"]);
    expect(allHref("한국 TOP 5")).toBe("/rankings/clubs?country=kr");
    expect(allHref("플레이어 TOP 5")).toBe("/rankings");
  });

  it("한국을 고르면 첫 칸은 글로벌 TOP 5 다. 받는 동안은 앞 카드가 그대로이고 새 표와 함께 바뀐다", async () => {
    const user = userEvent.setup();
    const gate = opening();
    server.use(
      http.get("*/v1/ranking/players", async () => {
        await gate.opened;
        return HttpResponse.json({ content: players(30, "한국") });
      }),
    );
    renderWithProviders(<PlayerRankingScreen side={playerSide} renderedAt={Date.now()} rankings={toPlayers(players(45))} />);
    const seen: string[] = [];
    const snap = () => {
      const now = `${screen.getByRole("table").getAttribute("aria-label")} · ${titles().join(" · ")}`;
      if (seen.at(-1) !== now) seen.push(now);
    };
    snap();
    const observer = new MutationObserver(snap);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });

    await chooseOption(user, /국가/, "한국");
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
    expect(titles()).toEqual(["한국 TOP 5", "클럽 TOP 5"]);
    gate.open();
    await screen.findByRole("table", { name: "한국 플레이어 트로피 랭킹" });
    observer.disconnect();
    snap();
    expect(seen).toEqual([
      "글로벌 플레이어 트로피 랭킹 · 한국 TOP 5 · 클럽 TOP 5",
      "한국 플레이어 트로피 랭킹 · 글로벌 TOP 5 · 클럽 TOP 5",
    ]);
    expect(allHref("글로벌 TOP 5")).toBe("/rankings");
    expect(card("글로벌 TOP 5").getByRole("link", { name: "1위 여우1" })).toBeInTheDocument();
  });

  it("브롤러별: 브롤러와 상관없는 플레이어 · 클럽 랭킹이라 브롤러를 바꿔도 그대로다", async () => {
    window.history.replaceState(null, "", "/rankings/brawlers");
    const user = userEvent.setup();
    server.use(
      http.get("*/v1/ranking/brawlers/:id", ({ params }) =>
        HttpResponse.json({ content: players(3, "콜트장인").map((d) => ({ ...d, brawlerId: Number(params.id) })) }),
      ),
    );
    const initial = players(5).map((d) => toBrawlerRanking({ ...d, brawlerId: 16000000 }));
    renderWithProviders(<BrawlerRankingScreen side={playerSide} renderedAt={Date.now()} brawlers={BRAWLERS} rankings={initial} />);
    expect(titles()).toEqual(["한국 TOP 5", "클럽 TOP 5"]);
    await chooseOption(user, /브롤러/, "콜트");
    await screen.findByRole("table", { name: "글로벌 콜트 트로피 랭킹" });
    expect(titles()).toEqual(["한국 TOP 5", "클럽 TOP 5"]);
  });

  it("줄이 없는 목록(받지 못했거나 0건)은 그 카드만 없고, 둘 다 없으면 옆 칸이 빈다", () => {
    const view = renderWithProviders(
      <PlayerRankingScreen side={{ ...playerSide, korea: topPlayers([], "kr") }} renderedAt={Date.now()} rankings={toPlayers(players(3))} />,
    );
    expect(titles()).toEqual(["클럽 TOP 5"]);
    view.unmount();

    renderWithProviders(<PlayerRankingScreen side={NO_SIDE} renderedAt={Date.now()} rankings={toPlayers(players(3))} />);
    expect(side()).toBeEmptyDOMElement();
    expect(screen.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" })).toBeInTheDocument();
  });
});
