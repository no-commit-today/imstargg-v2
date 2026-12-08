import { ButtonLink, StateView } from "@/ds/components";
import { routes } from "@/lib/routes";
import { SiteHeader } from "@/shell/SiteHeader";

/** 없는 주소(보드 NotFoundDesktop · NotFoundMobile kind=page): 쪽 전체 상태 + 주 버튼 '홈으로'. 광고 없음. */
export default function NotFound() {
  return (
    <>
      <SiteHeader current="none" variant="root" />
      <main className="mx-auto w-full flex-1 px-16 pt-16 pb-32 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24 lg:pt-32 lg:pb-48">
        <StateView
          kind="not-found"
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
