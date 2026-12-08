import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataTable, DetailItem, DetailList, NameCell } from "./DataTable";
import { ExpandableRow } from "./ExpandableRow";

function Detail({ battles }: { battles: string }) {
  return (
    <DetailList>
      <DetailItem term="전투">{battles}</DetailItem>
    </DetailList>
  );
}

function renderRows(onColt?: (expanded: boolean) => void, defaultExpanded?: boolean) {
  return render(
    <DataTable aria-label="브롤러 티어 목록">
      <tbody>
        <ExpandableRow
          toggleLabel="콜트 더 보기"
          colSpan={5}
          detail={<Detail battles="120,640" />}
          onExpandedChange={onColt}
          defaultExpanded={defaultExpanded}
        >
          <NameCell href="/brawlers/16000001" name="콜트" />
          <td className="isg-num">55.8%</td>
        </ExpandableRow>
        <ExpandableRow toggleLabel="파이퍼 더 보기" colSpan={5} detail={<Detail battles="98,212" />} dim>
          <NameCell href="/brawlers/16000015" name="파이퍼" />
          <td className="isg-num">54.9%</td>
        </ExpandableRow>
      </tbody>
    </DataTable>,
  );
}

function detailOf(toggle: HTMLElement) {
  const id = toggle.getAttribute("aria-controls");
  expect(id).toBeTruthy();
  return document.getElementById(id!)!;
}

describe("ExpandableRow — 펼침 단추와 펼침 행", () => {
  it("행 끝 칸 td.isg-col-toggle 의 button.isg-table__toggle 이 바로 뒤 tr.isg-table__detail[hidden] 을 가리킨다", () => {
    renderRows();
    const toggle = screen.getByRole("button", { name: "콜트 더 보기" });
    expect(toggle).toHaveClass("isg-table__toggle");
    expect(toggle).toHaveAttribute("type", "button");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    const icon = toggle.querySelector("svg");
    expect(icon).toHaveClass("isg-icon", "lucide-chevron-down");
    expect(icon).toHaveAttribute("aria-hidden", "true");

    const cell = toggle.parentElement!;
    expect(cell.tagName.toLowerCase()).toBe("td");
    expect(cell).toHaveClass("isg-col-toggle");
    const row = cell.parentElement!;
    expect(row.tagName.toLowerCase()).toBe("tr");
    expect(row).toHaveClass("isg-table__row");
    expect(row.lastElementChild).toBe(cell);

    const detail = detailOf(toggle);
    expect(detail.tagName.toLowerCase()).toBe("tr");
    expect(detail).toHaveClass("isg-table__detail");
    expect(row.nextElementSibling).toBe(detail);
    expect(detail).toHaveAttribute("hidden");
    expect(detail).not.toBeVisible();
    const td = detail.firstElementChild!;
    expect(td.tagName.toLowerCase()).toBe("td");
    expect(td).toHaveAttribute("colspan", "5");
    // 펼치기 전에는 내용을 그리지 않는다(처음 펼칠 때 불러오는 내용이 미리 돌지 않게)
    expect(td.childNodes).toHaveLength(0);
  });

  it("누르면 aria-expanded 가 바뀌고 펼침 행이 보였다 숨는다, 바뀔 때마다 onExpandedChange", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderRows(onChange);
    const toggle = screen.getByRole("button", { name: "콜트 더 보기" });
    const detail = detailOf(toggle);

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(detail).not.toHaveAttribute("hidden");
    expect(detail).toBeVisible();
    expect(detail.querySelector(".isg-table__dl")).toHaveTextContent("120,640");
    expect(onChange).toHaveBeenLastCalledWith(true);

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(detail).toHaveAttribute("hidden");
    expect(onChange).toHaveBeenLastCalledWith(false);
    expect(onChange).toHaveBeenCalledTimes(2);
    // 한 번 펼친 내용은 접어도 남긴다(다시 펼칠 때 새로 불러오지 않게)
    expect(detail.querySelector(".isg-table__dl")).toBeInTheDocument();
  });

  it("행마다 따로 펼치고, 펼침 행 id 가 서로 다르다", async () => {
    const user = userEvent.setup();
    renderRows();
    const colt = screen.getByRole("button", { name: "콜트 더 보기" });
    const piper = screen.getByRole("button", { name: "파이퍼 더 보기" });
    expect(colt.getAttribute("aria-controls")).not.toBe(piper.getAttribute("aria-controls"));
    await user.click(piper);
    expect(piper).toHaveAttribute("aria-expanded", "true");
    expect(colt).toHaveAttribute("aria-expanded", "false");
    expect(detailOf(colt)).toHaveAttribute("hidden");
    expect(detailOf(piper)).toBeVisible();
  });

  it("키보드: 행 링크 → 펼침 단추 차례로 닿고 Enter · Space 로 펼치고 접는다", async () => {
    const user = userEvent.setup();
    renderRows();
    await user.tab();
    expect(screen.getByRole("link", { name: "콜트" })).toHaveFocus();
    await user.tab();
    const toggle = screen.getByRole("button", { name: "콜트 더 보기" });
    expect(toggle).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await user.keyboard(" ");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.tab();
    expect(screen.getByRole("link", { name: "파이퍼" })).toHaveFocus();
  });

  it("defaultExpanded 면 펼친 채로 시작한다", () => {
    renderRows(undefined, true);
    const toggle = screen.getByRole("button", { name: "콜트 더 보기" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(detailOf(toggle)).toBeVisible();
    expect(detailOf(toggle)).toHaveTextContent("120,640");
  });

  it("이번 시즌 전투가 없는 행은 data-dim", () => {
    renderRows();
    const piperRow = screen.getByRole("button", { name: "파이퍼 더 보기" }).closest("tr");
    expect(piperRow).toHaveAttribute("data-dim");
    const coltRow = screen.getByRole("button", { name: "콜트 더 보기" }).closest("tr");
    expect(coltRow).not.toHaveAttribute("data-dim");
  });

  it("나머지 행 속성(클래스 · data-* · style)은 펼침 행이 아니라 본 행에 단다", () => {
    render(
      <DataTable aria-label="표">
        <tbody>
          <ExpandableRow
            toggleLabel="콜트 더 보기"
            colSpan={4}
            detail={null}
            className="isg-move"
            data-key="16000001"
            style={{ ["--move-y" as string]: "-48px" }}
          >
            <NameCell href="/brawlers/16000001" name="콜트" />
          </ExpandableRow>
        </tbody>
      </DataTable>,
    );
    const row = screen.getByRole("button", { name: "콜트 더 보기" }).closest("tr")!;
    expect(row).toHaveClass("isg-table__row", "isg-move");
    expect(row).toHaveAttribute("data-key", "16000001");
    expect(row.style.getPropertyValue("--move-y")).toBe("-48px");
    const detail = row.nextElementSibling!;
    expect(detail).toHaveClass("isg-table__detail");
    expect(detail).not.toHaveClass("isg-move");
    expect(detail).not.toHaveAttribute("data-key");
  });
});
