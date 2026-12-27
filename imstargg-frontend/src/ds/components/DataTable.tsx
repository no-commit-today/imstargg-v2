import type { ComponentPropsWithoutRef, MouseEventHandler, ReactNode, Ref } from "react";
import Link from "next/link";
import clsx from "clsx";
import { ChevronDown, ChevronsUpDown, CircleDashed } from "lucide-react";
import { BrawlerAvatar } from "./BrawlerAvatar";
import { Delta } from "./Delta";
import { GameImage } from "./GameImage";
import { LinkPending } from "./LinkPending";
import { MetricDescription } from "./MetricDescription";

/*
 * README DataTable 의 부품들. 통계 표를 범용 표 하나로 합치지 않는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 6절): 화면이 thead · tbody 와 행을 짜고
 * 여기 부품으로 README 의 마크업 · 클래스 · ARIA 를 낸다. 열 폭은 README 의 열 클래스(isg-col-*)를 className 으로 준다.
 * 정렬할 수 없는 머리는 `<th scope="col">` 글자만 둔다. 펼치는 행은 ExpandableRow(상태가 있어 따로 둔 파일)다.
 */

export type SortOrder = "descending" | "ascending";
export type TableSort<K extends string = string> = { key: K; order: SortOrder };

/** README 정렬 순서: 쉬는 열은 내림차순부터, 정렬 중인 열은 오름차순 · 내림차순을 오간다. */
export function nextSortOrder(current: SortOrder | null): SortOrder {
  return current === "descending" ? "ascending" : "descending";
}

export type DataTableProps = Omit<ComponentPropsWithoutRef<"table">, "aria-busy"> & {
  /**
   * 744 이상의 열 폭(README '표마다의 열과 수식어'). 열이 둘셋인 작은 표는 두지 않는다.
   * fixed: 브롤러 목록 · even: 이벤트 상세 · ranking: 랭킹(순위 칸도 이 모양) · spread: 플레이어의 브롤러 목록.
   */
  layout?: "fixed" | "even" | "ranking" | "spread";
  /** 필터를 바꾸는 동안 `aria-busy="true"`(앞 표 글자가 ink-3, 머리줄 아래 띠). */
  busy?: boolean;
};

/** `div.isg-table-wrap > table.isg-table`. 나머지 속성(aria-label · aria-labelledby 등)은 table 에 단다. */
export function DataTable({ layout, busy, className, children, ...rest }: DataTableProps) {
  return (
    <div className="isg-table-wrap">
      <table
        {...rest}
        className={clsx("isg-table", layout && `isg-table--${layout}`, className)}
        aria-busy={busy ? true : undefined}
      >
        {children}
      </table>
    </div>
  );
}

export type SortHeaderProps<K extends string> = Omit<
  ComponentPropsWithoutRef<"th">,
  "children" | "scope" | "aria-sort"
> & {
  sortKey: K;
  /** 지금 정렬. 기준이 이 열이 아니면(다른 열 · 열이 없는 기준) 쉬는 화살표다. */
  sort: TableSort<K> | null;
  /** 누르면 다음 정렬(`nextSortOrder`)을 알린다. 행 순서와 순위는 화면이 다시 매긴다. */
  onSort: (next: TableSort<K>) => void;
  /** 열 제목(짧은 명사). */
  children: string;
  /** 뜻이 헷갈리는 열의 설명. 정렬 버튼 뒤에 물음표가 선다(744 미만의 좁은 숫자 열에서는 CSS 가 숨긴다). */
  description?: string;
};

/**
 * 정렬 머리(README): `th[aria-sort] > button.isg-table__sort`(제목 + chevrons-up-down + chevron-down).
 * 쉬는 열에는 aria-sort 를 아예 달지 않는다 — CSS 가 `th[aria-sort]` 를 정렬 중으로 그려 'none' 도 화살표가 선다.
 */
export function SortHeader<K extends string>({ sortKey, sort, onSort, children, description, ...rest }: SortHeaderProps<K>) {
  const order = sort?.key === sortKey ? sort.order : null;
  return (
    // 칸마다 읽히는 열 이름에 물음표의 이름("픽률 설명")이 붙지 않게 한다.
    <th aria-label={description ? children : undefined} {...rest} scope="col" aria-sort={order ?? undefined}>
      <button
        className="isg-table__sort"
        type="button"
        onClick={() => onSort({ key: sortKey, order: nextSortOrder(order) })}
      >
        {children}
        <ChevronsUpDown className="isg-icon isg-icon--sm isg-table__sort-idle" aria-hidden="true" />
        <ChevronDown className="isg-icon isg-icon--sm isg-table__sort-on" aria-hidden="true" />
      </button>
      {description ? <MetricDescription metric={children} text={description} /> : null}
    </th>
  );
}

/** 펼침 단추 열의 머리: 글자 없이 isg-sr '더 보기'. 숨는 열이 없는 표(랭킹 · 클럽 멤버)에는 두지 않는다. */
export function ToggleHeader() {
  return (
    <th className="isg-col-toggle" scope="col">
      <span className="isg-sr">더 보기</span>
    </th>
  );
}

