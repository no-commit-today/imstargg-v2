"use client";

import { useLinkStatus } from "next/link";
import { LoaderCircle, type LucideIcon } from "lucide-react";

/*
 * 쪽 이동 대기(README '상태'): 링크를 누른 뒤 다음 쪽이 올 때까지 누른 자리에서 기다림을 보인다.
 * 둘 다 `next/link` 의 `useLinkStatus()` 를 읽으므로 `Link` 의 자손으로만 쓴다(밖에서는 늘 대기가 아니다).
 * 서버 렌더 · 수화 첫 렌더는 대기가 아니어서 첫 HTML 에 대기 표시가 없다. 대기 모양과 --delay-busy 지연은 CSS 가 맡는다.
 */

/**
 * 대기 중일 때만 링크 안에 빈 표지 `span.isg-pending[aria-hidden]` 을 그린다. 자리를 차지하지 않고(CSS `display: none`)
 * 링크 이름에도 들지 않는다. 품은 행 · 탭 · 메뉴 · 카드가 `:has(.isg-pending)` 로 대기 모양이 된다.
 */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="isg-pending" aria-hidden="true" /> : null;
}

/**
 * 아이콘 자리가 있는 링크(하단 탭)의 아이콘: 아이콘 칸 `span.isg-iconswap` 에 원래 아이콘을 늘 두고, 대기 중에는 같은 칸에
 * 진행 아이콘 `LoaderCircle`(`isg-icon isg-icon--pending`)을 겹친다. 원래 아이콘은 --delay-busy 가 지나 진행 아이콘이
 * 나타나는 순간에야 숨으므로, 그 안에 끝나는 이동에서는 아이콘이 바뀌어 보이지 않는다.
 */
export function LinkPendingIcon({ icon: Icon }: { icon: LucideIcon }) {
  const { pending } = useLinkStatus();
  return (
    <span className="isg-iconswap">
      <Icon className="isg-icon" aria-hidden="true" />
      {pending ? <LoaderCircle className="isg-icon isg-icon--pending" aria-hidden="true" /> : null}
    </span>
  );
}
