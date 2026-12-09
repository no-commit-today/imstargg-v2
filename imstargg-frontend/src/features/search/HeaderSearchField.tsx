"use client";

import { Suspense, useEffect, useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import clsx from "clsx";
import { Button, SearchField, useSearchDropdown, type SearchDropdownItem } from "@/ds/components";
import { routes } from "@/lib/routes";
import { useRecentSearches } from "./recents";
import { SearchPanel, loadingPanel, recentsPanel, resultsPanel } from "./SearchPanel";
import { PREVIEW_LIMIT, useSearchPreview } from "./useSearchPreview";

export type HeaderSearchFieldVariant = "header" | "home" | "page";

export interface HeaderSearchFieldProps {
  /**
   * header: 데스크탑 헤더(`isg-search--onheader isg-header__search`), 결과는 칸 아래 떠 있는 창.
   * home: 홈 검색 칸 + [검색](form role=search). 1024 이상은 그 자리 떠 있는 창, 미만은 포커스 · 제출 때 `/search` 로 간다.
   * page: 1024 미만 검색 화면 상단 바의 칸. 결과는 `SearchPageSlot` 자리에 문서 흐름으로 깐다.
   */
  variant: HeaderSearchFieldVariant;
  /** 주소에 q 가 없을 때 칸에 채울 값. */
  initialQuery?: string;
}

const MOBILE_QUERY = "(max-width: 1023.98px)";
const PLACEHOLDER: Record<HeaderSearchFieldVariant, string> = {
  header: "#태그 · 플레이어 · 클럽 · 브롤러 · 맵",
  home: "#태그 · 플레이어 · 클럽 · 브롤러 · 맵",
  page: "#태그 또는 이름",
};
/** 1024 미만 홈 칸의 안내 문구(보드 HomeMobile). 1024 이상은 데스크탑 문구(보드 Main). */
const HOME_MOBILE_PLACEHOLDER = "#태그 또는 이름";

const isMobile = () => window.matchMedia(MOBILE_QUERY).matches;

function subscribeMobile(onChange: () => void): () => void {
  const media = window.matchMedia(MOBILE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
const subscribeNothing = () => () => {};

/**
 * 1024 미만인가. 마운트 뒤 matchMedia 를 따르고 서버 · 수화 첫 렌더는 거짓(데스크탑)이다. 마크업 모양은 바꾸지 않는다.
 * - home: 칸의 안내 문구 하나만 바꾼다(속성 글자는 CSS 로 바꿀 수 없다). 정적 홈의 첫 HTML 은 데스크탑 문구다.
 * - page: 검색 화면 칸의 목록(최근 검색 · 미리보기)은 1024 미만에서만 연다. 1024 이상은 목록 자리(SearchPageSlot)가 숨어 있어
 *   열면 보이지 않는 목록이 최근 검색 재검증 요청만 낸다.
 */
function useNarrow(enabled: boolean): boolean {
  return useSyncExternalStore(
    enabled ? subscribeMobile : subscribeNothing,
    () => enabled && isMobile(),
    () => false,
  );
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

// ── 검색 화면(page)의 목록 자리 ──
// 칸은 헤더 막대 안에 있고 목록은 헤더 아래 문서 흐름에 있어야 한다(헤더 글자색 · 포커스 색을 물려받지 않게).

const slotListeners = new Set<() => void>();
let slotElement: HTMLElement | null = null;

function setSlot(el: HTMLElement | null): void {
  slotElement = el;
  for (const listener of slotListeners) listener();
}

function subscribeSlot(listener: () => void): () => void {
  slotListeners.add(listener);
  return () => {
    slotListeners.delete(listener);
  };
}

function usePageSlot(): HTMLElement | null {
  return useSyncExternalStore(
    subscribeSlot,
    () => slotElement,
    () => null,
  );
}

/**
 * 검색 화면(1024 미만 `/search`)에서 `HeaderSearchField variant="page"` 의 목록(최근 검색 · 미리보기)이 깔리는 자리.
 * 헤더 바로 아래 본문 첫 자리에 둔다. 1024 이상에서는 숨는다. 목록이 없을 때는 빈 자리다.
 */
export function SearchPageSlot({ className }: { className?: string }) {
  return <div ref={setSlot} className={clsx("lg:hidden", className)} />;
}

/**
 * 통합 검색 칸 + 결과 목록(설계 5절). 제출하면 `/search?q=`, 줄을 고르면 그 주소로 가고 최근 검색에 더한다.
 * 입력 전에는 최근 검색, 입력하면 묶음 넷(묶음마다 5줄)이다.
 *
 * `useSearchParams` 를 쓰는 앱의 유일한 자리다(`/search` 에서만 q 를 칸에 채운다). header · page 는 이 파일 안의
 * `<Suspense>`(대체: 빈 칸) 안에서 읽어, 정적 · ISR 주소에서도 첫 HTML 에 칸이 있다. 부르는 쪽이 `<Suspense>` 로
 * 한 번 더 감싸도 된다. home 은 주소를 읽지 않는다(정적 홈의 첫 HTML 에 그대로 있다).
 */
export function HeaderSearchField(props: HeaderSearchFieldProps) {
  if (props.variant === "home") return <SearchBox {...props} urlQuery={null} />;
  return (
    <Suspense fallback={<SearchBox {...props} urlQuery={null} />}>
      <WithUrlQuery {...props} />
    </Suspense>
  );
}

function WithUrlQuery(props: HeaderSearchFieldProps) {
  const params = useSearchParams();
  const pathname = usePathname();
  // `/brawlers?q=` 같은 다른 주소의 q(이름 거르기)는 채우지 않는다.
  const urlQuery = pathname === routes.search() ? (params?.get("q") ?? null) : null;
  return <SearchBox {...props} urlQuery={urlQuery} />;
}

function SearchBox({ variant, initialQuery, urlQuery }: HeaderSearchFieldProps & { urlQuery: string | null }) {
  const router = useRouter();
  // 이동은 전환 안에서 한다: 다음 화면이 올 때까지 검색 칸 앞 아이콘이 진행 아이콘이 된다(홈 [검색] 버튼은 진행 중으로 두지 않는다:
  // 칸 Enter · 줄 고르기에서도 켜져 대기가 둘로 보인다). 같은 목적지로 다시 누름은 go 가 거른다.
  const [navigating, startTransition] = useTransition();
  // 같은 주소로 가는 중의 다시 누름은 무시하고, 다른 주소면 새로 간다(가장 나중에 고른 이동이 이긴다).
  const goingTo = useRef<string | null>(null);
  useEffect(() => {
    if (!navigating) goingTo.current = null;
  }, [navigating]);
  const go = (href: string) => {
    if (navigating && goingTo.current === href) return;
    goingTo.current = href;
    startTransition(() => router.push(href));
  };
  const start = urlQuery ?? initialQuery ?? "";
  const [value, setValue] = useState(start);
  // 주소의 q 가 바뀌면(새 검색 · 뒤로) 칸을 맞춘다.
  const [prevStart, setPrevStart] = useState(start);
  if (prevStart !== start) {
    setPrevStart(start);
    setValue(start);
  }
  const [floatOpen, setFloatOpen] = useState(false);
  const slot = usePageSlot();
  const narrow = useNarrow(variant === "home" || variant === "page");
  const narrowHome = variant === "home" && narrow;

  const query = value.trim();
  const page = variant === "page";
  // page: 1024 미만이고 자리가 있고, 입력 전(최근 검색)이거나 주소의 q 와 다른 검색어를 칠 때(미리보기)만 깐다.
  // 주소의 q 그대로면 숨긴다(서버가 그린 결과를 보인다).
  const open = page ? narrow && slot !== null && (query === "" || query !== (urlQuery ?? "").trim()) : floatOpen;

  // 미리보기는 목록을 한 번 연 뒤부터 부른다: 주소의 q 로 채운 칸은 포커스 전에 부르지 않고,
  // 닫았다 다시 열 때는 앞 결과가 그대로 있다(닫을 때 비우면 디바운스 값이 그대로라 다시 부르지 않는다).
  const [activated, setActivated] = useState(false);
  if (open && !activated) setActivated(true);
  const view = useSearchPreview(activated ? query : "");
  const recents = useRecentSearches(open && query === "");
  const panel =
    query === ""
      ? recentsPanel(recents.entries, recents)
      : view
        ? resultsPanel(view, PREVIEW_LIMIT)
        : loadingPanel(query);

  const close = () => setFloatOpen(false);
  // 미리보기를 기다리는 중: 입력이 있고 이 검색어의 결과가 아직 없다(디바운스 · 응답 전). 최근 검색은 기다림이 아니다.
  const waiting = query !== "" && !view;
  const nav = useSearchDropdown({
    groups: panel.groups,
    open,
    busy: waiting,
    onOpenChange: (next) => {
      if (!page) setFloatOpen(next);
    },
    onNavigate: (href) => {
      close();
      go(href);
    },
    onSelect: (item: SearchDropdownItem) => {
      const recent = panel.recentFor.get(item.key);
      if (recent) recents.add(recent);
      close();
    },
  });

  const floats = () => variant === "header" || (variant === "home" && !isMobile());

  const activate = () => {
    if (variant === "home" && isMobile()) {
      go(routes.search(query || undefined));
      return;
    }
    if (floats()) setFloatOpen(true);
  };

  const submit = (raw: string) => {
    const q = raw.trim();
    // 빈 제출은 1024 미만 홈만 검색 화면으로 간다.
    if (q === "" && !(variant === "home" && isMobile())) return;
    close();
    go(routes.search(q || undefined));
  };

  // '/' 키로 칸에 포커스(데스크탑 헤더 · 홈, SearchField README). 다른 입력 칸 안의 '/' 는 가로채지 않는다.
  const { inputRef } = nav.dropdownProps;
  useEffect(() => {
    if (variant === "page") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isEditable(e.target)) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [variant, inputRef]);

  const searchField = (
    <SearchField
      {...nav.inputProps}
      value={value}
      onValueChange={(next) => {
        setValue(next);
        if (floats()) setFloatOpen(true);
      }}
      label="통합 검색"
      busy={navigating}
      placeholder={narrowHome ? HOME_MOBILE_PLACEHOLDER : PLACEHOLDER[variant]}
      // 홈도 칸의 Enter 는 SearchField 가 받는다(한글 조합을 끝내는 Enter 를 거른다). [검색] 버튼은 form 제출.
      onSubmit={submit}
      onHeader={variant !== "home"}
      className={variant === "header" ? "isg-header__search" : variant === "home" ? "min-w-0 flex-1" : undefined}
      aria-keyshortcuts={variant === "page" ? undefined : "/"}
      // 검색 화면에 들어오면 칸에 바로 포커스(AppHeader README). 결과를 보는 중(q 있음)에는 키보드를 띄우지 않는다.
      autoFocus={page && !urlQuery}
      onFocus={activate}
      onClick={() => {
        if (floats()) setFloatOpen(true);
      }}
    />
  );

  const list = <SearchPanel dropdown={nav.dropdownProps} model={panel} variant={page ? "page" : "float"} />;

  if (variant === "page") {
    return (
      <>
        {searchField}
        {slot && open ? createPortal(list, slot) : null}
      </>
    );
  }

  if (variant === "home") {
    const onSubmit = (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      submit(value);
    };
    return (
      <div className="w-full">
        <form role="search" className="flex w-full flex-nowrap gap-8" onSubmit={onSubmit}>
          {searchField}
          <Button variant="primary" type="submit">
            검색
          </Button>
        </form>
        {list}
      </div>
    );
  }

  return (
    <>
      {searchField}
      {list}
    </>
  );
}
