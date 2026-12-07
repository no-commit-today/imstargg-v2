import { ButtonLink, StateView } from "@/ds/components";
import { routes } from "@/lib/routes";
import { SiteHeader } from "@/shell/SiteHeader";

/**
 * 없는 브롤러 id(보드 NotFoundDesktop · NotFoundMobile kind=brawler): 쪽 전체 상태 '브롤러를 찾을 수 없어요' +
 * 주 버튼 '브롤러 목록'. 헤더 · 하단 탭은 켜지 않는다(시안 결정 기록 44장). 광고 없음.
 */
export default function BrawlerNotFound() {
  return (
    <>
      <SiteHeader current="none" variant="root" />
      <main className="mx-auto w-full flex-1 px-16 pt-16 pb-32 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24 lg:pt-32 lg:pb-48">
        <StateView
          kind="brawler-not-found"
          actions={
            <ButtonLink variant="primary" href={routes.brawlers()}>
              브롤러 목록
            </ButtonLink>
          }
        />
      </main>
    </>
  );
}