export type TableRowProps = Omit<ComponentPropsWithoutRef<"tr">, "data-dim"> & {
  /** 이번 시즌 전투가 없는 행(플레이어의 브롤러 목록, 목록 끝에 둔다): 글자가 ink-3. */
  dim?: boolean;
};

/** 펼침 없는 행 `tr.isg-table__row`. 이름 칸(NameCell)의 링크가 행 전체를 덮는다. */
export function TableRow({ dim, className, ...rest }: TableRowProps) {
  return <tr {...rest} className={clsx("isg-table__row", className)} data-dim={dim ? "" : undefined} />;
}

/** next/link 의 미리 받기 값. 넘기지 않으면 next/link 기본(화면에 보이면 미리 받기)이다. */
type RowLinkPrefetch = ComponentPropsWithoutRef<typeof Link>["prefetch"];

/**
 * 행 전체를 덮는 빈 링크 `a.isg-table__link[aria-label]`. 보이는 내용을 넣지 않는다:
 * 행 안의 다른 a · button(펼침 단추 · 핀 · 빌드 칸)은 CSS 가 이 링크 위에 올려 따로 누른다.
 * 다음 쪽을 기다리는 동안만 안에 대기 표지(`LinkPending`, 자리 없음 · 읽히지 않음)를 두어 행이 대기 모양이 된다.
 * 행이 많은 목록은 `prefetch={false}` 로 미리 받기를 끈다(첫 요청 때 만드는 상세를 화면에 보이는 행마다 만들지 않게).
 */
export function RowLink({
  href,
  label,
  prefetch,
  onClick,
  onNavigate,
  linkRef,
}: {
  href: string;
  label: string;
  prefetch?: RowLinkPrefetch;
  /** 행 링크를 누를 때(예: 통합 검색 결과를 최근 검색에 더하기). 이동은 링크가 한다. */
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  /** 같은 탭에서 이 행으로 옮길 때. 새 탭 · 새 창으로 여는 클릭에는 불리지 않는다. */
  onNavigate?: () => void;
  /** 링크 a(새로 보인 행으로 포커스를 옮길 때). */
  linkRef?: Ref<HTMLAnchorElement>;
}) {
  return (
    <Link ref={linkRef} className="isg-table__link" href={href} aria-label={label} prefetch={prefetch} onClick={onClick} onNavigate={onNavigate}>
      <LinkPending />
    </Link>
  );
}

export type NameCellProps = Omit<ComponentPropsWithoutRef<"td">, "children" | "title"> & {
  /** 행이 가는 상세 주소. */
  href: string;
  /** 행 링크의 이름이자 기본 이름 글자. */
  name: string;
  /** 얼굴(`BrawlerAvatar` 기본 크기, 이름이 옆에 있으니 `decorative`). */
  avatar?: ReactNode;
  /** 이름 글자를 바꿀 때(통합 검색의 일치 부분 `<mark>`). 없으면 name. */
  title?: ReactNode;
  /** 작은 줄(`isg-table__sub`): 브롤러는 TableRole 하나, 그 밖은 글자 · sub-text · sub-num. */
  sub?: ReactNode;
  /** 작은 줄을 744 미만에서만 보인다(랭킹의 클럽 이름: 이상은 같은 값이 끝 열에 있다). */
  subMobileOnly?: boolean;
  /** 행 링크의 미리 받기(RowLink). 넘기지 않으면 next/link 기본. */
  prefetch?: RowLinkPrefetch;
  /** 행 링크를 누를 때(RowLink onClick). td 의 onClick 과 가르려고 이름이 다르다. */
  onLinkClick?: MouseEventHandler<HTMLAnchorElement>;
  /** 같은 탭에서 행 링크로 옮길 때(RowLink onNavigate). */
  onLinkNavigate?: () => void;
  /** 행 링크 a(RowLink linkRef). */
  linkRef?: Ref<HTMLAnchorElement>;
};

/** 이름 칸: `.isg-table__who`(얼굴 · `.isg-table__name` 의 이름 · 작은 줄) 뒤에 행 링크. */
export function NameCell({ href, name, avatar, title, sub, subMobileOnly, prefetch, onLinkClick, onLinkNavigate, linkRef, ...rest }: NameCellProps) {
  return (
    <td {...rest}>
      <div className="isg-table__who">
        {avatar}
        <div className="isg-table__name">
          <span className="isg-table__title">{title ?? name}</span>
          {sub != null && sub !== false ? (
            <span className={clsx("isg-table__sub", subMobileOnly && "isg-table__sub-mobile")}>{sub}</span>
          ) : null}
        </div>
      </div>
      <RowLink href={href} label={name} prefetch={prefetch} onClick={onLinkClick} onNavigate={onLinkNavigate} linkRef={linkRef} />
    </td>
  );
}

