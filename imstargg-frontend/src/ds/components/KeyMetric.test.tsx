import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { KeyCell, KeyStrip, KeyTierCell } from "./KeyMetric";

describe("KeyStrip (isg-keys)", () => {
  it("dl 안의 칸마다 dt 이름 · dd 값 · (있으면) dd 보조 줄", () => {
    const { container } = render(
      <KeyStrip>
        <KeyCell label="승률" value="55.8%" sub="120,640전투" />
        <KeyCell label="픽률" value="9.4%" />
      </KeyStrip>,
    );
    const strip = container.querySelector("dl.isg-keys");
    const cells = strip?.querySelectorAll(":scope > div.isg-keys__cell") ?? [];
    expect(cells).toHaveLength(2);
    const first = cells[0];
    expect(first.querySelector("dt.isg-keys__label")?.textContent).toBe("승률");
    expect(first.querySelector("dd.isg-keys__value")?.textContent).toBe("55.8%");
    expect(first.querySelector("dd.isg-keys__sub")?.textContent).toBe("120,640전투");
    expect(cells[1].querySelector("dd.isg-keys__sub")).toBeNull();
  });

  it("값이 없으면 '–'", () => {
    const { container } = render(
      <KeyStrip>
        <KeyCell label="승률" value={null} />
      </KeyStrip>,
    );
    expect(container.querySelector(".isg-keys__value")?.textContent).toBe("–");
  });

  it("티어 칸은 TierBadge 와 '점'을 붙인 점수다", () => {
    const { container } = render(
      <KeyStrip>
        <KeyTierCell tier="S" points="92.4" />
        <KeyCell label="승률" value="55.8%" />
      </KeyStrip>,
    );
    const value = container.querySelector("dd.isg-keys__value.isg-keys__tier");
    expect(value).not.toBeNull();
    expect(container.querySelector("dt.isg-keys__label")?.textContent).toBe("티어");
    expect(screen.getByRole("img", { name: "티어 S" })).toHaveClass("isg-tier", "isg-tier--s");
    expect(value?.querySelector(".isg-keys__score")?.textContent).toBe("92.4점");
  });

  it("점수가 없으면 점수 글자를 그리지 않는다", () => {
    const { container } = render(
      <KeyStrip>
        <KeyTierCell tier="A" points={null} />
      </KeyStrip>,
    );
    expect(container.querySelector(".isg-keys__score")).toBeNull();
  });
});
