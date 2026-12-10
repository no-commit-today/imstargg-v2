import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ButtonLink } from "./Button";
import { Card, FoldCard } from "./Card";

describe("Card", () => {
  it("flush 면 몸통 감싸개 없이 내용을 머리 바로 아래 두고, 넘긴 titleId 로 이름을 잇는다", () => {
    const { container } = render(
      <Card title="최근 전투" flush titleId="t-1">
        <table aria-labelledby="t-1" />
      </Card>,
    );
    const section = screen.getByRole("region", { name: "최근 전투" });
    expect(section).toHaveAttribute("aria-labelledby", "t-1");
    expect(container.querySelector(".isg-card__body")).toBeNull();
    expect(section.lastElementChild?.tagName.toLowerCase()).toBe("table");
  });

  it("section.isg-card 안에 머리(제목) · 본문을 두고 제목이 구역 이름이다", () => {
    render(
      <Card title="픽률 · 스타플레이어">
        <p>9.4%</p>
      </Card>,
    );
    const region = screen.getByRole("region", { name: "픽률 · 스타플레이어" });
    expect(region.tagName.toLowerCase()).toBe("section");
    expect(region).toHaveClass("isg-card");
    const head = region.querySelector(":scope > header.isg-card__head");
    expect(head).not.toBeNull();
    const heading = screen.getByRole("heading", { level: 3, name: "픽률 · 스타플레이어" });
    expect(heading).toHaveClass("isg-card__title");
    expect(head).toContainElement(heading);
    const body = region.querySelector(":scope > div.isg-card__body");
    expect(body).toHaveTextContent("9.4%");
  });

  it("제목 단계를 바꿀 수 있다(보드의 h2)", () => {
    render(
      <Card title="최근 전투" headingLevel={2}>
        내용
      </Card>,
    );
    expect(screen.getByRole("heading", { level: 2, name: "최근 전투" })).toHaveClass("isg-card__title");
  });

  it("머리 오른쪽에 동작 하나를 둔다", () => {
    render(
      <Card
        title="랭킹"
        action={
          <ButtonLink variant="text" href="/rankings">
            더 보기
          </ButtonLink>
        }
      >
        내용
      </Card>,
    );
    const head = screen.getByRole("heading", { name: "랭킹" }).parentElement;
    expect(head).toContainElement(screen.getByRole("link", { name: "더 보기" }));
  });
});

describe("FoldCard", () => {
  it("details.isg-card--fold 의 summary 에 제목과 chevron-down 을 두고 눌러 연다", async () => {
    render(
      <FoldCard title="콜트 랭킹 TOP 5">
        <ol>
          <li>HelloWorld</li>
        </ol>
      </FoldCard>,
    );
    const heading = screen.getByRole("heading", { level: 3, name: "콜트 랭킹 TOP 5" });
    const summary = heading.closest("summary");
    expect(summary).toHaveClass("isg-card__head");
    const details = summary?.parentElement;
    expect(details?.tagName.toLowerCase()).toBe("details");
    expect(details).toHaveClass("isg-card", "isg-card--fold");
    const chevron = summary?.querySelector("svg");
    expect(chevron).toHaveClass("isg-icon");
    expect(chevron).toHaveAttribute("aria-hidden", "true");
    expect(details).not.toHaveAttribute("open");
    await userEvent.click(summary!);
    expect(details).toHaveAttribute("open");
    expect(details?.querySelector(":scope > div.isg-card__body")).toHaveTextContent("HelloWorld");
  });

  it("defaultOpen 이면 열린 채 시작한다", () => {
    render(
      <FoldCard title="상세 수치" defaultOpen>
        내용
      </FoldCard>,
    );
    expect(screen.getByRole("heading", { name: "상세 수치" }).closest("details")).toHaveAttribute("open");
  });

  it("summaryRef 는 머리(summary)에 붙는다: 화면이 카드 제목 줄로 포커스를 옮길 자리", () => {
    let summary: HTMLElement | null = null;
    render(
      <FoldCard title="콜트 랭킹 TOP 5" summaryRef={(el) => void (summary = el)}>
        내용
      </FoldCard>,
    );
    expect(summary).toBe(screen.getByRole("heading", { name: "콜트 랭킹 TOP 5" }).closest("summary"));
  });
});
