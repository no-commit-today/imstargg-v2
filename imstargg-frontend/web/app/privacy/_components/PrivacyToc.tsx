"use client";

import { useMemo } from "react";
import clsx from "clsx";
import { useActiveSection } from "@/web/useActiveSection";

/**
 * 데스크탑 목차(이용약관 보드 TermsDesktop 의 l-toc. 개인정보처리방침은 보드가 없어 이용약관 틀을 쓴다): 막대 없이 글자로 가른다 — 지금 절은 ink · small-strong, 나머지 ink-3 · small.
 * 지금 절(`aria-current="location"`)은 읽고 있는 절을 따른다. 1024 미만에는 목차가 없다.
 */
export function PrivacyToc({ items }: { items: readonly { id: string; title: string }[] }) {
  const ids = useMemo(() => items.map((item) => item.id), [items]);
  const active = useActiveSection(ids);
  return (
    <nav className="sticky top-24 hidden lg:grid" aria-label="목차">
      {items.map((item) => (
        <a
          key={item.id}
          href={`#${item.id}`}
          aria-current={active === item.id ? "location" : undefined}
          className={clsx("flex min-h-36 items-center pointer-coarse:min-h-44", active === item.id ? "small-strong text-ink" : "small text-ink-3")}
        >
          {item.title}
        </a>
      ))}
    </nav>
  );
}
