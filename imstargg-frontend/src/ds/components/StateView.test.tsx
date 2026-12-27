import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ButtonLink } from "./Button";
import { Skeleton, StateView } from "./StateView";

describe("StateView — 목록 · 표 자리(isg-state)", () => {
  it.each([
    ["battles-error", "error", "leon_phew_pin", "전투 기록을 불러오지 못했어요"],
    ["battles-empty", "empty", "poco_sad_pin", "전투 기록이 없어요. 전적 갱신을 눌러 주세요"],
    ["battles-type-empty", "no-result", "shelly_phew_pin", "이 유형의 전투가 없어요"],
    ["stats-empty", "no-result", "shelly_phew_pin", "해당 조건에 통계 데이터가 없어요"],
    ["season-stats-empty", "empty", "poco_sad_pin", "이 시즌 통계 데이터가 없어요"],
    ["season-stats-error", "error", "leon_phew_pin", "통계를 불러오지 못했어요"],
    ["insufficient", "insufficient", "8bit_sad_pin", "데이터가 부족해요"],
    ["preparing", "preparing", "sandy_pin", "통계를 준비하고 있어요"],
    ["unsupported", "unsupported", "mortis_facepalm_pin", "이 모드는 통계를 제공하지 않아요"],
  ] as const)("%s → data-type=%s, 핀 %s, README 문구", (type, dataType, pin, message) => {
    const { container } = render(<StateView type={type} />);
    const state = container.querySelector(".isg-state");
    expect(state?.tagName.toLowerCase()).toBe("div");
    expect(state).toHaveAttribute("data-type", dataType);
    expect(state).not.toHaveClass("isg-state--page");
    const img = state?.firstElementChild;
    expect(img?.tagName.toLowerCase()).toBe("img");
    expect(img).toHaveClass("isg-state__pin");
    expect(img).toHaveAttribute("src", `/assets/${pin}.png`);
    expect(img).toHaveAttribute("alt", "");
    expect(state?.querySelector("svg")).toBeNull();
    const msg = screen.getByText(message);
    expect(msg.tagName.toLowerCase()).toBe("p");
    expect(msg).toHaveClass("isg-state__msg");
    expect(msg.textContent).not.toMatch(/\.$/);
    expect(state?.querySelector("button, a")).toBeNull();
  });

  it("할 일이 있으면 문구 뒤에 버튼 하나", () => {
    const { container } = render(
      <StateView type="battles-error" actions={<button className="isg-btn isg-btn--secondary" type="button">다시 시도</button>} />,
    );
    const state = container.querySelector(".isg-state");
    expect(state?.lastElementChild).toBe(screen.getByRole("button", { name: "다시 시도" }));
  });

  it("브롤러 이름 거르기 0건은 받침에 따라 '과' · '와'", () => {
    const { rerender } = render(<StateView type="brawler-name-empty" query="팽" />);
    expect(screen.getByText("‘팽’과 일치하는 브롤러가 없어요")).toHaveClass("isg-state__msg");
    rerender(<StateView type="brawler-name-empty" query="엘 프리모" />);
    expect(screen.getByText("‘엘 프리모’와 일치하는 브롤러가 없어요")).toBeInTheDocument();
    rerender(<StateView type="brawler-name-empty" query="가나다" />);
    expect(screen.getByText("‘가나다’와 일치하는 브롤러가 없어요")).toBeInTheDocument();
    expect(document.querySelector(".isg-state")).toHaveAttribute("data-type", "no-result");
  });

  it("통합 검색 0건은 검색어를 넣은 문구", () => {
    render(<StateView type="search-empty" query="콜트" />);
    expect(screen.getByText("‘콜트’ 검색 결과가 없어요")).toHaveClass("isg-state__msg");
  });

  it("message 로 기본 문구를 덮는다", () => {
    render(<StateView type="battles-empty" message="오늘 전투가 없어요" />);
    expect(screen.getByText("오늘 전투가 없어요")).toHaveClass("isg-state__msg");
    expect(screen.queryByText("전투 기록이 없어요. 전적 갱신을 눌러 주세요")).toBeNull();
  });

  it("일반 종류(failed · empty · no-result)는 핀 · data-type 만 정하고 문구는 받는다", () => {
    const { container } = render(
      <>
        <StateView type="failed" message="랭킹을 불러오지 못했어요" />
        <StateView type="empty" message="클럽 멤버가 없어요" />
        <StateView type="no-result" message="맞는 이벤트가 없어요" />
      </>,
    );
    expect([...container.querySelectorAll(".isg-state")].map((el) => el.getAttribute("data-type"))).toEqual([
      "error",
      "empty",
      "no-result",
    ]);
    expect([...container.querySelectorAll(".isg-state__pin")].map((el) => el.getAttribute("src"))).toEqual([
      "/assets/leon_phew_pin.png",
      "/assets/poco_sad_pin.png",
      "/assets/shelly_phew_pin.png",
    ]);
    expect(screen.getByText("랭킹을 불러오지 못했어요")).toHaveClass("isg-state__msg");
    expect(screen.getByText("클럽 멤버가 없어요")).toBeInTheDocument();
  });

  it("핀 그림이 깨지면 핀만 빼고 문구와 버튼은 남긴다(연결이 끊겨 실패한 때)", () => {
    const { container } = render(<StateView type="battles-error" actions={<button type="button">다시 시도</button>} />);
    fireEvent.error(container.querySelector(".isg-state__pin")!);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("전투 기록을 불러오지 못했어요");
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeInTheDocument();
  });
});

