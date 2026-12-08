import { ButtonLink, StateView } from "@/ds/components";
import { routes } from "@/lib/routes";
import { SiteHeader } from "@/shell/SiteHeader";

/**
 * 없는 이벤트 id(보드 NotFoundDesktop · NotFoundMobile, 대상별 문구): 쪽 전체 상태 '이벤트를 찾을 수 없어요' +
 * 주 버튼 '이벤트 목록'. 헤더 · 하단 탭은 켜지 않는다(시안 결정 기록 44장). 광고 없음.
 */
export default function EventNotFound() {
  return (
    <>
      <SiteHeader current="none" variant="root" />
      <main className="mx-auto w-full flex-1 px-16 pt-16 pb-32 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24 lg:pt-32 lg:pb-48">
        <StateView
          kind="event-not-found"
          actions={
            <ButtonLink variant="primary" href={routes.events()}>
              이벤트 목록
            </ButtonLink>
          }
        />
      </main>
    </>
  );
}
