import { beforeEach, describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../../shared/tests/setup/msw";
import { renderWithRouter } from "../../tests/setup/nextRouter";
import Page, { metadata } from "./page";

const event = (id: number, map: string) => ({
  id,
  mode: { id: 5, name: { ko: "브롤볼" }, iconImageUrl: null, resultType: "RESULT" },
  mapName: { ko: map },
  brawlStarsMapName: null,
  mapImageUrl: null,
});

beforeEach(() => {
  window.history.replaceState(null, "", "/events");
  const end = new Date(Date.now() + 3 * 3_600_000).toISOString();
  server.use(
    http.get("*/v1/events/rotation", () =>
      HttpResponse.json({ content: [{ event: event(15001330, "인기 급증"), startTime: "2026-12-05T08:00:00Z", endTime: end }] }),
    ),
    http.get("*/v1/events/ranked", () => HttpResponse.json({ content: [event(15000118, "핀볼 드림")] })),
  );
});

describe("/events", () => {
  it("메타데이터", () => {
    expect(metadata.alternates?.canonical).toMatch(/\/events$/);
  });

  it("첫 화면 헤더(이벤트 메뉴 켬) · 목록 머리(제목 · 설명) · 두 묶음", async () => {
    renderWithRouter(await Page(), { pathname: "/events" });
    const main = screen.getByRole("main");
    const head = within(main).getByRole("heading", { level: 1, name: "이벤트" }).closest("header")!;
    expect(head).toHaveTextContent("맵을 누르면 그 맵에서 강한 브롤러를 볼 수 있어요");
    // 머리의 띠는 화면 폭을 다 쓴다: 본문의 바로 아래 첫 자리이고 본문은 폭을 묶지 않는다.
    expect(main.firstElementChild).toBe(head);
    expect(main).not.toHaveClass("px-16");
    expect(head.nextElementSibling).toHaveClass("px-16");
    expect(within(main).getByRole("region", { name: "현재 진행 중" })).toHaveTextContent("인기 급증");
    expect(within(main).getByRole("region", { name: "경쟁전 맵" })).toHaveTextContent("핀볼 드림");
    expect(screen.getAllByRole("link", { name: "이벤트" }).some((a) => a.getAttribute("aria-current") === "page")).toBe(true);
  });
});
