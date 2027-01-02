"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import Link from "next/link";
import { Popover } from "radix-ui";
import clsx from "clsx";
import { ChevronRight, X } from "lucide-react";
import { Skeleton } from "./StateView";

export type SearchDropdownItem = {
  key: string;
  href: string;
  /** 일반 글자 이름. 고른 줄 알림("콜트러버, 플레이어 1/2")과 지우기 버튼 이름에 쓴다. */
  name: string;
  /** `.isg-searchdrop__title` 내용. 없으면 name. 일치 부분은 `Highlight` 로 감싼다. */
  title?: ReactNode;
  /** `.isg-searchdrop__sub`(태그 · 랭크 · 멤버 수). 없으면 그리지 않는다. */
  sub?: ReactNode;
  /** 줄 맨 앞 얼굴 · 칸(BrawlerAvatar · ModeLabel 칸). 이름이 옆에 있으므로 `aria-hidden` 으로 넘긴다. */
  media?: ReactNode;
  /** `.isg-searchdrop__end`(트로피 · 티어 배지 + 승률 · `SearchDropdownGo`). 없으면 그리지 않는다. */
  end?: ReactNode;
  /** 최근 검색 줄: 그 줄만 지우는 아이콘 버튼(`이름 지우기`)을 링크 옆에 둔다. */
  onRemove?: () => void;
};

export type SearchDropdownGroup = {
  key: string;
  /** 묶음 이름(플레이어 · 클럽 · 브롤러 · 이벤트 · 최근 검색). */
  label: string;
  /** 머리 옆 수(`2명`, `1개`). */
  count?: string;
  items: readonly SearchDropdownItem[];
  /** 줄이 없을 때의 문구(`'콜트'가 들어간 이벤트가 없어요`). */
  empty?: string;
  /** 머리 오른쪽 글자 버튼(최근 검색의 "모두 지우기"). */
  action?: { label: string; onClick: () => void };
};

type Flat = { item: SearchDropdownItem; group: SearchDropdownGroup; index: number };

function flatten(groups: readonly SearchDropdownGroup[]): Flat[] {
  return groups.flatMap((group) => group.items.map((item, index) => ({ item, group, index })));
}

export type UseSearchDropdownOptions = {
  groups: readonly SearchDropdownGroup[];
  /** 떠 있는 목록이 열렸는지. 문서 흐름 목록(page)은 늘 true 로 둔다. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * 고른 줄의 주소로 옮긴다(디자인 시스템은 라우터를 모른다). Enter 와, 수정 키 없는 왼쪽 누름(링크의 옮김을 막고 이 함수로)이 부른다.
   * 새 탭 · 새 창으로 여는 누름(Ctrl · Cmd · Shift · 가운데 단추)은 줄 링크가 그대로 한다.
   */
  onNavigate: (href: string) => void;
  /** 줄을 골랐을 때(Enter · 누름). 최근 검색 기록 같은 일을 한다. */
  onSelect?: (item: SearchDropdownItem) => void;
  /**
   * 결과를 기다리는 중(입력 직후 · 응답 전). 목록은 묶음 머리와 덩어리 줄만 그리고, ↑ ↓ · Enter 는 줄을 가리키거나 옮기지 않는다
   * (그리지 않은 앞 결과로 가지 않게). `dropdownProps.busy` 로 목록에 이어진다.
   */
  busy?: boolean;
};

