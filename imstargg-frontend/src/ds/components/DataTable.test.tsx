import { useState, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrawlerAvatar } from "./BrawlerAvatar";
import {
  DataTable,
  DetailItem,
  DetailList,
  NameCell,
  RankCell,
  SortHeader,
  TableNoValue,
  TablePins,
  TableRole,
  TableRoleName,
  TableRow,
  ToggleHeader,
  nextSortOrder,
  type TableSort,
} from "./DataTable";
import { ItemSlots, ItemSlotsButton } from "./ItemSlots";

const COLT = "https://cdn.test/brawlers/colt.png";
const ROLE_ICON = "/assets/icon_class_damage.svg";

/* Vitest 의 pages 라우터 Link 는 대기가 없다: 프레임워크 경계인 useLinkStatus 만 바꿔 쪽 이동 대기를 본다(LinkPending.test). */
const linkStatus = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/link")>()),
  useLinkStatus: () => linkStatus,
}));

beforeEach(() => {
  linkStatus.pending = false;
});

/** tr · td 부품은 표 안에서만 그린다(밖에 두면 React 가 DOM 중첩 경고를 낸다). */
function inBody(rows: ReactNode) {
  return (
    <DataTable aria-label="시험 표">
      <tbody>{rows}</tbody>
    </DataTable>
  );
}

describe("DataTable — 감싸개", () => {
  it("div.isg-table-wrap 안에 table.isg-table 을 두고 표 속성을 table 에 넘긴다", () => {
    const { container } = render(
      <DataTable aria-label="브롤러 티어 목록">
        <tbody />
      </DataTable>,
    );
    const table = screen.getByRole("table", { name: "브롤러 티어 목록" });
    expect(table).toHaveClass("isg-table");
    expect(table.className).toBe("isg-table");
    expect(table).not.toHaveAttribute("aria-busy");
    expect(table).not.toHaveAttribute("data-shape");
    const wrap = container.firstElementChild;
    expect(wrap?.tagName.toLowerCase()).toBe("div");
    expect(wrap).toHaveClass("isg-table-wrap");
    expect(wrap?.firstElementChild).toBe(table);
  });

  it("열 폭은 layout 이 수식어로 정하고, 필터를 바꾸는 동안은 aria-busy=true", () => {
    render(
      <DataTable aria-labelledby="t" layout="fixed" busy>
        <tbody />
      </DataTable>,
    );
    const table = screen.getByRole("table");
    expect(table).toHaveClass("isg-table", "isg-table--fixed");
    expect(table).toHaveAttribute("aria-busy", "true");
    expect(table).toHaveAttribute("aria-labelledby", "t");
  });
});

describe("nextSortOrder — README 순서", () => {
  it("쉬는 열은 내림차순부터, 그 뒤로 오름차순 · 내림차순을 오간다", () => {
    expect(nextSortOrder(null)).toBe("descending");
    expect(nextSortOrder("descending")).toBe("ascending");
    expect(nextSortOrder("ascending")).toBe("descending");
  });
});

type Key = "tier" | "winRate" | "pickRate" | "rarity";

function SortHarness({ initial, onSort }: { initial: TableSort<Key>; onSort: (next: TableSort<Key>) => void }) {
  const [sort, setSort] = useState(initial);
  const handle = (next: TableSort<Key>) => {
    onSort(next);
    setSort(next);
  };
  return (
    <DataTable aria-label="브롤러 티어 목록">
      <thead>
        <tr>
          <th className="isg-col-name" scope="col">
            브롤러
          </th>
          <SortHeader className="isg-col-tier" sortKey="tier" sort={sort} onSort={handle}>
            티어
          </SortHeader>
          <SortHeader className="isg-col-num isg-num" sortKey="winRate" sort={sort} onSort={handle}>
            승률
          </SortHeader>
          <SortHeader className="isg-col-num isg-num" sortKey="pickRate" sort={sort} onSort={handle}>
            픽률
          </SortHeader>
        </tr>
      </thead>
      <tbody />
    </DataTable>
  );
}

