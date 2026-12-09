"use client";

import { useEffect, useState } from "react";

/**
 * 제목이 화면 위에서 이만큼 안에 들어오면 그 절을 읽는 중으로 본다. 목차 링크로 옮기면 제목은 쪽의 `scroll-padding-top` 아래에 선다
 * (표가 있는 쪽은 머리 띠 + 표 머리줄 높이, 그 밖은 0). 이 선은 그 여백보다 넉넉하다.
 */
const READ_LINE_PX = 96;

/**
 * 쪽 안 목차의 지금 칸(`aria-current="location"`): 화면 위 읽는 선을 지난 마지막 제목의 id.
 * 처음(서버 · 수화 첫 렌더)과 밀리지 않는 쪽은 첫 id 다. 쪽 끝까지 내리면 마지막 id(짧은 끝 절이 선에 닿지 못해도).
 * `ids` 는 렌더마다 새로 만들지 않는 배열을 넘긴다.
 */
export function useActiveSection(ids: readonly string[]): string | undefined {
  const [active, setActive] = useState<string | undefined>(ids[0]);

  useEffect(() => {
    const update = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll <= 0) return setActive(ids[0]);
      if (window.scrollY >= maxScroll - 1) return setActive(ids[ids.length - 1]);
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= READ_LINE_PX) current = id;
      }
      setActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [ids]);

  return active;
}
