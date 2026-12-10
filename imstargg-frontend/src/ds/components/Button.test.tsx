import { describe, expect, it, vi } from "vitest";
import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ArrowDownUp, LoaderCircle, RefreshCw } from "lucide-react";
import { Button, ButtonLink } from "./Button";

describe("Button", () => {
  it("README 의 클래스와 type=button 으로 그리고 글자가 이름이 된다", () => {
    render(<Button variant="secondary">더 보기</Button>);
    const button = screen.getByRole("button", { name: "더 보기" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass("isg-btn", "isg-btn--secondary");
    expect(button).not.toHaveClass("isg-btn--dense");
  });

  it("주 · 글자 · 조밀 수식어를 단다", () => {
    render(
      <>
        <Button variant="primary">전적 갱신</Button>
        <Button variant="text" dense>
          초기화
        </Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "전적 갱신" })).toHaveClass("isg-btn--primary");
    expect(screen.getByRole("button", { name: "초기화" })).toHaveClass("isg-btn--text", "isg-btn--dense");
  });

  it("아이콘은 글자 앞의 20px isg-icon 이고 읽히지 않는다", () => {
    render(
      <Button variant="primary" icon={RefreshCw}>
        전적 갱신
      </Button>,
    );
    const button = screen.getByRole("button", { name: "전적 갱신" });
    const icon = button.firstElementChild;
    expect(icon?.tagName.toLowerCase()).toBe("svg");
    expect(icon).toHaveClass("isg-icon");
    expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  it("아이콘 버튼은 글자 없이 aria-label 이 이름이다", () => {
    render(<Button variant="icon" icon={ArrowDownUp} label="정렬 방향 바꾸기" />);
    const button = screen.getByRole("button", { name: "정렬 방향 바꾸기" });
    expect(button).toHaveClass("isg-btn--icon");
    expect(button).toHaveAttribute("aria-label", "정렬 방향 바꾸기");
    expect(button.textContent).toBe("");
  });

  it("글자 버튼도 aria-label 을 넘길 수 있다(보드: '불러오기' 에 대상 이름)", () => {
    render(
      <Button variant="primary" icon={RefreshCw} aria-label="플레이어 기록 불러오기">
        불러오기
      </Button>,
    );
    const button = screen.getByRole("button", { name: "플레이어 기록 불러오기" });
    expect(button).toHaveTextContent("불러오기");
    expect(button).toHaveClass("isg-btn--primary");
  });

  it("켜고 끄는 아이콘 버튼은 aria-pressed 를 단다", () => {
    render(<Button variant="icon" icon={ArrowDownUp} label="정렬 방향 바꾸기" aria-pressed />);
    expect(screen.getByRole("button", { name: "정렬 방향 바꾸기" })).toHaveAttribute("aria-pressed", "true");
  });

  it("진행 중은 aria-busy · aria-disabled 이고 disabled 가 아니며 누름을 넘기지 않는다", async () => {
    const onClick = vi.fn();
    render(
      <Button variant="primary" icon={RefreshCw} busy onClick={onClick}>
        갱신 중…
      </Button>,
    );
    const button = screen.getByRole("button", { name: "갱신 중…" });
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("아이콘 없는 버튼이 진행 중이면 글자 앞에 LoaderCircle(isg-icon, 읽히지 않음) 하나를 그린다", () => {
    render(
      <Button variant="secondary" busy>
        다시 시도
      </Button>,
    );
    const button = screen.getByRole("button", { name: "다시 시도" });
    const icons = button.querySelectorAll("svg");
    expect(icons).toHaveLength(1);
    expect(button.firstElementChild).toBe(icons[0]);
    expect(icons[0]).toHaveClass("isg-icon", "lucide-loader-circle");
    expect(icons[0]).not.toHaveClass("isg-icon--pending");
    expect(icons[0]).toHaveAttribute("aria-hidden", "true");
    expect(button).toHaveTextContent("다시 시도");
  });

  it("저절로 생긴 진행 아이콘에만 isg-btn__busy-icon 을 단다(CSS 가 --delay-busy 동안 자리를 비워 둔다)", () => {
    render(
      <>
        <Button variant="secondary" busy>
          더 보기
        </Button>
        <Button variant="primary" icon={LoaderCircle} busy>
          갱신 중…
        </Button>
        <Button variant="primary" icon={RefreshCw} busy>
          전적 갱신
        </Button>
        <ButtonLink variant="secondary" href="/" icon={LoaderCircle}>
          홈으로
        </ButtonLink>
      </>,
    );
    expect(screen.getByRole("button", { name: "더 보기" }).querySelector("svg")).toHaveClass("isg-btn__busy-icon");
    // 넘긴 아이콘은 진행 중이어도 바로 보이고 돈다(갱신 버튼 등)
    expect(screen.getByRole("button", { name: "갱신 중…" }).querySelector("svg")).not.toHaveClass("isg-btn__busy-icon");
    expect(screen.getByRole("button", { name: "전적 갱신" }).querySelector("svg")).not.toHaveClass("isg-btn__busy-icon");
    expect(screen.getByRole("link", { name: "홈으로" }).querySelector("svg")).not.toHaveClass("isg-btn__busy-icon");
  });

  it("아이콘 없는 버튼이 진행 중이 아니면 아이콘이 없다", () => {
    render(<Button variant="secondary">다시 시도</Button>);
    expect(screen.getByRole("button", { name: "다시 시도" }).querySelector("svg")).toBeNull();
  });

  it("아이콘이 있는 버튼은 진행 중에도 그 아이콘 하나만 둔다", () => {
    render(
      <Button variant="primary" icon={RefreshCw} busy>
        갱신 중…
      </Button>,
    );
    const icons = screen.getByRole("button", { name: "갱신 중…" }).querySelectorAll("svg");
    expect(icons).toHaveLength(1);
    expect(icons[0]).toHaveClass("lucide-refresh-cw");
  });

  it("비활성은 disabled 이고 누를 수 없다", async () => {
    const onClick = vi.fn();
    render(
      <Button variant="secondary" disabled onClick={onClick}>
        더 보기
      </Button>,
    );
    const button = screen.getByRole("button", { name: "더 보기" });
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("키보드 Enter · Space 로 누른다", async () => {
    const onClick = vi.fn();
    render(
      <Button variant="secondary" onClick={onClick}>
        다시 시도
      </Button>,
    );
    screen.getByRole("button", { name: "다시 시도" }).focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("나머지 속성과 ref 를 button 에 넘긴다(asChild 트리거로 감쌀 수 있게)", () => {
    const ref = createRef<HTMLButtonElement>();
    render(
      <Button variant="text" ref={ref} data-state="open" aria-haspopup="dialog" className="extra">
        태그 찾는 법
      </Button>,
    );
    const button = screen.getByRole("button", { name: "태그 찾는 법" });
    expect(ref.current).toBe(button);
    expect(button).toHaveAttribute("data-state", "open");
    expect(button).toHaveAttribute("aria-haspopup", "dialog");
    expect(button).toHaveClass("isg-btn", "isg-btn--text", "extra");
  });
});

describe("ButtonLink", () => {
  it("이동하는 버튼은 같은 클래스의 a 다", () => {
    render(
      <ButtonLink variant="primary" href="/">
        홈으로
      </ButtonLink>,
    );
    const link = screen.getByRole("link", { name: "홈으로" });
    expect(link).toHaveAttribute("href", "/");
    expect(link).toHaveClass("isg-btn", "isg-btn--primary");
  });

  it("아이콘을 글자 앞에 둔다", () => {
    render(
      <ButtonLink variant="text" href="/brawlers" icon={RefreshCw}>
        더 보기
      </ButtonLink>,
    );
    const link = screen.getByRole("link", { name: "더 보기" });
    expect(link.firstElementChild).toHaveClass("isg-icon");
  });
});
