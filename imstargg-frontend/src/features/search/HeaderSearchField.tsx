"use client";

import { Suspense, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { usePathname, useSearchParams } from "next/navigation";
import { Button, SearchField } from "@/ds/components";
import { routes } from "@/lib/routes";
import { SearchPanel } from "./SearchPanel";
import { usePageSlot } from "./SearchPageSlot";
import { isMobile, useNarrow } from "./useNarrow";
import { useSearchBox, useSlashFocus } from "./useSearchBox";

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

const WIDE_PLACEHOLDER = "#태그 · 플레이어 · 클럽 · 브롤러 · 맵";
/** 1024 미만 칸의 안내 문구(보드 HomeMobile · 검색 화면). */
const NARROW_PLACEHOLDER = "#태그 또는 이름";

/**
 * 통합 검색 칸 + 결과 목록(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). 제출하면 `/search?q=`, 줄을 고르면 그 주소로 가고 최근 검색에 더한다.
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

type BoxProps = { start: string; urlQuery: string | null };

function SearchBox({ variant, initialQuery, urlQuery }: HeaderSearchFieldProps & { urlQuery: string | null }) {
  const start = urlQuery ?? initialQuery ?? "";
  if (variant === "header") return <HeaderBox start={start} urlQuery={urlQuery} />;
  if (variant === "home") return <HomeBox start={start} urlQuery={urlQuery} />;
  return <PageBox start={start} urlQuery={urlQuery} />;
}

/** 데스크탑 헤더 칸: 결과는 칸 아래 떠 있는 창. '/' 로 포커스. */
function HeaderBox({ start }: BoxProps) {
  const [floatOpen, setFloatOpen] = useState(false);
  const box = useSearchBox({ start, isOpen: () => floatOpen, onOpenChange: setFloatOpen });
  useSlashFocus(box.nav.dropdownProps.inputRef);
  return (
    <>
      <SearchField
        {...box.nav.inputProps}
        value={box.value}
        onValueChange={(next) => {
          box.setValue(next);
          setFloatOpen(true);
        }}
        label="통합 검색"
        busy={box.navigating}
        placeholder={WIDE_PLACEHOLDER}
        onSubmit={(raw) => {
          const q = raw.trim();
          if (q !== "") box.goSearch(q);
        }}
        onHeader
        className="isg-header__search"
        aria-keyshortcuts="/"
        onFocus={() => setFloatOpen(true)}
        onClick={() => setFloatOpen(true)}
      />
      <SearchPanel dropdown={box.nav.dropdownProps} model={box.panel} variant="float" />
    </>
  );
}

/**
 * 홈 칸 + [검색](form role=search). 1024 이상은 그 자리 떠 있는 창, 미만은 포커스 · 제출 때 검색 화면으로 간다
 * (빈 제출도 간다). '/' 로 포커스.
 */
function HomeBox({ start }: BoxProps) {
  const [floatOpen, setFloatOpen] = useState(false);
  const narrow = useNarrow(true);
  const box = useSearchBox({ start, isOpen: () => floatOpen, onOpenChange: setFloatOpen });
  useSlashFocus(box.nav.dropdownProps.inputRef);
  const openFloat = () => {
    if (!isMobile()) setFloatOpen(true);
  };
  const submit = (raw: string) => {
    const q = raw.trim();
    if (q === "" && !isMobile()) return;
    box.goSearch(q);
  };
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    submit(box.value);
  };
  return (
    <div className="w-full">
      <form role="search" className="flex w-full flex-nowrap gap-8" onSubmit={onSubmit}>
        <SearchField
          {...box.nav.inputProps}
          value={box.value}
          onValueChange={(next) => {
            box.setValue(next);
            openFloat();
          }}
          label="통합 검색"
          busy={box.navigating}
          placeholder={narrow ? NARROW_PLACEHOLDER : WIDE_PLACEHOLDER}
          // 칸의 Enter 는 SearchField 가 받는다(한글 조합을 끝내는 Enter 를 거른다). [검색] 버튼은 form 제출.
          onSubmit={submit}
          onHeader={false}
          className="min-w-0 flex-1"
          aria-keyshortcuts="/"
          onFocus={() => {
            if (isMobile()) box.goSearch(box.query);
            else setFloatOpen(true);
          }}
          onClick={openFloat}
        />
        <Button variant="primary" type="submit">
          검색
        </Button>
      </form>
      <SearchPanel dropdown={box.nav.dropdownProps} model={box.panel} variant="float" />
    </div>
  );
}

/**
 * 1024 미만 검색 화면 상단 바의 칸. 목록은 `SearchPageSlot` 자리에 문서 흐름으로 깐다: 1024 미만이고 자리가 있고,
 * 입력 전(최근 검색)이거나 주소의 q 와 다른 검색어를 칠 때(미리보기)만. 주소의 q 그대로면 숨긴다(서버가 그린 결과를 보인다).
 */
function PageBox({ start, urlQuery }: BoxProps) {
  const slot = usePageSlot();
  const narrow = useNarrow(true);
  const box = useSearchBox({
    start,
    isOpen: (query) => narrow && slot !== null && (query === "" || query !== (urlQuery ?? "").trim()),
  });
  return (
    <>
      <SearchField
        {...box.nav.inputProps}
        value={box.value}
        onValueChange={box.setValue}
        label="통합 검색"
        busy={box.navigating}
        placeholder={NARROW_PLACEHOLDER}
        onSubmit={(raw) => {
          const q = raw.trim();
          if (q !== "") box.goSearch(q);
        }}
        onHeader
        // 검색 화면에 들어오면 칸에 바로 포커스(AppHeader README). 결과를 보는 중(q 있음)에는 키보드를 띄우지 않는다.
        autoFocus={!urlQuery}
      />
      {slot && box.open
        ? createPortal(<SearchPanel dropdown={box.nav.dropdownProps} model={box.panel} variant="page" />, slot)
        : null}
    </>
  );
}