/** 순위 1 · 2 · 3 의 배지: 티어 배지의 S · A · B 와 같은 명도다(README TierBadge). */
const RANK_BADGES: Readonly<Record<number, string>> = { 1: "isg-tier--s", 2: "isg-tier--a", 3: "isg-tier--b" };

/**
 * 랭킹 표의 순위 칸(README): 앞의 셋은 명도 배지, 4위부터는 같은 폭 가운데의 숫자다.
 * 변동은 순위가 바뀐 줄에만 그 아래 작은 글자로 선다('변동' 열을 만들지 않는다).
 */
export function RankCell({ rank, change }: { rank: number; change: number | "new" | null }) {
  const badge = RANK_BADGES[rank];
  return (
    <td className="isg-table__rank isg-col-rank">
      <span className="isg-rank">
        {badge ? (
          <span className={clsx("isg-tier", badge)} role="img" aria-label={`${rank}위`}>
            {rank}
          </span>
        ) : (
          <span>{rank}</span>
        )}
        <Delta type="rank" value={change} />
      </span>
    </td>
  );
}

/**
 * 브롤러 목록 · 이벤트 상세의 작은 줄: 역할 그림과 이름(README). 744 이상은 둘 다, 미만은 그림만 보이고 이름은 화면 밖 글자로 남는다.
 */
export function TableRoleName({ name, src }: { name: string; src: string | null }) {
  return (
    <span className="isg-table__rolename" title={name}>
      <GameImage className="isg-mark isg-table__role" src={src} alt="" />
      <span className="isg-table__role-name">{name}</span>
    </span>
  );
}

/** 그 밖의 브롤러 행의 작은 줄: 역할 아이콘 `img.isg-mark.isg-table__role`, 역할 이름은 alt 와 title(화면에 쓰지 않는다). */
export function TableRole({ name, src }: { name: string; src: string | null }) {
  return <GameImage className="isg-mark isg-table__role" src={src} alt={name} title={name} />;
}

/** 없는 값: 보이는 '–'(읽히지 않음) + 읽히는 '기록 없음'. */
export function TableNoValue() {
  return (
    <>
      <span aria-hidden="true">–</span>
      <span className="isg-sr">기록 없음</span>
    </>
  );
}

/** 펼친 행 안의 숨은 열 값 `dl.isg-table__dl`. 상세로 가는 링크는 두지 않는다(행이 링크다). */
export function DetailList({ className, children }: { className?: string; children: ReactNode }) {
  return <dl className={clsx("isg-table__dl", className)}>{children}</dl>;
}

/** 숨은 열 하나(dt · dd). 두 칸을 다 쓰는 값(빌드 · 브롤러 묶음)은 `full`. 뜻이 헷갈리는 지표는 `description` 이 이름 뒤 물음표에 뜬다. */
export function DetailItem({ term, description, full, children }: { term: string; description?: string; full?: boolean; children: ReactNode }) {
  return (
    <div className={full ? "isg-table__dl-full" : undefined}>
      <dt>
        {term}
        {description ? <MetricDescription metric={term} text={description} /> : null}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

export type TablePinItem = { href: string; name: string; imageUrl: string | null };

const NOT_ENOUGH = "데이터가 부족해요";
const PINS_MAX = 3;

/**
 * 브롤러 묶음 칸(예: 상대하기 어려운 브롤러): 링크를 셋까지, 링크마다 그 브롤러 상세로 간다.
 * 펼친 행은 핀 + 이름 글자. `bare`(데스크탑 묶음 열)는 핀만 두고 이름은 aria-label · title 이다.
 * 묶음이 비면 펼친 행은 문구, bare 는 '데이터 부족' 아이콘 하나(문구는 aria-label · title).
 * `prefetch` 는 핀 링크마다 next/link 에 넘긴다(RowLink 와 같다). 넘기지 않으면 next/link 기본.
 */
export function TablePins({ pins, bare, prefetch }: { pins: readonly TablePinItem[]; bare?: boolean; prefetch?: RowLinkPrefetch }) {
  if (pins.length === 0) {
    return bare ? (
      <span className="isg-table__empty isg-table__hint" role="img" aria-label={NOT_ENOUGH} title={NOT_ENOUGH}>
        <CircleDashed className="isg-icon" aria-hidden="true" />
      </span>
    ) : (
      <span className="isg-table__empty">{NOT_ENOUGH}</span>
    );
  }
  return (
    <span className={clsx("isg-table__pins", bare && "isg-table__pins--bare")}>
      {pins.slice(0, PINS_MAX).map((pin) => (
        <Link
          key={pin.href}
          className="isg-table__pin"
          href={pin.href}
          prefetch={prefetch}
          aria-label={bare ? pin.name : undefined}
          title={bare ? pin.name : undefined}
        >
          <BrawlerAvatar type="pin" size={24} name={pin.name} imageUrl={pin.imageUrl} decorative />
          {bare ? null : pin.name}
        </Link>
      ))}
    </span>
  );
}
