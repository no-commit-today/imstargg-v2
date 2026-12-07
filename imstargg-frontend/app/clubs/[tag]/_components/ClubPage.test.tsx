import { afterEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { addRecent, clearRecents, readRecents } from "@/web/recentSearchStorage";
import { server } from "../../../../tests/setup/msw";
import { renderWithRouter } from "../../../../tests/setup/nextRouter";
import { ClubPage } from "./ClubPage";

/*
 * 클럽 상세(보드 ClubDesktop · ClubMobile)와 없음 화면(PlayerNotFound* kind=club)의 화면 시험(MSW).
 * jsdom 은 CSS 를 몰라 1024 경계로 숨는 두 벌(소개 줄 · 접는 카드)이 함께 보인다.
 */

const TAG = "#CQRRY22LV";
const ENC = "%23CQRRY22LV";
const BASE = `*/v1/clubs/${ENC}`;

const ROLES = ["PRESIDENT", "VICE_PRESIDENT", "SENIOR", "MEMBER"] as const;
/** 17명: 트로피는 차례로 줄고(1번이 가장 높다), 역할은 돌아가며. 회장은 4번째로 높은 사람이 아니다. */
const MEMBERS = Array.from({ length: 17 }, (_, i) => ({
  tag: `#P${String(i + 1).padStart(2, "0")}`,
  name: `멤버${i + 1}`,
  nameColor: null,
  role: i === 5 ? "PRESIDENT" : ROLES[1 + (i % 3)],
  trophies: 52000 - i * 1000,
  iconId: 28000000 + i,
  iconImageUrl: i === 0 ? null : `https://cdn.test/player/icon/${28000000 + i}.webp`,
}));
const CLUB = {
  tag: TAG,
  name: "푸른 하늘 모임",
  description: "매일 저녁 클럽 리그 함께해요",
  type: "INVITE_ONLY",
  badgeId: 8000000,
  badgeImageUrl: "https://cdn.test/club/badge/8000000.webp",
  requiredTrophies: 40000,
  trophies: 1024330,
  members: MEMBERS,
};

function renewal(o: Partial<RenewalResponse> = {}): RenewalResponse {
  return {
    tag: TAG,
    status: "COMPLETED",
    progressing: false,
    canRenew: true,
    requestedAt: "2026-12-08T00:00:00Z",
    executedAt: null,
    completedAt: null,
    renewedAt: "2026-12-08T00:00:09Z",
    ...o,
  };
}
const RUNNING = renewal({ status: "EXECUTING", progressing: true, canRenew: false, renewedAt: null });

type Scenario = {
  /** 클럽 응답(null = 404) */
  club: typeof CLUB | null;
  /** 처음 갱신 상태(null = 404) */
  initial: RenewalResponse | null;
  /** POST 뒤 GET 이 차례로 돌려줄 상태(마지막을 되풀이) */
  after?: RenewalResponse[];
};

function useApi(s: Scenario) {
  let posted = false;
  let gets = 0;
  server.use(
    http.get(BASE, () => (s.club ? HttpResponse.json(s.club) : new HttpResponse(null, { status: 404 }))),
    http.get(`${BASE}/renewal`, () => {
      if (!posted) return s.initial ? HttpResponse.json(s.initial) : new HttpResponse(null, { status: 404 });
      const list = s.after ?? [RUNNING];
      return HttpResponse.json(list[Math.min(gets++, list.length - 1)]);
    }),
    http.post(`${BASE}/renewal`, () => {
      posted = true;
      return HttpResponse.json(RUNNING);
    }),
  );
}

async function renderPage() {
  const ui = await ClubPage({ tag: ENC });
  return renderWithRouter(ui, { pathname: `/clubs/${ENC}` });
}

const memberTable = () => screen.getByRole("table", { name: "클럽 멤버 목록" });
/** 행은 행 링크의 이름으로 센다(README DataTable). */
const rowNames = () => Array.from(memberTable().querySelectorAll(".isg-table__link")).map((a) => a.getAttribute("aria-label"));

afterEach(() => {
  clearRecents();
});

describe("ClubPage — 머리 · 지표", () => {
  it("경로 · 이름 · 태그 복사 · 유형 칩 · 소개 · [갱신] · 지표 넷", async () => {
    useApi({ club: CLUB, initial: renewal() });
    await renderPage();
    const crumbs = screen.getByRole("navigation", { name: "경로" });
    expect(within(crumbs).getByRole("link", { name: "랭킹" })).toHaveAttribute("href", "/rankings");
    expect(within(crumbs).getByRole("link", { name: "클럽" })).toHaveAttribute("href", "/rankings/clubs");
    expect(within(crumbs).getByText("푸른 하늘 모임")).toHaveAttribute("aria-current", "page");

    expect(screen.getByRole("heading", { level: 1, name: "푸른 하늘 모임" })).toBeInTheDocument();
    expect(screen.getByText(TAG)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `태그 ${TAG} 복사` })).toBeInTheDocument();
    expect(screen.getByText("가입 신청 필요")).toBeInTheDocument();
    // 소개: 1024 이상은 머리 카드 안 두 줄, 미만은 끝의 접는 카드(두 벌).
    expect(screen.getAllByText("매일 저녁 클럽 리그 함께해요")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "클럽 소개" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "갱신" })).toBeInTheDocument();

    const kpis = screen.getByRole("group", { name: "클럽 핵심 지표" });
    const kpi = (label: string) => within(kpis).getByText(label).closest(".isg-kpi")!;
    expect(kpi("총 트로피")).toHaveTextContent("1,024,330");
    expect(kpi("멤버")).toHaveTextContent("17/30");
    expect(kpi("멤버")).toHaveTextContent("빈자리 13");
    // (52000 + 36000) / 2 = 44000
    expect(kpi("평균 트로피").querySelector(".isg-kpi__value")).toHaveTextContent("44,000");
    expect(kpi("필요 트로피")).toHaveTextContent("40,000");
  });
});

