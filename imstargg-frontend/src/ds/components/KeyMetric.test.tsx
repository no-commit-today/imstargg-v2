import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { KeyCell, KeyMetric, KeyMetricGroup, KeyStrip, KeyTierCell } from "./KeyMetric";

describe("KeyMetric (isg-kpi)", () => {
  it("이름 · 큰 숫자 · 작은 줄을 차례로 둔다", () => {
    const { container } = render(<KeyMetric label="콜트 승률" value="55.8%" sub="120,640전투" />);
    const kpi = container.querySelector(".isg-kpi");
    const children = Array.from(kpi?.children ?? []);
    expect(children.map((c) => c.className)).toEqual(["isg-kpi__label", "isg-kpi__value", "isg-kpi__sub"]);
    expect(children.map((c) => c.textContent)).toEqual(["콜트 승률", "55.8%", "120,640전투"]);
    expect(children.every((c) => c.tagName.toLowerCase() === "p")).toBe(true);
  });

  it("작은 줄은 둘까지 한 줄씩 둔다", () => {
    const { container } = render(
      <KeyMetric label="경쟁전 시즌 51" value="마스터 II" sub={["9,250", "최고 마스터 III · 프로"]} />,
    );
    const subs = Array.from(container.querySelectorAll(".isg-kpi__sub")).map((s) => s.textContent);
    expect(subs).toEqual(["9,250", "최고 마스터 III · 프로"]);
  });

  it("작은 줄에 글자가 아닌 것도 받는다", () => {
    const { container } = render(<KeyMetric label="트로피" value="36,670" sub={[<span key="p">상위 64.20%</span>, "최고 37,120"]} />);
    const subs = [...container.querySelectorAll(".isg-kpi__sub")].map((e) => e.textContent);
    expect(subs).toEqual(["상위 64.20%", "최고 37,120"]);
  });

  it("글자가 아닌 작은 줄 하나도 한 줄로 둔다", () => {
    const { container } = render(<KeyMetric label="트로피" value="36,670" sub={<span>상위 64.20%</span>} />);
    const subs = [...container.querySelectorAll(".isg-kpi__sub")].map((e) => e.textContent);
    expect(subs).toEqual(["상위 64.20%"]);
  });

  it("값 앞 그림은 값 안 첫머리의 꾸밈 그림(alt='')이다", () => {
    const { container } = render(
      <KeyMetric label="트로피" value="36,670" iconUrl="/assets/icon_trophy.webp" sub="최고 37,120" />,
    );
    const value = container.querySelector(".isg-kpi__value");
    const icon = value?.firstElementChild;
    expect(icon?.tagName.toLowerCase()).toBe("img");
    expect(icon).toHaveClass("isg-kpi__icon");
    expect(icon).toHaveAttribute("alt", "");
    expect(icon).toHaveAttribute("src", "/assets/icon_trophy.webp");
    expect(value).toHaveTextContent("36,670");
  });

  it("값 앞 그림이 깨지면 그림을 빼고 숫자는 남는다", () => {
    const { container } = render(<KeyMetric label="트로피" value="36,670" iconUrl="https://cdn.test/trophy.png" />);
    fireEvent.error(container.querySelector(".isg-kpi__icon")!);
    expect(container.querySelector(".isg-kpi__icon")).toBeNull();
    expect(container.querySelector(".isg-kpi__value")).toHaveTextContent("36,670");
  });

  it("값이 없으면 '–'(ink-3) 로 두고 작은 줄을 비운다", () => {
    const { container } = render(<KeyMetric label="최근 25전투 승률" value={null} sub="15승 10패" />);
    const value = container.querySelector(".isg-kpi__value");
    expect(value?.textContent).toBe("–");
    expect(value?.querySelector(".text-ink-3")).not.toBeNull();
    expect(container.querySelector(".isg-kpi__sub")).toBeNull();
    expect(screen.queryByText("15승 10패")).toBeNull();
  });

  it("빈 작은 줄은 그리지 않는다", () => {
    const { container } = render(<KeyMetric label="트로피" value="1,024,330" sub={[]} />);
    expect(container.querySelector(".isg-kpi__sub")).toBeNull();
  });

  it("둘 이상은 isg-kpi-group 으로 묶는다", () => {
    const { container } = render(
      <KeyMetricGroup>
        <KeyMetric label="콜트 승률" value="55.8%" />
        <KeyMetric label="최근 25전투 승률" value="60%" />
      </KeyMetricGroup>,
    );
    const group = container.querySelector(".isg-kpi-group");
    expect(group?.querySelectorAll(":scope > .isg-kpi")).toHaveLength(2);
  });
});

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
