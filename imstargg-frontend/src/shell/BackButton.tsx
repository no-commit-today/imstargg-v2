"use client";

import { useEffect, useRef, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, LoaderCircle } from "lucide-react";
import { routes } from "@/lib/routes";

/**
 * 상단 바의 뒤로(AppHeader README): 들어온 화면으로 간다(브라우저 뒤로와 같다).
 * 주소로 바로 들어와 앞 화면이 없을 때만 홈이다(시안 결정 기록 66장 · TopBarMobile 메모).
 *
 * 이동은 전환 안에서 한다: 다음 화면이 올 때까지 `isPending` 이고, 그동안 화살표 위에 진행 아이콘이 겹친다
 * (DS 아이콘 바꿈 `isg-iconswap`, 0.15초 뒤에 바뀐다). `Button busy` 는 화살표 자체를 돌리므로 쓰지 않는다.
 * 누름은 한 번만 받는다: 대기 중이거나, 뒤로(`router.back`)를 부른 뒤 주소가 바뀌기 전이면 무시한다(두 쪽 뒤로 가지 않게).
 * 한계: `router.back()` 은 React 상태를 바꾸지 않아 전환이 바로 끝나므로 이 분기에서는 진행 아이콘이 거의 보이지 않는다
 * (뒤로가기는 대개 라우터 캐시로 즉시 끝난다). 홈으로 가는 분기(push)는 아이콘이 보인다.
 */
export function BackButton() {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  // 뒤로를 부른 뒤에는 주소가 바뀔 때까지 다시 부르지 않는다.
  const wentBack = useRef(false);
  useEffect(() => {
    wentBack.current = false;
  }, [pathname]);
  return (
    <button
      className="isg-btn isg-btn--icon"
      type="button"
      aria-label="뒤로"
      aria-busy={pending ? true : undefined}
      aria-disabled={pending ? true : undefined}
      onClick={() => {
        if (pending || wentBack.current) return;
        if (window.history.length > 1) {
          wentBack.current = true;
          startTransition(() => router.back());
        } else {
          startTransition(() => router.push(routes.home()));
        }
      }}
    >
      <span className="isg-iconswap">
        <ChevronLeft className="isg-icon" aria-hidden="true" />
        {pending ? <LoaderCircle className="isg-icon isg-icon--pending" aria-hidden="true" /> : null}
      </span>
    </button>
  );
}