/** 목록 쪽에 넘기는 상태(`useSearchDropdown().dropdownProps`). */
export type SearchDropdownState = {
  id: string;
  groups: readonly SearchDropdownGroup[];
  activeKey: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect?: (item: SearchDropdownItem) => void;
  /** 훅의 `onNavigate`: 줄을 평범하게 누르면 링크 대신 이것으로 옮긴다(옮기는 쪽이 전환 · 대기를 쥐도록). 없으면 링크가 옮긴다. */
  onNavigate?: (href: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  /** 결과를 기다리는 중: 틀(`.isg-searchdrop`)에 `aria-busy`, 묶음마다 머리(수 없이)와 덩어리 줄 하나. 훅의 `busy` 로 넘긴다. */
  busy?: boolean;
};

/**
 * 검색 칸과 결과 목록을 잇는다. 포커스는 입력에 둔 채 ↑ ↓ 로 줄을 가리키고(`data-active`), Enter 로 옮기고, Esc 로 닫는다.
 * 한글 조합 중의 키는 가로채지 않는다. `inputProps` 는 SearchField 에, `dropdownProps` 는 SearchDropdown 에 펼쳐 넘긴다
 * (검색 칸과 목록이 다른 자리에 있어도 같은 부모에서 이 훅을 쓰면 된다).
 */
export function useSearchDropdown({ groups, open, onOpenChange, onNavigate, onSelect, busy }: UseSearchDropdownOptions) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  // 부모가 open 을 바로 false 로 바꿔 닫아도(줄을 고른 뒤 이동 등) 가리킨 줄을 잊는다.
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (!open) setActiveKey(null);
  }

  // 기다리는 동안은 줄을 그리지 않으므로 가리킬 줄도 없다.
  const flat = busy ? [] : flatten(groups);
  // 닫혔거나 결과가 바뀌어 가리킨 줄이 없어지면 가리킴도 없다.
  const activeIndex = open ? flat.findIndex((f) => f.item.key === activeKey) : -1;

  const changeOpen = (next: boolean) => {
    if (!next) setActiveKey(null);
    onOpenChange(next);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // 한글 조합을 끝내는 키는 조합 중으로 온다.
    if (e.nativeEvent.isComposing) return;
    switch (e.key) {
      case "ArrowDown":
      case "ArrowUp": {
        e.preventDefault();
        if (!open) {
          changeOpen(true);
          return;
        }
        if (flat.length === 0) return;
        const step = e.key === "ArrowDown" ? 1 : -1;
        const next =
          activeIndex < 0 ? (step > 0 ? 0 : flat.length - 1) : (activeIndex + step + flat.length) % flat.length;
        setActiveKey(flat[next].item.key);
        return;
      }
      case "Enter": {
        // 고른 줄이 없으면 검색 칸의 제출(onSubmit)로 넘긴다.
        if (activeIndex < 0) return;
        e.preventDefault();
        const { item } = flat[activeIndex];
        onSelect?.(item);
        onNavigate(item.href);
        return;
      }
      case "Escape":
        if (!open) return;
        // type=search 의 Esc(글자 지우기)도 막는다: 닫기만 한다.
        e.preventDefault();
        changeOpen(false);
        return;
    }
  };

  return {
    inputProps: {
      ref: inputRef,
      "aria-controls": open ? id : undefined,
      "aria-expanded": open,
      onKeyDown,
    },
    dropdownProps: {
      id,
      groups,
      activeKey: activeIndex >= 0 ? activeKey : null,
      open,
      onOpenChange: changeOpen,
      onSelect,
      onNavigate,
      inputRef,
      busy,
    } satisfies SearchDropdownState,
  };
}

export type SearchDropdownProps = SearchDropdownState & {
  /** float: 744 이상 검색 칸 아래에 뜬다(Popover). page: 744 미만 검색 화면에서 헤더 아래 문서 흐름에 깐다(포털 없음). */
  variant: "float" | "page";
  /** 틀의 이름(region aria-label, 예: "통합 검색", "콜트 검색 결과"). */
  label: string;
  /** 묶음 제목 단계. 바로 위 제목이 h1 이면 2, h2 아래면 3(기본). */
  headingLevel?: 2 | 3;
  /** 고른 줄이 없을 때의 알림. 기본 "검색 결과 N개". 빈 글자면 알리지 않는다. */
  summary?: string;
  className?: string;
};

