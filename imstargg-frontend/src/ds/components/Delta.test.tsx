import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Delta } from "./Delta";

const MINUS = "−";

describe("Delta — 트로피", () => {
  it("양수는 + 와 up, 음수는 U+2212 와 down, 0 은 부호 없이 flat", () => {
    const { container } = render(
      <>
        <Delta value={84} />
        <Delta value={-12} />
        <Delta value={0} />
      </>,
    );
    const [up, down, flat] = Array.from(container.querySelectorAll(".isg-delta"));
    expect(up).toHaveClass("isg-delta--up");
    expect(up).toHaveTextContent(/^\+84$/);
    expect(down).toHaveClass("isg-delta--down");
    expect(down.textContent).toBe(`${MINUS}12`);
    expect(flat).toHaveClass("isg-delta--flat");
    expect(flat.textContent).toBe("0");
  });

  it("천 단위 쉼표를 넣고 빼기는 하이픈이 아니다", () => {
    const { container } = render(
      <>
        <Delta value={1024} />
        <Delta value={-1500} />
      </>,
    );
    const [up, down] = Array.from(container.querySelectorAll(".isg-delta"));
    expect(up.textContent).toBe("+1,024");
    expect(down.textContent).toBe(`${MINUS}1,500`);
    expect(down.textContent).not.toContain("-");
  });

  it("값이 없으면 아무것도 그리지 않는다", () => {
    const { container } = render(<Delta value={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("Delta — 순위", () => {
  it("양수에 ▲, 음수에 ▼, 0 에 화살표 없음(–). 기호는 숨기고 읽을 문장을 둔다", () => {
    const { container } = render(
      <>
        <Delta kind="rank" value={2} />
        <Delta kind="rank" value={-1} />
        <Delta kind="rank" value={0} />
      </>,
    );
    const [up, down, flat] = Array.from(container.querySelectorAll(".isg-delta"));

    expect(up).toHaveClass("isg-delta--up");
    expect(up.querySelector('[aria-hidden="true"]')?.textContent).toBe("▲ 2");
    expect(up.querySelector(".isg-sr")?.textContent).toBe("2계단 오름");

    expect(down).toHaveClass("isg-delta--down");
    expect(down.querySelector('[aria-hidden="true"]')?.textContent).toBe("▼ 1");
    expect(down.querySelector(".isg-sr")?.textContent).toBe("1계단 내림");

    expect(flat).toHaveClass("isg-delta--flat");
    expect(flat.querySelector('[aria-hidden="true"]')?.textContent).toBe("–");
    expect(flat.textContent).not.toMatch(/[▲▼]/);
    expect(flat.querySelector(".isg-sr")?.textContent).toBe("변동 없음");

    expect(screen.getByText("2계단 오름")).toBeInTheDocument();
  });

  it("새로 든 줄은 flat 에 '신규' + '신규 진입'", () => {
    const { container } = render(<Delta kind="rank" value="new" />);
    const delta = container.querySelector(".isg-delta");
    expect(delta).toHaveClass("isg-delta--flat");
    expect(delta?.querySelector('[aria-hidden="true"]')?.textContent).toBe("신규");
    expect(delta?.querySelector(".isg-sr")?.textContent).toBe("신규 진입");
  });

  it("순위 값이 없으면 아무것도 그리지 않는다", () => {
    const { container } = render(<Delta kind="rank" value={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
