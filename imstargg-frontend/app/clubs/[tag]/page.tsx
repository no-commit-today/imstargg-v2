import type { Metadata } from "next";
import { SiteHeader } from "@/shell/SiteHeader";
import { ClubPage } from "./_components/ClubPage";
import { clubMetadata } from "./_lib/clubMetadata";
import { loadClubPage } from "./_lib/loadClubPage";

type Params = { params: Promise<{ tag: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { tag } = await params;
  return clubMetadata(tag);
}

/** 내용 폭: 1024 미만 거터 16 · 768 이상 최대 720 가운데, 1024 이상 거터 24 · 최대 1280. */
const CONTENT = "mx-auto w-full px-16 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24";

/**
 * 클럽 상세(보드 ClubDesktop · ClubMobile) · 없음 화면(PlayerNotFound* kind=club). 요청 때 그린다: 클럽 · 갱신 상태가 `no-store` 라
 * 자연히 동적이다. loading.tsx 를 두지 않는다(먼저 흘린 200 뒤의 없음 화면이 soft 404 가 되지 않게, 첫 HTML 에 멤버 행이 든다).
 * 헤더는 보드값: 상세는 랭킹 메뉴 + 하위 상단 바(제목 = 클럽 이름), 없음 화면은 켜진 메뉴 없음 + 로고 상단 바.
 */
export default async function Page({ params }: Params) {
  const { tag } = await params;
  const page = await loadClubPage(tag);
  if (page.kind === "missing") {
    return (
      <>
        <SiteHeader current="none" variant="root" />
        <main className={`${CONTENT} flex flex-1 flex-col pt-16 pb-32 lg:pt-32 lg:pb-48`}>
          <ClubPage tag={tag} />
        </main>
      </>
    );
  }
  return (
    <>
      <SiteHeader current="ranking" variant="sub" title={page.club.name} />
      <main className={`${CONTENT} flex flex-1 flex-col gap-16 pt-16 pb-32 lg:gap-24 lg:pt-24 lg:pb-48`}>
        <ClubPage tag={tag} />
      </main>
    </>
  );
}
