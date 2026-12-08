"use client";

import "./globals.css";
import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button, StateView } from "@/ds/components";
import { routes } from "@/lib/routes";
import { koBrawl, pretendard } from "./fonts";

/**
 * 루트 레이아웃까지 실패했을 때. 레이아웃을 바꿔 그리므로 html · body · 전역 CSS · 글꼴을 스스로 싣고,
 * 헤더 · 하단 · 프로바이더 없이 오류 쪽 상태만 둔다(보드 Error 와 같은 문구 · 버튼). 홈으로는 문서를 새로 받는 링크다.
 * 이 경계도 앱 라우터 안(AppRouterContext 아래)이라 useRouter 를 쓴다: [다시 시도] 는 router.refresh 로 서버 값을 다시 받고 reset 한다.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  useEffect(() => {
    console.error(error);
  }, [error]);
  // 다시 받는 동안(전환) [다시 시도] 가 진행 중이다(누름을 겹쳐 받지 않는다).
  const [retrying, startTransition] = useTransition();
  const retry = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });

  return (
    <html lang="ko" className={`${koBrawl.variable} ${pretendard.variable}`}>
      <body>
        <main className="mx-auto w-full px-16 pt-16 pb-32 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24 lg:pt-32 lg:pb-48">
          <StateView
            kind="error"
            actions={
              <>
                <Button variant="primary" icon={RefreshCw} busy={retrying} onClick={retry}>
                  다시 시도
                </Button>
                <a className="isg-btn isg-btn--secondary" href={routes.home()}>
                  홈으로
                </a>
              </>
            }
          />
        </main>
      </body>
    </html>
  );
}