/**
 * 통합 검색 결과 목록(README SearchDropdown): 링크 목록이다(listbox · option 을 쓰지 않는다).
 * 맨 앞 `p.isg-sr[aria-live]` 가 고른 줄("콜트러버, 플레이어 1/2")이나 결과 수를 알린다.
 * float 는 Radix Popover 로 검색 칸 폭에 맞춰 띄우되 포털 없이 입력 바로 뒤에 두어 Tab 으로 행에 간다.
 */
export function SearchDropdown(props: SearchDropdownProps) {
  const { id, open, onOpenChange, inputRef, variant, label, className, busy } = props;
  const ariaBusy = busy ? true : undefined;
  const contentRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);

  // 검색 칸(label.isg-search) 폭 · 자리에 맞춘다. 칸이 없으면 입력에.
  const anchorRef = useMemo(
    () =>
      ({
        get current() {
          const input = inputRef.current;
          return input?.closest<HTMLElement>(".isg-search") ?? input;
        },
      }) as RefObject<HTMLElement>,
    [inputRef],
  );

  const body = <DropdownBody {...props} />;

  if (variant === "page") {
    return (
      <div
        id={id}
        className={clsx("isg-searchdrop isg-searchdrop--page", className)}
        role="region"
        aria-label={label}
        aria-busy={ariaBusy}
      >
        {body}
      </div>
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Anchor virtualRef={anchorRef} />
      <Popover.Content
        asChild
        ref={contentRef}
        id={id}
        role="region"
        aria-label={label}
        side="bottom"
        align="start"
        sideOffset={4}
        collisionPadding={16}
        // 포커스는 입력에 남는다.
        onOpenAutoFocus={(e) => e.preventDefault()}
        // 검색 칸을 누르거나 행에서 입력으로 돌아오는 것은 바깥이 아니다.
        onInteractOutside={(e) => {
          const anchor = anchorRef.current;
          if (anchor && e.target instanceof Node && anchor.contains(e.target)) e.preventDefault();
        }}
        onEscapeKeyDown={() => {
          restoreFocus.current = !!contentRef.current?.contains(document.activeElement);
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          // 행에서 Esc 로 닫으면 입력으로 돌아간다. 바깥을 눌러 닫았으면 그 자리에 둔다.
          if (restoreFocus.current) {
            inputRef.current?.focus();
            onOpenChange(false); // 칸은 포커스를 받으면 목록을 연다: 돌려준 포커스로는 다시 열지 않는다.
          }
          restoreFocus.current = false;
        }}
        // Popover 의 FocusScope 는 Tab 을 창 안에서 돌린다. 링크 목록은 가두지 않는다:
        // 마지막 행의 Tab 은 다음 요소로, 첫 행의 Shift+Tab 은 검색 칸으로 간다.
        onKeyDownCapture={(e) => {
          if (e.key === "Tab") e.stopPropagation();
        }}
        style={{
          width: "var(--radix-popover-trigger-width)",
          position: "relative",
          zIndex: 50,
        }}
      >
        <div className={clsx("isg-searchdrop isg-float", className)} aria-busy={ariaBusy}>
          {body}
        </div>
      </Popover.Content>
    </Popover.Root>
  );
}