describe("ClubPage — 멤버 표", () => {
  it("트로피 높은 순 15행 · 순위 · 태그 · 역할 글자, [더 보기] 로 나머지를 펴고 포커스는 16번째 행으로", async () => {
    const user = userEvent.setup();
    useApi({ club: CLUB, initial: renewal() });
    await renderPage();
    expect(screen.getByRole("heading", { name: /^멤버/ })).toHaveTextContent("17명");
    expect(rowNames()).toEqual(MEMBERS.slice(0, 15).map((m) => m.name));
    const first = memberTable().querySelector("tbody tr")!;
    expect(first.querySelector(".isg-table__rank")).toHaveTextContent("1");
    expect(within(first as HTMLElement).getByText("#P01")).toBeInTheDocument();
    expect(within(first as HTMLElement).getByText("부회장")).toBeInTheDocument();
    expect(first.querySelector(".isg-table__link")).toHaveAttribute("href", "/players/%23P01");
    expect(within(memberTable()).getByRole("columnheader", { name: "트로피" })).toHaveAttribute("aria-sort", "descending");

    await user.click(screen.getByRole("button", { name: "더 보기" }));
    expect(rowNames()).toEqual(MEMBERS.map((m) => m.name));
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "멤버16" }));
  });

  it("정렬: 역할 머리는 회장부터(같으면 트로피 높은 순), 다시 누르면 차례를 뒤집는다", async () => {
    const user = userEvent.setup();
    useApi({ club: CLUB, initial: renewal() });
    await renderPage();
    const roleHead = () => within(memberTable()).getByRole("columnheader", { name: "역할" });
    await user.click(within(roleHead()).getByRole("button"));
    expect(roleHead()).toHaveAttribute("aria-sort", "descending");
    expect(within(memberTable()).getByRole("columnheader", { name: "트로피" })).not.toHaveAttribute("aria-sort");
    expect(rowNames().slice(0, 2)).toEqual(["멤버6", "멤버1"]);
    await user.click(within(roleHead()).getByRole("button"));
    expect(roleHead()).toHaveAttribute("aria-sort", "ascending");
    expect(rowNames()[0]).toBe("멤버15");
  });

  it("멤버 0명: 평균 '–' · 빈자리 30, 표 자리는 '클럽 멤버가 없어요'(표 · 더 보기 없음)", async () => {
    useApi({ club: { ...CLUB, members: [] }, initial: renewal() });
    await renderPage();
    const kpis = screen.getByRole("group", { name: "클럽 핵심 지표" });
    const average = within(kpis).getByText("평균 트로피").closest(".isg-kpi")!;
    expect(average.querySelector(".isg-kpi__value")).toHaveTextContent("–");
    expect(within(kpis).getByText("멤버").closest(".isg-kpi")).toHaveTextContent("0/30");
    expect(screen.getByText("빈자리 30")).toBeInTheDocument();
    expect(screen.getByText("클럽 멤버가 없어요").closest(".isg-state")).toHaveAttribute("data-kind", "empty");
    expect(screen.queryByRole("table", { name: "클럽 멤버 목록" })).toBeNull();
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
  });
});

