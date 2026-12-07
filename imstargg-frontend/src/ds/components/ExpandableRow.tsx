"use client";

import { useId, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";

export type ExpandableRowProps = Omit<ComponentPropsWithoutRef<"tr">, "children" | "data-dim"> & {
  /** 펼침 단추의 이름(README: "이름 더 보기"). */
  toggleLabel: string;
  /** 펼침 행 칸의 colspan: 1024 미만에서 보이는 열 수(펼침 열 포함). 숨는 열까지 세면 표가 좁아진다. */
  colSpan: number;
  /** 펼친 행의 내용(`DetailList`). 처음 펼칠 때 그리고, 그 뒤로는 접어도 남긴다. */
  detail: ReactNode;
  /** 펼침 열 앞의 칸들(이름 칸 · 숫자 칸 · 1024 미만에서 숨는 칸). */
  children: ReactNode;
  /** 이번 시즌 전투가 없는 행: `data-dim`. */
  dim?: boolean;
  defaultExpanded?: boolean;
  /** 펼치고 접을 때마다(예: 처음 펼칠 때 불러오기). */
  onExpandedChange?: (expanded: boolean) => void;
};

/**
 * 1024 미만에서 숨는 열이 있는 표의 행(README DataTable): `tr.isg-table__row` 끝 칸에 펼침 단추
 * `button.isg-table__toggle[aria-expanded][aria-controls]`, 바로 뒤에 `tr.isg-table__detail[id][hidden]`.
 * 단추와 펼침 행의 id · hidden 을 한 곳에서 묶으려고 상태를 이 부품이 가진다. 1024 이상은 CSS 가 둘 다 숨긴다.
 * 나머지 tr 속성(클래스 · data-* · style)은 본 행에 단다.
 */
export function ExpandableRow({
  toggleLabel,
  colSpan,
  detail,
  children,
  dim,
  defaultExpanded = false,
  onExpandedChange,
  className,
  ...rest
}: ExpandableRowProps) {
  const detailId = useId();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [rendered, setRendered] = useState(defaultExpanded);

  const toggle = () => {
    const next = !expanded;
    setExpanded(next);
    if (next) setRendered(true);
    onExpandedChange?.(next);
  };

  return (
    <>
      <tr {...rest} className={clsx("isg-table__row", className)} data-dim={dim ? "" : undefined}>
        {children}
        <td className="isg-col-toggle">
          <button
            className="isg-table__toggle"
            type="button"
            aria-label={toggleLabel}
            aria-expanded={expanded}
            aria-controls={detailId}
            onClick={toggle}
          >
            <ChevronDown className="isg-icon" aria-hidden="true" />
          </button>
        </td>
      </tr>
      <tr className="isg-table__detail" id={detailId} hidden={!expanded}>
        <td colSpan={colSpan}>{rendered ? detail : null}</td>
      </tr>
    </>
  );
}
