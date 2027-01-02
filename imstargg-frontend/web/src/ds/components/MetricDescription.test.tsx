import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataTable, DetailItem, DetailList, SortHeader } from "./DataTable";
import { KeyCell, KeyStrip } from "./KeyMetric";
import { MetricDescription } from "./MetricDescription";

const TEXT = "전투 100판에 이 브롤러가 나온 횟수예요.";
const shown = () => screen.queryByRole("tooltip")?.textContent ?? null;

describe("MetricDescription", () => {
  it("얹으면 뜨고, 나가면 닫힌다. 떠 있는 동안 물음표가 글을 가리킨다", async () => {
    const user = userEvent.setup();
    render(<MetricDescription metric="픽률" text={TEXT} />);
    const button = screen.getByRole("button", { name: "픽률 설명" });
    expect(shown()).toBeNull();
    await user.hover(button);
    await waitFor(() => expect(shown()).toBe(TEXT));
    expect(button).toHaveAccessibleDescription(TEXT);
    expect(button).toHaveAttribute("data-open", "true");
    await user.unhover(button);
    // 물음표와 상자 사이를 벗어나야 닫힌다.
    fireEvent.pointerMove(document.body, { clientX: 500, clientY: 500 });
    await waitFor(() => expect(shown()).toBeNull());
  });

  it("키보드로 가면 뜨고 Esc 로 닫힌다", async () => {
    const user = userEvent.setup();
    render(<MetricDescription metric="픽률" text={TEXT} />);
    await user.tab();
    expect(screen.getByRole("button")).toHaveFocus();
    await waitFor(() => expect(shown()).toBe(TEXT));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(shown()).toBeNull());
  });

  it("손가락으로 누르면 뜨고, 다른 곳을 누르면 닫힌다", async () => {
    const user = userEvent.setup();
    render(
      <>
        <MetricDescription metric="픽률" text={TEXT} />
        <p>바깥</p>
      </>,
    );
    await user.pointer({ keys: "[TouchA]", target: screen.getByRole("button") });
    await waitFor(() => expect(shown()).toBe(TEXT));
    await user.pointer({ keys: "[TouchA]", target: screen.getByText("바깥") });
    await waitFor(() => expect(shown()).toBeNull());
  });
});

describe("지표 이름에 설명을 붙이는 자리", () => {
  it("정렬 머리: 정렬 버튼의 이름은 그대로이고, 물음표를 눌러도 정렬되지 않는다", async () => {
    const user = userEvent.setup();
    const onSort = vi.fn();
    render(
      <DataTable aria-label="표">
        <thead>
          <tr>
            <SortHeader sortKey="pickRate" sort={null} onSort={onSort} description={TEXT}>
              픽률
            </SortHeader>
            <SortHeader sortKey="winRate" sort={null} onSort={onSort}>
              승률
            </SortHeader>
          </tr>
        </thead>
      </DataTable>,
    );
    const button = screen.getByRole("button", { name: "픽률 설명" });
    expect(button.previousElementSibling).toBe(screen.getByRole("button", { name: "픽률" }));
    // 칸마다 읽히는 열 이름은 지표 이름뿐이다.
    expect(screen.getAllByRole("columnheader").map((th) => th.getAttribute("aria-label"))).toEqual(["픽률", null]);
    await user.click(button);
    expect(onSort).not.toHaveBeenCalled();
    await waitFor(() => expect(shown()).toBe(TEXT));
    expect(screen.queryByRole("button", { name: "승률 설명" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "픽률" }));
    expect(onSort).toHaveBeenCalledWith({ key: "pickRate", order: "descending" });
  });

  it("펼친 항목과 지표 칸: 이름 뒤에 물음표를 둔다", () => {
    render(
      <>
        <DetailList>
          <DetailItem term="밴률" description="밴">
            10%
          </DetailItem>
          <DetailItem term="전투">12</DetailItem>
        </DetailList>
        <KeyStrip>
          <KeyCell label="픽률" description={TEXT} value="12.6%" />
          <KeyCell label="승률" value="47.4%" />
        </KeyStrip>
      </>,
    );
    expect(screen.getAllByRole("button").map((b) => [b.getAttribute("aria-label"), b.parentElement?.tagName, b.parentElement?.textContent])).toEqual([
      ["밴률 설명", "DT", "밴률"],
      ["픽률 설명", "DT", "픽률"],
    ]);
  });
});
