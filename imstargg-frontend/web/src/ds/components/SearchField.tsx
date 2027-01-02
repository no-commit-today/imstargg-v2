"use client";

import { useCallback, useRef, type ComponentPropsWithRef, type KeyboardEvent } from "react";
import clsx from "clsx";
import { LoaderCircle, Search, X } from "lucide-react";

type NativeInput = Omit<
  ComponentPropsWithRef<"input">,
  "type" | "value" | "defaultValue" | "onChange" | "onSubmit" | "children" | "className" | "placeholder" | "aria-label"
>;

export type SearchFieldProps = NativeInput & {
  value: string;
  onValueChange: (value: string) => void;
  /** 칸 이름(input aria-label, 예: "통합 검색"). */
  label: string;
  /** 그 칸에서 찾을 수 있는 것(예: "브롤러 이름"). 조작 안내 문장은 넣지 않는다. */
  placeholder: string;
  /** Enter 로 제출. 없으면 Enter 는 감싼 form 의 제출로 간다. */
  onSubmit?: (value: string) => void;
  /** 지우기 버튼을 둘지(게임에 없는 태그 화면의 검색 칸은 false). */
  clearable?: boolean;
  /** 헤더 띠 위(`isg-search--onheader`). */
  onHeader?: boolean;
  /** 자리 클래스(예: `isg-header__search`). label 에 더한다. */
  className?: string;
  /**
   * 검색을 보내거나 결과를 고른 뒤 다음 쪽을 기다리는 중: label 에 `aria-busy`, 앞 아이콘 칸에 진행 아이콘을 겹친다
   * (--delay-busy 뒤에 search 아이콘과 바뀐다, CSS). 입력은 그대로 받는다.
   */
  busy?: boolean;
};

/**
 * 검색어 칸(README SearchField): `label.isg-search` 안에 search 아이콘 · `input.isg-search__input[type=search]` ·
 * 지우기 버튼(`x`, 값이 있을 때만). 루트는 label 그대로다 — `.isg-filters > .isg-search` 같은 자식 선택자가 있어
 * form 으로 감싸지 않는다. 나머지 속성과 ref(aria-controls · aria-expanded · aria-keyshortcuts · onKeyDown …)는 input 에 넘긴다.
 * search 아이콘은 늘 아이콘 칸 `span.isg-iconswap` 안에 둔다: busy 가 바뀌어도 칸 마크업은 그대로이고 진행 아이콘만 들고 난다.
 */
export function SearchField({
  value,
  onValueChange,
  label,
  placeholder,
  onSubmit,
  clearable = true,
  onHeader,
  className,
  busy,
  ref,
  onKeyDown,
  ...rest
}: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const setInput = useCallback(
    (node: HTMLInputElement | null) => {
      inputRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    if (!onSubmit || e.defaultPrevented) return;
    // 한글 조합을 끝내는 Enter 는 조합 중으로 온다: 제출하지 않는다(조합이 끝난 뒤의 Enter 로 제출).
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    onSubmit(e.currentTarget.value);
  };

  const clear = () => {
    onValueChange("");
    // 누른 버튼이 사라지면 포커스가 문서 처음으로 빠진다: 입력으로 돌려 둔다.
    inputRef.current?.focus();
  };

  return (
    <label
      className={clsx("isg-search", onHeader && "isg-search--onheader", className)}
      aria-busy={busy ? true : undefined}
    >
      <span className="isg-iconswap">
        <Search className="isg-icon" aria-hidden="true" />
        {busy ? <LoaderCircle className="isg-icon isg-icon--pending" aria-hidden="true" /> : null}
      </span>
      <input
        {...rest}
        ref={setInput}
        className="isg-search__input"
        type="search"
        placeholder={placeholder}
        aria-label={label}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={handleKeyDown}
      />
      {clearable && value !== "" ? (
        <button className="isg-search__clear isg-btn isg-btn--icon" type="button" aria-label="지우기" onClick={clear}>
          <X className="isg-icon" aria-hidden="true" />
        </button>
      ) : null}
    </label>
  );
}