function DropdownBody({ id, groups, activeKey, onSelect, onNavigate, headingLevel = 3, summary, busy }: SearchDropdownProps) {
  const flat = flatten(groups);
  const active = flat.find((f) => f.item.key === activeKey);
  // 기다리는 동안은 앞 결과의 수를 알리지 않는다(새 결과가 오면 그 수를 알린다).
  const live = busy
    ? ""
    : active
      ? `${active.item.name}, ${active.group.label} ${active.index + 1}/${active.group.items.length}`
      : (summary ?? `검색 결과 ${flat.length}개`);
  const Heading = headingLevel === 2 ? "h2" : "h3";

  return (
    <>
      <p className="isg-sr" aria-live="polite">
        {live}
      </p>
      {groups.map((group) => {
        const headingId = `${id}-${group.key}`;
        return (
          <section key={group.key} className="isg-searchdrop__group" aria-labelledby={headingId}>
            <div className="isg-searchdrop__head">
              <Heading className="isg-searchdrop__title-h" id={headingId}>
                {group.label}
                {group.count != null && !busy ? <span className="isg-searchdrop__count">{group.count}</span> : null}
              </Heading>
              {group.action ? (
                <button className="isg-btn isg-btn--text" type="button" onClick={group.action.onClick}>
                  {group.action.label}
                </button>
              ) : null}
            </div>
            {busy ? (
              // 결과를 기다리는 동안: 앞 검색어의 줄 · 빈 문구 대신 행 한 줄 자리의 덩어리(300ms 뒤에 보인다, StateView).
              <div className="isg-searchdrop__wait" aria-hidden="true">
                <Skeleton shape="avatar" />
                <Skeleton />
              </div>
            ) : group.items.length > 0 ? (
              <ul className="isg-searchdrop__list">
                {group.items.map((item) => (
                  <Row key={item.key} item={item} active={item.key === activeKey} onSelect={onSelect} onNavigate={onNavigate} />
                ))}
              </ul>
            ) : group.empty ? (
              <p className="isg-searchdrop__empty">{group.empty}</p>
            ) : null}
          </section>
        );
      })}
    </>
  );
}

function Row({
  item,
  active,
  onSelect,
  onNavigate,
}: {
  item: SearchDropdownItem;
  active: boolean;
  onSelect?: (item: SearchDropdownItem) => void;
  onNavigate?: (href: string) => void;
}) {
  const link = (
    // 줄은 요청 때 그리는 플레이어 · 클럽 상세로 가는 것이 많아 미리 받지 않는다(목록 링크와 같은 결정).
    <Link
      className="isg-searchdrop__row"
      href={item.href}
      prefetch={false}
      data-active={active ? "" : undefined}
      onClick={(e) => {
        onSelect?.(item);
        // 평범한 왼쪽 누름은 부모가 옮긴다(Enter 와 같은 길). 새 탭으로 여는 누름은 링크에 맡긴다.
        if (onNavigate && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          onNavigate(item.href);
        }
      }}
    >
      {item.media}
      <span className="isg-searchdrop__main">
        <span className="isg-searchdrop__title">{item.title ?? item.name}</span>
        {item.sub != null ? <span className="isg-searchdrop__sub">{item.sub}</span> : null}
      </span>
      {item.end != null ? <span className="isg-searchdrop__end">{item.end}</span> : null}
    </Link>
  );
  if (!item.onRemove) return <li>{link}</li>;
  return (
    <li className="isg-searchdrop__item">
      {link}
      <button
        className="isg-searchdrop__remove isg-btn isg-btn--icon"
        type="button"
        aria-label={`${item.name} 지우기`}
        onClick={item.onRemove}
      >
        <X className="isg-icon" aria-hidden="true" />
      </button>
    </li>
  );
}

/** 태그(#…)로 찾을 때 맨 위 플레이어 행 끝의 "불러오기"(`.isg-searchdrop__go` + chevron-right). `end` 에 넣는다. */
export function SearchDropdownGo() {
  return (
    <span className="isg-searchdrop__go">
      불러오기
      <ChevronRight className="isg-icon" aria-hidden="true" />
    </span>
  );
}

/**
 * 검색어와 일치하는 첫 부분만 `<mark>` 로 감싼다(대소문자 무시). 이름(`.isg-searchdrop__title` · 표 이름)과
 * `#태그` 로 찾은 아래 줄에 쓴다. 검색어가 비거나 없으면 글자 그대로.
 */
export function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  const at = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + q.length)}</mark>
      {text.slice(at + q.length)}
    </>
  );
}
