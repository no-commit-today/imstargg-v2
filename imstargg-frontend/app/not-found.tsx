import { ButtonLink, StateView } from "@/ds/components";
import { routes } from "@/lib/routes";
import { SiteHeader } from "@/shell/SiteHeader";
import { PAGE_CONTENT } from "@/shell/pageContent";

/** 없는 주소(보드 NotFoundDesktop · NotFoundMobile type=page): 쪽 전체 상태 + 주 버튼 '홈으로'. 광고 없음. */
export default function NotFound() {
  return (
    <>
      <SiteHeader current="none" variant="root" />
      <main className={`${PAGE_CONTENT} flex-1 pt-16 pb-32 lg:pt-32 lg:pb-48`}>
        <StateView
          type="not-found"
          actions={
            <ButtonLink variant="primary" href={routes.home()}>
              홈으로
            </ButtonLink>
          }
        />
      </main>
    </>
  );
}
