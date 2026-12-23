import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithRouter } from "../../../tests/setup/nextRouter";
import { BrawlerAvatar } from "./BrawlerAvatar";
import { SideColumns, TopList, TopListRow } from "./TopList";

const avatar = <BrawlerAvatar type="player" name="별빛" decorative />;

describe("TopList", () => {
  it("순위 목록: 순위 · 얼굴 · 이름 · 값을 두고 줄 전체를 덮는 빈 링크가 상세로 간다", () => {
    renderWithRouter(
      <TopList>
        <TopListRow href="/players/%23A" label="1위 별빛" rank={1} avatar={avatar} name="별빛" value="86,940" />
      </TopList>,
    );
    const row = within(screen.getByRole("list")).getByRole("listitem");
    expect(Array.from(row.children, (c) => c.className.split(" ")[0])).toEqual([
      "isg-toplist__rank",
      "isg-avatar",
      "isg-toplist__name",
      "isg-toplist__value",
      "isg-toplist__link",
    ]);
    const link = within(row).getByRole("link", { name: "1위 별빛" });
    expect(link).toHaveAttribute("href", "/players/%23A");
    expect(link).toBeEmptyDOMElement();
  });

  it("순위 없는 목록: 순위를 빼고 이름 아래 보조 줄, 오르내린 값에는 색을 준다", () => {
    const { container } = renderWithRouter(
      <TopList plain>
        <TopListRow href="/brawlers/1" label="콜트" avatar={avatar} name="콜트" sub="승률 53.0% → 55.8%" value="+2.8%p" direction="up" />
        <TopListRow href="/brawlers/2" label="맨디" avatar={avatar} name="맨디" sub="승률 54.2% → 52.4%" value="−1.8%p" direction="down" />
      </TopList>,
    );
    expect(container.querySelector("ol")).toHaveClass("isg-toplist", "isg-toplist--plain");
    expect(container.querySelector(".isg-toplist__rank")).toBeNull();
    expect(container.querySelector(".isg-toplist__name > .isg-toplist__sub")).toHaveTextContent("승률 53.0% → 55.8%");
    const [up, down] = Array.from(container.querySelectorAll(".isg-toplist__value"));
    expect(up).toHaveClass("isg-toplist__value--up");
    expect(down).toHaveClass("isg-toplist__value--down");
  });
});

describe("SideColumns", () => {
  it("본문과 이름 붙은 옆 칸을 나란히 둔다", () => {
    const { container } = renderWithRouter(
      <SideColumns sideLabel="다른 랭킹" side={<p>카드</p>}>
        <p>표</p>
      </SideColumns>,
    );
    expect(container.querySelector(".isg-cols > .isg-cols__main")).toHaveTextContent("표");
    expect(container.querySelector(".isg-cols > aside.isg-cols__side")).toHaveAttribute("aria-label", "다른 랭킹");
  });

  it("카드가 없으면 옆 칸이 비어 CSS 가 본문을 전체 폭으로 둔다(:has(> *))", () => {
    const { container } = renderWithRouter(
      <SideColumns sideLabel="다른 랭킹" side={null}>
        <p>표</p>
      </SideColumns>,
    );
    expect(container.querySelector(".isg-cols__side")?.children).toHaveLength(0);
  });
});
