import type { ComponentPropsWithoutRef, ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import { LinkPending } from "./LinkPending";

export type TabsProps = Omit<ComponentPropsWithoutRef<"nav">, "aria-label"> & {
  /** 탭 묶음의 이름(nav aria-label). */
  label: string;
};

/** 같은 대상의 다른 보기로 옮기는 페이지 탭(README Tabs): `nav.isg-tabs[aria-label]` 안에 Tab 을 2–4개. */
export function Tabs({ label, className, children, ...rest }: TabsProps) {
  return (
    <nav {...rest} className={clsx("isg-tabs", className)} aria-label={label}>
      {children}
    </nav>
  );
}

/** 탭 아래 목록만 거르는 셀렉트가 하나뿐일 때의 탭 줄(README): Tabs 와 FilterBar 를 차례로 둔다. 셀렉트는 줄의 오른쪽 끝에 선다. */
export function TabRow({ children }: { children: ReactNode }) {
  return <div className="isg-tabrow">{children}</div>;
}

export type TabProps = {
  /** 탭의 주소. 쪽 안 목차는 앵커(`#matchups`). */
  href: string;
  /** 탭 이름(짧은 명사). 굵은 글자 폭을 미리 잡는 data-label 에도 쓴다. */
  label: string;
  /** 덧붙임(`isg-tabs__count`, 예: 107/108). */
  count?: ReactNode;
  /** 지금 탭: 주소 탭은 "page", 쪽 안 목차의 지금 보는 자리는 "location". 지금 탭은 부르는 쪽이 정한다. */
  current?: "page" | "location";
  className?: string;
};

/**
 * 탭 하나 `a.isg-tabs__tab`: 이름 `span.isg-tabs__name[data-label]`, 덧붙임 `span.isg-tabs__count`.
 * 주소가 다른 탭은 next/link 이고 다음 쪽을 기다리는 동안 대기 표지(`LinkPending`)를 품는다. 쪽 안 앵커는 그냥 a 다(대기 없음).
 */
export function Tab({ href, label, count, current, className }: TabProps) {
  const content = (
    <>
      <span className="isg-tabs__name" data-label={label}>
        {label}
      </span>
      {count != null ? (
        <>
          {" "}
          <span className="isg-tabs__count">{count}</span>
        </>
      ) : null}
    </>
  );
  const props = { className: clsx("isg-tabs__tab", className), "aria-current": current };
  return href.startsWith("#") ? (
    <a href={href} {...props}>
      {content}
    </a>
  ) : (
    <Link href={href} {...props}>
      {content}
      <LinkPending />
    </Link>
  );
}