describe("SortHeader — 정렬 머리", () => {
  it("th[scope=col] 안의 button.isg-table__sort: 글자 + 쉬는 화살표 · 방향 화살표(읽히지 않음)", () => {
    render(<SortHarness initial={{ key: "tier", order: "descending" }} onSort={() => {}} />);
    const button = screen.getByRole("button", { name: "승률" });
    expect(button).toHaveClass("isg-table__sort");
    expect(button).toHaveAttribute("type", "button");
    const th = button.closest("th");
    expect(th).toHaveAttribute("scope", "col");
    expect(th).toHaveClass("isg-col-num", "isg-num");
    expect(th?.firstElementChild).toBe(button);
    const icons = button.querySelectorAll("svg");
    expect(icons).toHaveLength(2);
    expect(icons[0]).toHaveClass("isg-icon", "isg-icon--sm", "isg-table__sort-idle", "lucide-chevrons-up-down");
    expect(icons[1]).toHaveClass("isg-icon", "isg-icon--sm", "isg-table__sort-on", "lucide-chevron-down");
    for (const icon of icons) expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  it("정렬 중인 열만 aria-sort, 쉬는 열은 속성 자체가 없다('none' 도 CSS 에서 정렬 중으로 보인다)", () => {
    render(<SortHarness initial={{ key: "tier", order: "descending" }} onSort={() => {}} />);
    expect(screen.getByRole("columnheader", { name: "티어" })).toHaveAttribute("aria-sort", "descending");
    expect(screen.getByRole("columnheader", { name: "승률" })).not.toHaveAttribute("aria-sort");
    expect(screen.getByRole("columnheader", { name: "픽률" })).not.toHaveAttribute("aria-sort");
    const plain = screen.getByRole("columnheader", { name: "브롤러" });
    expect(plain).not.toHaveAttribute("aria-sort");
    expect(within(plain).queryByRole("button")).toBeNull();
  });

  it("누르면 onSort 로 다음 방향을 알리고 aria-sort 가 내림차순 → 오름차순 → 내림차순으로 돈다", async () => {
    const user = userEvent.setup();
    const onSort = vi.fn();
    render(<SortHarness initial={{ key: "tier", order: "descending" }} onSort={onSort} />);
    const win = screen.getByRole("columnheader", { name: "승률" });
    const tier = screen.getByRole("columnheader", { name: "티어" });

    await user.click(within(win).getByRole("button"));
    expect(onSort).toHaveBeenLastCalledWith({ key: "winRate", order: "descending" });
    expect(win).toHaveAttribute("aria-sort", "descending");
    expect(tier).not.toHaveAttribute("aria-sort");

    await user.click(within(win).getByRole("button"));
    expect(onSort).toHaveBeenLastCalledWith({ key: "winRate", order: "ascending" });
    expect(win).toHaveAttribute("aria-sort", "ascending");

    await user.click(within(win).getByRole("button"));
    expect(onSort).toHaveBeenLastCalledWith({ key: "winRate", order: "descending" });
    expect(win).toHaveAttribute("aria-sort", "descending");
    expect(onSort).toHaveBeenCalledTimes(3);
  });

  it("오름차순으로 정렬된 열을 누르면 내림차순, 다른 열로 옮기면 그 열은 다시 내림차순부터", async () => {
    const user = userEvent.setup();
    const onSort = vi.fn();
    render(<SortHarness initial={{ key: "tier", order: "ascending" }} onSort={onSort} />);
    await user.click(screen.getByRole("button", { name: "티어" }));
    expect(onSort).toHaveBeenLastCalledWith({ key: "tier", order: "descending" });
    await user.click(screen.getByRole("button", { name: "티어" }));
    expect(onSort).toHaveBeenLastCalledWith({ key: "tier", order: "ascending" });
    await user.click(screen.getByRole("button", { name: "픽률" }));
    expect(onSort).toHaveBeenLastCalledWith({ key: "pickRate", order: "descending" });
    expect(screen.getByRole("columnheader", { name: "티어" })).not.toHaveAttribute("aria-sort");
  });

  it("키보드: Tab 으로 정렬 버튼에 닿고 Enter · Space 로 정렬한다", async () => {
    const user = userEvent.setup();
    const onSort = vi.fn();
    render(<SortHarness initial={{ key: "tier", order: "descending" }} onSort={onSort} />);
    await user.tab();
    expect(screen.getByRole("button", { name: "티어" })).toHaveFocus();
    await user.tab();
    await user.tab();
    const pick = screen.getByRole("button", { name: "픽률" });
    expect(pick).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onSort).toHaveBeenLastCalledWith({ key: "pickRate", order: "descending" });
    await user.keyboard(" ");
    expect(onSort).toHaveBeenLastCalledWith({ key: "pickRate", order: "ascending" });
    expect(screen.getByRole("columnheader", { name: "픽률" })).toHaveAttribute("aria-sort", "ascending");
  });

  it("열이 없는 기준(희귀도 등)으로 정렬 중이면 모든 머리가 쉬는 화살표다", () => {
    render(<SortHarness initial={{ key: "rarity", order: "descending" }} onSort={() => {}} />);
    for (const name of ["티어", "승률", "픽률"]) {
      expect(screen.getByRole("columnheader", { name })).not.toHaveAttribute("aria-sort");
    }
  });
});

describe("ToggleHeader — 펼침 단추 열 머리", () => {
  it("th.isg-col-toggle[scope=col] 안에 isg-sr '더 보기' 만 둔다", () => {
    render(
      <DataTable aria-label="표">
        <thead>
          <tr>
            <ToggleHeader />
          </tr>
        </thead>
      </DataTable>,
    );
    const th = screen.getByRole("columnheader", { name: "더 보기" });
    expect(th).toHaveClass("isg-col-toggle");
    expect(th).toHaveAttribute("scope", "col");
    expect(th.children).toHaveLength(1);
    expect(th.firstElementChild).toHaveClass("isg-sr");
  });
});

describe("TableRow · NameCell — 행 전체 링크", () => {
  it("tr.isg-table__row, 이번 시즌 전투가 없는 행은 data-dim", () => {
    render(
      inBody(
        <>
          <TableRow>
            <td>콜트</td>
          </TableRow>
          <TableRow dim>
            <td>8비트</td>
          </TableRow>
        </>,
      ),
    );
    const [first, second] = screen.getAllByRole("row");
    expect(first).toHaveClass("isg-table__row");
    expect(first).not.toHaveAttribute("data-dim");
    expect(second).toHaveClass("isg-table__row");
    expect(second).toHaveAttribute("data-dim");
  });

  it("이름 칸: isg-table__who(얼굴 · 이름 · 작은 줄) 뒤에 행을 덮는 빈 링크 a.isg-table__link[aria-label=이름]", () => {
    render(
      inBody(
        <TableRow>
          <NameCell
            href="/brawlers/16000001"
            name="콜트"
            avatar={<BrawlerAvatar name="콜트" rarity="rare" imageUrl={COLT} decorative />}
            sub={<TableRole name="대미지 딜러" src={ROLE_ICON} />}
          />
        </TableRow>,
      ),
    );
    const cell = screen.getByRole("cell");
    const [who, link] = Array.from(cell.children);
    expect(who).toHaveClass("isg-table__who");
    expect(who.firstElementChild).toHaveClass("isg-avatar");
    expect(who.querySelector(".isg-avatar__img")).toHaveAttribute("alt", "");
    const name = who.querySelector(":scope > .isg-table__name");
    expect(name?.querySelector(":scope > .isg-table__title")?.textContent).toBe("콜트");
    expect(name?.querySelector(":scope > .isg-table__sub")).toContainElement(
      screen.getByRole("img", { name: "대미지 딜러" }),
    );

    expect(link).toBe(screen.getByRole("link", { name: "콜트" }));
    expect(link).toHaveClass("isg-table__link");
    expect(link).toHaveAttribute("href", "/brawlers/16000001");
    expect(link.childNodes).toHaveLength(0);
  });

  it("쪽 이동 대기 중이면 행 링크 안에 빈 표지 span.isg-pending[aria-hidden] 하나, 링크 이름 · 누를 영역은 그대로", () => {
    linkStatus.pending = true;
    render(
      inBody(
        <TableRow>
          <NameCell href="/brawlers/16000001" name="콜트" />
          <td className="isg-num">142</td>
        </TableRow>,
      ),
    );
    const link = screen.getByRole("link", { name: "콜트" });
    expect(link).toHaveClass("isg-table__link");
    expect(link.children).toHaveLength(1);
    const marker = link.firstElementChild!;
    expect(marker.tagName.toLowerCase()).toBe("span");
    expect(marker).toHaveClass("isg-pending");
    expect(marker).toHaveAttribute("aria-hidden", "true");
    expect(link.textContent).toBe("");
    // 표지는 행 링크 안에만 있다(행의 다른 칸에는 없다)
    expect(screen.getByRole("row").querySelectorAll(".isg-pending")).toHaveLength(1);
  });

  it("작은 줄이 없으면 isg-table__sub 를 그리지 않고, 이름 글자는 일치 표시(mark)로 바꿀 수 있다", () => {
    const { container } = render(
      inBody(
        <TableRow>
          <NameCell
            href="/players/%232YQ8L0CC"
            name="콜트러버"
            title={
              <>
                <mark>콜트</mark>러버
              </>
            }
          />
        </TableRow>,
      ),
    );
    expect(container.querySelector(".isg-table__sub")).toBeNull();
    const title = container.querySelector(".isg-table__title");
    expect(title?.querySelector("mark")?.textContent).toBe("콜트");
    expect(screen.getByRole("link", { name: "콜트러버" })).toHaveAttribute("href", "/players/%232YQ8L0CC");
  });

  it("subMobileOnly 면 작은 줄에 isg-table__sub-mobile 을 더한다(744 이상은 같은 값의 열이 보인다)", () => {
    render(
      inBody(
        <>
          <TableRow>
            <NameCell href="/players/%232YQ8L0CC" name="콜트러버" sub="하늘 모임" subMobileOnly />
          </TableRow>
          <TableRow>
            <NameCell href="/clubs/%23Q0YL8P2GC" name="하늘 모임" sub="#Q0YL8P2GC" />
          </TableRow>
        </>,
      ),
    );
    const [player, club] = screen.getAllByRole("row");
    expect(within(player).getByText("하늘 모임")).toHaveClass("isg-table__sub", "isg-table__sub-mobile");
    expect(within(club).getByText("#Q0YL8P2GC")).not.toHaveClass("isg-table__sub-mobile");
  });

  it("행 링크는 키보드로 닿고, 안쪽 빌드 버튼은 링크 밖의 따로 누르는 대상이다", async () => {
    const user = userEvent.setup();
    const onBuild = vi.fn();
    render(
      inBody(
        <TableRow>
          <NameCell href="/brawlers/16000001" name="콜트" />
          <td className="isg-num">142</td>
          <td className="isg-col-desktop">
            <ItemSlotsButton label="콜트 빌드 정보" onClick={onBuild}>
              <ItemSlots size="sm" gadgets={[{ imageUrl: null, owned: true }]} />
            </ItemSlotsButton>
          </td>
        </TableRow>,
      ),
    );
    const row = screen.getByRole("row");
    const link = screen.getByRole("link", { name: "콜트" });
    const build = screen.getByRole("button", { name: "콜트 빌드 정보" });
    // 링크는 비어 있는 덮개라 안쪽 버튼을 감싸지 않는다(CSS 가 행 안의 다른 a · button 을 링크 위에 올린다)
    expect(link.contains(build)).toBe(false);
    expect(row).toContainElement(link);
    expect(row).toContainElement(build);

    await user.tab();
    expect(link).toHaveFocus();
    await user.tab();
    expect(build).toHaveFocus();

    await user.click(build);
    expect(onBuild).toHaveBeenCalledTimes(1);
  });
});

describe("RankCell — 랭킹의 순위 칸", () => {
  it("1 · 2 · 3 은 티어 배지와 같은 명도 배지이고 '1위' 로 읽힌다", () => {
    render(inBody([1, 2, 3].map((rank) => <tr key={rank}><RankCell rank={rank} change={0} /></tr>)));
    const badges = ["1위", "2위", "3위"].map((name) => screen.getByRole("img", { name }));
    expect(badges.map((b) => b.className)).toEqual(["isg-tier isg-tier--s", "isg-tier isg-tier--a", "isg-tier isg-tier--b"]);
    expect(badges.map((b) => b.textContent)).toEqual(["1", "2", "3"]);
    for (const b of badges) expect(b.closest("td")).toHaveClass("isg-table__rank", "isg-col-rank");
  });

  it("4위부터는 숫자이고, 변동은 바뀐 줄에만 그 아래 선다", () => {
    const { container } = render(
      inBody([
        <tr key="4"><RankCell rank={4} change={2} /></tr>,
        <tr key="5"><RankCell rank={5} change={0} /></tr>,
        <tr key="6"><RankCell rank={6} change="new" /></tr>,
      ]),
    );
    expect(screen.queryByRole("img")).toBeNull();
    const cells = Array.from(container.querySelectorAll("td > .isg-rank"));
    expect(cells.map((c) => c.firstElementChild?.textContent)).toEqual(["4", "5", "6"]);
    expect(cells.map((c) => c.querySelector(".isg-delta [aria-hidden]")?.textContent ?? null)).toEqual(["▲2", null, "신규"]);
  });
});

describe("TableRoleName — 역할 그림과 이름", () => {
  it("이름은 글자로 읽히고 그림은 꾸밈이다. 마우스를 올리면 이름이 뜬다(title)", () => {
    const { container } = render(<TableRoleName name="탱커" src={ROLE_ICON} />);
    const root = container.querySelector(".isg-table__rolename")!;
    expect(root).toHaveAttribute("title", "탱커");
    expect(root.querySelector("img.isg-mark.isg-table__role")).toHaveAttribute("alt", "");
    expect(root.querySelector(".isg-table__role-name")).toHaveTextContent("탱커");
  });

  it("역할 그림이 없으면 이름만 남는다", () => {
    const { container } = render(<TableRoleName name="탱커" src={null} />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("탱커")).toBeInTheDocument();
  });
});

describe("TableRole · TableNoValue", () => {
  it("역할 아이콘은 img.isg-mark.isg-table__role, 역할 이름이 alt 와 title", () => {
    render(<TableRole name="탱커" src={ROLE_ICON} />);
    const img = screen.getByRole("img", { name: "탱커" });
    expect(img).toHaveClass("isg-mark", "isg-table__role");
    expect(img).toHaveAttribute("title", "탱커");
    expect(img).toHaveAttribute("src", ROLE_ICON);
  });

  it("역할 아이콘이 깨지면 img 를 뺀다", () => {
    render(<TableRole name="탱커" src={ROLE_ICON} />);
    fireEvent.error(screen.getByRole("img", { name: "탱커" }));
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("없는 값은 보이는 '–'(읽히지 않음) + 읽히는 '기록 없음'", () => {
    const { container } = render(
      inBody(
        <TableRow>
          <td className="isg-num">
            <TableNoValue />
          </td>
        </TableRow>,
      ),
    );
    const cell = container.querySelector("td")!;
    const [dash, sr] = Array.from(cell.children);
    expect(dash.textContent).toBe("–");
    expect(dash).toHaveAttribute("aria-hidden", "true");
    expect(sr.textContent).toBe("기록 없음");
    expect(sr).toHaveClass("isg-sr");
  });
});

describe("DetailList — 펼친 행의 숨은 열 값", () => {
  it("dl.isg-table__dl 안에 dt · dd 묶음, 두 칸을 다 쓰는 값은 isg-table__dl-full", () => {
    const { container } = render(
      <DetailList>
        <DetailItem term="전투">120,640</DetailItem>
        <DetailItem term="빌드" full>
          칸 줄
        </DetailItem>
      </DetailList>,
    );
    const dl = container.querySelector("dl");
    expect(dl).toHaveClass("isg-table__dl");
    const [battles, build] = Array.from(dl!.children);
    expect(battles.tagName.toLowerCase()).toBe("div");
    expect(battles).not.toHaveClass("isg-table__dl-full");
    expect(battles.querySelector("dt")?.textContent).toBe("전투");
    expect(battles.querySelector("dd")?.textContent).toBe("120,640");
    expect(build).toHaveClass("isg-table__dl-full");
    expect(build.querySelector("dt")?.textContent).toBe("빌드");
  });
});

describe("TablePins — 브롤러 묶음 칸", () => {
  const pins = [
    { href: "/brawlers/16000002", name: "불", imageUrl: "https://cdn.test/pins/bull.png" },
    { href: "/brawlers/16000018", name: "대릴", imageUrl: null },
    { href: "/brawlers/16000010", name: "엘 프리모", imageUrl: "https://cdn.test/pins/primo.png" },
    { href: "/brawlers/16000011", name: "모티스", imageUrl: null },
  ];

  it("펼친 행: 핀 + 이름 글자 링크를 셋까지, 링크마다 그 브롤러 상세로 간다", () => {
    const { container } = render(<TablePins pins={pins} />);
    const group = container.firstElementChild;
    expect(group).toHaveClass("isg-table__pins");
    expect(group).not.toHaveClass("isg-table__pins--bare");
    const links = screen.getAllByRole("link");
    // 핀 그림이 없으면 첫 글자 판(읽히지 않음)이 그림 자리에 선다
    expect(links.map((a) => a.textContent)).toEqual(["불", "대대릴", "엘 프리모"]);
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/brawlers/16000002", "/brawlers/16000018", "/brawlers/16000010"]);
    for (const link of links) {
      expect(link).toHaveClass("isg-table__pin");
      expect(link).not.toHaveAttribute("aria-label");
      expect(link).not.toHaveAttribute("title");
      const avatar = link.firstElementChild;
      expect(avatar).toHaveClass("isg-avatar", "isg-avatar--24", "isg-avatar--pin");
    }
    expect(screen.getByRole("link", { name: "불" }).querySelector("img")).toHaveAttribute("alt", "");
    expect(screen.getByRole("link", { name: "대릴" })).toBeInTheDocument();
  });

  it("데스크탑 묶음 열(bare): 핀만, 이름은 aria-label 과 title", () => {
    const { container } = render(<TablePins pins={pins.slice(0, 2)} bare />);
    expect(container.firstElementChild).toHaveClass("isg-table__pins", "isg-table__pins--bare");
    const bull = screen.getByRole("link", { name: "불" });
    expect(bull).toHaveAttribute("title", "불");
    expect(bull).toHaveClass("isg-table__pin");
    expect(bull.textContent).toBe("");
    expect(bull.querySelector("img")).toHaveAttribute("alt", "");
    expect(screen.getByRole("link", { name: "대릴" })).toHaveAttribute("title", "대릴");
  });

  it("묶음이 비면 펼친 행은 '데이터가 부족해요' 글자", () => {
    const { container } = render(<TablePins pins={[]} />);
    const empty = container.firstElementChild;
    expect(empty?.tagName.toLowerCase()).toBe("span");
    expect(empty).toHaveClass("isg-table__empty");
    expect(empty).not.toHaveClass("isg-table__hint");
    expect(empty?.textContent).toBe("데이터가 부족해요");
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("묶음이 비면 데스크탑 칸(bare)은 circle-dashed 아이콘 하나, 문구는 aria-label · title", () => {
    render(<TablePins pins={[]} bare />);
    const hint = screen.getByRole("img", { name: "데이터가 부족해요" });
    expect(hint.tagName.toLowerCase()).toBe("span");
    expect(hint).toHaveClass("isg-table__empty", "isg-table__hint");
    expect(hint).toHaveAttribute("title", "데이터가 부족해요");
    const icon = hint.querySelector("svg");
    expect(icon).toHaveClass("isg-icon", "lucide-circle-dashed");
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(hint.textContent).toBe("");
  });
});
