"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, LoaderCircle } from "lucide-react";
import { routes } from "@/lib/routes";

/**
 * 상단 바의 뒤로(AppHeader README): 들어온 화면으로 간다(브라우저 뒤로와 같다).
 * 주소로 바로 들어와 앞 화면이 없을 때만 홈이다(시안 결정 기록 66장 · TopBarMobile 메모).
 *
 * 이동은 전환 안에서 한다: 다음 화면이 올 때까지 `isPending` 이고, 그동안 화살표 위에 진행 아이콘이 겹친다
 * (DS 아이콘 바꿈 `isg-iconswap`, 0.15초 뒤에 바뀐다). `Button busy` 는 화살표 자체를 돌리므로 쓰지 않는다.
 */
export function BackButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      className="isg-btn isg-btn--icon"
      type="button"
      aria-label="뒤로"
      onClick={() =>
        startTransition(() => {
          if (window.history.length > 1) router.back();
          else router.push(routes.home());
        })
      }
    >
      <span className="isg-iconswap">
        <ChevronLeft className="isg-icon" aria-hidden="true" />
        {pending ? <LoaderCircle className="isg-icon isg-icon--pending" aria-hidden="true" /> : null}
      </span>
    </button>
  );
}
