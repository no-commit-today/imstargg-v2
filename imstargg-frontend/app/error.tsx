"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button, ButtonLink, StateView } from "@/ds/components";
import { routes } from "@/lib/routes";
import { SiteHeader } from "@/shell/SiteHeader";

/**
 * 화면을 그리다 실패했을 때(보드 ErrorDesktop · ErrorMobile): 쪽 전체 상태 '문제가 발생했어요' +
 * 주 [다시 시도] · 보조 [홈으로]. 이유 · 해결 방법 문장은 두지 않는다(StateView 규칙). 루트 레이아웃 안이라
 * 하단 · 하단 탭은 그대로 있고, 페이지가 그리던 헤더만 여기서 다시 그린다.
 * [다시 시도] 는 서버 값을 다시 받고(router.refresh) 경계를 지운다(reset): reset 만으로는 실패한 같은 RSC 결과를 다시 그린다.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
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
    <>
      <SiteHeader current="none" variant="root" />
      <main className="mx-auto w-full flex-1 px-16 pt-16 pb-32 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24 lg:pt-32 lg:pb-48">
        <StateView
          kind="error"
          actions={
            <>
              <Button variant="primary" icon={RefreshCw} busy={retrying} onClick={retry}>
                다시 시도
              </Button>
              <ButtonLink variant="secondary" href={routes.home()}>
                홈으로
              </ButtonLink>
            </>
          }
        />
      </main>
    </>
  );
}