describe("ClubPage — 트로피 분포 · 보기 전환", () => {
  it("구간별 인원과 필요 트로피 점선 줄(필요 트로피 이상 구간 바로 아래)", async () => {
    useApi({ club: CLUB, initial: renewal() });
    await renderPage();
    const list = screen.getByRole("list", { name: "트로피 구간별 멤버 수" });
    const items = within(list).getAllByRole("listitem").map((li) => li.textContent);
    // 4–6만: 52,000 … 40,000 의 13명, 2–4만: 39,000 · 38,000 … 36,000 의 4명
    expect(items).toContain("4–6만13명");
    expect(items.indexOf("필요 트로피 40,000")).toBe(items.indexOf("4–6만13명") + 1);
    expect(items[items.indexOf("필요 트로피 40,000") + 1]).toBe("2–4만4명");
  });

  it("바깥 0명 구간은 그리지 않고, 필요 트로피가 남은 구간보다 낮으면 점선 줄은 맨 아래다", async () => {
    useApi({ club: { ...CLUB, requiredTrophies: 10000 }, initial: renewal() });
    await renderPage();
    const list = screen.getByRole("list", { name: "트로피 구간별 멤버 수" });
    const items = within(list).getAllByRole("listitem").map((li) => li.textContent);
    expect(items).toEqual(["4–6만13명", "2–4만4명", "필요 트로피 10,000"]);
  });

  it("1024 미만 보기 전환: 트로피 분포를 고르면 멤버 묶음이, 멤버를 고르면 분포 카드가 1024 미만에서 숨는다", async () => {
    const user = userEvent.setup();
    useApi({ club: CLUB, initial: renewal() });
    await renderPage();
    const view = screen.getByRole("radiogroup", { name: "보기 전환" });
    const members = memberTable().closest("section")!;
    const dist = screen.getByRole("list", { name: "트로피 구간별 멤버 수" }).closest("section")!;
    expect(within(view).getByRole("radio", { name: "멤버" })).toHaveAttribute("aria-checked", "true");
    expect(members).not.toHaveClass("max-lg:hidden");
    expect(dist).toHaveClass("max-lg:hidden");

    await user.click(within(view).getByRole("radio", { name: "트로피 분포" }));
    expect(members).toHaveClass("max-lg:hidden");
    expect(dist).not.toHaveClass("max-lg:hidden");
  });
});

describe("ClubPage — 최근 검색", () => {
  it("최근 검색에 이 클럽이 있으면 이 화면의 이름 · 배지로 덮어쓴다(보조 글은 그대로)", async () => {
    addRecent({ kind: "club", key: TAG, name: "옛 이름", imageUrl: null, sub: TAG });
    useApi({ club: CLUB, initial: renewal() });
    await renderPage();
    await waitFor(() =>
      expect(readRecents()[0]).toMatchObject({ kind: "club", key: TAG, name: "푸른 하늘 모임", imageUrl: CLUB.badgeImageUrl, sub: TAG }),
    );
  });
});

describe("ClubPage — 갱신", () => {
  it("[갱신] → running → completed 에 router.refresh 한 번", async () => {
    const user = userEvent.setup();
    useApi({ club: CLUB, initial: renewal(), after: [RUNNING, renewal()] });
    const { router } = await renderPage();
    await user.click(screen.getByRole("button", { name: "갱신" }));
    expect(await screen.findByRole("button", { name: "갱신 중…" })).toHaveAttribute("aria-disabled", "true");
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1), { timeout: 5000 });
  });

  it("없음: '클럽 기록이 아직 없어요' · 태그 · 태그 찾는 법 → [불러오기] → running → completed 에 refresh 한 번", async () => {
    const user = userEvent.setup();
    useApi({ club: null, initial: null, after: [RUNNING, renewal()] });
    const { router } = await renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "클럽 기록이 아직 없어요" })).toBeInTheDocument();
    expect(screen.getByText(TAG)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "태그 찾는 법" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "클럽 핵심 지표" })).toBeNull();
    await user.click(screen.getByRole("button", { name: `${TAG} 클럽 불러오기` }));
    expect(await screen.findByRole("button", { name: "불러오는 중…" })).toHaveAttribute("aria-disabled", "true");
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1), { timeout: 5000 });
  });

  it("없음: 200 · NOT_FOUND 면 '게임에 없는 클럽 태그예요' + 태그를 채운 클럽 태그 검색 칸", async () => {
    const user = userEvent.setup();
    useApi({ club: null, initial: null, after: [renewal({ status: "NOT_FOUND", renewedAt: null })] });
    await renderPage();
    await user.click(screen.getByRole("button", { name: `${TAG} 클럽 불러오기` }));
    expect(await screen.findByRole("heading", { name: "게임에 없는 클럽 태그예요" }, { timeout: 5000 })).toBeInTheDocument();
    expect(within(screen.getByRole("search")).getByRole("searchbox", { name: "클럽 태그" })).toHaveValue(TAG);
  });
});
