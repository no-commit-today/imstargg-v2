"use client";

import { useEffect, useRef, useState, useTransition, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { useSearchDropdown, type SearchDropdownItem } from "@/ds/components";
import { routes } from "@/lib/routes";
import { useRecentSearches } from "./recents";
import { loadingPanel, recentsPanel, resultsPanel } from "./searchPanelModel";
import { PREVIEW_LIMIT, useSearchPreview } from "./useSearchPreview";

type SearchBoxOptions = {
  /** 칸의 처음 값(주소의 q 또는 부르는 쪽의 값). 바뀌면(새 검색 · 뒤로) 칸을 맞춘다. */
  start: string;
  /** 지금 검색어(다듬은 값)로 목록을 열지. */
  isOpen: (query: string) => boolean;
  /** 드롭다운이 열고 닫기를 바랄 때(떠 있는 창만 받는다). 줄을 고르거나 검색하면 false 로 부른다. */
  onOpenChange?: (open: boolean) => void;
};

/**
 * 통합 검색 칸 셋(header · home · page)이 함께 쓰는 상태: 칸 값 · 미리보기 · 최근 검색 · 드롭다운 키보드 · 검색 화면으로 가기.
 * 입력 전에는 최근 검색, 입력하면 묶음 넷(묶음마다 5줄)이다. 열고 닫는 규칙과 마크업은 각 칸이 정한다.
 */
export function useSearchBox({ start, isOpen, onOpenChange }: SearchBoxOptions) {
  const router = useRouter();
  // 이동은 전환 안에서 한다: 다음 화면이 올 때까지 검색 칸 앞 아이콘이 진행 아이콘이 된다(홈 [검색] 버튼은 진행 중으로 두지 않는다:
  // 칸 Enter · 줄 고르기에서도 켜져 대기가 둘로 보인다).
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
  const [value, setValue] = useState(start);
  const [prevStart, setPrevStart] = useState(start);
  if (prevStart !== start) {
    setPrevStart(start);
    setValue(start);
  }
  const query = value.trim();
  const open = isOpen(query);

  // 미리보기는 목록을 한 번 연 뒤부터 부른다: 주소의 q 로 채운 칸은 포커스 전에 부르지 않고,
  // 닫았다 다시 열 때는 앞 결과가 그대로 있다(닫을 때 비우면 디바운스 값이 그대로라 다시 부르지 않는다).
  const [activated, setActivated] = useState(false);
  if (open && !activated) setActivated(true);
  const view = useSearchPreview(activated ? query : "");
  const recents = useRecentSearches(open && query === "");
  const panel =
    query === "" ? recentsPanel(recents.entries, recents) : view ? resultsPanel(view, PREVIEW_LIMIT) : loadingPanel(query);

  const close = () => onOpenChange?.(false);
  // 미리보기를 기다리는 중: 입력이 있고 이 검색어의 결과가 아직 없다(디바운스 · 응답 전). 최근 검색은 기다림이 아니다.
  const waiting = query !== "" && !view;
  const nav = useSearchDropdown({
    groups: panel.groups,
    open,
    busy: waiting,
    onOpenChange: (next) => onOpenChange?.(next),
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

  /** 검색 화면으로 간다(빈 검색어면 q 없이). */
  const goSearch = (q: string) => {
    close();
    go(routes.search(q || undefined));
  };

  return { value, setValue, query, open, panel, nav, goSearch, navigating };
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** '/' 키로 칸에 포커스(데스크탑 헤더 · 홈, SearchField README). 다른 입력 칸 안의 '/' 는 가로채지 않는다. */
export function useSlashFocus(inputRef: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isEditable(e.target)) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [inputRef]);
}
