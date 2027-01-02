import type { ComponentPropsWithoutRef, ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import { LinkPending } from "./LinkPending";

export type SideColumnsProps = {
  /** 본문: 거르기 줄 · 표. */
  children: ReactNode;
  /** 옆 칸의 이름(예: "다른 랭킹"). */
  sideLabel: string;
  /** 옆 칸의 카드들. 하나도 없으면 본문이 전체 폭이다. */
  side: ReactNode;
};

/** 본문 + 300px 옆 칸(README TopList 의 배치). 옆 칸은 1200 부터 서고, 그보다 좁으면 두지 않는다(본문 아래로 내리지 않는다). */
export function SideColumns({ children, sideLabel, side }: SideColumnsProps) {
  return (
    <div className="isg-cols">
      <div className="isg-cols__main">{children}</div>
      <aside className="isg-cols__side" aria-label={sideLabel}>
        {side}
      </aside>
    </div>
  );
}

/** 옆 칸 카드의 짧은 목록. `Card flush` 의 머리 바로 아래에 둔다. `plain` 은 순위 없이 이름 아래 보조 줄을 두는 모양이다. */
export function TopList({ plain, children }: { plain?: boolean; children: ReactNode }) {
  return <ol className={clsx("isg-toplist", plain && "isg-toplist--plain")}>{children}</ol>;
}

export type TopListRowProps = {
  href: string;
  /** 줄 링크의 이름: 순위 목록은 "1위 김두부", 순위 없는 목록은 이름만. */
  label: string;
  /** 순위 목록에서만. */
  rank?: number;
  /** 얼굴(`BrawlerAvatar` 기본 크기, `decorative`). */
  avatar: ReactNode;
  name: string;
  /** 이름 아래 보조 줄(순위 없는 목록). */
  sub?: string;
  value: ReactNode;
  /** 오르내린 값의 색. */
  direction?: "up" | "down";
  prefetch?: ComponentPropsWithoutRef<typeof Link>["prefetch"];
  /** 같은 탭에서 이 줄로 옮길 때. 새 탭 · 새 창으로 여는 클릭에는 불리지 않는다. */
  onNavigate?: () => void;
};

/** 줄 하나. 줄 전체를 덮는 빈 링크가 상세로 간다. */
export function TopListRow({ href, label, rank, avatar, name, sub, value, direction, prefetch, onNavigate }: TopListRowProps) {
  return (
    <li className="isg-toplist__row">
      {rank !== undefined ? <span className="isg-toplist__rank">{rank}</span> : null}
      {avatar}
      <span className="isg-toplist__name">
        {name}
        {sub ? <span className="isg-toplist__sub">{sub}</span> : null}
      </span>
      <span className={clsx("isg-toplist__value", direction && `isg-toplist__value--${direction}`)}>{value}</span>
      <Link className="isg-toplist__link" href={href} aria-label={label} prefetch={prefetch} onNavigate={onNavigate}>
        <LinkPending />
      </Link>
    </li>
  );
}