describe("StateView — 쪽 전체(isg-state--page)", () => {
  it("없는 주소는 에드거 핀 · 404 · 제목 · 버튼 줄 차례", () => {
    const { container } = render(
      <StateView
        type="not-found"
        actions={
          <ButtonLink variant="primary" href="/">
            홈으로
          </ButtonLink>
        }
      />,
    );
    const state = container.querySelector(".isg-state.isg-state--page");
    expect(state).toHaveAttribute("data-type", "not-found");
    const [art, code, title, actions] = Array.from(state?.children ?? []);
    expect(art).toHaveClass("isg-state__art");
    const pin = art.querySelector(":scope > img");
    expect(pin).toHaveAttribute("src", "/assets/edgar_sad_pin.png");
    expect(pin).toHaveAttribute("alt", "");
    expect(code).toHaveClass("isg-state__code");
    expect(code).toHaveAttribute("aria-hidden", "true");
    expect(code.textContent).toBe("404");
    expect(title).toBe(screen.getByRole("heading", { level: 1, name: "페이지를 찾을 수 없어요" }));
    expect(title).toHaveClass("isg-state__title");
    expect(actions).toHaveClass("isg-state__actions");
    expect(actions).toContainElement(screen.getByRole("link", { name: "홈으로" }));
    expect(state?.children).toHaveLength(4);
  });

  it.each([
    ["brawler-not-found", "브롤러를 찾을 수 없어요"],
    ["event-not-found", "이벤트를 찾을 수 없어요"],
  ] as const)("%s 는 404 와 '%s'", (type, title) => {
    const { container } = render(<StateView type={type} />);
    expect(container.querySelector(".isg-state__code")?.textContent).toBe("404");
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(container.querySelector(".isg-state__art img")).toHaveAttribute("src", "/assets/edgar_sad_pin.png");
  });

  it("플레이어 기록 없음은 README 문구와 오티스 핀, 태그 줄", () => {
    const { container } = render(<StateView type="player-not-loaded" tag="#2PQ9L8YV" />);
    const state = container.querySelector(".isg-state--page");
    expect(state).toHaveAttribute("data-type", "no-record");
    expect(container.querySelector(".isg-state__art img")).toHaveAttribute("src", "/assets/otis_pin.png");
    expect(container.querySelector(".isg-state__tag")?.textContent).toBe("#2PQ9L8YV");
    expect(screen.getByRole("heading", { level: 1, name: "플레이어 기록이 아직 없어요" })).toBeInTheDocument();
    expect(container.querySelector(".isg-state__code")).toBeNull();
    expect(container.querySelector(".isg-state__status")).toBeNull();
  });

  it("불러오는 중은 같은 제목과 오티스 핀", () => {
    const { container } = render(<StateView type="club-loading" tag="#2PQ9L8YV" />);
    expect(container.querySelector(".isg-state__art img")).toHaveAttribute("src", "/assets/otis_pin.png");
    expect(screen.getByRole("heading", { level: 1, name: "클럽 기록이 아직 없어요" })).toBeInTheDocument();
  });

  it("제목 바뀜을 알리도록 기록 없음 쪽의 제목은 status 안에 있다", () => {
    render(<StateView type="player-not-loaded" tag="#2PQ9L8YV" />);
    const status = screen.getByRole("status");
    expect(status).toContainElement(screen.getByRole("heading", { level: 1 }));
  });

  it("불러오는 중 → 게임에 없는 태그로 바뀌면 같은 status 요소가 새 제목을 담는다", () => {
    const { rerender } = render(<StateView type="player-loading" tag="#2PQ9L8YV" />);
    const status = screen.getByRole("status");
    rerender(<StateView type="player-missing" />);
    expect(screen.getByRole("status")).toBe(status);
    expect(status).toContainElement(
      screen.getByRole("heading", { level: 1, name: "게임에 없는 플레이어 태그예요" }),
    );
  });

  it("불러오기 실패는 레온 핀과 상태 줄 '불러오지 못했어요'(circle-alert 16px)", () => {
    const { container } = render(
      <StateView
        type="player-load-failed"
        tag="#2PQ9L8YV"
        actions={<button className="isg-btn isg-btn--primary" type="button">다시 시도</button>}
      />,
    );
    const state = container.querySelector(".isg-state--page");
    expect(state).toHaveAttribute("data-type", "error");
    expect(container.querySelector(".isg-state__art img")).toHaveAttribute("src", "/assets/leon_phew_pin.png");
    const statusLine = container.querySelector("p.isg-state__status");
    expect(statusLine).toHaveAttribute("role", "status");
    expect(statusLine?.textContent).toBe("불러오지 못했어요");
    const icon = statusLine?.querySelector("svg");
    expect(icon).toHaveClass("isg-icon", "isg-icon--sm", "lucide-circle-alert");
    const actions = container.querySelector(".isg-state__actions");
    expect(actions?.nextElementSibling).toBe(statusLine);
  });

  it("description 으로 상태 줄 문구를 덮는다", () => {
    const { container } = render(<StateView type="club-load-failed" tag="#2PQ9L8YV" description="다시 불러오지 못했어요" />);
    expect(container.querySelector(".isg-state__status")?.textContent).toBe("다시 불러오지 못했어요");
  });

  it("게임에 없는 태그는 스파이크 핀, 태그 줄 대신 제목 아래 검색 칸(children), 그다음 버튼 줄", () => {
    const { container } = render(
      <StateView
        type="club-missing"
        actions={
          <ButtonLink variant="secondary" href="/">
            홈으로
          </ButtonLink>
        }
      >
        <form className="isg-state__search" role="search">
          <button className="isg-btn isg-btn--primary" type="submit">다시 검색</button>
        </form>
      </StateView>,
    );
    const state = container.querySelector(".isg-state--page");
    expect(state).toHaveAttribute("data-type", "missing");
    expect(container.querySelector(".isg-state__art img")).toHaveAttribute("src", "/assets/spike_facepalm_pin.png");
    expect(container.querySelector(".isg-state__tag")).toBeNull();
    const heading = screen.getByRole("heading", { level: 1, name: "게임에 없는 클럽 태그예요" });
    const search = screen.getByRole("search");
    expect(heading.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(search.nextElementSibling).toHaveClass("isg-state__actions");
  });

  it("버튼 줄 아래 한 줄(footer)을 둔다 — 태그 찾는 법", () => {
    const { container } = render(
      <StateView
        type="player-load-failed"
        tag="#2PQ9L8YV"
        actions={<button type="button">다시 시도</button>}
        footer={<button className="isg-btn isg-btn--text" type="button">태그 찾는 법</button>}
      />,
    );
    const state = container.querySelector(".isg-state--page");
    const last = state?.lastElementChild;
    expect(last).toHaveClass("isg-state__actions");
    expect(last).toContainElement(screen.getByRole("button", { name: "태그 찾는 법" }));
    expect(last?.previousElementSibling).toHaveClass("isg-state__status");
  });

  it("오류는 크로우 핀과 '문제가 발생했어요'", () => {
    const { container } = render(<StateView type="error" />);
    expect(container.querySelector(".isg-state--page")).toHaveAttribute("data-type", "error");
    expect(container.querySelector(".isg-state__art img")).toHaveAttribute("src", "/assets/crow_phew_pin.png");
    expect(screen.getByRole("heading", { level: 1, name: "문제가 발생했어요" })).toBeInTheDocument();
  });

  it("title 로 쪽 제목을 덮는다", () => {
    render(<StateView type="player-missing" title="게임에 없는 태그예요" />);
    expect(screen.getByRole("heading", { level: 1, name: "게임에 없는 태그예요" })).toBeInTheDocument();
  });

  it("핀 그림이 깨지면 그림만 빼고 원 자리는 남긴다", () => {
    const { container } = render(<StateView type="error" />);
    fireEvent.error(container.querySelector(".isg-state__art img")!);
    expect(container.querySelector(".isg-state__art")).not.toBeNull();
    expect(container.querySelector(".isg-state__art img")).toBeNull();
  });
});

describe("Skeleton", () => {
  it("line 덩어리, 초상 · 정사각 자리", () => {
    const { container } = render(
      <div aria-busy="true">
        <Skeleton shape="portrait" />
        <Skeleton shape="avatar" />
        <Skeleton width="60%" />
      </div>,
    );
    const [portrait, avatar, line] = Array.from(container.querySelectorAll("span.isg-skeleton"));
    expect(portrait).toHaveClass("isg-skeleton--portrait");
    expect(avatar).toHaveClass("isg-skeleton--avatar");
    expect(line.className).toBe("isg-skeleton");
    expect(line).toHaveStyle({ width: "60%" });
  });

  it("now 면 300ms 지연 없는 덩어리 isg-skeleton--now(이미 값이 있던 머리 지표를 다시 받을 때)", () => {
    const { container } = render(
      <div aria-busy="true">
        <Skeleton now width="3em" />
        <Skeleton />
      </div>,
    );
    const [now, plain] = Array.from(container.querySelectorAll("span.isg-skeleton"));
    expect(now).toHaveClass("isg-skeleton", "isg-skeleton--now");
    expect(now).toHaveStyle({ width: "3em" });
    expect(plain).not.toHaveClass("isg-skeleton--now");
  });
});
