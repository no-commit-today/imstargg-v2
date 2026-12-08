import type { ReactNode } from "react";
import { SiteHeader } from "@/shell/SiteHeader";
import { PlayerPage } from "./_components/PlayerPage";

type Props = { params: Promise<{ tag: string }>; children: ReactNode };

/** 내용 폭: 1024 미만 거터 16 · 768 이상 최대 720 가운데, 1024 이상 거터 24 · 최대 1280. */
const CONTENT = "mx-auto w-full px-16 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24";

/**
 * 플레이어 두 탭(`/players/[tag]` 배틀 · `/players/[tag]/brawlers` 브롤러)의 틀: 헤더(보드값 root · 켜진 메뉴 없음) +
 * 머리(프로필 · 최근 25전투 지표 · 탭) 또는 없음 화면. 요청 때 그린다: 갱신으로 바뀌는 조회가 `no-store` 라 자연히 동적이다.
 * loading.tsx 를 두지 않는다: layout 이 공통 로더를 기다리므로 탭 내용 앞에서만 보이고, 첫 HTML 에 머리와 첫 전투 행이 함께 들어간다.
 */
export default async function Layout({ params, children }: Props) {
  const { tag } = await params;
  return (
    <>
      <SiteHeader current="none" variant="root" />
      <main className={`${CONTENT} flex flex-1 flex-col gap-16 pt-16 pb-32 lg:gap-24 lg:pt-32 lg:pb-48`}>
        <PlayerPage tag={tag}>{children}</PlayerPage>
      </main>
    </>
  );
}
